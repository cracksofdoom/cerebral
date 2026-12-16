import { CircleCheck, Flame, Target, TriangleAlert } from "lucide-react";
import type { GoalStatus } from "@/lib/api";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One-line summary of a goal: what today asks for and whether it's on schedule. */
export function goalSummary(status: GoalStatus, totalPages?: number | null): string {
  switch (status.target.kind) {
    case "dailyMinutes": {
      if (status.health === "done") return "Finished";
      const target = status.target.minutes;
      if (status.metToday) {
        return status.streakDays > 1
          ? `Done today · ${status.streakDays}-day streak`
          : "Done today";
      }
      return `${status.minutesToday} of ${target} min today`;
    }
    case "finishBy": {
      if (status.health === "done") return "Finished";
      if (status.health === "overdue") return "Past the finish date";
      const needed = status.dailyProgressNeeded ?? 0;
      const pages = Math.max(1, Math.ceil(needed * (totalPages ?? 0)));
      const pace = totalPages
        ? `${pages} ${pages === 1 ? "page" : "pages"} a day`
        : `${formatPercent(needed)} a day`;
      const days = status.daysLeft ?? 0;
      return `${pace} · ${days} ${days === 1 ? "day" : "days"} left`;
    }
  }
}

const TONE: Record<GoalStatus["health"], string> = {
  onTrack: "bg-success/12 text-success",
  done: "bg-success/12 text-success",
  pending: "bg-muted text-muted-foreground",
  behind: "bg-warning/15 text-[color-mix(in_oklch,var(--warning)_70%,var(--foreground))]",
  overdue: "bg-destructive/10 text-destructive",
};

export function GoalBadge({
  status,
  totalPages,
  className,
}: {
  status: GoalStatus;
  totalPages?: number | null;
  className?: string;
}) {
  const Icon =
    status.health === "done" || (status.health === "onTrack" && status.metToday)
      ? CircleCheck
      : status.health === "behind" || status.health === "overdue"
        ? TriangleAlert
        : status.streakDays > 1
          ? Flame
          : Target;
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        TONE[status.health],
        className,
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{goalSummary(status, totalPages)}</span>
    </span>
  );
}
