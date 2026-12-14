import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string;
  change: string;
  description: string;
  icon: LucideIcon;
  accentColor?: "indigo" | "emerald" | "sky";
}

const ACCENT_STYLES: Record<
  NonNullable<StatCardProps["accentColor"]>,
  { iconBg: string; iconText: string; badge: string }
> = {
  indigo: {
    iconBg: "bg-indigo-50 border-indigo-100",
    iconText: "text-indigo-600",
    badge: "bg-indigo-50 text-indigo-700",
  },
  emerald: {
    iconBg: "bg-emerald-50 border-emerald-100",
    iconText: "text-emerald-600",
    badge: "bg-emerald-50 text-emerald-700",
  },
  sky: {
    iconBg: "bg-sky-50 border-sky-100",
    iconText: "text-sky-600",
    badge: "bg-sky-50 text-sky-700",
  },
};

/**
 * Reusable KPI metric card for the SaaS overview dashboard.
 */
export function StatCard({
  title,
  value,
  change,
  description,
  icon: Icon,
  accentColor = "indigo",
}: StatCardProps) {
  const styles = ACCENT_STYLES[accentColor];

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl border ${styles.iconBg}`}
        >
          <Icon className={`h-5 w-5 ${styles.iconText}`} />
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles.badge}`}
        >
          <ArrowUpRight className="h-3 w-3" />
          {change}
        </span>
      </div>

      <div className="mt-4">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
          {value}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">{description}</p>
      </div>
    </div>
  );
}
