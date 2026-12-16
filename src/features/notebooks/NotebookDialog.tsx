import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Notebook } from "@/lib/api";
import { cn } from "@/lib/utils";
import { NOTEBOOK_COLORS, NOTEBOOK_ICONS, type NotebookColor } from "./appearance";
import { useCreateNotebook, useUpdateNotebook } from "./queries";

interface NotebookDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this notebook; omit to create a new one. */
  notebook?: Notebook;
}

export function NotebookDialog({ open, onOpenChange, notebook }: NotebookDialogProps) {
  const create = useCreateNotebook();
  const update = useUpdateNotebook();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("📘");
  const [color, setColor] = useState<NotebookColor>("blue");

  useEffect(() => {
    if (!open) return;
    setTitle(notebook?.title ?? "");
    setDescription(notebook?.description ?? "");
    setIcon(notebook?.icon ?? "📘");
    setColor((notebook?.color as NotebookColor) ?? "blue");
  }, [open, notebook]);

  const pending = create.isPending || update.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    const fields = { title, description, icon, color };
    if (notebook) {
      update.mutate({ id: notebook.id, patch: fields }, { onSuccess: () => onOpenChange(false) });
    } else {
      create.mutate(fields, {
        onSuccess: (created) => {
          onOpenChange(false);
          navigate(`/notebooks/${created.id}`);
        },
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{notebook ? "Edit notebook" : "New notebook"}</DialogTitle>
            <DialogDescription>
              One notebook per subject, course or book. Its sources, notes and flashcards live
              together.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="notebook-title">Title</Label>
            <Input
              id="notebook-title"
              placeholder="e.g. Organic Chemistry"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="notebook-description">
              What are you studying?{" "}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="notebook-description"
              rows={2}
              placeholder="Exam in June; chapters 1–9 of Clayden"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Icon</legend>
            <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">
              {NOTEBOOK_ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`Icon ${emoji}`}
                  aria-pressed={icon === emoji}
                  onClick={() => setIcon(emoji)}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-md text-lg transition-colors hover:bg-muted",
                    icon === emoji && "bg-accent ring-2 ring-primary",
                  )}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Colour</legend>
            <div className="flex gap-2.5">
              {(Object.keys(NOTEBOOK_COLORS) as NotebookColor[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={key}
                  aria-pressed={color === key}
                  onClick={() => setColor(key)}
                  className={cn(
                    "size-7 rounded-full ring-offset-2 ring-offset-background transition-shadow",
                    NOTEBOOK_COLORS[key].swatch,
                    color === key && `ring-2 ${NOTEBOOK_COLORS[key].ring}`,
                  )}
                />
              ))}
            </div>
          </fieldset>

          <DialogFooter>
            <Button type="submit" disabled={!title.trim() || pending}>
              {notebook ? "Save changes" : "Create notebook"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
