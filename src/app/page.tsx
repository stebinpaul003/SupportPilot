import Link from "next/link";
import {
  Bot,
  CheckCircle2,
  Clock,
  FileUp,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { RecentConversations } from "@/components/overview/RecentConversations";
import { StatCard } from "@/components/overview/StatCard";
import { OVERVIEW_METRICS, SAMPLE_CONVERSATIONS } from "@/data/mockData";

const METRIC_ICONS = {
  total: { icon: MessageSquare, accent: "indigo" as const },
  resolved: { icon: CheckCircle2, accent: "emerald" as const },
  response_time: { icon: Clock, accent: "sky" as const },
  csat: { icon: Sparkles, accent: "indigo" as const },
};

export default function OverviewPage() {
  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-white via-white to-indigo-50/70 p-6 shadow-xs sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Copilot Active · 82.0% Auto-Resolution</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Welcome back to SupportPilot
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Your AI customer support copilot resolved{" "}
              <span className="font-semibold text-slate-900">2,334</span>{" "}
              tickets automatically this month with a median response time of{" "}
              <span className="font-semibold text-slate-900">1.4s</span>. Test
              answers in the AI Assistant or expand your Knowledge Base below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/assistant"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <Bot className="h-4 w-4" />
              <span>Open AI Assistant</span>
            </Link>
            <Link
              href="/knowledge-base"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4 text-slate-500" />
              <span>Upload Docs</span>
            </Link>
          </div>
        </div>
      </section>

      {/* KPI Stat Cards */}
      <section
        aria-label="Key support metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {OVERVIEW_METRICS.map((metric) => {
          const config = METRIC_ICONS[metric.id];
          return (
            <StatCard
              key={metric.id}
              title={metric.title}
              value={metric.value}
              change={metric.change}
              description={metric.description}
              icon={config.icon}
              accentColor={config.accent}
            />
          );
        })}
      </section>

      {/* Recent Conversations */}
      <RecentConversations conversations={SAMPLE_CONVERSATIONS} />
    </div>
  );
}
