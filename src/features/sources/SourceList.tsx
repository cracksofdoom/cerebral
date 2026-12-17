import { NavLink } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { isImage } from "@/features/gallery/images";
import { GoalBadge } from "@/features/goals/GoalBadge";
import { useGoalStatuses } from "@/features/goals/queries";
import type { Source } from "@/lib/api";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isReadable, sourceSubtitle } from "./kinds";
import { useSources } from "./queries";
import { SourceActions } from "./SourceActions";
import { SourceGlyph } from "./SourceGlyph";

function ProgressLine({ value }: { value: number }) {
  return (
    <div className="h-0.5 w-full overflow-hidden rounded-full bg-border">
      <div
        className="h-full rounded-full bg-primary/70"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
  );
}

interface SourceListProps {
  notebookId: string;
  /** Larger rows with subtitles, for the mobile overview. */
  comfortable?: boolean;
}

/** A notebook's sources to read and watch. Its images have their own gallery. */
export function SourceList({ notebookId, comfortable = false }: SourceListProps) {
  const { data: all, isPending } = useSources(notebookId);
  const sources = all?.filter((source) => !isImage(source));
  const { data: goals } = useGoalStatuses(notebookId);
  const goalFor = (source: Source) => goals?.find((g) => g.sourceId === source.id);

  if (isPending) {
    return (
      <div className="space-y-2 px-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
    );
  }
  if (!sources?.length) return null;

  return (
    <ul className="space-y-px">
      {sources.map((source) => {
        const goal = goalFor(source);
        const progress = source.progress ?? 0;
        return (
          <li key={source.id} className="group relative">
            <NavLink
              to={`/notebooks/${notebookId}/sources/${source.id}`}
              className={({ isActive }) =>
                cn(
                  "flex gap-2.5 rounded-md px-2 pr-8 text-sm transition-colors hover:bg-sidebar-accent",
                  comfortable ? "py-2.5" : "py-1.5",
                  isActive && "bg-sidebar-accent font-medium",
                )
              }
            >
              <SourceGlyph source={source} className="mt-0.5 size-4" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="truncate leading-5">{source.title}</div>
                {comfortable && (
                  <div className="truncate text-xs text-muted-foreground">
                    {sourceSubtitle(source)}
                    {isReadable(source.kind) && progress > 0 && ` · ${formatPercent(progress)}`}
                  </div>
                )}
                {goal && <GoalBadge status={goal} totalPages={source.totalUnits} />}
                {isReadable(source.kind) && progress > 0 && progress < 1 && (
                  <ProgressLine value={progress} />
                )}
              </div>
            </NavLink>
            <SourceActions
              source={source}
              goal={goal}
              className={cn(
                "absolute top-1.5 right-1",
                !comfortable &&
                  "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100",
              )}
            />
          </li>
        );
      })}
    </ul>
  );
}
