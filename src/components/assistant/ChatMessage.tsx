"use client";

import { useState } from "react";
import { Bot, Check, Copy, FileText, Sparkles, User } from "lucide-react";
import type { ConversationMessage } from "@/types/support";

interface ChatMessageProps {
  message: ConversationMessage;
}

/**
 * Renders a single message bubble inside the AI Assistant chat stream.
 * AI replies include confidence scores, cited Knowledge Base docs, and a copy button.
 */
export function ChatMessage({ message }: ChatMessageProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.sender === "customer";

  const handleCopy = async () => {
    try {
      console.log("Copy button clicked!");
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div
      className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : "flex-row"
        }`}
    >
      {/* Avatar */}
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${isUser
          ? "bg-slate-900 border-slate-900 text-white"
          : "bg-indigo-600 border-indigo-600 text-white shadow-xs"
          }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      {/* Bubble */}
      <div
        className={`group min-w-0 max-w-[85%] sm:max-w-[75%] space-y-2 ${isUser ? "items-end" : "items-start"
          }`}
      >
        <div
          className={`flex items-center gap-2 text-[11px] text-slate-400 ${isUser ? "justify-end" : "justify-start"
            }`}
        >
          <span className="font-medium text-slate-600">
            {message.authorName}
          </span>
          <span>·</span>
          <span>{message.timestamp}</span>
          {!isUser && message.confidence !== undefined && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200/70">
              <Sparkles className="h-2.5 w-2.5" />
              {message.confidence}% confidence
            </span>
          )}
        </div>

        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere] ${isUser
            ? "bg-indigo-600 text-white rounded-tr-sm shadow-xs"
            : "bg-white text-slate-800 border border-slate-200/80 rounded-tl-sm shadow-xs"
            }`}
        >
          {message.content}
        </div>

        {/* Sources & Copy action for AI responses */}
        {!isUser && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {message.sources?.map((source) => (
                <span
                  key={source}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                >
                  <FileText className="h-3 w-3 text-indigo-500" />
                  {source}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  <span className="text-emerald-600">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy draft</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
