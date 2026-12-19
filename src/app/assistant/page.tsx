"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, RotateCcw, Send, Sparkles } from "lucide-react";
import { ChatMessage } from "@/components/assistant/ChatMessage";
import { ExamplePrompts } from "@/components/assistant/ExamplePrompts";
import {
  EXAMPLE_CUSTOMER_PROMPTS,
  generateSimulatedCopilotReply,
} from "@/data/mockData";
import type { ConversationMessage } from "@/types/support";

const INITIAL_MESSAGES: ConversationMessage[] = [
  {
    id: "welcome-1",
    sender: "ai",
    authorName: "SupportPilot AI",
    content:
      "Hi! I'm your SupportPilot AI Copilot. Paste a customer question below or click an example support message to preview how I draft grounded replies using your Knowledge Base.",
    timestamp: "Just now",
    confidence: 98,
    sources: ["billing-proration-policy.pdf", "webhook-verification-guide.md"],
  },
];

function getCurrentTimeLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AssistantPage() {
  const [messages, setMessages] =
    useState<ConversationMessage[]>(INITIAL_MESSAGES);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    const saved = localStorage.getItem("supportpilot-chat");

    if (saved) {
      setMessages(JSON.parse(saved));
    }

    setHistoryLoaded(true);
  }, []);

  useEffect(() => {
    if (!historyLoaded) return;

    localStorage.setItem(
      "supportpilot-chat",
      JSON.stringify(messages)
    );
  }, [messages, historyLoaded]);

  const sendMessage = (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || isTyping) return;

    const userMessage: ConversationMessage = {
      id: `user-${Date.now()}`,
      sender: "customer",
      authorName: "Support Agent (Test)",
      content: trimmed,
      timestamp: getCurrentTimeLabel(),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!textToSend) setInput("");
    setIsTyping(true);

    // Simulated async response to preview loading states before real AI API wiring
    setTimeout(() => {
      const simulated = generateSimulatedCopilotReply(trimmed);
      const aiMessage: ConversationMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        authorName: "SupportPilot AI",
        content: simulated.answer,
        timestamp: getCurrentTimeLabel(),
        confidence: simulated.confidence,
        sources: simulated.sources,
      };
      setMessages((prev) => [...prev, aiMessage]);
      setIsTyping(false);
    }, 550);
  };

  const handleReset = () => {
    setMessages(INITIAL_MESSAGES);
    setInput("");
    setIsTyping(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Main Chat Panel */}
      <section className="lg:col-span-8 flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden h-[calc(100vh-11rem)] min-h-[520px]">
        {/* Chat Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 bg-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  AI Support Copilot
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                  <Sparkles className="h-2.5 w-2.5" />
                  Simulated Preview
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Drafts answers grounded in 5 indexed Knowledge Base docs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset Chat</span>
          </button>
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto bg-slate-50/50 p-4 sm:p-6 space-y-5">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} />
          ))}

          {isTyping && (
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce" />
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:150ms]" />
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Message Composer */}
        <div className="border-t border-slate-100 bg-white p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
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
              <span>Send</span>
            </button>
          </form>
          <p className="mt-2 text-[11px] text-slate-400">
            Press <kbd className="rounded border border-slate-200 px-1">Enter</kbd> to send ·{" "}
            <kbd className="rounded border border-slate-200 px-1">Shift + Enter</kbd> for new line
          </p>
        </div>
      </section>

      {/* Right Rail: Example Customer Support Messages */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <ExamplePrompts
            prompts={EXAMPLE_CUSTOMER_PROMPTS}
            onSelectPrompt={(msg) => sendMessage(msg)}
            disabled={isTyping}
          />
        </div>

        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs leading-relaxed text-indigo-900">
          <p className="font-semibold mb-1">How this works in production</p>
          <p className="text-indigo-800/85">
            In Phase 2, sending a message will search vector embeddings from
            your Knowledge Base (RAG) and stream an LLM response via a Next.js
            Route Handler.
          </p>
        </div>
      </aside>
    </div>
  );
}
