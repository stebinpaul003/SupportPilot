"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bot,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { ChatMessage } from "@/components/assistant/ChatMessage";
import { ConversationList } from "@/components/assistant/ConversationList";
import { ExamplePrompts } from "@/components/assistant/ExamplePrompts";
import { EXAMPLE_CUSTOMER_PROMPTS } from "@/data/mockData";
import type {
  AssistantConversation,
  ConversationMessage,
} from "@/types/support";

const STORAGE_KEY = "supportpilot-conversations";
const LEGACY_STORAGE_KEY = "supportpilot-chat";

const INITIAL_MESSAGES: ConversationMessage[] = [
  {
    id: "welcome-1",
    sender: "ai",
    authorName: "SupportPilot AI",
    content:
      "Hi! I'm your SupportPilot Knowledge Base AI. Ask a customer support question below or click an example prompt to get an answer grounded in your indexed documents.",
    timestamp: "Just now",
  },
];

const DEFAULT_CONVERSATION: AssistantConversation = {
  id: "default-chat",
  title: "New Conversation",
  updatedAt: "Just now",
  messages: INITIAL_MESSAGES,
};

interface AssistantChatState {
  activeId: string;
  conversations: AssistantConversation[];
}

interface KnowledgeAnswerSource {
  fileName?: unknown;
}

interface KnowledgeAnswerResponse {
  answer?: unknown;
  sources?: unknown;
  error?: unknown;
}

interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

const WELCOME_MESSAGE_ID = "welcome-1";
const MAX_HISTORY_MESSAGES = 6;
const MAX_HISTORY_MESSAGE_LENGTH = 2000;
const MAX_TOTAL_HISTORY_CHARS = 8000;

function truncateHistoryMessage(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_HISTORY_MESSAGE_LENGTH) {
    return trimmed;
  }
  return trimmed.slice(0, MAX_HISTORY_MESSAGE_LENGTH);
}

function buildRecentHistory(
  messages: ConversationMessage[]
): ChatHistoryItem[] {
  const candidates = messages
    .filter(
      (msg) =>
        msg.id !== WELCOME_MESSAGE_ID &&
        (msg.sender === "customer" || msg.sender === "ai") &&
        msg.content.trim().length > 0
    )
    .slice(-MAX_HISTORY_MESSAGES)
    .map((msg) => ({
      role: (msg.sender === "customer" ? "user" : "assistant") as
        | "user"
        | "assistant",
      content: truncateHistoryMessage(msg.content),
    }));

  // Walk backward from newest to oldest so the most recent messages stay within
  // the 8,000-character combined budget, then reverse to preserve chronological order.
  const selectedNewestFirst: ChatHistoryItem[] = [];
  let totalChars = 0;

  for (let i = candidates.length - 1; i >= 0; i--) {
    const item = candidates[i];
    if (totalChars + item.content.length > MAX_TOTAL_HISTORY_CHARS) {
      break;
    }
    selectedNewestFirst.push(item);
    totalChars += item.content.length;
  }

  return selectedNewestFirst.reverse();
}

const DEFAULT_STATE: AssistantChatState = {
  activeId: DEFAULT_CONVERSATION.id,
  conversations: [DEFAULT_CONVERSATION],
};

function getCurrentTimeLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function createConversationTitle(messages: ConversationMessage[]): string {
  const firstUserMsg = messages.find((msg) => msg.sender === "customer");
  if (!firstUserMsg) return "New Conversation";

  const clean = firstUserMsg.content.trim();
  return clean.length > 36 ? `${clean.slice(0, 36)}...` : clean;
}

function loadSavedConversations(): AssistantChatState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as {
        activeId?: string;
        conversations?: unknown;
      };

      if (
        parsed &&
        Array.isArray(parsed.conversations) &&
        parsed.conversations.length > 0
      ) {
        const validConversations = parsed.conversations.filter(
          (item): item is AssistantConversation =>
            Boolean(item) &&
            typeof item.id === "string" &&
            typeof item.title === "string" &&
            Array.isArray(item.messages)
        );

        if (validConversations.length > 0) {
          const hasActive = validConversations.some(
            (c) => c.id === parsed.activeId
          );
          return {
            activeId: hasActive
              ? (parsed.activeId as string)
              : validConversations[0].id,
            conversations: validConversations,
          };
        }
      }
    }

    // Preserve and migrate single-chat history from the previous version
    const legacySaved = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacySaved) {
      const legacyMessages = JSON.parse(legacySaved) as unknown;
      if (Array.isArray(legacyMessages) && legacyMessages.length > 0) {
        const migrated: AssistantConversation = {
          id: "chat-migrated",
          title: createConversationTitle(
            legacyMessages as ConversationMessage[]
          ),
          updatedAt: "Saved",
          messages: legacyMessages as ConversationMessage[],
        };
        return {
          activeId: migrated.id,
          conversations: [migrated],
        };
      }
    }
  } catch {
    // Ignore malformed localStorage data and fall back to a clean default chat
  }

  return DEFAULT_STATE;
}

