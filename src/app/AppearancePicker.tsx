import { Monitor, Moon, Sun } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { type ThemePreference, usePreferences } from "@/stores/preferences";

const OPTIONS = [
  { value: "system", label: "Match system", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const satisfies readonly { value: ThemePreference; label: string; icon: unknown }[];

/** Light, dark, or the system's appearance, as a small segmented control. */
export function AppearancePicker({ className }: { className?: string }) {
  const theme = usePreferences((s) => s.theme);
  const set = usePreferences((s) => s.set);

  return (
    <ToggleGroup.Root
      type="single"
      value={theme}
      // Choosing the selected option again would clear it; keep a choice at all times.
      onValueChange={(value) => value && set({ theme: value as ThemePreference })}
      aria-label="Appearance"
      className={cn("inline-flex rounded-md bg-sidebar-accent p-0.5", className)}
    >
      {/* The tooltip trigger sets its own data-state on the same button, so the selected
          style keys off aria-checked, which the toggle group sets on each option. */}
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <Tooltip key={value}>
          <TooltipTrigger asChild>
            <ToggleGroup.Item
              value={value}
              aria-label={label}
              className="flex h-6 w-8 items-center justify-center rounded-[5px] text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 aria-checked:bg-background aria-checked:text-foreground aria-checked:shadow-xs"
            >
              <Icon className="size-3.5" />
            </ToggleGroup.Item>
          </TooltipTrigger>
          <TooltipContent side="top">{label}</TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup.Root>
  );
}
