import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useLayoutEffect } from "react";
import { reportError } from "@/lib/logger";
import { isMobilePlatform, isTauri } from "@/lib/platform";
import { type ReaderTheme, type ThemePreference, usePreferences } from "@/stores/preferences";
import { useMediaQuery } from "./use-media-query";

type Resolved = "light" | "dark";

const SYSTEM_DARK = "(prefers-color-scheme: dark)";

function resolve(theme: ThemePreference, systemDark: boolean): Resolved {
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}

function applyToDocument(resolved: Resolved) {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

/**
 * Applies the saved appearance before React renders, so a dark choice on a light system
 * doesn't flash light while the app loads.
 */
export function applyStoredTheme() {
  const systemDark = window.matchMedia?.(SYSTEM_DARK).matches ?? false;
  applyToDocument(resolve(usePreferences.getState().theme, systemDark));
}

/** The appearance in effect: the chosen one, or the system's for "system". */
export function useResolvedTheme(): Resolved {
  const theme = usePreferences((s) => s.theme);
  const systemDark = useMediaQuery(SYSTEM_DARK);
  return resolve(theme, systemDark);
}

/**
 * Applies the appearance to the page and, on desktop, to the window itself: the title bar on
 * Windows, the window buttons and menus on macOS. Mount once, near the top.
 */
export function useApplyTheme() {
  const theme = usePreferences((s) => s.theme);
  const resolved = useResolvedTheme();

  useLayoutEffect(() => applyToDocument(resolved), [resolved]);

  useEffect(() => {
    if (!isTauri || isMobilePlatform) return;
    // null hands the window back to the system appearance.
    getCurrentWindow()
      .setTheme(theme === "system" ? null : theme)
      .catch((error) => reportError("could not set the window appearance", error));
  }, [theme]);
}

/** The reading surface in use: the chosen theme, or the one matching the app for "auto". */
export function useReaderTheme(): ReaderTheme {
  const choice = usePreferences((s) => s.readerTheme);
  const appearance = useResolvedTheme();
  if (choice !== "auto") return choice;
  return appearance === "dark" ? "night" : "paper";
}
