import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePreference = "system" | "light" | "dark";
export type ReaderTheme = "paper" | "sepia" | "night";

interface Preferences {
  theme: ThemePreference;
  readerTheme: ReaderTheme;
  /** Reading text size in px, for text, Markdown and EPUB. */
  fontSize: number;
  lineHeight: number;
  /** PDF zoom relative to fit-width. */
  pdfZoom: number;
  /** Whether the notes & highlights panel is open beside the reader (desktop). */
  readerPanelOpen: boolean;
  set: (patch: Partial<Omit<Preferences, "set">>) => void;
}

/** Per-device preferences, kept in local storage (they shouldn't sync between devices). */
export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      theme: "system",
      readerTheme: "paper",
      fontSize: 19,
      lineHeight: 1.7,
      pdfZoom: 1,
      readerPanelOpen: true,
      set: (patch) => set(patch),
    }),
    { name: "cerebral.preferences", version: 1 },
  ),
);

export const FONT_SIZE = { min: 14, max: 30, step: 1 } as const;
export const PDF_ZOOM = { min: 0.5, max: 3, step: 0.1 } as const;
