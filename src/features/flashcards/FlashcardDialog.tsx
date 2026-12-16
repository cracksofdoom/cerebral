import { type FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Flashcard } from "@/lib/api";
import { useCreateFlashcard, useUpdateFlashcard } from "./queries";

export interface FlashcardDraft {
  notebookId: string;
  front?: string;
  back?: string;
  sourceId?: string | null;
  highlightId?: string | null;
}

interface FlashcardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Prefill for a new card. */
  draft?: FlashcardDraft;
  /** Edit this card instead. */
  card?: Flashcard;
}

export function FlashcardDialog({ open, onOpenChange, draft, card }: FlashcardDialogProps) {
  const create = useCreateFlashcard();
  const update = useUpdateFlashcard();
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");

  useEffect(() => {
    if (!open) return;
    setFront(card?.front ?? draft?.front ?? "");
    setBack(card?.back ?? draft?.back ?? "");
  }, [open, card, draft]);

  const valid = front.trim() && back.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    const done = { onSuccess: () => onOpenChange(false) };
    if (card) {
      update.mutate({ id: card.id, patch: { front, back } }, done);
    } else if (draft) {
      create.mutate(
        {
          notebookId: draft.notebookId,
          front,
          back,
          sourceId: draft.sourceId ?? null,
          highlightId: draft.highlightId ?? null,
        },
        done,
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{card ? "Edit flashcard" : "New flashcard"}</DialogTitle>
            <DialogDescription>
              Ask yourself a question you should be able to answer from memory. Short, specific
              cards are easiest to review.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="card-front">Question</Label>
            <Textarea
              id="card-front"
              rows={3}
              placeholder="What limits the division of labour?"
              value={front}
              onChange={(e) => setFront(e.target.value)}
              autoFocus
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="card-back">Answer</Label>
            <Textarea
              id="card-back"
              rows={4}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              className="font-serif"
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!valid || create.isPending || update.isPending}>
              {card ? "Save card" : "Add card"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
