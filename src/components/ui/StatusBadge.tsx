import type { ConversationStatus } from "@/types/support";

type BadgeVariant = ConversationStatus | "Indexed" | "Processing";

interface BadgeStyle {
  label: string;
  classes: string;
  dotClasses: string;
}

const BADGE_STYLES: Record<BadgeVariant, BadgeStyle> = {
  ai_resolved: {
    label: "AI Resolved",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    dotClasses: "bg-emerald-500",
  },
  active: {
    label: "Active",
    classes: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
    dotClasses: "bg-indigo-500",
  },
  escalated: {
    label: "Escalated",
    classes: "bg-amber-50 text-amber-700 border-amber-200/80",
    dotClasses: "bg-amber-500",
  },
  Indexed: {
    label: "Indexed",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    dotClasses: "bg-emerald-500",
  },
  Processing: {
    label: "Processing",
    classes: "bg-sky-50 text-sky-700 border-sky-200/80",
    dotClasses: "bg-sky-500 animate-pulse",
  },
};

interface StatusBadgeProps {
  status: BadgeVariant;
}

/**
 * Reusable pill badge for conversation and knowledge document states.
 */
export function StatusBadge({ status }: StatusBadgeProps) {
  const style = BADGE_STYLES[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dotClasses}`} />
      {style.label}
    </span>
  );
}
