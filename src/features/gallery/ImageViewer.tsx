import { ChevronLeft, ChevronRight, Copy, ImageOff, NotebookPen, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Source } from "@/lib/api";
import { fileUrl } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { copyWithToast, ImageActions } from "./ImageActions";
import { learnShape, useImageShapes } from "./images";

interface ImageViewerProps {
  images: Source[];
  current: Source;
  /** Shows another image in place of this one. */
  onShow: (id: string) => void;
  onClose: () => void;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * One image at a time, as large as the window allows, on black. Step through the notebook's
 * images with the arrow buttons, the arrow keys, a swipe or the filmstrip; swipe down or press
 * Escape to go back to the gallery.
 */
export function ImageViewer({ images, current, onShow, onClose }: ImageViewerProps) {
  const navigate = useNavigate();
  const shapeOf = useImageShapes();
  const [failed, setFailed] = useState<string | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  const index = images.findIndex((image) => image.id === current.id);
  const previous = index > 0 ? images[index - 1] : undefined;
  const next = images[index + 1];
  const notes = current.highlightCount;

  // The neighbours load while this one is on screen, so stepping is instant.
  useEffect(() => {
    for (const neighbour of [previous, next]) {
      if (neighbour?.filePath) new Image().src = fileUrl(neighbour.filePath);
    }
  }, [previous, next]);

  useEffect(() => {
    strip.current
      ?.querySelector(`[data-id="${CSS.escape(current.id)}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current.id]);

  const onKeyDown = (event: KeyboardEvent) => {
    // Keys typed in the rename field or the actions menu (which lives outside) stay there.
    if (!event.currentTarget.contains(event.target as Node) || isTyping(event.target)) return;
    const target =
      event.key === "ArrowLeft"
        ? previous
        : event.key === "ArrowRight"
          ? next
          : event.key === "Home"
            ? images[0]
            : event.key === "End"
              ? images.at(-1)
              : undefined;
    if (target && target.id !== current.id) {
      event.preventDefault();
      onShow(target.id);
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") swipe.current = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      const target = dx < 0 ? next : previous;
      if (target) onShow(target.id);
    } else if (dy > 90 && dy > Math.abs(dx) * 1.5) {
      onClose();
    }
  };

  const openWithNotes = () => navigate(`/notebooks/${current.notebookId}/sources/${current.id}`);

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onKeyDown={onKeyDown}
          className="dark fixed inset-0 z-50 flex flex-col bg-black text-foreground outline-none"
        >
          <header className="shrink-0 pt-[var(--safe-top)]">
            <div className="flex h-14 items-center gap-1 px-2 md:gap-2 md:px-3">
              <DialogPrimitive.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Back to images">
                  <X />
                </Button>
              </DialogPrimitive.Close>
              <div className="min-w-0 flex-1" aria-live="polite">
                <DialogPrimitive.Title className="truncate text-sm font-medium">
                  {current.title}
                </DialogPrimitive.Title>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {index + 1} of {images.length}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={openWithNotes}>
                <NotebookPen />
                <span className="max-sm:sr-only">Notes</span>
                {notes > 0 && <span className="text-muted-foreground tabular-nums">{notes}</span>}
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Copy image"
                    disabled={!current.filePath}
                    onClick={() => copyWithToast(current)}
                  >
                    <Copy />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Copy image</TooltipContent>
              </Tooltip>
              <ImageActions
                source={current}
                className="size-9"
                onDelete={() => {
                  const after = next ?? previous;
                  if (after) onShow(after.id);
                  else onClose();
                }}
              />
            </div>
          </header>

          <div
            className="relative flex min-h-0 flex-1 touch-none items-center justify-center px-2 py-2 select-none md:px-20"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              swipe.current = null;
            }}
          >
            {failed === current.id || !current.filePath ? (
              <EmptyState icon={ImageOff} title="This image can’t be shown">
                Its file may have been moved or deleted.
              </EmptyState>
            ) : (
              <img
                key={current.id}
                src={fileUrl(current.filePath)}
                alt={current.title}
                draggable={false}
                decoding="async"
                onLoad={(event) => learnShape(current.id, event.currentTarget)}
                onError={() => setFailed(current.id)}
                className="size-full object-contain"
              />
            )}
            {previous && <StepButton side="left" onClick={() => onShow(previous.id)} />}
            {next && <StepButton side="right" onClick={() => onShow(next.id)} />}
          </div>

          {images.length > 1 && (
            <div
              ref={strip}
              className="scrollbar-thin shrink-0 overflow-x-auto pt-2 pb-[calc(0.75rem+var(--safe-bottom))]"
            >
              <ul aria-label="All images" className="mx-auto flex w-max gap-1.5 px-4">
                {images.map((image) => {
                  const selected = image.id === current.id;
                  const shape = shapeOf(image.id) ?? 3 / 4;
                  return (
                    <li key={image.id}>
                      <button
                        type="button"
                        data-id={image.id}
                        aria-label={image.title}
                        aria-current={selected || undefined}
                        onClick={() => onShow(image.id)}
                        className={cn(
                          "block h-12 overflow-hidden rounded-md bg-white/10 opacity-50 transition-opacity outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring md:h-14",
                          selected && "opacity-100 ring-2 ring-white",
                        )}
                        style={{ aspectRatio: String(Math.min(2, Math.max(0.6, 1 / shape))) }}
                      >
                        {image.filePath && (
                          <img
                            src={fileUrl(image.filePath)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                            className="size-full object-cover"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function StepButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const label = side === "left" ? "Previous image" : "Next image";
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 size-11 -translate-y-1/2 rounded-full bg-white/10 text-white hover:bg-white/20 max-md:hidden",
        side === "left" ? "left-4" : "right-4",
      )}
    >
      {side === "left" ? <ChevronLeft className="size-5" /> : <ChevronRight className="size-5" />}
    </Button>
  );
}
