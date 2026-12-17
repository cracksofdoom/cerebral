import { convertFileSrc } from "@tauri-apps/api/core";

/** True inside the Tauri webview (false in a plain browser or unit tests). */
export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;
export const isAndroid = /Android/i.test(userAgent);
export const isIOS = /iPhone|iPad|iPod/i.test(userAgent);
export const isMobilePlatform = isAndroid || isIOS;
export const isMac = /Mac OS X/i.test(userAgent) && !isIOS;
export const isWindows = /Windows/i.test(userAgent);

/** A URL the webview can load for a file in the app's library (via the asset protocol). */
export function fileUrl(path: string): string {
  return isTauri ? convertFileSrc(path) : path;
}
