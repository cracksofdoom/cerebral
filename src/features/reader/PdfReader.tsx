import { useReaderTheme } from "@/hooks/use-theme";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { FileText } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  type MouseEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-media-query";
import { type HighlightColor, parseLocation } from "@/lib/api";
import { useCommand } from "@/lib/app-commands";
import { clearAllScopes, clearScope, highlightAt, paintScope } from "@/lib/highlight-painter";
import { fileUrl } from "@/lib/platform";
import { describeSelection, findQuoteRange } from "@/lib/text-anchor";
import { cn } from "@/lib/utils";
import { usePreferences } from "@/stores/preferences";
import { useUi } from "@/stores/ui";
import { PageControl } from "./PageControl";
import { type NavigatorTab, PdfNavigator } from "./PdfNavigator";
import {
  loadOutline,
  loadPageLabels,
  locate,
  type OutlineEntry,
  type PdfTarget,
} from "./pdf-navigation";
import { clearDocumentSelection, type ReaderProps } from "./types";
import { useDomSelection } from "./use-dom-selection";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Asset folders copied from pdfjs-dist by vite.config.ts. Stable identity: react-pdf reloads on change. */
const DOCUMENT_OPTIONS = {
  cMapUrl: "/pdfjs/cmaps/",
  standardFontDataUrl: "/pdfjs/standard_fonts/",
  wasmUrl: "/pdfjs/wasm/",
  iccUrl: "/pdfjs/iccs/",
};

/** Pages within this distance of the viewport are rendered; the rest are placeholders. */
const RENDER_MARGIN = "150% 0px";
const DEFAULT_ASPECT = 11 / 8.5;

const CANVAS_FILTER = {
  paper: "",
  sepia: "[&_canvas]:[filter:sepia(0.35)_brightness(0.97)]",
  night: "[&_canvas]:[filter:invert(0.88)_hue-rotate(180deg)]",
} as const;

