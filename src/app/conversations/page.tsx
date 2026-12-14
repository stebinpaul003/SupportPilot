"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  FileText,
  Mail,
  Search,
  Send,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SAMPLE_CONVERSATIONS } from "@/data/mockData";
import type { Conversation, ConversationStatus } from "@/types/support";

type StatusFilter = "all" | ConversationStatus;

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "ai_resolved", label: "AI Resolved" },
  { value: "active", label: "Active" },
  { value: "escalated", label: "Escalated" },
];

function ConversationsWorkspace() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("id");

  const [conversations, setConversations] =
    useState<Conversation[]>(SAMPLE_CONVERSATIONS);
  const [selectedId, setSelectedId] = useState<string>(
    initialId && SAMPLE_CONVERSATIONS.some((c) => c.id === initialId)
      ? initialId
      : SAMPLE_CONVERSATIONS[0].id
  );
  const [mobileShowDetail, setMobileShowDetail] = useState(Boolean(initialId));
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [replyText, setReplyText] = useState("");

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      const matchesStatus =
        statusFilter === "all" || conv.status === statusFilter;
      const matchesQuery =
        !q ||
        conv.customerName.toLowerCase().includes(q) ||
        conv.company.toLowerCase().includes(q) ||
        conv.subject.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [conversations, searchQuery, statusFilter]);

  const activeConversation =
    conversations.find((c) => c.id === selectedId) ??
    filteredConversations[0] ??
    conversations[0];

  const handleSelectConversation = (id: string) => {
    setSelectedId(id);
    setMobileShowDetail(true);
  };

  const handleStatusChange = (id: string, nextStatus: ConversationStatus) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === id ? { ...conv, status: nextStatus } : conv
      )
    );
  };

  const handleSendAgentReply = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !activeConversation) return;

    const newMsg = {
      id: `agent-${Date.now()}`,
      sender: "agent" as const,
      authorName: "You (Support Agent)",
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === activeConversation.id
          ? {
              ...conv,
              preview: trimmed,
              updatedAt: "Just now",
              messages: [...conv.messages, newMsg],
            }
          : conv
      )
    );
    setReplyText("");
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 h-[calc(100vh-11rem)] min-h-[560px]">
      {/* Left Thread List */}
      <section
        className={`lg:col-span-5 xl:col-span-4 flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden ${
          mobileShowDetail ? "hidden lg:flex" : "flex"
        }`}
      >
        <div className="border-b border-slate-100 p-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, company, or subject..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setStatusFilter(option.value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === option.value
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No conversations match your current filter.
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const isSelected = conv.id === activeConversation?.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => handleSelectConversation(conv.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected
                      ? "bg-indigo-50/60 border-l-2 border-l-indigo-600"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-semibold text-indigo-700">
                        {conv.avatarInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {conv.customerName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {conv.company} · {conv.channel}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {conv.updatedAt}
                    </span>
                  </div>

                  <p className="mt-2 truncate text-xs font-medium text-slate-800">
                    {conv.subject}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                    {conv.preview}
                  </p>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <StatusBadge status={conv.status} />
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Sparkles className="h-3 w-3 text-indigo-500" />
                      {conv.aiConfidence}%
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Right Conversation Detail Pane */}
      <section
        className={`lg:col-span-7 xl:col-span-8 flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden ${
          mobileShowDetail ? "flex" : "hidden lg:flex"
        }`}
      >
        {activeConversation && (
          <>
            {/* Thread Header */}
            <div className="border-b border-slate-100 px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowDetail(false)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
                    aria-label="Back to conversation list"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 border border-indigo-100">
                    {activeConversation.avatarInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-900">
                        {activeConversation.customerName}
                      </h2>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-500">
                        {activeConversation.company}
                      </span>
                    </div>
                    <p className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                      <Mail className="h-3 w-3 shrink-0 text-slate-400" />
                      {activeConversation.customerEmail}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={activeConversation.status} />
                  {activeConversation.status !== "ai_resolved" && (
                    <button
                      type="button"
                      onClick={() =>
                        handleStatusChange(activeConversation.id, "ai_resolved")
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Resolve</span>
                    </button>
                  )}
                  {activeConversation.status !== "escalated" && (
                    <button
                      type="button"
                      onClick={() =>
                        handleStatusChange(activeConversation.id, "escalated")
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Escalate</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2 text-xs">
                <span className="font-semibold text-slate-800">
                  {activeConversation.subject}
                </span>
                <div className="flex items-center gap-3 text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {activeConversation.responseTime} first reply
                  </span>
                  <div className="flex items-center gap-1">
                    {activeConversation.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200/70"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Thread Transcript */}
            <div className="flex-1 overflow-y-auto bg-slate-50/50 p-5 space-y-4">
              {activeConversation.messages.map((msg) => {
                const isCustomer = msg.sender === "customer";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isCustomer ? "items-start" : "items-end"
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500">
                      {msg.sender === "ai" && (
                        <Bot className="h-3.5 w-3.5 text-indigo-600" />
                      )}
                      <span className="font-medium text-slate-700">
                        {msg.authorName}
                      </span>
                      <span>·</span>
                      <span>{msg.timestamp}</span>
                    </div>

                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                        isCustomer
                          ? "bg-white border border-slate-200/80 text-slate-800 rounded-tl-sm"
                          : msg.sender === "ai"
                          ? "bg-indigo-600 text-white rounded-tr-sm shadow-xs"
                          : "bg-slate-900 text-white rounded-tr-sm shadow-xs"
                      }`}
                    >
                      {msg.content}
                    </div>

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {msg.sources.map((src) => (
                          <span
                            key={src}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600"
                          >
                            <FileText className="h-3 w-3 text-indigo-500" />
                            {src}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Agent Reply Box */}
            <form
              onSubmit={handleSendAgentReply}
              className="border-t border-slate-100 bg-white p-4 flex items-center gap-3"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Reply to ${activeConversation.customerName} as a human agent...`}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={!replyText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="h-4 w-4" />
                <span>Send</span>
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

export default function ConversationsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading conversations...
        </div>
      }
    >
      <ConversationsWorkspace />
    </Suspense>
  );
}
