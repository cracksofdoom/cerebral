import { useQueryClient } from "@tanstack/react-query";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ChevronLeft,
  Expand,
  FileQuestion,
  NotebookPen,
  Shrink,
  TableOfContents,
  Timer,
} from "lucide-react";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { FlashcardDialog, type FlashcardDraft } from "@/features/flashcards/FlashcardDialog";
import { galleryPath } from "@/features/gallery/images";
import { GoalBadge } from "@/features/goals/GoalBadge";
import { useGoalStatuses } from "@/features/goals/queries";
import { HighlightsPanel, type NoteTarget } from "@/features/highlights/HighlightsPanel";
import { useCreateHighlight, useHighlights } from "@/features/highlights/queries";
import { isReadable, KIND_META } from "@/features/sources/kinds";
import { useApplyMetadata, useOpenSource } from "@/features/sources/queries";
import { useDebouncedCallback } from "@/hooks/use-debounced-callback";
import { useIsMobile } from "@/hooks/use-media-query";
import { useReaderTheme } from "@/hooks/use-theme";
import {
  commands,
  type DocumentMetadata,
  type Highlight,
  type HighlightColor,
  queryKeys,
  type Source,
} from "@/lib/api";
import { useCommand } from "@/lib/app-commands";
import { formatPercent } from "@/lib/format";
import { isMobilePlatform, isTauri } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { FONT_SIZE, PDF_ZOOM, usePreferences } from "@/stores/preferences";
import { useUi } from "@/stores/ui";
import { EpubReader } from "./EpubReader";
import { ImageReader } from "./ImageReader";
import { MediaReader } from "./MediaReader";
import { PdfReader } from "./PdfReader";
import { ReaderSettings } from "./ReaderSettings";
import { SelectionToolbar } from "./SelectionToolbar";
import { TextReader } from "./TextReader";
import type { ReaderHandle, ReaderProps, ReaderSelection } from "./types";
import { useReadingSession } from "./use-reading-session";

function readerFor(source: Source): (props: ReaderProps) => React.ReactNode {
  switch (source.kind) {
    case "pdf":
      return PdfReader;
    case "epub":
      return EpubReader;
    case "text":
    case "markdown":
    case "docx":
      return TextReader;
    case "image":
      return ImageReader;
    default:
      return MediaReader;
  }
}

function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return Boolean(element?.closest("input, textarea, select, [contenteditable='true']"));
}

/** Minutes of active reading in this sitting, refreshed every few seconds. */
function SessionClock({
  activeSeconds,
  className,
}: {
  activeSeconds: () => number;
  className?: string;
}) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const timer = window.setInterval(refresh, 10_000);
    return () => window.clearInterval(timer);
  }, []);
  const minutes = Math.floor(activeSeconds() / 60);
  return (
    <span
      title="Active reading time this session"
      className={cn("flex items-center gap-1 text-xs text-reader-muted tabular-nums", className)}
    >
      <Timer className="size-3.5" />
      {minutes} min
    </span>
  );
}

/** Kinds whose text size the reader settings control. */
function textSizeOf(kind: Source["kind"]): "font" | "zoom" | null {
  if (kind === "pdf") return "zoom";
  if (kind === "epub" || kind === "text" || kind === "markdown" || kind === "docx") return "font";
  return null;
}

/** Make Text Bigger (+1), Smaller (-1) or Actual Size (0), as in the View menu. */
function resizeText(kind: "font" | "zoom", direction: -1 | 0 | 1) {
  const { fontSize, pdfZoom, set } = usePreferences.getState();
  const range = kind === "font" ? FONT_SIZE : PDF_ZOOM;
  const current = kind === "font" ? fontSize : pdfZoom;
  const next =
    direction === 0
      ? range.initial
      : Math.round(
          Math.min(range.max, Math.max(range.min, current + direction * range.step)) * 100,
        ) / 100;
  set(kind === "font" ? { fontSize: next } : { pdfZoom: next });
}

function setFullscreen(on: boolean) {
  if (isTauri && !isMobilePlatform)
    getCurrentWindow()
      .setFullscreen(on)
      .catch(() => {});
}

