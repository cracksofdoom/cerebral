import { useQueryClient } from "@tanstack/react-query";
import { FilePlus2, Highlighter, Layers, NotebookPen, Palette, Trash2, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { FlashcardDialog, type FlashcardDraft } from "@/features/flashcards/FlashcardDialog";
import { appendHighlightToPage, highlightLocation } from "@/features/pages/append";
import { pageTitle } from "@/features/pages/PageTree";
import { useCreatePage, usePages } from "@/features/pages/queries";
import { type Anchor, errorMessage, type Highlight, queryKeys, type Source } from "@/lib/api";
import { HIGHLIGHT_COLORS } from "@/lib/highlight-painter";
import { cn } from "@/lib/utils";
import { HIGHLIGHT_SWATCH } from "./colors";
import { useCreateHighlight, useDeleteHighlight, useUpdateHighlight } from "./queries";

/** Lets the reader decide what a free-standing note is attached to (e.g. a video time). */
export interface NoteTarget {
  anchor: () => Anchor;
  /** Shown on the composer, e.g. "at 3:21". */
  label?: string;
}

function SendToPage({ highlight, notebookId }: { highlight: Highlight; notebookId: string }) {
  const { data: pages } = usePages(notebookId);
  const createPage = useCreatePage();
  const queryClient = useQueryClient();

  const send = async (pageId: string, title: string) => {
    try {
      await appendHighlightToPage(pageId, highlight);
      queryClient.invalidateQueries({ queryKey: queryKeys.page(pageId) });
      toast.success(`Added to “${title}”`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label="Add to a note page">
          <NotebookPen />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-72 w-56 overflow-y-auto">
        <DropdownMenuLabel>Add to note</DropdownMenuLabel>
        {pages?.map((page) => (
          <DropdownMenuItem key={page.id} onSelect={() => send(page.id, pageTitle(page))}>
            <span className="truncate">{pageTitle(page)}</span>
          </DropdownMenuItem>
        ))}
        {pages?.length ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem
          onSelect={() =>
            createPage.mutate({ notebookId }, { onSuccess: (page) => send(page.id, "Untitled") })
          }
        >
          <FilePlus2 /> New page
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HighlightItem({
  highlight,
  notebookId,
  active,
  autoEdit,
  onJump,
  onMakeCard,
}: {
  highlight: Highlight;
  notebookId: string;
  active: boolean;
  /** Open the note editor straight away (after "highlight with a note"). */
  autoEdit: boolean;
  onJump: () => void;
  onMakeCard: () => void;
}) {
  const update = useUpdateHighlight();
  const remove = useDeleteHighlight();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(highlight.note);
  const itemRef = useRef<HTMLLIElement>(null);
  const location = highlightLocation(highlight);

  useEffect(() => setNote(highlight.note), [highlight.note]);
  useEffect(() => {
    if (autoEdit) setEditing(true);
  }, [autoEdit]);
  useEffect(() => {
    if (active) itemRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);

  const saveNote = () => {
    setEditing(false);
    if (note.trim() !== highlight.note) update.mutate({ id: highlight.id, patch: { note } });
  };

  return (
    <li
      ref={itemRef}
      className={cn(
        "group space-y-2 rounded-lg border bg-card p-3 transition-shadow",
        active && "ring-2 ring-primary/40",
      )}
    >
      {highlight.quote && (
        <button type="button" onClick={onJump} className="block w-full text-left">
          <blockquote
            className={cn(
              "border-l-[3px] pl-3 font-serif text-[15px] leading-relaxed",
              HIGHLIGHT_SWATCH[highlight.color].border,
            )}
          >
            {highlight.quote}
          </blockquote>
        </button>
      )}

      {editing ? (
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={saveNote}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveNote();
            if (e.key === "Escape") {
              setNote(highlight.note);
              setEditing(false);
            }
          }}
          rows={3}
          placeholder="Your thoughts, a summary, a question…"
          autoFocus
        />
      ) : highlight.note ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="block w-full text-left text-sm whitespace-pre-wrap"
        >
          {highlight.note}
        </button>
      ) : null}

      <div className="flex items-center gap-0.5 text-muted-foreground">
        {location && (
          <button type="button" onClick={onJump} className="mr-auto text-xs hover:text-foreground">
            {location}
          </button>
        )}
        <div className={cn("ml-auto flex items-center gap-0.5")}>
          {!highlight.note && !editing && (
            <Button variant="ghost" size="xs" onClick={() => setEditing(true)}>
              Add note
            </Button>
          )}
          {highlight.quote && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-xs" aria-label="Change colour">
                  <Palette />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="flex gap-1 p-1.5">
                {HIGHLIGHT_COLORS.map((color) => (
                  <DropdownMenuItem
                    key={color}
                    aria-label={HIGHLIGHT_SWATCH[color].label}
                    className="p-1"
                    onSelect={() => update.mutate({ id: highlight.id, patch: { color } })}
                  >
                    <span className={cn("size-4 rounded-full", HIGHLIGHT_SWATCH[color].dot)} />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button variant="ghost" size="icon-xs" aria-label="Make a flashcard" onClick={onMakeCard}>
            <Layers />
          </Button>
          <SendToPage highlight={highlight} notebookId={notebookId} />
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Delete"
            onClick={() => remove.mutate(highlight)}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
    </li>
  );
}

function NoteComposer({ source, target }: { source: Source; target: NoteTarget }) {
  const create = useCreateHighlight();
  const [note, setNote] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!note.trim()) return;
    create.mutate(
      { sourceId: source.id, anchor: target.anchor(), quote: "", note, color: "yellow" },
      { onSuccess: () => setNote("") },
    );
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(e);
        }}
        rows={2}
        placeholder={target.label ? `Note ${target.label}…` : "Write a note about this source…"}
      />
      <div className="flex justify-end">
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          disabled={!note.trim() || create.isPending}
        >
          Add note
        </Button>
      </div>
    </form>
  );
}

interface HighlightsPanelProps {
  source: Source;
  highlights: Highlight[];
  activeId?: string | null;
  autoEditId?: string | null;
  noteTarget: NoteTarget;
  onJump: (highlight: Highlight) => void;
  onClose?: () => void;
  className?: string;
}

/** What people can do with this kind of source, for the empty panel. */
function emptyHint(kind: Source["kind"]): string {
  switch (kind) {
    case "video":
    case "audio":
    case "youtube":
      return "Write a note above to save it at the current moment of the recording.";
    case "image":
    case "link":
      return "Write a note above to keep your thoughts on this source.";
    default:
      return "Select a passage to highlight it, add a thought, or turn it into a flashcard.";
  }
}

export function HighlightsPanel({
  source,
  highlights,
  activeId,
  autoEditId,
  noteTarget,
  onJump,
  onClose,
  className,
}: HighlightsPanelProps) {
  const [cardDraft, setCardDraft] = useState<FlashcardDraft | null>(null);

  return (
    // App colours, not the reading page's (see PdfNavigator).
    <aside className={cn("flex min-h-0 flex-col bg-background text-foreground", className)}>
      <div
        data-tauri-drag-region
        className="flex h-12 shrink-0 items-center justify-between border-b px-4 md:h-13"
      >
        <h2 className="text-sm font-medium">
          Highlights & notes{" "}
          <span className="text-muted-foreground tabular-nums">{highlights.length || ""}</span>
        </h2>
        {onClose && (
          <Button variant="ghost" size="icon-sm" aria-label="Close panel" onClick={onClose}>
            <X />
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <NoteComposer source={source} target={noteTarget} />
        {highlights.length === 0 ? (
          <EmptyState icon={Highlighter} title="Nothing marked yet" className="py-8">
            {emptyHint(source.kind)}
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {[...highlights].reverse().map((highlight) => (
              <HighlightItem
                key={highlight.id}
                highlight={highlight}
                notebookId={source.notebookId}
                active={highlight.id === activeId}
                autoEdit={highlight.id === autoEditId}
                onJump={() => onJump(highlight)}
                onMakeCard={() =>
                  setCardDraft({
                    notebookId: source.notebookId,
                    back: highlight.quote || highlight.note,
                    sourceId: source.id,
                    highlightId: highlight.id,
                  })
                }
              />
            ))}
          </ul>
        )}
      </div>
      <FlashcardDialog
        open={cardDraft !== null}
        onOpenChange={(open) => !open && setCardDraft(null)}
        draft={cardDraft ?? undefined}
      />
    </aside>
  );
}
