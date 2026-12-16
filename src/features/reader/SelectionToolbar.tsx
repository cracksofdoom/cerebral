import { Layers, MessageSquarePlus } from "lucide-react";
import type { PointerEvent } from "react";
import { HIGHLIGHT_SWATCH } from "@/features/highlights/colors";
import type { HighlightColor } from "@/lib/api";
import { HIGHLIGHT_COLORS } from "@/lib/highlight-painter";
import { cn } from "@/lib/utils";
import type { ReaderSelection } from "./types";

const WIDTH = 264;
const HEIGHT = 44;

interface SelectionToolbarProps {
  selection: ReaderSelection;
  /** Place below the selection (phones show their own menu above it). */
  below?: boolean;
  onHighlight: (color: HighlightColor) => void;
  onNote: () => void;
  onCard: () => void;
}

/** Keeps the text selection alive while a toolbar button is pressed. */
const keepSelection = (event: PointerEvent) => event.preventDefault();

export function SelectionToolbar({
  selection,
  below,
  onHighlight,
  onNote,
  onCard,
}: SelectionToolbarProps) {
  const { rect } = selection;
  const margin = 8;
  const fitsAbove = rect.top - HEIGHT - margin > 56;
  const top = below || !fitsAbove ? rect.bottom + margin : rect.top - HEIGHT - margin;
  const left = Math.min(
    Math.max(margin, rect.left + rect.width / 2 - WIDTH / 2),
    window.innerWidth - WIDTH - margin,
  );

  return (
    <div
      role="toolbar"
      aria-label="Selection"
      onPointerDown={keepSelection}
      style={{ top: Math.min(top, window.innerHeight - HEIGHT - margin), left, width: WIDTH }}
      className="fade-in-0 zoom-in-95 fixed z-50 flex animate-in items-center gap-1 rounded-full border bg-popover p-1.5 text-popover-foreground shadow-lg"
    >
      {HIGHLIGHT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Highlight ${HIGHLIGHT_SWATCH[color].label.toLowerCase()}`}
          onClick={() => onHighlight(color)}
          className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
        >
          <span
            className={cn("size-4 rounded-full ring-1 ring-black/10", HIGHLIGHT_SWATCH[color].dot)}
          />
        </button>
      ))}
      <span className="mx-0.5 h-5 w-px bg-border" />
      <button
        type="button"
        aria-label="Highlight with a note"
        title="Add a note"
        onClick={onNote}
        className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
      >
        <MessageSquarePlus className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Make a flashcard"
        title="Make a flashcard"
        onClick={onCard}
        className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
      >
        <Layers className="size-4" />
      </button>
    </div>
  );
}
