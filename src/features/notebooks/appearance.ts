/** Notebook accent colours. Class names are spelled out so Tailwind can see them. */
export const NOTEBOOK_COLORS = {
  blue: {
    swatch: "bg-blue-500",
    tint: "bg-blue-500/10 dark:bg-blue-400/12",
    text: "text-blue-700 dark:text-blue-300",
    ring: "ring-blue-500",
  },
  green: {
    swatch: "bg-emerald-500",
    tint: "bg-emerald-500/10 dark:bg-emerald-400/12",
    text: "text-emerald-700 dark:text-emerald-300",
    ring: "ring-emerald-500",
  },
  amber: {
    swatch: "bg-amber-500",
    tint: "bg-amber-500/12 dark:bg-amber-400/12",
    text: "text-amber-700 dark:text-amber-300",
    ring: "ring-amber-500",
  },
  rose: {
    swatch: "bg-rose-500",
    tint: "bg-rose-500/10 dark:bg-rose-400/12",
    text: "text-rose-700 dark:text-rose-300",
    ring: "ring-rose-500",
  },
  violet: {
    swatch: "bg-violet-500",
    tint: "bg-violet-500/10 dark:bg-violet-400/12",
    text: "text-violet-700 dark:text-violet-300",
    ring: "ring-violet-500",
  },
  slate: {
    swatch: "bg-slate-500",
    tint: "bg-slate-500/10 dark:bg-slate-400/12",
    text: "text-slate-700 dark:text-slate-300",
    ring: "ring-slate-500",
  },
} as const;

export type NotebookColor = keyof typeof NOTEBOOK_COLORS;

export function notebookColor(color: string) {
  return NOTEBOOK_COLORS[color as NotebookColor] ?? NOTEBOOK_COLORS.blue;
}
