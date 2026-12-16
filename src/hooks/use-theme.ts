import { useEffect } from "react";
import { type ReaderTheme, usePreferences } from "@/stores/preferences";
import { useMediaQuery } from "./use-media-query";

/**
 * The system's light or dark appearance. Cerebral has no appearance setting of its own
 * (Apple's HIG, Dark Mode: "Avoid offering an app-specific appearance setting"); the reader's
 * paper, sepia and night themes style only the reading surface.
 */
export function useResolvedTheme(): "light" | "dark" {
  return useMediaQuery("(prefers-color-scheme: dark)") ? "dark" : "light";
}

/** Applies the system appearance to the document root. Mount once, near the top. */
export function useApplyTheme() {
  const resolved = useResolvedTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
  }, [resolved]);
}

/** The reading surface in use: the chosen theme, or the one matching the system for "auto". */
export function useReaderTheme(): ReaderTheme {
  const choice = usePreferences((s) => s.readerTheme);
  const system = useResolvedTheme();
  if (choice !== "auto") return choice;
  return system === "dark" ? "night" : "paper";
}
