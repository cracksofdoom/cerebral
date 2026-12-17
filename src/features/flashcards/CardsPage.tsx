import { ChevronLeft, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useNotebookId } from "@/features/notebooks/NotebookLayout";
import { useNotebook } from "@/features/notebooks/queries";
import { useIsMobile } from "@/hooks/use-media-query";
import type { CardState, Flashcard } from "@/lib/api";
import { formatInterval } from "@/lib/format";
import { SCREEN } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { FlashcardDialog } from "./FlashcardDialog";
import { useDeleteFlashcard, useFlashcards } from "./queries";

const STATE_LABEL: Record<CardState, string> = {
  new: "New",
  learning: "Learning",
  review: "Review",
  relearning: "Relearning",
};

function dueLabel(card: Flashcard, now: number): string {
  const ms = card.due - now;
  return ms <= 0 ? "Due now" : `Due in ${formatInterval(ms)}`;
}

export function CardsPage() {
  const notebookId = useNotebookId();
  const isMobile = useIsMobile();
  const { data: notebook } = useNotebook(notebookId);
  const { data: cards, isPending } = useFlashcards(notebookId);
  const remove = useDeleteFlashcard();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [deleting, setDeleting] = useState<Flashcard | null>(null);
  const now = Date.now();
  const due = cards?.filter((c) => c.due <= now).length ?? 0;

  return (
    <div className="h-full overflow-y-auto">
      <div className={cn(SCREEN, "space-y-6 pt-[calc(1.5rem+var(--safe-top))] pb-12 md:pt-4")}>
        {isMobile && (
          <Link
            to={`/notebooks/${notebookId}`}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground"
          >
            <ChevronLeft className="size-4" /> {notebook?.title ?? "Notebook"}
          </Link>
        )}
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Flashcards</h1>
            <p className="text-sm text-muted-foreground">
              {cards?.length ?? 0} cards{due ? ` · ${due} due` : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setCreating(true)}>
              <Plus /> New card
            </Button>
            {due > 0 && (
              <Button asChild>
                <Link to={`/review?notebook=${notebookId}`}>
                  <Layers /> Review {due}
                </Link>
              </Button>
            )}
          </div>
        </header>

        {isPending ? (
          <FullScreenSpinner />
        ) : !cards?.length ? (
          <EmptyState
            icon={Layers}
            title="No flashcards yet"
            className="rounded-xl border border-dashed"
            action={
              <Button variant="outline" onClick={() => setCreating(true)}>
                <Plus /> New card
              </Button>
            }
          >
            Select a passage while reading and tap the card button, or write one here. Cards are
            scheduled with FSRS spaced repetition so you review each just before you’d forget it.
          </EmptyState>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {cards.map((card) => (
              <li key={card.id} className="group flex gap-3 px-4 py-3">
                {/* Question and answer stack on narrow screens and sit side by side on wide ones. */}
                <div className="grid min-w-0 flex-1 gap-y-1 @3xl:grid-cols-2 @3xl:gap-x-8">
                  <p className="font-medium whitespace-pre-wrap">{card.front}</p>
                  <p className="line-clamp-2 font-serif text-sm whitespace-pre-wrap text-muted-foreground @3xl:line-clamp-4">
                    {card.back}
                  </p>
                  <div className="flex items-center gap-2 pt-1 text-xs text-muted-foreground @3xl:col-span-2">
                    <Badge variant="secondary" className="font-normal">
                      {STATE_LABEL[card.state]}
                    </Badge>
                    <span>{dueLabel(card, now)}</span>
                    {card.lapses > 0 && <span>· forgotten {card.lapses}×</span>}
                  </div>
                </div>
                <div className="flex items-start gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Edit card"
                    onClick={() => setEditing(card)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete card"
                    onClick={() => setDeleting(card)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FlashcardDialog open={creating} onOpenChange={setCreating} draft={{ notebookId }} />
      <FlashcardDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        card={editing ?? undefined}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this card?"
        description="Its review history goes with it."
        confirmLabel="Delete"
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  );
}