function ReaderScreen({ source }: { source: Source }) {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const readerTheme = useReaderTheme();
  const panelPreference = usePreferences((s) => s.readerPanelOpen);
  const setPreferences = usePreferences((s) => s.set);
  const focusMode = useUi((s) => s.focusMode);
  const setFocusMode = useUi((s) => s.setFocusMode);

  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const panelOpen = isMobile ? mobilePanelOpen : panelPreference;
  const setPanelOpen = useCallback(
    (open: boolean) =>
      isMobile ? setMobilePanelOpen(open) : setPreferences({ readerPanelOpen: open }),
    [isMobile, setPreferences],
  );

  // A PDF's contents and page thumbnails: beside the page on desktop, a sheet on phones.
  const hasNavigation = source.kind === "pdf";
  const navPreference = usePreferences((s) => s.readerNavOpen);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const navOpen = hasNavigation && (isMobile ? mobileNavOpen : navPreference);
  const setNavOpen = useCallback(
    (open: boolean) =>
      isMobile ? setMobileNavOpen(open) : setPreferences({ readerNavOpen: open }),
    [isMobile, setPreferences],
  );

  const { data: highlights = [] } = useHighlights(source.id);
  const { data: goals } = useGoalStatuses(source.notebookId);
  const goal = goals?.find((g) => g.sourceId === source.id);
  const createHighlight = useCreateHighlight();
  const applyMetadata = useApplyMetadata();

  const readerRef = useRef<ReaderHandle>(null);
  const [selection, setSelection] = useState<ReaderSelection | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [autoEditId, setAutoEditId] = useState<string | null>(null);
  const [cardDraft, setCardDraft] = useState<FlashcardDraft | null>(null);

  // Progress: persisted (debounced) on every move, shown in whole percents.
  const progressRef = useRef(source.progress ?? 0);
  const [shownProgress, setShownProgress] = useState(progressRef.current);
  const saveProgress = useDebouncedCallback(
    (progress: number, location: Record<string, unknown>) => {
      commands
        .updateSourceProgress(source.id, { progress, location: JSON.stringify(location) })
        .catch(() => {});
    },
    1200,
  );
  const onProgress = useCallback(
    (progress: number, location: Record<string, unknown>) => {
      progressRef.current = progress;
      setShownProgress((prev) =>
        Math.floor(prev * 100) === Math.floor(progress * 100) ? prev : progress,
      );
      saveProgress(progress, location);
    },
    [saveProgress],
  );

  const { markActive, activeSeconds } = useReadingSession(source.id, () => progressRef.current);

  // Leaving the reader: refresh lists that show progress.
  useEffect(
    () => () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sources(source.notebookId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.overview });
    },
    [queryClient, source.notebookId],
  );

  const metadataSent = useRef(false);
  const onMetadata = useCallback(
    (metadata: DocumentMetadata) => {
      if (metadataSent.current) return;
      metadataSent.current = true;
      const needsPages = metadata.totalUnits != null && metadata.totalUnits !== source.totalUnits;
      const hasNews = needsPages || metadata.title || (metadata.author && !source.author);
      if (hasNews) applyMetadata.mutate({ id: source.id, metadata });
    },
    [applyMetadata, source.id, source.totalUnits, source.author],
  );

  const toggleFocus = useCallback(
    (on: boolean) => {
      setFocusMode(on);
      setFullscreen(on);
    },
    [setFocusMode],
  );
  useEffect(
    () => () => {
      setFocusMode(false);
      setFullscreen(false);
    },
    [setFocusMode],
  );

  useCommand("toggle-focus", () => toggleFocus(!useUi.getState().focusMode));
  useCommand("toggle-notes", () => setPanelOpen(!panelOpen), !focusMode);
  useCommand("toggle-contents", () => setNavOpen(!navOpen), hasNavigation && !focusMode);
  const textSize = textSizeOf(source.kind);
  useCommand("text-bigger", () => textSize && resizeText(textSize, 1), textSize !== null);
  useCommand("text-smaller", () => textSize && resizeText(textSize, -1), textSize !== null);
  useCommand("text-reset", () => textSize && resizeText(textSize, 0), textSize !== null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "f") toggleFocus(!useUi.getState().focusMode);
      else if (event.key === "n") setPanelOpen(!panelOpen);
      else if (event.key === "c" && hasNavigation && !useUi.getState().focusMode)
        setNavOpen(!navOpen);
      else if (event.key === "Escape" && useUi.getState().focusMode) toggleFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFocus, setPanelOpen, panelOpen, hasNavigation, setNavOpen, navOpen]);

  const jumpTo = useCallback(
    (highlight: Highlight) => {
      readerRef.current?.jumpTo(highlight);
      setActiveId(highlight.id);
      if (isMobile) setPanelOpen(false);
    },
    [isMobile, setPanelOpen],
  );

  // Deep link from elsewhere: /…/sources/:id?highlight=<id>
  const linkedId = searchParams.get("highlight");
  useEffect(() => {
    if (!linkedId || !highlights.length) return;
    const target = highlights.find((h) => h.id === linkedId);
    setSearchParams({}, { replace: true });
    if (!target) return;
    setActiveId(target.id);
    if (!isMobile) setPanelOpen(true);
    // Give the reader a moment to lay out before scrolling.
    window.setTimeout(() => readerRef.current?.jumpTo(target), 500);
  }, [linkedId, highlights, isMobile, setPanelOpen, setSearchParams]);

  const highlightSelection = (color: HighlightColor, then?: (highlight: Highlight) => void) => {
    if (!selection) return;
    createHighlight.mutate(
      { sourceId: source.id, anchor: selection.anchor, quote: selection.quote, color, note: null },
      { onSuccess: (highlight) => then?.(highlight) },
    );
    readerRef.current?.clearSelection();
    setSelection(null);
  };

  const noteTarget: NoteTarget = {
    anchor: () => readerRef.current?.noteAnchor() ?? { type: "note" },
    label: source.kind === "video" || source.kind === "audio" ? "at the current time" : undefined,
  };

  const Reader = readerFor(source);
  const { icon: KindIcon } = KIND_META[source.kind];

  const panel = (
    <HighlightsPanel
      source={source}
      highlights={highlights}
      activeId={activeId}
      autoEditId={autoEditId}
      noteTarget={noteTarget}
      onJump={jumpTo}
      onClose={isMobile ? undefined : () => setPanelOpen(false)}
      className={isMobile ? "h-full" : "w-[22rem] shrink-0 border-l"}
    />
  );

  return (
    <div data-reader-theme={readerTheme} className="flex h-full bg-reader text-reader-foreground">
      <div className="relative flex min-w-0 flex-1 flex-col">
        {!focusMode && (
          <header
            className="shrink-0 border-b border-border/60"
            style={{ paddingTop: "var(--safe-top)" }}
          >
            {/* The window's title bar: drag it to move the window. */}
            <div
              data-tauri-drag-region
              className="flex h-12 items-center gap-1 pr-2 pl-[calc(var(--chrome-inset,0px)+0.5rem)] md:h-13 md:gap-2 md:pr-3 md:pl-[calc(var(--chrome-inset,0px)+0.75rem)]"
            >
              {isMobile && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={source.kind === "image" ? "Back to images" : "Back to notebook"}
                  onClick={() =>
                    navigate(
                      source.kind === "image"
                        ? galleryPath(source.notebookId)
                        : `/notebooks/${source.notebookId}`,
                    )
                  }
                >
                  <ChevronLeft />
                </Button>
              )}
              {hasNavigation ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={navOpen ? "secondary" : "ghost"}
                      size="icon-sm"
                      aria-label="Contents and pages"
                      aria-pressed={navOpen}
                      onClick={() => setNavOpen(!navOpen)}
                    >
                      <TableOfContents />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Contents and pages (C)</TooltipContent>
                </Tooltip>
              ) : (
                <KindIcon
                  className="hidden size-4 shrink-0 text-reader-muted md:block"
                  aria-hidden
                />
              )}
              <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-2">
                <h1 data-tauri-drag-region className="truncate text-sm font-medium">
                  {source.title}
                </h1>
                {goal ? (
                  <GoalBadge
                    status={goal}
                    totalPages={source.totalUnits}
                    className="hidden shrink-0 sm:inline-flex"
                  />
                ) : (
                  isReadable(source.kind) && (
                    <span className="shrink-0 text-xs text-reader-muted tabular-nums">
                      {formatPercent(shownProgress)}
                    </span>
                  )
                )}
              </div>
              <SessionClock activeSeconds={activeSeconds} className="hidden px-1 sm:flex" />
              <ReaderSettings kind={source.kind} />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Focus mode"
                    onClick={() => toggleFocus(true)}
                  >
                    <Expand />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Focus mode (F)</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant={panelOpen ? "secondary" : "ghost"}
                    size="icon-sm"
                    aria-label="Highlights and notes"
                    aria-pressed={panelOpen}
                    onClick={() => setPanelOpen(!panelOpen)}
                    className="relative"
                  >
                    <NotebookPen />
                    {highlights.length > 0 && !panelOpen && (
                      <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Highlights & notes (N)</TooltipContent>
              </Tooltip>
            </div>
          </header>
        )}

        <div className="relative min-h-0 flex-1">
          <Reader
            ref={readerRef}
            source={source}
            highlights={highlights}
            onProgress={onProgress}
            onSelection={setSelection}
            onHighlightClick={(id) => {
              setActiveId(id);
              setPanelOpen(true);
            }}
            onActivity={markActive}
            onMetadata={onMetadata}
            navigationOpen={navOpen && !focusMode}
            onNavigationOpenChange={setNavOpen}
          />
        </div>

        {focusMode && (
          <div
            className="absolute top-3 right-3 flex items-center gap-2 rounded-full border bg-background/80 py-1 pr-1 pl-3 text-foreground opacity-40 shadow-sm backdrop-blur transition-opacity hover:opacity-100 focus-within:opacity-100 max-md:opacity-80"
            style={{ marginTop: "var(--safe-top)" }}
          >
            <SessionClock activeSeconds={activeSeconds} className="text-foreground/70" />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Leave focus mode"
              onClick={() => toggleFocus(false)}
            >
              <Shrink />
            </Button>
          </div>
        )}

        {isReadable(source.kind) && source.kind !== "youtube" && (
          <div className="h-0.5 shrink-0 bg-border/50" aria-hidden>
            <div
              className="h-full bg-primary/60 transition-[width]"
              style={{ width: `${shownProgress * 100}%` }}
            />
          </div>
        )}
      </div>

      {!isMobile && panelOpen && !focusMode && panel}
      {isMobile && (
        <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
          <SheetContent side="bottom" className="h-[80dvh] gap-0 rounded-t-2xl p-0">
            <SheetTitle className="sr-only">Highlights and notes</SheetTitle>
            {panel}
          </SheetContent>
        </Sheet>
      )}

      {selection && (
        <SelectionToolbar
          selection={selection}
          below={isMobile}
          onHighlight={(color) => highlightSelection(color)}
          onNote={() =>
            highlightSelection("yellow", (highlight) => {
              setActiveId(highlight.id);
              setAutoEditId(highlight.id);
              setPanelOpen(true);
            })
          }
          onCard={() =>
            highlightSelection("yellow", (highlight) =>
              setCardDraft({
                notebookId: source.notebookId,
                back: highlight.quote,
                sourceId: source.id,
                highlightId: highlight.id,
              }),
            )
          }
        />
      )}

      <FlashcardDialog
        open={cardDraft !== null}
        onOpenChange={(open) => !open && setCardDraft(null)}
        draft={cardDraft ?? undefined}
      />
    </div>
  );
}

export function ReaderPage() {
  const { sourceId = "", notebookId = "" } = useParams();
  const { data: source, isPending, isError } = useOpenSource(sourceId);

  if (isPending) return <FullScreenSpinner />;
  if (isError || !source) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="Source not found"
        className="h-full"
        action={
          <Button asChild variant="outline">
            <Link to={`/notebooks/${notebookId}`}>Back to notebook</Link>
          </Button>
        }
      >
        It may have been deleted.
      </EmptyState>
    );
  }
  return <ReaderScreen key={source.id} source={source} />;
}
