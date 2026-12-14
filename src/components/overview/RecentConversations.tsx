import Link from "next/link";
import { ArrowRight, Clock, Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Conversation } from "@/types/support";

interface RecentConversationsProps {
  conversations: Conversation[];
}

/**
 * Displays the latest customer support conversations with status and AI metrics.
 */
export function RecentConversations({
  conversations,
}: RecentConversationsProps) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Recent Conversations
          </h2>
          <p className="text-xs text-slate-500">
            Latest customer threads handled by SupportPilot AI and your team
          </p>
        </div>

        <Link
          href="/conversations"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
        >
          <span>View all conversations</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="divide-y divide-slate-100">
        {conversations.map((conv) => (
          <Link
            key={conv.id}
            href={`/conversations?id=${conv.id}`}
            className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 border border-indigo-100">
                {conv.avatarInitials}
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {conv.customerName}
                  </span>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs font-medium text-slate-500">
                    {conv.company}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    {conv.channel}
                  </span>
                </div>

                <p className="truncate text-sm font-medium text-slate-800">
                  {conv.subject}
                </p>
                <p className="truncate text-xs text-slate-500 max-w-2xl">
                  {conv.preview}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-center shrink-0 pl-13 sm:pl-0">
              <StatusBadge status={conv.status} />

              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-indigo-500" />
                  {conv.aiConfidence}%
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-slate-400" />
                  {conv.responseTime}
                </span>
                <span className="text-slate-400">{conv.updatedAt}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
