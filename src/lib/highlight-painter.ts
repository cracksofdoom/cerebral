import type { HighlightColor } from "./api";

/**
 * Paints highlights with the CSS Custom Highlight API. Ranges are grouped into scopes
 * (one per PDF page, or one per text document) so a page can repaint without touching
 * the others; each colour is one registry entry styled by `::highlight(hl-<color>)`.
 */

export const HIGHLIGHT_COLORS: HighlightColor[] = ["yellow", "green", "blue", "pink", "purple"];

export interface PaintedHighlight {
  id: string;
  range: Range;
  color: HighlightColor;
}

const scopes = new Map<string, PaintedHighlight[]>();

export function supportsHighlights(): boolean {
  return typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";
}

function flush() {
  if (!supportsHighlights()) return;
  for (const color of HIGHLIGHT_COLORS) {
    const ranges: Range[] = [];
    for (const items of scopes.values()) {
      for (const item of items) if (item.color === color) ranges.push(item.range);
    }
    if (ranges.length) CSS.highlights.set(`hl-${color}`, new Highlight(...ranges));
    else CSS.highlights.delete(`hl-${color}`);
  }
}

export function paintScope(scope: string, items: PaintedHighlight[]) {
  if (items.length) scopes.set(scope, items);
  else scopes.delete(scope);
  flush();
}

export function clearScope(scope: string) {
  if (scopes.delete(scope)) flush();
}

export function clearAllScopes() {
  scopes.clear();
  flush();
}

function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (doc.caretPositionFromPoint) {
    const pos = doc.caretPositionFromPoint(x, y);
    return pos ? { node: pos.offsetNode, offset: pos.offset } : null;
  }
  const range = doc.caretRangeFromPoint?.(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

/** The painted highlight under a screen point, if any (highlights aren't elements). */
export function highlightAt(x: number, y: number): PaintedHighlight | null {
  const caret = caretAt(x, y);
  if (!caret) return null;
  for (const items of scopes.values()) {
    for (const item of items) {
      try {
        if (item.range.isPointInRange(caret.node, caret.offset)) return item;
      } catch {
        // Range from a detached page; ignore.
      }
    }
  }
  return null;
}
