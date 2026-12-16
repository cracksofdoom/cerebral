import type { CSSProperties } from "react";
import { isMac, isTauri } from "@/lib/platform";

/**
 * Window chrome on desktop.
 *
 * On macOS the window has no separate title bar (titleBarStyle "Overlay" in tauri.conf.json):
 * the content runs to the top edge and the close, minimise and zoom buttons sit over the
 * sidebar's top bar, like Notes or Finder. The top 52 px of the sidebar and of each screen
 * act as the title bar: dragging them moves the window and double-clicking zooms it.
 * Windows and Linux keep the system title bar.
 */
export const overlayTitleBar = isTauri && isMac;

/**
 * Where the sidebar button sits, from the window's left edge. On macOS it follows the
 * window buttons (trafficLightPosition x 18 in tauri.conf.json, three 14 px buttons 20 px
 * apart), as the system sidebar button does.
 */
const TOGGLE_LEFT = overlayTitleBar ? 80 : 8;
const TOGGLE_SIZE = 32;

/** Places the sidebar button at the same spot whether the sidebar is open or closed. */
export const sidebarToggleStyle: CSSProperties = { left: TOGGLE_LEFT };

/**
 * `--chrome-inset`: room a screen's top bar leaves on the left for the window buttons and
 * the sidebar button while the sidebar is hidden.
 */
export function chromeInset(sidebarVisible: boolean): CSSProperties {
  const inset = sidebarVisible ? 0 : TOGGLE_LEFT + TOGGLE_SIZE + 8;
  return { "--chrome-inset": `${inset}px` } as CSSProperties;
}

/** Left padding of the sidebar's top bar, so its button lines up with the floating one. */
export const sidebarHeaderStyle: CSSProperties = { paddingLeft: TOGGLE_LEFT };
