"use client";

import { MessageSquare, Plus } from "lucide-react";
import type { AssistantConversation } from "@/types/support";

interface ConversationListProps {
  conversations: AssistantConversation[];
  activeId: string;
  typingIds?: string[];
  onSelect: (id: string) => void;
  onNewChat: () => void;
}

/**
 * Displays saved AI Assistant conversations and lets the user create or switch threads.
 */
export function ConversationList({
  conversations,
  activeId,
  typingIds = [],
  onSelect,
  onNewChat,
}: ConversationListProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-indigo-600" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Conversations ({conversations.length})
          </h3>
        </div>

        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Chat</span>
        </button>
      </div>

      <div className="max-h-60 overflow-y-auto space-y-1.5 pr-0.5">
        {conversations.map((conv) => {
          const isActive = conv.id === activeId;
          const isTyping = typingIds.includes(conv.id);

          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => onSelect(conv.id)}
              className={`w-full text-left rounded-xl border px-3.5 py-2.5 transition-all ${
                isActive
                  ? "border-indigo-300 bg-indigo-50/70 shadow-xs"
                  : "border-slate-200/80 bg-white hover:border-indigo-200 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`truncate text-xs font-semibold ${
                    isActive ? "text-indigo-700" : "text-slate-900"
                  }`}
                >
                  {conv.title}
                </span>
                {isTyping ? (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-500 animate-pulse" />
                ) : (
                  <span className="shrink-0 text-[10px] text-slate-400">
                    {conv.updatedAt}
                  </span>
                )}
              </div>

              <p className="mt-0.5 text-[11px] text-slate-500">
                {conv.messages.length}{" "}
                {conv.messages.length === 1 ? "message" : "messages"}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
