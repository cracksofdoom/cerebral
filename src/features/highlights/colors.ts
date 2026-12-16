import type { HighlightColor } from "@/lib/api";

/** Swatches matching the `::highlight(hl-*)` paint colours in globals.css. */
export const HIGHLIGHT_SWATCH: Record<
  HighlightColor,
  { dot: string; border: string; label: string }
> = {
  yellow: {
    dot: "bg-[oklch(0.88_0.15_95)]",
    border: "border-[oklch(0.82_0.15_95)]",
    label: "Yellow",
  },
  green: {
    dot: "bg-[oklch(0.8_0.13_150)]",
    border: "border-[oklch(0.75_0.13_150)]",
    label: "Green",
  },
  blue: { dot: "bg-[oklch(0.75_0.11_240)]", border: "border-[oklch(0.7_0.11_240)]", label: "Blue" },
  pink: {
    dot: "bg-[oklch(0.78_0.12_350)]",
    border: "border-[oklch(0.72_0.12_350)]",
    label: "Pink",
  },
  purple: {
    dot: "bg-[oklch(0.72_0.12_300)]",
    border: "border-[oklch(0.68_0.12_300)]",
    label: "Purple",
  },
};

/** EPUB highlights are SVG overlays drawn by epub.js, so they need raw colour values. */
export const HIGHLIGHT_FILL: Record<HighlightColor, string> = {
  yellow: "oklch(0.88 0.15 95)",
  green: "oklch(0.8 0.13 150)",
  blue: "oklch(0.75 0.11 240)",
  pink: "oklch(0.78 0.12 350)",
  purple: "oklch(0.72 0.12 300)",
};
