import ePub, { type Book, type Contents, type Rendition } from "epubjs";
import { BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { HIGHLIGHT_FILL } from "@/features/highlights/colors";
import { useReaderTheme } from "@/hooks/use-theme";
import { errorMessage, parseLocation } from "@/lib/api";
import { fileUrl } from "@/lib/platform";
import { type ReaderTheme, usePreferences } from "@/stores/preferences";
import type { ReaderProps } from "./types";

/** Book text lives in an iframe, which can't see the app's CSS variables. */
const BOOK_COLORS: Record<ReaderTheme, { text: string; link: string }> = {
  paper: { text: "#171717", link: "#171717" },
  sepia: { text: "#4b3a28", link: "#6b4a1f" },
  night: { text: "#d6d6d6", link: "#d6d6d6" },
};

const SWIPE_PX = 50;

interface RelocatedLocation {
  start: { cfi: string; percentage: number };
  atEnd?: boolean;
}

export function EpubReader({
  source,
  highlights,
  onProgress,
  onSelection,
  onHighlightClick,
  onActivity,
  onMetadata,
  ref,
}: ReaderProps) {
  const viewerRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const painted = useRef<string[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fontSize = usePreferences((s) => s.fontSize);
  const lineHeight = usePreferences((s) => s.lineHeight);
  const readerTheme = useReaderTheme();
  const callbacks = useRef({ onProgress, onSelection, onHighlightClick, onActivity, onMetadata });
  callbacks.current = { onProgress, onSelection, onHighlightClick, onActivity, onMetadata };
  const appearance = useRef({ fontSize, lineHeight, readerTheme });
  appearance.current = { fontSize, lineHeight, readerTheme };

  const filePath = source.filePath;
  const savedCfi = useRef(parseLocation<{ cfi: string }>(source.location).cfi);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!filePath || !viewer) return;
    let cancelled = false;
    let book: Book | undefined;

    (async () => {
      try {
        const response = await fetch(fileUrl(filePath));
        if (!response.ok) throw new Error(`The book file couldn't be read (${response.status}).`);
        const data = await response.arrayBuffer();
        if (cancelled) return;

        book = ePub(data);
        bookRef.current = book;
        const rendition = book.renderTo(viewer, {
          width: "100%",
          height: "100%",
          flow: "paginated",
          spread: "auto",
          minSpreadWidth: 1000,
          allowScriptedContent: false,
        } as Parameters<Book["renderTo"]>[1]);
        renditionRef.current = rendition;
        applyTheme(rendition, appearance.current);

        let locationsReady = false;
        const report = (location: RelocatedLocation) => {
          const cfi = location.start.cfi;
          savedCfi.current = cfi;
          const percentage = locationsReady
            ? (book?.locations.percentageFromCfi(cfi) ?? 0)
            : location.start.percentage;
          callbacks.current.onProgress(location.atEnd ? 1 : percentage, { cfi });
        };

        rendition.on("relocated", (location: RelocatedLocation) => {
          callbacks.current.onSelection(null);
          report(location);
        });
        rendition.on("selected", (cfiRange: string, contents: Contents) => {
          const range = rendition.getRange(cfiRange);
          const quote = range?.toString().replace(/\s+/g, " ").trim();
          if (!range || !quote) return;
          const inner = range.getBoundingClientRect();
          const frame = (
            contents.window.frameElement as HTMLElement | null
          )?.getBoundingClientRect();
          callbacks.current.onSelection({
            quote,
            anchor: { type: "epub", cfi: cfiRange },
            rect: new DOMRect(
              inner.left + (frame?.left ?? 0),
              inner.top + (frame?.top ?? 0),
              inner.width,
              inner.height,
            ),
          });
        });

        // Events inside the book's iframe don't reach the window.
        const onKey = (event: KeyboardEvent) => {
          callbacks.current.onActivity();
          if (event.key === "ArrowRight" || event.key === "PageDown") rendition.next();
          if (event.key === "ArrowLeft" || event.key === "PageUp") rendition.prev();
        };
        let touchX = 0;
        rendition.on("keyup", onKey);
        rendition.on("mousedown", () => callbacks.current.onActivity());
        rendition.on("touchstart", (event: TouchEvent) => {
          touchX = event.changedTouches[0]?.screenX ?? 0;
          callbacks.current.onActivity();
        });
        rendition.on("touchend", (event: TouchEvent) => {
          const dx = (event.changedTouches[0]?.screenX ?? 0) - touchX;
          const selecting = !event.view?.getSelection()?.isCollapsed;
          if (selecting || Math.abs(dx) < SWIPE_PX) return;
          if (dx < 0) rendition.next();
          else rendition.prev();
        });
        rendition.hooks.content.register((contents: Contents) => {
          contents.document.addEventListener("selectionchange", () => {
            if (contents.window.getSelection()?.isCollapsed) callbacks.current.onSelection(null);
          });
        });

        await rendition.display(savedCfi.current || undefined);
        if (cancelled) return;
        setReady(true);

        book.loaded.metadata
          .then((meta) =>
            callbacks.current.onMetadata({
              title: meta.title || null,
              author: meta.creator || null,
              totalUnits: null,
            }),
          )
          .catch(() => {});

        // Book-wide percentages need a pass over the whole text; do it after first paint.
        await book.locations.generate(1200);
        if (cancelled) return;
        locationsReady = true;
        const current = rendition.currentLocation() as unknown as RelocatedLocation | undefined;
        if (current?.start) report(current);
      } catch (err) {
        if (!cancelled) setError(errorMessage(err));
      }
    })();

    return () => {
      cancelled = true;
      setReady(false);
      painted.current = [];
      renditionRef.current = null;
      bookRef.current = null;
      book?.destroy();
    };
  }, [filePath]);

  // Typography and colours follow the reader settings.
  useEffect(() => {
    const rendition = renditionRef.current;
    if (rendition && ready) applyTheme(rendition, { fontSize, lineHeight, readerTheme });
  }, [fontSize, lineHeight, readerTheme, ready]);

  // Highlights are SVG overlays keyed by CFI range.
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition || !ready) return;
    for (const cfi of painted.current) rendition.annotations.remove(cfi, "highlight");
    painted.current = [];
    for (const h of highlights) {
      if (h.anchor.type !== "epub") continue;
      const id = h.id;
      rendition.annotations.highlight(
        h.anchor.cfi,
        { id },
        () => callbacks.current.onHighlightClick(id),
        "cerebral-hl",
        { fill: HIGHLIGHT_FILL[h.color], "fill-opacity": "0.38", "mix-blend-mode": "multiply" },
      );
      painted.current.push(h.anchor.cfi);
    }
  }, [highlights, ready]);

  useImperativeHandle(
    ref,
    () => ({
      jumpTo: (highlight) => {
        if (highlight.anchor.type === "epub") renditionRef.current?.display(highlight.anchor.cfi);
      },
      clearSelection: () => {
        const contents = renditionRef.current?.getContents() as unknown as Contents[] | undefined;
        for (const c of contents ?? []) c.window.getSelection()?.removeAllRanges();
      },
      noteAnchor: () =>
        savedCfi.current ? { type: "epub", cfi: savedCfi.current } : { type: "note" },
    }),
    [],
  );

  // Arrow keys work when focus is outside the book too.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      if (event.key === "ArrowRight") renditionRef.current?.next();
      if (event.key === "ArrowLeft") renditionRef.current?.prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!filePath)
    return <EmptyState icon={BookOpen} title="This book has no file" className="h-full" />;
  if (error) {
    return (
      <EmptyState icon={BookOpen} title="This book couldn’t be opened" className="h-full">
        {error}
      </EmptyState>
    );
  }

  return (
    <div className="relative h-full">
      {!ready && (
        <div className="absolute inset-0">
          <FullScreenSpinner />
        </div>
      )}
      <div ref={viewerRef} className="mx-auto h-full max-w-[1100px] px-2 py-6 md:px-14 md:py-10" />
      <button
        type="button"
        aria-label="Previous page"
        onClick={() => renditionRef.current?.prev()}
        className="absolute inset-y-0 left-0 hidden w-12 items-center justify-center text-reader-muted/60 hover:text-reader-foreground md:flex"
      >
        <ChevronLeft className="size-6" />
      </button>
      <button
        type="button"
        aria-label="Next page"
        onClick={() => renditionRef.current?.next()}
        className="absolute inset-y-0 right-0 hidden w-12 items-center justify-center text-reader-muted/60 hover:text-reader-foreground md:flex"
      >
        <ChevronRight className="size-6" />
      </button>
    </div>
  );
}

function applyTheme(
  rendition: Rendition,
  {
    fontSize,
    lineHeight,
    readerTheme,
  }: { fontSize: number; lineHeight: number; readerTheme: ReaderTheme },
) {
  const colors = BOOK_COLORS[readerTheme];
  rendition.themes.default({
    body: {
      "font-family": '"Iowan Old Style", "Palatino Linotype", Charter, Georgia, serif !important',
      color: `${colors.text} !important`,
      background: "transparent !important",
      "line-height": `${lineHeight} !important`,
      hyphens: "auto",
    },
    "p, li, blockquote, span, div": {
      color: "inherit !important",
      "line-height": "inherit !important",
    },
    // Links are told apart by the underline, as in the app's own pages, not by a hue.
    a: {
      color: `${colors.link} !important`,
      "text-decoration": "underline !important",
      "text-underline-offset": "2px",
    },
    "::selection": { background: "rgba(128, 128, 128, 0.3)" },
  });
  rendition.themes.fontSize(`${fontSize}px`);
}
