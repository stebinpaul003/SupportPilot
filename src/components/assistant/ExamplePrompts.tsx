"use client";

import { MessageSquarePlus } from "lucide-react";
import type { ExamplePrompt } from "@/types/support";

interface ExamplePromptsProps {
  prompts: ExamplePrompt[];
  onSelectPrompt: (message: string) => void;
  disabled?: boolean;
}

/**
 * Displays clickable example customer support messages so users can test
 * the AI Assistant immediately without typing from scratch.
 */
export function ExamplePrompts({
  prompts,
  onSelectPrompt,
  disabled = false,
}: ExamplePromptsProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <MessageSquarePlus className="h-4 w-4 text-indigo-600" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Example Customer Messages
        </h3>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
        {prompts.map((prompt) => (
          <button
            key={prompt.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelectPrompt(prompt.message)}
            className="group text-left rounded-xl border border-slate-200/80 bg-white p-3.5 transition-all hover:border-indigo-300 hover:bg-indigo-50/40 hover:shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-slate-900 group-hover:text-indigo-700">
                {prompt.label}
              </span>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                {prompt.category}
              </span>
            </div>
            <p className="line-clamp-2 text-xs leading-relaxed text-slate-500">
              &ldquo;{prompt.message}&rdquo;
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
