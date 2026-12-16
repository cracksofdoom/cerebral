import { type RefObject, useEffect, useRef } from "react";
import type { ReaderSelection } from "./types";

/**
 * Watches the document selection and reports it when it lies inside `containerRef`.
 * `resolve` turns a DOM range into a reader selection (or null if it can't be anchored).
 * Debounced so dragging a selection, or moving Android's selection handles, settles first.
 */
export function useDomSelection(
  containerRef: RefObject<HTMLElement | null>,
  resolve: (range: Range) => ReaderSelection | null,
  onSelection: (selection: ReaderSelection | null) => void,
) {
  const latest = useRef({ resolve, onSelection });
  latest.current = { resolve, onSelection };

  useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      const selection = window.getSelection();
      const container = containerRef.current;
      if (!selection || selection.isCollapsed || !selection.rangeCount || !container) {
        latest.current.onSelection(null);
        return;
      }
      const range = selection.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) {
        latest.current.onSelection(null);
        return;
      }
      latest.current.onSelection(latest.current.resolve(range));
    };
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(check, 200);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [containerRef]);
}