export function PdfReader({
  source,
  highlights,
  onProgress,
  onSelection,
  onHighlightClick,
  onMetadata,
  navigationOpen = false,
  onNavigationOpenChange,
  ref,
}: ReaderProps) {
  const zoom = usePreferences((s) => s.pdfZoom);
  const readerTheme = useReaderTheme();
  const isMobile = useIsMobile();
  const focusMode = useUi((s) => s.focusMode);
  const scrollRef = useRef<HTMLDivElement>(null);
  const slots = useRef(new Map<number, HTMLDivElement>());
  const [containerWidth, setContainerWidth] = useState(0);
  const [numPages, setNumPages] = useState(0);
  const [baseAspect, setBaseAspect] = useState(DEFAULT_ASPECT);
  const [aspects, setAspects] = useState<Record<number, number>>({});
  const [visible, setVisible] = useState<Set<number>>(() => new Set());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [outline, setOutline] = useState<OutlineEntry[]>([]);
  const [labels, setLabels] = useState<string[] | null>(null);
  const [tab, setTab] = useState<NavigatorTab>("contents");
  const pageInput = useRef<HTMLInputElement>(null);

  const initialPage = useRef(parseLocation<{ page: number }>(source.location).page ?? 1);
  const currentPage = useRef(initialPage.current);
  // The same page, as state, for the page control and the navigator.
  const [page, setPage] = useState(initialPage.current);
  // The page just jumped to, and where that left the scroll position. Near the end of the
  // document a page can't scroll to the top, so until the reader scrolls on, it's the one
  // they asked for that counts as current.
  const jumped = useRef<{ page: number; scrollTop: number } | null>(null);
  const restored = useRef(false);
  const highlightsRef = useRef(highlights);
  highlightsRef.current = highlights;
  const callbacks = useRef({ onProgress, onMetadata });
  callbacks.current = { onProgress, onMetadata };

  const file = useMemo(
    () => (source.filePath ? fileUrl(source.filePath) : null),
    [source.filePath],
  );
  const gutter = isMobile ? 12 : 48;
  const pageWidth = Math.round(
    Math.max(240, Math.min(containerWidth - gutter, 900) * (isMobile ? Math.max(zoom, 1) : zoom)),
  );

  // Track the available width.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setContainerWidth(el.clientWidth));
    observer.observe(el);
    setContainerWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  // Render only pages near the viewport.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !numPages) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible((prev) => {
          const next = new Set(prev);
          for (const entry of entries) {
            const page = Number((entry.target as HTMLElement).dataset.page);
            if (entry.isIntersecting) next.add(page);
            else {
              next.delete(page);
              clearScope(`pdf-${page}`);
            }
          }
          return next;
        });
      },
      { root, rootMargin: RENDER_MARGIN },
    );
    for (const slot of slots.current.values()) observer.observe(slot);
    return () => observer.disconnect();
  }, [numPages]);

  useEffect(() => () => clearAllScopes(), []);

  const paintPage = useCallback((page: number) => {
    const layer = slots.current.get(page)?.querySelector<HTMLElement>(".textLayer");
    if (!layer) return;
    const items = highlightsRef.current.flatMap((h) => {
      if (h.anchor.type !== "pdf" || h.anchor.page !== page || !h.quote) return [];
      const range = findQuoteRange(layer, h.quote, h.anchor.prefix);
      return range ? [{ id: h.id, color: h.color, range }] : [];
    });
    paintScope(`pdf-${page}`, items);
  }, []);

  // Repaint rendered pages when highlights change. `visible` is read, not watched:
  // pages that render later paint themselves when their text layer is ready.
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  useEffect(() => {
    if (!highlights) return;
    for (const page of visibleRef.current) paintPage(page);
  }, [highlights, paintPage]);

  const reportPosition = useCallback(() => {
    const root = scrollRef.current;
    if (!root || !numPages) return;
    // The page being read is the one under a line near the top of the view, so a page you
    // just jumped to counts as current even when pages are small.
    const anchorLine = root.scrollTop + Math.min(root.clientHeight * 0.25, 120);
    let page = 1;
    let fraction = 0;
    for (let n = 1; n <= numPages; n += 1) {
      const slot = slots.current.get(n);
      if (!slot || slot.offsetTop > anchorLine) break;
      page = n;
      fraction = Math.min(1, (anchorLine - slot.offsetTop) / slot.offsetHeight);
    }
    const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 4;
    if (jumped.current && Math.abs(root.scrollTop - jumped.current.scrollTop) < 2) {
      page = jumped.current.page;
    } else {
      jumped.current = null;
      if (atEnd) page = numPages;
    }
    currentPage.current = page;
    setPage(page);
    const progress = atEnd ? 1 : (page - 1 + fraction) / numPages;
    callbacks.current.onProgress(progress, { page });
  }, [numPages]);

  const frame = useRef(0);
  const onScroll = () => {
    if (!restored.current) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(reportPosition);
  };

  // Restore the saved page once the layout exists; keep the current page in view on zoom.
  // biome-ignore lint/correctness/useExhaustiveDependencies: pageWidth changes the layout, so re-anchor when it does
  useLayoutEffect(() => {
    const root = scrollRef.current;
    const target = restored.current ? currentPage.current : initialPage.current;
    const slot = slots.current.get(Math.min(Math.max(1, target), numPages));
    if (!root || !slot || !containerWidth) return;
    root.scrollTop = slot.offsetTop - 12;
    restored.current = true;
  }, [numPages, containerWidth, pageWidth]);

  /** Shows a page, or a spot part-way down it, at the top of the view. */
  const goTo = useCallback(
    (target: PdfTarget) => {
      const root = scrollRef.current;
      const page = Math.min(Math.max(1, target.page), numPages);
      const slot = slots.current.get(page);
      if (!root || !slot) return;
      const within = target.offset ? target.offset * slot.offsetHeight - 24 : -12;
      // An instant jump: scrolling smoothly past hundreds of pages would render each of them.
      root.scrollTop = slot.offsetTop + within;
      jumped.current = { page, scrollTop: root.scrollTop };
      reportPosition();
      if (isMobile) onNavigationOpenChange?.(false);
    },
    [numPages, isMobile, onNavigationOpenChange, reportPosition],
  );

  const follow = useCallback(
    async (entry: OutlineEntry) => {
      if (!pdf) return;
      const target = await locate(pdf, entry);
      if (target) goTo(target);
    },
    [pdf, goTo],
  );

  useCommand("go-to-page", () => pageInput.current?.focus(), numPages > 0);

  const aspectOf = useCallback((n: number) => aspects[n] ?? baseAspect, [aspects, baseAspect]);

  // Pages with highlights, and in which colours, for the thumbnails.
  const marks = useMemo(() => {
    const byPage = new Map<number, HighlightColor[]>();
    for (const highlight of highlights) {
      if (highlight.anchor.type !== "pdf") continue;
      const colors = byPage.get(highlight.anchor.page) ?? [];
      if (!colors.includes(highlight.color)) colors.push(highlight.color);
      byPage.set(highlight.anchor.page, colors);
    }
    return byPage;
  }, [highlights]);

  useImperativeHandle(
    ref,
    () => ({
      jumpTo: (highlight) => {
        if (highlight.anchor.type !== "pdf") return;
        const slot = slots.current.get(highlight.anchor.page);
        scrollRef.current?.scrollTo({ top: (slot?.offsetTop ?? 0) - 16, behavior: "smooth" });
      },
      clearSelection: clearDocumentSelection,
      noteAnchor: () => ({ type: "note" }),
    }),
    [],
  );

  useDomSelection(
    scrollRef,
    (range) => {
      const node = range.commonAncestorContainer;
      const element = node instanceof Element ? node : node.parentElement;
      const layer = element?.closest<HTMLElement>(".textLayer");
      const page = Number(layer?.closest<HTMLElement>("[data-page]")?.dataset.page);
      if (!layer || !page) return null;
      const described = describeSelection(layer, range);
      if (!described) return null;
      return {
        quote: described.quote,
        anchor: { type: "pdf", page, prefix: described.prefix },
        rect: range.getBoundingClientRect(),
      };
    },
    onSelection,
  );

  const onClick = (event: MouseEvent) => {
    if (!window.getSelection()?.isCollapsed) return;
    const hit = highlightAt(event.clientX, event.clientY);
    if (hit) onHighlightClick(hit.id);
  };

  if (!file) {
    return <EmptyState icon={FileText} title="This PDF has no file" className="h-full" />;
  }

  const navigator =
    pdf && numPages > 0 ? (
      <PdfNavigator
        pdf={pdf}
        numPages={numPages}
        page={page}
        labels={labels}
        aspectOf={aspectOf}
        marks={marks}
        canvasFilter={CANVAS_FILTER[readerTheme]}
        outline={outline}
        tab={tab}
        onTabChange={setTab}
        onGo={goTo}
        onFollow={follow}
        className="h-full"
        headerClassName={isMobile ? "pr-12" : undefined}
      />
    ) : null;

  return (
    <div className="flex h-full">
      {!isMobile && navigationOpen && navigator && (
        <div className="w-60 shrink-0 border-r border-border/60 bg-background">{navigator}</div>
      )}
      <div className="relative min-w-0 flex-1">
        {/* Clicking painted text opens its highlight; keyboard users reach highlights via the panel. */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: pointer shortcut only */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: pointer shortcut only */}
        <div
          ref={scrollRef}
          onScroll={onScroll}
          onClick={onClick}
          className="scrollbar-thin h-full overflow-auto"
        >
          {loadError ? (
            <EmptyState icon={FileText} title="This PDF couldn’t be opened" className="h-full">
              {loadError}
            </EmptyState>
          ) : (
            <Document
              file={file}
              options={DOCUMENT_OPTIONS}
              loading={<FullScreenSpinner />}
              onLoadError={(error) => setLoadError(error.message)}
              onLoadSuccess={async (pdf) => {
                setPdf(pdf);
                setNumPages(pdf.numPages);
                loadPageLabels(pdf).then(setLabels);
                loadOutline(pdf).then((entries) => {
                  setOutline(entries);
                  if (!entries.length) setTab("pages");
                });
                const first = await pdf.getPage(1);
                const viewport = first.getViewport({ scale: 1 });
                setBaseAspect(viewport.height / viewport.width);
                const { info } = (await pdf.getMetadata().catch(() => ({ info: {} }))) as {
                  info: { Title?: string; Author?: string };
                };
                callbacks.current.onMetadata({
                  title: info.Title ?? null,
                  author: info.Author ?? null,
                  totalUnits: pdf.numPages,
                });
              }}
              className={cn(
                "flex min-w-fit flex-col items-center gap-3 py-4 md:gap-4 md:py-6",
                CANVAS_FILTER[readerTheme],
              )}
            >
              {Array.from({ length: numPages }, (_, i) => {
                const page = i + 1;
                const height = Math.round(pageWidth * (aspects[page] ?? baseAspect));
                return (
                  <div
                    key={page}
                    data-page={page}
                    ref={(el) => {
                      if (el) slots.current.set(page, el);
                      else slots.current.delete(page);
                    }}
                    className="pdf-page relative shrink-0 overflow-hidden bg-white shadow-[0_1px_3px_rgb(0_0_0/0.12)]"
                    style={{ width: pageWidth, height }}
                  >
                    {visible.has(page) && (
                      <Page
                        pageNumber={page}
                        width={pageWidth}
                        loading={null}
                        renderAnnotationLayer
                        renderTextLayer
                        onLoadSuccess={(p) => {
                          const aspect = p.originalHeight / p.originalWidth;
                          if (Math.abs(aspect - baseAspect) > 0.01) {
                            setAspects((prev) => ({ ...prev, [page]: aspect }));
                          }
                        }}
                        onRenderTextLayerSuccess={() => paintPage(page)}
                      />
                    )}
                  </div>
                );
              })}
            </Document>
          )}
        </div>
        {numPages > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center md:bottom-4">
            <PageControl
              page={page}
              total={numPages}
              labels={labels}
              onGo={(n) => goTo({ page: n })}
              inputRef={pageInput}
              className={cn(
                "pointer-events-auto",
                focusMode &&
                  "opacity-40 transition-opacity hover:opacity-100 focus-within:opacity-100",
              )}
            />
          </div>
        )}
      </div>
      {isMobile && (
        <Sheet open={navigationOpen} onOpenChange={(open) => onNavigationOpenChange?.(open)}>
          <SheetContent side="left" className="w-[85vw] max-w-sm gap-0 p-0 pt-[var(--safe-top)]">
            <SheetTitle className="sr-only">Contents and pages</SheetTitle>
            {navigator}
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