export default function AssistantPage() {
  const [chatState, setChatState] = useState<AssistantChatState>(DEFAULT_STATE);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [typingIds, setTypingIds] = useState<string[]>([]);
  const [errorsById, setErrorsById] = useState<Record<string, string>>({});
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const { conversations, activeId } = chatState;
  const activeConversation =
    conversations.find((conv) => conv.id === activeId) ?? conversations[0];
  const messages = activeConversation.messages;
  const isTyping = typingIds.includes(activeConversation.id);
  const activeError = errorsById[activeConversation.id] ?? null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isTyping, activeConversation.id]);

  useEffect(() => {
    // Schedule localStorage hydration in a callback after initial mount
    // so server and client initial renders stay identical.
    const timer = setTimeout(() => {
      setChatState(loadSavedConversations());
      setHistoryLoaded(true);
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!historyLoaded) return;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chatState));
    } catch {
      // Ignore storage quota or restricted browser mode errors
    }
  }, [chatState, historyLoaded]);

  const clearErrorForConversation = (conversationId: string) => {
    setErrorsById((prev) => {
      if (!(conversationId in prev)) return prev;
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
  };

  const handleNewChat = () => {
    const newConv: AssistantConversation = {
      id: `chat-${Date.now()}`,
      title: "New Conversation",
      updatedAt: getCurrentTimeLabel(),
      messages: INITIAL_MESSAGES,
    };

    setChatState((prev) => ({
      activeId: newConv.id,
      conversations: [newConv, ...prev.conversations],
    }));
    setInput("");
  };

  const handleSelectConversation = (id: string) => {
    setChatState((prev) => ({ ...prev, activeId: id }));
    setInput("");
  };

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    // Capture the active conversation ID and its prior history before awaiting
    const targetId = activeConversation.id;
    const history = buildRecentHistory(activeConversation.messages);
    if (!trimmed || typingIds.includes(targetId)) return;

    const timestamp = getCurrentTimeLabel();
    const userMessage: ConversationMessage = {
      id: `user-${Date.now()}`,
      sender: "customer",
      authorName: "Support Agent (Test)",
      content: trimmed,
      timestamp,
    };

    setChatState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((conv) => {
        if (conv.id !== targetId) return conv;
        const updatedMessages = [...conv.messages, userMessage];
        return {
          ...conv,
          title:
            conv.title === "New Conversation"
              ? createConversationTitle(updatedMessages)
              : conv.title,
          updatedAt: timestamp,
          messages: updatedMessages,
        };
      }),
    }));

    if (!textToSend) setInput("");
    clearErrorForConversation(targetId);
    setTypingIds((prev) => [...prev, targetId]);

    try {
      const response = await fetch("/api/knowledge/answer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question: trimmed, history }),
      });

      let data: KnowledgeAnswerResponse | null = null;
      try {
        data = (await response.json()) as KnowledgeAnswerResponse;
      } catch {
        data = null;
      }

      if (!response.ok) {
        const errorText =
          typeof data?.error === "string"
            ? data.error
            : "Unable to get a response from Knowledge Base AI. Please try again.";
        setErrorsById((prev) => ({ ...prev, [targetId]: errorText }));
        return;
      }

      if (typeof data?.answer !== "string" || data.answer.trim().length === 0) {
        setErrorsById((prev) => ({
          ...prev,
          [targetId]: "Knowledge Base AI returned an empty response. Please try again.",
        }));
        return;
      }

      // Extract unique source filenames returned by the server (never fabricate citations)
      const rawSources = Array.isArray(data.sources) ? data.sources : [];
      const uniqueFileNames = Array.from(
        new Set(
          rawSources
            .map((source) =>
              source && typeof source === "object"
                ? (source as KnowledgeAnswerSource).fileName
                : undefined
            )
            .filter(
              (name): name is string =>
                typeof name === "string" && name.trim().length > 0
            )
        )
      );

      const replyTime = getCurrentTimeLabel();
      const aiMessage: ConversationMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        authorName: "SupportPilot AI",
        content: data.answer.trim(),
        timestamp: replyTime,
        ...(uniqueFileNames.length > 0 ? { sources: uniqueFileNames } : {}),
      };

      // Update only the conversation that originated the request, even if the user switched chats
      setChatState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((conv) =>
          conv.id === targetId
            ? {
                ...conv,
                updatedAt: replyTime,
                messages: [...conv.messages, aiMessage],
              }
            : conv
        ),
      }));
    } catch {
      setErrorsById((prev) => ({
        ...prev,
        [targetId]:
          "Network error: could not reach the AI assistant. Please try again.",
      }));
    } finally {
      setTypingIds((prev) => prev.filter((id) => id !== targetId));
    }
  };

  const handleReset = () => {
    const targetId = activeConversation.id;
    setChatState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((conv) =>
        conv.id === targetId
          ? {
              ...conv,
              title: "New Conversation",
              updatedAt: "Just now",
              messages: INITIAL_MESSAGES,
            }
          : conv
      ),
    }));
    setInput("");
    clearErrorForConversation(targetId);
    setTypingIds((prev) => prev.filter((id) => id !== targetId));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Main Chat Panel */}
      <section className="lg:col-span-8 flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden h-[calc(100vh-11rem)] min-h-[520px]">
        {/* Chat Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-slate-900">
                  {activeConversation.title}
                </h2>
                <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <Sparkles className="h-2.5 w-2.5" />
                  Knowledge Base AI
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Answers grounded in your indexed Knowledge Base documents
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 lg:hidden"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset Chat</span>
            </button>
          </div>
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto bg-slate-50/50 p-4 sm:p-6 space-y-5">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} />
          ))}

          {isTyping && (
            <div className="flex items-center gap-3" role="status" aria-live="polite">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce" />
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:150ms]" />
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:300ms]" />
                </div>
                <span className="text-xs font-medium text-slate-500">
                  Generating reply...
                </span>
              </div>
            </div>
          )}

          {activeError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-rose-900">
                    Could not generate AI reply
                  </p>
                  <p className="mt-0.5 text-rose-700">{activeError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => clearErrorForConversation(activeConversation.id)}
                aria-label="Dismiss error"
                className="rounded-md p-1 text-rose-500 hover:bg-rose-100 hover:text-rose-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Message Composer */}
        <div className="border-t border-slate-100 bg-white p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-end gap-3"
          >
            <div className="flex-1">
              <label htmlFor="copilot-input" className="sr-only">
                Customer support question
              </label>
              <textarea
                id="copilot-input"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Paste a customer support question (e.g., 'How does prorated seat billing work?')..."
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
            </div>

            <button
              type="submit"
              disabled={!input.trim() || isTyping}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{isTyping ? "Sending..." : "Send"}</span>
            </button>
          </form>
          <p className="mt-2 text-[11px] text-slate-400">
            Press <kbd className="rounded border border-slate-200 px-1">Enter</kbd> to send ·{" "}
            <kbd className="rounded border border-slate-200 px-1">Shift + Enter</kbd> for new line
          </p>
        </div>
      </section>

      {/* Right Rail: Conversation Switcher & Example Prompts */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <ConversationList
            conversations={conversations}
            activeId={activeConversation.id}
            typingIds={typingIds}
            onSelect={handleSelectConversation}
            onNewChat={handleNewChat}
          />
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <ExamplePrompts
            prompts={EXAMPLE_CUSTOMER_PROMPTS}
            onSelectPrompt={(msg) => void sendMessage(msg)}
            disabled={isTyping}
          />
        </div>

        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs leading-relaxed text-indigo-900">
          <p className="font-semibold mb-1">How Knowledge Base AI works</p>
          <p className="text-indigo-800/85">
            Each question searches your indexed Knowledge Base chunks, generates
            a grounded answer from that evidence, and cites the exact source
            documents used.
          </p>
        </div>
      </aside>
    </div>
  );
}
