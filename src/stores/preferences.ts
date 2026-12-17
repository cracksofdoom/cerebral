import { create } from "zustand";
import { persist } from "zustand/middleware";

/** The app's appearance: follow the system, or always light or always dark. */
export type ThemePreference = "system" | "light" | "dark";
export type ReaderTheme = "paper" | "sepia" | "night";
/** "auto" reads on paper in light appearance and at night in dark appearance. */
export type ReaderThemeChoice = "auto" | ReaderTheme;

export const FONT_SIZE = { min: 14, max: 30, step: 1, initial: 19 } as const;
export const PDF_ZOOM = { min: 0.5, max: 3, step: 0.1, initial: 1 } as const;

interface Preferences {
  /** Light or dark appearance for the whole app, or the system's. */
  theme: ThemePreference;
  /** The reading surface. "auto" matches the app's appearance. */
  readerTheme: ReaderThemeChoice;
  /** Reading text size in px, for text, Markdown, Word and EPUB. */
  fontSize: number;
  lineHeight: number;
  /** PDF zoom relative to fit-width. */
  pdfZoom: number;
  /** Whether the notes & highlights panel is open beside the reader (desktop). */
  readerPanelOpen: boolean;
  /** Whether a PDF's contents and page thumbnails show beside it (desktop). */
  readerNavOpen: boolean;
  /** Whether the sidebar is shown (desktop). */
  sidebarOpen: boolean;
  set: (patch: Partial<Omit<Preferences, "set">>) => void;
}

/** Per-device preferences, kept in local storage (they shouldn't sync between devices). */
export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      theme: "system",
      readerTheme: "auto",
      fontSize: FONT_SIZE.initial,
      lineHeight: 1.7,
      pdfZoom: PDF_ZOOM.initial,
      readerPanelOpen: true,
      readerNavOpen: false,
      sidebarOpen: true,
      set: (patch) => set(patch),
    }),
    {
      name: "cerebral.preferences",
      version: 3,
      // v2 had no appearance setting; missing fields take the defaults above.
      migrate: (persisted) => (persisted ?? {}) as Partial<Preferences>,
    },
  ),
);
