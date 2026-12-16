import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, CircleCheckBig, Layers, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { NamedIcon } from "@/features/notebooks/icons";
import { useNotebook } from "@/features/notebooks/queries";
import type { Rating, ReviewItem } from "@/lib/api";
import { formatInterval } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useReviewFlashcard, useReviewQueue } from "./queries";

const RATINGS: { rating: Rating; label: string; key: string; className: string }[] = [
  { rating: "again", label: "Again", key: "1", className: "text-destructive" },
  { rating: "hard", label: "Hard", key: "2", className: "" },
  { rating: "good", label: "Good", key: "3", className: "text-primary" },
  { rating: "easy", label: "Easy", key: "4", className: "text-success" },
];

function NotebookName({ id }: { id: string }) {
  const { data } = useNotebook(id);
  return data ? (
    <span className="inline-flex items-center gap-1.5">
      <NamedIcon icon={data.icon} className="size-3.5" />
      {data.title}
    </span>
  ) : null;
}

function Card({ item, revealed }: { item: ReviewItem; revealed: boolean }) {
  return (
    <div className="flex min-h-72 flex-col rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-1 items-center justify-center p-8 md:p-12">
        <p className="text-center font-serif text-xl leading-relaxed whitespace-pre-wrap text-balance md:text-2xl">
          {item.card.front}
        </p>
      </div>
      {revealed && (
        <div className="fade-in-0 slide-in-from-top-1 animate-in border-t p-8 md:p-12">
          <p className="text-center font-serif text-lg leading-relaxed whitespace-pre-wrap text-muted-foreground md:text-xl">
            {item.card.back}
          </p>
        </div>
      )}
    </div>
  );
}

export function ReviewPage() {
  const [params] = useSearchParams();
  const notebookId = params.get("notebook");
  const queryClient = useQueryClient();
  const { data: queue, isPending, refetch, isFetching } = useReviewQueue(notebookId);
  const review = useReviewFlashcard();
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [tally, setTally] = useState<Record<Rating, number>>({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });

  const current = queue?.[index];
  const total = queue?.length ?? 0;
  const reviewed = Object.values(tally).reduce((a, b) => a + b, 0);

  const rate = useCallback(
    (rating: Rating) => {
      if (!current) return;
      review.mutate({ id: current.card.id, rating });
      setTally((t) => ({ ...t, [rating]: t[rating] + 1 }));
      setIndex((i) => i + 1);
      setRevealed(false);
    },
    [current, review],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!current || event.metaKey || event.ctrlKey) return;
      if (!revealed && (event.key === " " || event.key === "Enter")) {
        event.preventDefault();
        setRevealed(true);
        return;
      }
      const match = revealed && RATINGS.find((r) => r.key === event.key);
      if (match) rate(match.rating);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, revealed, rate]);

  // Next visit starts from a fresh queue.
  useEffect(
    () => () => {
      queryClient.removeQueries({ queryKey: ["review-queue"] });
    },
    [queryClient],
  );

  const restart = async () => {
    await refetch();
    setIndex(0);
    setRevealed(false);
  };

  const backTo = notebookId ? `/notebooks/${notebookId}` : "/";

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <header
        className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-4 md:pt-2"
        style={{ marginTop: "var(--safe-top)" }}
      >
        <Button asChild variant="ghost" size="icon-sm" aria-label="Back">
          <Link to={backTo}>
            <ChevronLeft />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="font-semibold tracking-tight">Review</h1>
          <p className="truncate text-xs text-muted-foreground">
            {notebookId ? <NotebookName id={notebookId} /> : "All notebooks"}
          </p>
        </div>
        {total > 0 && index < total && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {index + 1} / {total}
          </span>
        )}
      </header>
      {total > 0 && (
        <div className="mx-auto w-full max-w-2xl px-4 pt-3">
          <Progress value={(Math.min(index, total) / total) * 100} className="h-1" />
        </div>
      )}

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-8">
        {isPending ? (
          <FullScreenSpinner />
        ) : total === 0 ? (
          <EmptyState icon={Layers} title="Nothing due right now">
            Cards come back when they’re about to slip from memory. Make new ones by selecting a
            passage while reading and choosing the card button.
          </EmptyState>
        ) : !current ? (
          <EmptyState
            icon={CircleCheckBig}
            title={`Session complete: ${reviewed} card${reviewed === 1 ? "" : "s"}`}
            action={
              <div className="flex gap-2">
                <Button asChild variant="outline">
                  <Link to={backTo}>Done</Link>
                </Button>
                <Button variant="secondary" onClick={restart} disabled={isFetching}>
                  <RotateCcw /> Check for more
                </Button>
              </div>
            }
          >
            {tally.again > 0
              ? `${tally.again} to relearn: they’ll be back in a few minutes.`
              : "Everything recalled. Well done."}
          </EmptyState>
        ) : (
          <>
            <Card item={current} revealed={revealed} />
            {revealed ? (
              <div className="grid grid-cols-4 gap-2">
                {RATINGS.map(({ rating, label, key, className }) => (
                  <Button
                    key={rating}
                    variant="outline"
                    className="h-auto flex-col gap-0.5 py-2.5"
                    onClick={() => rate(rating)}
                  >
                    <span className={cn("font-medium", className)}>{label}</span>
                    <span className="text-xs font-normal text-muted-foreground tabular-nums">
                      {formatInterval(current.intervals[rating])}
                      <span className="hidden md:inline"> · {key}</span>
                    </span>
                  </Button>
                ))}
              </div>
            ) : (
              <Button size="lg" className="w-full" onClick={() => setRevealed(true)}>
                Show answer{" "}
                <span className="hidden text-primary-foreground/60 md:inline">Space</span>
              </Button>
            )}
          </>
        )}
      </main>
    </div>
  );
}
