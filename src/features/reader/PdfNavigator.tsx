import { ChevronRight } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Page } from "react-pdf";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HIGHLIGHT_SWATCH } from "@/features/highlights/colors";
import type { HighlightColor } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  currentEntry,
  flattenOutline,
  type OutlineEntry,
  type PdfTarget,
  pageLabel,
} from "./pdf-navigation";

export type NavigatorTab = "contents" | "pages";

const THUMB_WIDTH = 120;

/**
 * Scrolls `child` into view inside `root` only, never the page around it. `root` is
 * positioned, so offsets are measured from it.
 */
function keepInView(root: HTMLElement | null, child: HTMLElement | null | undefined) {
  if (!root || !child) return;
  const top = child.offsetTop;
  const bottom = top + child.offsetHeight;
  if (top < root.scrollTop) root.scrollTop = top - 8;
  else if (bottom > root.scrollTop + root.clientHeight) {
    root.scrollTop = bottom - root.clientHeight + 8;
  }
}

interface OutlineProps {
  outline: OutlineEntry[];
  page: number;
  labels: string[] | null;
  onFollow: (entry: OutlineEntry) => void;
}

/**
 * The PDF's table of contents. The section being read is marked; when it sits inside a
 * collapsed entry, that entry carries the mark instead.
 */
