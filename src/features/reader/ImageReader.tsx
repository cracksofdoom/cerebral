import { ImageOff, Maximize, Minus, Plus } from "lucide-react";
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fileUrl } from "@/lib/platform";
import { clearDocumentSelection, type ReaderProps } from "./types";

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const STEP = 1.25;

const clamp = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

function ZoomButton({
  label,
  shortcut,
  onClick,
  disabled,
  children,
}: {
  label: string;
  shortcut: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          onClick={onClick}
          disabled={disabled}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">
        {label} <kbd className="ml-1 font-sans opacity-70">{shortcut}</kbd>
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Shows an image source, fitted to the window by default. Zoom with the toolbar, the keyboard
 * (+, -, 0) or a pinch; drag or scroll to pan. Notes in the side panel attach to the image as a
 * whole.
 */
export function ImageReader({ source, onProgress, onActivity, onMetadata, ref }: ReaderProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [failed, setFailed] = useState(false);
  // null means "fit to the window".
  const [zoom, setZoom] = useState<number | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      jumpTo: () => {},
      clearSelection: clearDocumentSelection,
      noteAnchor: () => ({ type: "note" }),
    }),
    [],
  );

  // The fit scale follows the window size.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !natural) return;
    const measure = () => {
      const padding = 48;
      const scale = Math.min(
        (viewport.clientWidth - padding) / natural.width,
        (viewport.clientHeight - padding) / natural.height,
        1,
      );
      setFitScale(Math.max(MIN_ZOOM, scale));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [natural]);

  const scale = zoom ?? fitScale;

  const zoomTo = useCallback(
    (next: number | null) => {
      setZoom(next === null ? null : clamp(next));
      onActivity();
    },
    [onActivity],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      if (event.key === "+" || event.key === "=") zoomTo(scale * STEP);
      else if (event.key === "-") zoomTo(scale / STEP);
      else if (event.key === "0") zoomTo(null);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scale, zoomTo]);

  // Pinch on a trackpad arrives as ctrl+wheel.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      zoomTo(scale * Math.exp(-event.deltaY / 200));
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [scale, zoomTo]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (!viewport || event.button !== 0) return;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    viewport.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (!viewport || !drag.current) return;
    viewport.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
    viewport.scrollTop = drag.current.top - (event.clientY - drag.current.y);
  };
  const endDrag = () => {
    drag.current = null;
  };

  if (!source.filePath || failed) {
    return (
      <EmptyState icon={ImageOff} title="This image couldn’t be shown" className="h-full">
        The file may be damaged, or in a format this device can’t display.
      </EmptyState>
    );
  }

  const width = natural ? Math.round(natural.width * scale) : undefined;
  const zoomable = Boolean(natural && natural.width * scale > 0);

  return (
    <div className="relative h-full bg-reader">
      <div
        ref={viewportRef}
        role="img"
        aria-label={source.title}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="scrollbar-thin grid h-full cursor-grab touch-pan-x touch-pan-y place-items-center overflow-auto p-6 active:cursor-grabbing"
      >
        <img
          src={fileUrl(source.filePath)}
          alt=""
          draggable={false}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            // SVGs without intrinsic size report 0; give them a reasonable canvas.
            const size = {
              width: naturalWidth || 1200,
              height: naturalHeight || 900,
            };
            setNatural(size);
            onProgress(1, {});
            onMetadata({ totalUnits: null });
          }}
          onError={() => setFailed(true)}
          style={{ width, maxWidth: "none" }}
          className="h-auto rounded-sm shadow-sm select-none"
        />
      </div>

      {zoomable && (
        <div className="absolute bottom-[calc(1rem+var(--safe-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full border bg-background/90 p-1 text-foreground shadow-sm backdrop-blur">
          <ZoomButton
            label="Zoom out"
            shortcut="-"
            onClick={() => zoomTo(scale / STEP)}
            disabled={scale <= MIN_ZOOM}
          >
            <Minus />
          </ZoomButton>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => zoomTo(1)}
                aria-label={`${Math.round(scale * 100)} percent. Show actual size`}
                className="min-w-14 rounded-full px-2 py-1 text-xs font-medium tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {Math.round(scale * 100)}%
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">Actual size</TooltipContent>
          </Tooltip>
          <ZoomButton
            label="Zoom in"
            shortcut="+"
            onClick={() => zoomTo(scale * STEP)}
            disabled={scale >= MAX_ZOOM}
          >
            <Plus />
          </ZoomButton>
          <ZoomButton
            label="Fit to window"
            shortcut="0"
            onClick={() => zoomTo(null)}
            disabled={zoom === null}
          >
            <Maximize />
          </ZoomButton>
        </div>
      )}
    </div>
  );
}
