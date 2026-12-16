import { useEffect } from "react";
import { usePreferences } from "@/stores/preferences";
import { useMediaQuery } from "./use-media-query";

/** The theme actually in effect, resolving "system" against the OS setting. */
export function useResolvedTheme(): "light" | "dark" {
  const theme = usePreferences((s) => s.theme);
  const prefersDark = useMediaQuery("(prefers-color-scheme: dark)");
  if (theme === "system") return prefersDark ? "dark" : "light";
  return theme;
}

/** Applies the resolved theme to the document root. Mount once, near the top. */
export function useApplyTheme() {
  const resolved = useResolvedTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
  }, [resolved]);
}
