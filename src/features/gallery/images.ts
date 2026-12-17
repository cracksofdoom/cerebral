import { useSyncExternalStore } from "react";
import type { Source } from "@/lib/api";
import { fileUrl, isMac, isWindows } from "@/lib/platform";

/** File types imported as images. The backend still identifies each file by its content. */
export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "svg"];

export function isImagePath(path: string): boolean {
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_EXTENSIONS.includes(extension);
}

export const isImage = (source: Source) => source.kind === "image";

/** Where the gallery lives, optionally with one image open in the viewer. */
export function galleryPath(notebookId: string, viewId?: string): string {
  const path = `/notebooks/${notebookId}/images`;
  return viewId ? `${path}?view=${encodeURIComponent(viewId)}` : path;
}

/** The file manager's name for "show this file", as each platform words it. */
export const REVEAL_LABEL = isMac
  ? "Show in Finder"
  : isWindows
    ? "Show in File Explorer"
    : "Show in folder";

// Copying

/** The image as PNG, the one image type every clipboard takes. Large images are scaled down. */
async function asPng(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("The image file could not be read.");
  const blob = await response.blob();
  if (blob.type === "image/png") return blob;

  // Drawn from a blob URL, which is same-origin, so the canvas can be exported.
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const width = image.naturalWidth || 1200;
    const height = image.naturalHeight || 900;
    const scale = Math.min(1, 8192 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The image could not be converted.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (png) => (png ? resolve(png) : reject(new Error("The image could not be converted."))),
        "image/png",
      ),
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Puts an image source on the clipboard, ready to paste into another app. */
export async function copyImage(source: Source): Promise<void> {
  if (!source.filePath) throw new Error("This image has no file.");
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("Copying images isn't supported on this device.");
  }
  // The item takes the PNG as a promise, so the copy still counts as part of the click that
  // asked for it while the image converts (Safari requires that).
  await navigator.clipboard.write([
    new ClipboardItem({ "image/png": asPng(fileUrl(source.filePath)) }),
  ]);
}

// Shapes

/**
 * Each image's height as a fraction of its width, learned as images load and kept between
 * visits, so the gallery lays out at the right shape instead of shifting as images arrive.
 */
const STORAGE_KEY = "cerebral.imageShapes";
const shapes = new Map<string, number>(readStoredShapes());
const listeners = new Set<() => void>();
let version = 0;

function readStoredShapes(): [string, number][] {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return Object.entries(stored).filter(
      (entry): entry is [string, number] => typeof entry[1] === "number",
    );
  } catch {
    return [];
  }
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function saveShapes() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(shapes)));
    } catch {
      // Storage full or unavailable: shapes are relearned next time.
    }
  }, 500);
}

/** Records an image's shape once it has loaded. */
export function learnShape(id: string, image: HTMLImageElement) {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height) return;
  const ratio = Math.round((height / width) * 1000) / 1000;
  if (shapes.get(id) === ratio) return;
  shapes.set(id, ratio);
  version += 1;
  saveShapes();
  for (const notify of listeners) notify();
}

/** Forgets the shapes of images that no longer exist. */
export function forgetShape(id: string) {
  if (shapes.delete(id)) saveShapes();
}

/** The known shapes; re-renders the caller when one is learned. */
export function useImageShapes(): (id: string) => number | undefined {
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => version,
  );
  return (id) => shapes.get(id);
}
