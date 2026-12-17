import { BookOpen, Ellipsis, Flame, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { Shelf } from "@/components/Shelf";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { KIND_META } from "@/features/sources/kinds";
import { useStudyOverview } from "@/features/stats/queries";
import type { ContinueItem, DayActivity, Notebook } from "@/lib/api";
import { dispatchCommand } from "@/lib/app-commands";
import { formatMinutes, formatPercent, greeting } from "@/lib/format";
import { SCREEN } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { notebookColor } from "./appearance";
import { NamedIcon } from "./icons";
import { NotebookDialog } from "./NotebookDialog";
import { useDeleteNotebook, useNotebooks } from "./queries";

function WeekBars({ days }: { days: DayActivity[] }) {
  const max = Math.max(30, ...days.map((d) => d.minutes));
  return (
    <div
      className="flex h-14 items-end gap-1.5"
      role="img"
      aria-label="Minutes read in the last 7 days"
    >
      {days.map((day, i) => {
        const label = new Date(`${day.day}T12:00:00`).toLocaleDateString(undefined, {
          weekday: "narrow",
        });
        const isToday = i === days.length - 1;
        return (
          <div key={day.day} className="flex flex-1 flex-col items-center gap-1">
            <div
              className={cn(
                "w-full max-w-5 rounded-sm",
                day.minutes ? (isToday ? "bg-primary" : "bg-primary/40") : "bg-border",
              )}
              style={{ height: `${Math.max(3, (day.minutes / max) * 40)}px` }}
              title={`${day.day}: ${formatMinutes(day.minutes)}`}
            />
            <span
              className={cn(
                "text-[10px] text-muted-foreground",
                isToday && "font-semibold text-foreground",
              )}
            >
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TodayPanel() {
  const { data, isPending } = useStudyOverview();
  if (isPending || !data) return <Skeleton className="h-32 w-full rounded-xl" />;

  return (
    <section
      aria-label="Today"
      className="grid gap-6 rounded-xl border bg-card p-5 sm:grid-cols-[1.4fr_1fr_1fr]"
    >
      <div className="flex items-end justify-between gap-6">
        <div>
          <p className="text-sm text-muted-foreground">Read today</p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {formatMinutes(data.minutesToday)}
          </p>
        </div>
        <div className="w-40">
          <WeekBars days={data.last7Days} />
        </div>
      </div>
      <div className="sm:border-l sm:pl-6">
        <p className="text-sm text-muted-foreground">Streak</p>
        <p className="flex items-center gap-1.5 text-3xl font-semibold tracking-tight tabular-nums">
          <Flame
            className={cn(
              "size-6",
              data.streakDays ? "text-orange-500" : "text-muted-foreground/50",
            )}
          />
          {data.streakDays}{" "}
          <span className="text-base font-normal text-muted-foreground">days</span>
        </p>
      </div>
      <div className="flex items-end justify-between gap-3 sm:border-l sm:pl-6">
        <div>
          <p className="text-sm text-muted-foreground">Due for review</p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {data.dueCards}{" "}
            <span className="text-base font-normal text-muted-foreground">cards</span>
          </p>
        </div>
        {data.dueCards > 0 && (
          <Button asChild size="sm">
            <Link to="/review">
              <Layers /> Review
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}

function ContinueCard({ item }: { item: ContinueItem }) {
  const { source } = item;
  const { icon: Icon } = KIND_META[source.kind];
  const progress = source.progress ?? 0;
  return (
    <Link
      to={`/notebooks/${source.notebookId}/sources/${source.id}`}
      className="group flex h-full flex-col gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40"
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-medium leading-snug">{source.title}</p>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <NamedIcon icon={item.notebookIcon} className="size-3 shrink-0" />
            <span className="truncate">{item.notebookTitle}</span>
          </p>
        </div>
      </div>
      <div className="mt-auto flex items-center gap-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-border">
          <div className="h-full rounded-full bg-primary" style={{ width: `${progress * 100}%` }} />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatPercent(progress)}
        </span>
      </div>
    </Link>
  );
}

function ContinueReading() {
  const { data } = useStudyOverview();
  const items = data?.continueReading ?? [];
  if (!items.length) return null;
  return (
    <Shelf
      title="Continue where you left off"
      items={items}
      keyOf={(item) => item.source.id}
      render={(item) => <ContinueCard item={item} />}
      // The same columns as the notebooks below, so the cards line up with them.
      sizing="[--shelf-per:1] @xl:[--shelf-per:2] @4xl:[--shelf-per:3] @7xl:[--shelf-per:4]"
    />
  );
}

function NotebookCard({ notebook }: { notebook: Notebook }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const remove = useDeleteNotebook();
  const color = notebookColor(notebook.color);
  const counts = [
    `${notebook.sourceCount} ${notebook.sourceCount === 1 ? "source" : "sources"}`,
    notebook.pageCount
      ? `${notebook.pageCount} ${notebook.pageCount === 1 ? "note" : "notes"}`
      : null,
  ].filter(Boolean);

  return (
    <div className="group relative">
      <Link
        to={`/notebooks/${notebook.id}`}
        className="flex h-full min-h-36 flex-col gap-3 rounded-xl border bg-card p-5 transition-colors hover:border-primary/40"
      >
        <span
          className={cn(
            "flex size-11 items-center justify-center rounded-lg",
            color.tint,
            color.text,
          )}
          aria-hidden
        >
          <NamedIcon icon={notebook.icon} className="size-5" />
        </span>
        <div className="min-w-0 space-y-1">
          <h3 className="truncate font-semibold tracking-tight">{notebook.title}</h3>
          {notebook.description && (
            <p className="line-clamp-2 text-sm text-muted-foreground">{notebook.description}</p>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{counts.join(" · ")}</span>
          {notebook.dueCards > 0 && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
              {notebook.dueCards} due
            </span>
          )}
        </div>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${notebook.title}`}
            className="absolute top-3 right-3 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100"
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil /> Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NotebookDialog open={editing} onOpenChange={setEditing} notebook={notebook} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${notebook.title}”?`}
        description="Its sources, notes, highlights and flashcards will all be deleted. Imported files are removed from Cerebral's library."
        confirmLabel="Delete notebook"
        onConfirm={() => remove.mutate(notebook.id)}
      />
    </div>
  );
}

export function HomePage() {
  const { data: notebooks, isPending } = useNotebooks();
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="h-full overflow-y-auto">
      <div className={cn(SCREEN, "space-y-8 pt-[calc(2rem+var(--safe-top))] pb-10 md:pt-3")}>
        <header className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{today}</p>
            <h1 className="text-2xl font-semibold tracking-tight">{greeting()}</h1>
          </div>
          <div className="flex items-center gap-1">
            <Button onClick={() => dispatchCommand("new-notebook")}>
              <Plus /> New notebook
            </Button>
          </div>
        </header>

        {notebooks && notebooks.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Start your first notebook"
            className="rounded-xl border border-dashed py-16"
            action={
              <Button onClick={() => dispatchCommand("new-notebook")}>
                <Plus /> New notebook
              </Button>
            }
          >
            Make a notebook for each subject or book, then import PDFs, EPUBs, notes, videos and
            YouTube links into it.
          </EmptyState>
        ) : (
          <>
            <TodayPanel />
            <ContinueReading />
            <section className="space-y-3">
              <h2 className="text-sm font-medium text-muted-foreground">Notebooks</h2>
              <div className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3 @7xl:grid-cols-4">
                {isPending
                  ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)
                  : notebooks?.map((notebook) => (
                      <NotebookCard key={notebook.id} notebook={notebook} />
                    ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
