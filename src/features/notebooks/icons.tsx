import {
  Atom,
  BookMarked,
  BookOpen,
  Brain,
  Briefcase,
  Calculator,
  Church,
  Code,
  Cpu,
  Dna,
  Drama,
  Feather,
  FlaskConical,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  Languages,
  Library,
  Lightbulb,
  type LucideIcon,
  type LucideProps,
  Map as MapIcon,
  Microscope,
  Music,
  NotebookPen,
  Palette,
  Puzzle,
  Ruler,
  Scale,
  School,
  ScrollText,
  Sigma,
  Sprout,
  Stethoscope,
  Telescope,
  TrendingUp,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Icons people can give a notebook or a note page. The key is what the database stores
 * (the backend accepts any lowercase name, so retired keys still load with a fallback).
 * Labels double as accessible names in the picker.
 */
export const ICONS = {
  "book-open": { icon: BookOpen, label: "Book" },
  "book-marked": { icon: BookMarked, label: "Bookmarked book" },
  "notebook-pen": { icon: NotebookPen, label: "Notebook" },
  library: { icon: Library, label: "Library" },
  "graduation-cap": { icon: GraduationCap, label: "Course" },
  school: { icon: School, label: "School" },
  brain: { icon: Brain, label: "Psychology" },
  dna: { icon: Dna, label: "Genetics" },
  microscope: { icon: Microscope, label: "Biology" },
  "flask-conical": { icon: FlaskConical, label: "Chemistry" },
  atom: { icon: Atom, label: "Physics" },
  telescope: { icon: Telescope, label: "Astronomy" },
  sprout: { icon: Sprout, label: "Nature" },
  "heart-pulse": { icon: HeartPulse, label: "Health" },
  stethoscope: { icon: Stethoscope, label: "Medicine" },
  calculator: { icon: Calculator, label: "Mathematics" },
  sigma: { icon: Sigma, label: "Statistics" },
  ruler: { icon: Ruler, label: "Geometry" },
  code: { icon: Code, label: "Programming" },
  cpu: { icon: Cpu, label: "Computing" },
  scale: { icon: Scale, label: "Law" },
  landmark: { icon: Landmark, label: "History" },
  globe: { icon: Globe, label: "Geography" },
  map: { icon: MapIcon, label: "Maps" },
  languages: { icon: Languages, label: "Languages" },
  feather: { icon: Feather, label: "Writing" },
  "scroll-text": { icon: ScrollText, label: "Literature" },
  drama: { icon: Drama, label: "Theatre" },
  palette: { icon: Palette, label: "Art" },
  music: { icon: Music, label: "Music" },
  briefcase: { icon: Briefcase, label: "Business" },
  "trending-up": { icon: TrendingUp, label: "Economics" },
  users: { icon: Users, label: "Society" },
  church: { icon: Church, label: "Religion" },
  puzzle: { icon: Puzzle, label: "Problem solving" },
  lightbulb: { icon: Lightbulb, label: "Ideas" },
} satisfies Record<string, { icon: LucideIcon; label: string }>;

export type IconName = keyof typeof ICONS;

/** Matches `DEFAULT_ICON` in src-tauri/src/notebooks.rs. */
export const DEFAULT_NOTEBOOK_ICON: IconName = "book-open";

const PICKER = Object.keys(ICONS) as IconName[];

function lookup(name: string | null | undefined) {
  return name && name in ICONS ? ICONS[name as IconName] : undefined;
}

/** Renders a stored icon name, or `fallback` when it is empty or unknown. */
export function NamedIcon({
  icon,
  fallback: Fallback = BookOpen,
  ...props
}: { icon: string | null | undefined; fallback?: LucideIcon } & Omit<LucideProps, "name">) {
  const Icon = lookup(icon)?.icon ?? Fallback;
  return <Icon aria-hidden {...props} />;
}

export function iconLabel(name: string | null | undefined): string {
  return lookup(name)?.label ?? "Icon";
}

/** A grid of icon toggles. Used by the notebook dialog and the note page header. */
export function IconPicker({
  value,
  onChange,
  className,
}: {
  value: string | null | undefined;
  onChange: (name: IconName) => void;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-9 gap-1", className)}>
      {PICKER.map((name) => {
        const { icon: Icon, label } = ICONS[name];
        const selected = value === name;
        return (
          <button
            key={name}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={selected}
            onClick={() => onChange(name)}
            className={cn(
              "flex aspect-square min-w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              selected &&
                "bg-primary/10 text-primary ring-1 ring-primary/40 hover:bg-primary/15 hover:text-primary",
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
