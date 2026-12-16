import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ReaderTheme = "paper" | "sepia" | "night";
/** "auto" reads on paper in light appearance and at night in dark appearance. */
export type ReaderThemeChoice = "auto" | ReaderTheme;

export const FONT_SIZE = { min: 14, max: 30, step: 1, initial: 19 } as const;
export const PDF_ZOOM = { min: 0.5, max: 3, step: 0.1, initial: 1 } as const;

interface Preferences {
  /** The reading surface. The app itself follows the system's light or dark appearance. */
  readerTheme: ReaderThemeChoice;
  /** Reading text size in px, for text, Markdown, Word and EPUB. */
  fontSize: number;
  lineHeight: number;
  /** PDF zoom relative to fit-width. */
  pdfZoom: number;
  /** Whether the notes & highlights panel is open beside the reader (desktop). */
  readerPanelOpen: boolean;
  /** Whether the sidebar is shown (desktop). */
  sidebarOpen: boolean;
  set: (patch: Partial<Omit<Preferences, "set">>) => void;
}

/** Per-device preferences, kept in local storage (they shouldn't sync between devices). */
export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      readerTheme: "auto",
      fontSize: FONT_SIZE.initial,
      lineHeight: 1.7,
      pdfZoom: PDF_ZOOM.initial,
      readerPanelOpen: true,
      sidebarOpen: true,
      set: (patch) => set(patch),
    }),
    {
      name: "cerebral.preferences",
      version: 2,
      // v1 had an app-level light/dark setting; the app now follows the system.
      migrate: (persisted) => {
        const { theme: _theme, ...rest } = (persisted ?? {}) as Record<string, unknown>;
        return rest as Partial<Preferences>;
      },
    },
  ),
);
