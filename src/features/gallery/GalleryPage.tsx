import { getCurrentWebview } from "@tauri-apps/api/webview";
import { ChevronLeft, ImageOff, ImagePlus, Images, NotebookPen } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { useNotebookId } from "@/features/notebooks/NotebookLayout";
import { useNotebook } from "@/features/notebooks/queries";
import { useImportFiles, useImportPaths } from "@/features/sources/AddSourceMenu";
import { useSources } from "@/features/sources/queries";
import { useIsMobile } from "@/hooks/use-media-query";
import type { Source } from "@/lib/api";
import { SCREEN } from "@/lib/layout";
import { reportError } from "@/lib/logger";
import { fileUrl, isMobilePlatform, isTauri } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { ImageActions, TILE_ACTIONS_CLASS } from "./ImageActions";
import { ImageViewer } from "./ImageViewer";
import { isImage, isImagePath, learnShape, useImageShapes } from "./images";
import { Masonry } from "./Masonry";

/** Files can be dropped in from the desktop's file manager. */
const canDrop = isTauri && !isMobilePlatform;

/** Whether image files are being dragged over the window; calls `onDrop` with dropped images. */
function useImageDrop(onDrop: (paths: string[]) => void): boolean {
  const [over, setOver] = useState(false);
  const latest = useRef(onDrop);
  latest.current = onDrop;

  useEffect(() => {
    if (!canDrop) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    getCurrentWebview()
      .onDragDropEvent(({ payload }) => {
        if (payload.type === "enter") setOver(payload.paths.some(isImagePath));
        else if (payload.type === "leave") setOver(false);
        else if (payload.type === "drop") {
          setOver(false);
          const images = payload.paths.filter(isImagePath);
          if (images.length) latest.current(images);
          const skipped = payload.paths.length - images.length;
          if (skipped) {
            toast.info(
              skipped === 1
                ? "One file isn’t an image, so it wasn’t added"
                : `${skipped} files aren’t images, so they weren’t added`,
              { description: "Add documents and media from the notebook’s Sources." },
            );
          }
        }
      })
      .then((unlisten) => {
        if (cancelled) unlisten();
        else stop = unlisten;
      })
      .catch((error) => reportError("drag and drop unavailable", error));
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return over;
}

/** The caption row under each image: its title, notes and actions. */
const CAPTION_HEIGHT = 32;

function Tile({ image, onView }: { image: Source; onView: (id: string) => void }) {
  const [broken, setBroken] = useState(false);
  const notes = image.highlightCount;
  return (
    <div className="group flex size-full flex-col">
      <button
        type="button"
        onClick={() => onView(image.id)}
        className="relative min-h-0 flex-1 cursor-zoom-in overflow-hidden rounded-xl bg-muted ring-offset-2 ring-offset-background outline-none after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:ring-1 after:ring-foreground/8 after:ring-inset focus-visible:ring-2 focus-visible:ring-ring"
      >
        {image.filePath && !broken ? (
          <img
            src={fileUrl(image.filePath)}
            alt={image.title}
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={(event) => learnShape(image.id, event.currentTarget)}
            onError={() => setBroken(true)}
            className="size-full object-cover"
          />
        ) : (
          <span className="flex size-full flex-col items-center justify-center gap-2 p-3 text-muted-foreground">
            <ImageOff className="size-5" aria-hidden />
            <span className="sr-only">{image.title}, </span>
            <span className="text-xs">Can’t show this image</span>
          </span>
        )}
      </button>
      <div className="flex shrink-0 items-center gap-1.5 pl-0.5" style={{ height: CAPTION_HEIGHT }}>
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium" title={image.title}>
          {image.title}
        </p>
        {notes > 0 && (
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
            <NotebookPen className="size-3.5" aria-hidden />
            {notes}
            <span className="sr-only">{notes === 1 ? "note" : "notes"}</span>
          </span>
        )}
        <ImageActions source={image} className={TILE_ACTIONS_CLASS} />
      </div>
    </div>
  );
}

/**
 * A notebook's images as a packed wall, newest first. Choose one to see it large and step
 * through the rest; each image keeps its own notes, like any other source.
 */
export function GalleryPage() {
  const notebookId = useNotebookId();
  const { data: notebook } = useNotebook(notebookId);
  const { data: sources, isPending } = useSources(notebookId);
  const images = useMemo(() => (sources ?? []).filter(isImage), [sources]);
  const shapeOf = useImageShapes();
  const isMobile = useIsMobile();
  const addImages = useImportFiles(notebookId, { images: true });
  const dropping = useImageDrop(useImportPaths(notebookId, { images: true }));

  // The open image lives in the URL, so Back (or Android's back gesture) closes the viewer.
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const viewId = searchParams.get("view");
  const viewing = viewId ? images.find((image) => image.id === viewId) : undefined;
  const openedHere = (location.state as { viewer?: boolean } | null)?.viewer === true;

  const view = (id: string) => setSearchParams({ view: id }, { state: { viewer: true } });
  // Stepping commits at once rather than as a transition: when the viewer moves on from an
  // image being deleted, it must show the next one before the list drops the deleted one.
  const show = (id: string) =>
    setSearchParams({ view: id }, { replace: true, state: location.state, flushSync: true });
  const close = () => (openedHere ? navigate(-1) : setSearchParams({}, { replace: true }));

  // A link to an image that's gone opens the gallery instead.
  useEffect(() => {
    if (viewId && sources && !viewing) setSearchParams({}, { replace: true });
  }, [viewId, sources, viewing, setSearchParams]);

  const count = images.length;

  return (
    <div className="relative h-full">
      <div className="h-full overflow-y-auto">
        <div className={cn(SCREEN, "space-y-6 pt-[calc(1.5rem+var(--safe-top))] pb-12 md:pt-4")}>
          {isMobile && (
            <Link
              to={`/notebooks/${notebookId}`}
              className="inline-flex items-center gap-1 text-sm text-muted-foreground"
            >
              <ChevronLeft className="size-4" /> {notebook?.title ?? "Notebook"}
            </Link>
          )}
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Images</h1>
              <p className="text-sm text-muted-foreground">
                {count === 1 ? "1 image" : `${count} images`}
                {canDrop && count > 0 && " · drop image files here to add more"}
              </p>
            </div>
            <Button variant="outline" onClick={addImages}>
              <ImagePlus /> Add images
            </Button>
          </header>

          {isPending ? (
            <FullScreenSpinner />
          ) : count === 0 ? (
            <EmptyState
              icon={Images}
              title="No images yet"
              className="rounded-xl border border-dashed py-16"
              action={
                <Button onClick={addImages}>
                  <ImagePlus /> Add images
                </Button>
              }
            >
              Diagrams, slides, whiteboard photos and scanned pages, side by side. Each image keeps
              its own notes.{canDrop && " You can also drop image files here."}
            </EmptyState>
          ) : (
            <Masonry
              items={images}
              keyOf={(image) => image.id}
              shapeOf={(image) => shapeOf(image.id)}
              label={`Images in ${notebook?.title ?? "this notebook"}`}
              minColumnWidth={isMobile ? 140 : 220}
              gap={isMobile ? 10 : 16}
              footer={CAPTION_HEIGHT}
              render={(image) => <Tile image={image} onView={view} />}
            />
          )}
        </div>
      </div>

      {dropping && (
        <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-background/85 backdrop-blur-sm">
          <p className="flex items-center gap-2 text-sm font-medium text-primary">
            <ImagePlus className="size-5" aria-hidden /> Drop to add images
          </p>
        </div>
      )}

      {viewing && <ImageViewer images={images} current={viewing} onShow={show} onClose={close} />}
    </div>
  );
}
