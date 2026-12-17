import type { Ref } from "react";
import type { Anchor, DocumentMetadata, Highlight, Source } from "@/lib/api";

/** A passage the user has selected, ready to become a highlight. */
export interface ReaderSelection {
  quote: string;
  anchor: Anchor;
  /** Viewport rectangle of the selection, to position the toolbar. */
  rect: DOMRect;
}

/** Imperative controls each reader exposes to the reader screen. */
export interface ReaderHandle {
  jumpTo: (highlight: Highlight) => void;
  clearSelection: () => void;
  /** Anchor for a free-standing note (e.g. the current video time). */
  noteAnchor: () => Anchor;
}

/** The contract every reader (PDF, EPUB, text, media) implements. */
export interface ReaderProps {
  source: Source;
  highlights: Highlight[];
  /** Reading position changed. `location` is stored as JSON and handed back on reopen. */
  onProgress: (progress: number, location: Record<string, unknown>) => void;
  onSelection: (selection: ReaderSelection | null) => void;
  onHighlightClick: (id: string) => void;
  /** The user is engaged (counts towards reading time). */
  onActivity: () => void;
  /** Facts found in the document itself (title, author, page count). */
  onMetadata: (metadata: DocumentMetadata) => void;
  /**
   * Whether the document's own navigation (table of contents, page thumbnails) is shown, for
   * readers that have one. The reader screen owns the toggle; the reader draws the panel.
   */
  navigationOpen?: boolean;
  onNavigationOpenChange?: (open: boolean) => void;
  ref?: Ref<ReaderHandle>;
}

export function clearDocumentSelection() {
  window.getSelection()?.removeAllRanges();
}
