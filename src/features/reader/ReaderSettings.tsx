import { ALargeSmall, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SourceKind } from "@/lib/api";
import { cn } from "@/lib/utils";
import { FONT_SIZE, PDF_ZOOM, type ReaderThemeChoice, usePreferences } from "@/stores/preferences";

const THEMES: { value: ReaderThemeChoice; label: string; swatch: string }[] = [
  { value: "auto", label: "Auto", swatch: "bg-popover text-popover-foreground" },
  {
    value: "paper",
    label: "Paper",
    swatch: "bg-[oklch(0.995_0.002_85)] text-[oklch(0.24_0.01_60)]",
  },
  { value: "sepia", label: "Sepia", swatch: "bg-[oklch(0.95_0.03_80)] text-[oklch(0.32_0.04_60)]" },
  {
    value: "night",
    label: "Night",
    swatch: "bg-[oklch(0.17_0.005_60)] text-[oklch(0.86_0.01_85)]",
  },
];

function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step,
  format,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
}) {
  const clamp = (v: number) => Math.round(Math.min(max, Math.max(min, v)) * 100) / 100;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Decrease ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - step))}
        >
          <Minus />
        </Button>
        <span className="w-12 text-center text-sm tabular-nums">{format(value)}</span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Increase ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(clamp(value + step))}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
}

export function ReaderSettings({ kind }: { kind: SourceKind }) {
  const prefs = usePreferences();
  const isText = kind === "epub" || kind === "text" || kind === "markdown" || kind === "docx";
  const isPdf = kind === "pdf";
  if (!isText && !isPdf) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Reading settings">
          <ALargeSmall />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4">
        <div className="grid grid-cols-4 gap-1.5">
          {THEMES.map((theme) => (
            <button
              key={theme.value}
              type="button"
              aria-pressed={prefs.readerTheme === theme.value}
              onClick={() => prefs.set({ readerTheme: theme.value })}
              className={cn(
                "rounded-md border px-2 py-3 font-serif text-sm transition-shadow",
                theme.swatch,
                prefs.readerTheme === theme.value &&
                  "ring-2 ring-primary ring-offset-1 ring-offset-popover",
              )}
            >
              {theme.label}
            </button>
          ))}
        </div>
        {isText && (
          <>
            <Stepper
              label="Text size"
              value={prefs.fontSize}
              min={FONT_SIZE.min}
              max={FONT_SIZE.max}
              step={FONT_SIZE.step}
              format={(v) => `${v}px`}
              onChange={(fontSize) => prefs.set({ fontSize })}
            />
            <Stepper
              label="Line spacing"
              value={prefs.lineHeight}
              min={1.3}
              max={2.2}
              step={0.1}
              format={(v) => v.toFixed(1)}
              onChange={(lineHeight) => prefs.set({ lineHeight })}
            />
          </>
        )}
        {isPdf && (
          <Stepper
            label="Zoom"
            value={prefs.pdfZoom}
            min={PDF_ZOOM.min}
            max={PDF_ZOOM.max}
            step={PDF_ZOOM.step}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(pdfZoom) => prefs.set({ pdfZoom })}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