function OutlineView({ outline, page, labels, onFollow }: OutlineProps) {
  const flat = useMemo(() => flattenOutline(outline), [outline]);
  const current = currentEntry(flat, page);
  const [expanded, setExpanded] = useState(() => {
    // Open what the author opened, and the way down to where the reader is.
    const open = new Set(flat.filter((item) => item.entry.open).map((item) => item.entry.key));
    for (const key of current?.ancestors ?? []) open.add(key);
    return open;
  });
  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // The visible entry that stands for the current section.
  const marked = current
    ? ([...current.ancestors, current.entry.key].find((key) => !expanded.has(key)) ??
      current.entry.key)
    : null;

  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!marked) return;
    keepInView(
      rootRef.current,
      rootRef.current?.querySelector<HTMLElement>(`[data-key="${marked}"]`),
    );
  }, [marked]);

  const renderEntries = (entries: OutlineEntry[], depth: number): ReactNode => (
    <ul className={cn(depth === 0 && "space-y-px")}>
      {entries.map((entry) => {
        const hasChildren = entry.items.length > 0;
        const isOpen = expanded.has(entry.key);
        const isMarked = entry.key === marked;
        return (
          <li key={entry.key}>
            <div
              data-key={entry.key}
              className={cn(
                "flex items-start rounded-md transition-colors hover:bg-muted",
                isMarked && "bg-muted",
              )}
              style={{ paddingLeft: depth * 14 }}
            >
              {hasChildren ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Collapse" : "Expand"} ${entry.title}`}
                  onClick={() => toggle(entry.key)}
                  className="mt-1 flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                >
                  <ChevronRight
                    className={cn("size-3.5 transition-transform", isOpen && "rotate-90")}
                  />
                </button>
              ) : (
                <span className="size-5 shrink-0" aria-hidden />
              )}
              <button
                type="button"
                disabled={!entry.page}
                aria-current={isMarked ? "location" : undefined}
                onClick={() => onFollow(entry)}
                className={cn(
                  "flex min-w-0 flex-1 items-baseline gap-2 py-1.5 pr-2 pl-0.5 text-left text-[13px] leading-snug disabled:cursor-default disabled:opacity-60",
                  depth === 0 && "font-medium",
                  isMarked && "text-foreground",
                )}
              >
                <span className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {entry.title}
                </span>
                {entry.page && (
                  <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
                    {pageLabel(entry.page, labels)}
                  </span>
                )}
              </button>
            </div>
            {hasChildren && isOpen && renderEntries(entry.items, depth + 1)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div ref={rootRef} className="relative h-full overflow-y-auto px-2 pb-4">
      <nav aria-label="Table of contents">{renderEntries(outline, 0)}</nav>
    </div>
  );
}

interface ThumbnailsProps {
  pdf: PDFDocumentProxy;
  numPages: number;
  page: number;
  labels: string[] | null;
  aspectOf: (page: number) => number;
  marks: Map<number, HighlightColor[]>;
  canvasFilter: string;
  onGo: (target: PdfTarget) => void;
}

/** One thumbnail per page; only those near the visible part of the list are drawn. */
function Thumbnails({
  pdf,
  numPages,
  page,
  labels,
  aspectOf,
  marks,
  canvasFilter,
  onGo,
}: ThumbnailsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<number, HTMLElement>());
  const [visible, setVisible] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !numPages) return;
    const observer = new IntersectionObserver(
      (entries) =>
        setVisible((prev) => {
          const next = new Set(prev);
          for (const entry of entries) {
            const n = Number((entry.target as HTMLElement).dataset.page);
            if (entry.isIntersecting) next.add(n);
            else next.delete(n);
          }
          return next;
        }),
      { root, rootMargin: "600px 0px" },
    );
    for (const item of items.current.values()) observer.observe(item);
    return () => observer.disconnect();
  }, [numPages]);

  useEffect(() => keepInView(rootRef.current, items.current.get(page)), [page]);

  return (
    <div ref={rootRef} className={cn("relative h-full overflow-y-auto pb-4", canvasFilter)}>
      <ol aria-label="Pages" className="flex flex-col items-center gap-1">
        {Array.from({ length: numPages }, (_, i) => {
          const n = i + 1;
          const label = pageLabel(n, labels);
          const current = n === page;
          const colors = marks.get(n);
          return (
            <li
              key={n}
              data-page={n}
              ref={(el) => {
                if (el) items.current.set(n, el);
                else items.current.delete(n);
              }}
            >
              <button
                type="button"
                aria-label={`Page ${label}${colors ? ", has highlights" : ""}`}
                aria-current={current ? "page" : undefined}
                onClick={() => onGo({ page: n })}
                className="group flex flex-col items-center gap-1.5 rounded-lg px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <span
                  className={cn(
                    "relative block overflow-hidden rounded-[3px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.18)] ring-offset-2 ring-offset-background transition-shadow",
                    current ? "ring-2 ring-primary" : "group-hover:ring-2 group-hover:ring-border",
                  )}
                  style={{ width: THUMB_WIDTH, height: Math.round(THUMB_WIDTH * aspectOf(n)) }}
                >
                  {visible.has(n) && (
                    <Page
                      pdf={pdf}
                      pageNumber={n}
                      width={THUMB_WIDTH}
                      renderTextLayer={false}
                      renderAnnotationLayer={false}
                      loading={null}
                    />
                  )}
                  {colors && (
                    <span className="absolute right-1 bottom-1 flex gap-0.5 rounded-full bg-white/90 p-0.5 shadow-xs">
                      {colors.map((color) => (
                        <span
                          key={color}
                          className={cn("size-2 rounded-full", HIGHLIGHT_SWATCH[color].dot)}
                        />
                      ))}
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    "rounded px-1.5 text-xs tabular-nums",
                    current
                      ? "bg-primary font-medium text-primary-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface PdfNavigatorProps extends ThumbnailsProps {
  outline: OutlineEntry[];
  tab: NavigatorTab;
  onTabChange: (tab: NavigatorTab) => void;
  onFollow: (entry: OutlineEntry) => void;
  className?: string;
  /** Classes for the top row (tabs or heading), e.g. room for a sheet's close button. */
  headerClassName?: string;
}

/**
 * The PDF's own navigation, beside the pages: its table of contents, and a thumbnail of
 * every page. A PDF without a table of contents shows only the pages.
 */
export function PdfNavigator({
  outline,
  tab,
  onTabChange,
  onFollow,
  className,
  headerClassName,
  ...thumbnails
}: PdfNavigatorProps) {
  const hasOutline = outline.length > 0;
  const shown = hasOutline ? tab : "pages";

  return (
    // App colours, not the page's: the reader sets its own text colour for paper, sepia and
    // night, which would be unreadable on the app's background.
    <aside
      aria-label="Document navigation"
      className={cn("flex min-h-0 flex-col bg-background text-foreground", className)}
    >
      {hasOutline ? (
        <Tabs
          value={shown}
          onValueChange={(value) => onTabChange(value as NavigatorTab)}
          className="min-h-0 flex-1 gap-0"
        >
          <div className={cn("shrink-0 p-2", headerClassName)}>
            <TabsList className="grid h-8 w-full grid-cols-2">
              <TabsTrigger value="contents" className="text-xs">
                Contents
              </TabsTrigger>
              <TabsTrigger value="pages" className="text-xs">
                Pages
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="contents" className="min-h-0 flex-1">
            <OutlineView
              outline={outline}
              page={thumbnails.page}
              labels={thumbnails.labels}
              onFollow={onFollow}
            />
          </TabsContent>
          <TabsContent value="pages" className="min-h-0 flex-1">
            <Thumbnails {...thumbnails} />
          </TabsContent>
        </Tabs>
      ) : (
        <>
          <h2
            className={cn(
              "shrink-0 px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground",
              headerClassName,
            )}
          >
            Pages
          </h2>
          <div className="min-h-0 flex-1">
            <Thumbnails {...thumbnails} />
          </div>
        </>
      )}
    </aside>
  );
}
