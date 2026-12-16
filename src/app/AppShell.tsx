import { Brain, House, Layers } from "lucide-react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { ThemeMenu } from "@/components/ThemeMenu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useStudyOverview } from "@/features/stats/queries";
import { useIsMobile } from "@/hooks/use-media-query";
import { useApplyTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";

const NAV = [
  { to: "/", label: "Notebooks", icon: House, end: true },
  { to: "/review", label: "Review", icon: Layers, end: false },
] as const;

function DueBadge({ className }: { className?: string }) {
  const { data } = useStudyOverview();
  const due = data?.dueCards ?? 0;
  if (!due) return null;
  return (
    <span
      className={cn(
        "absolute min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-primary-foreground tabular-nums",
        className,
      )}
    >
      {due > 99 ? "99+" : due}
    </span>
  );
}

function NavRail() {
  return (
    <nav
      aria-label="Main"
      className="flex w-14 shrink-0 flex-col items-center gap-1 border-r bg-sidebar py-3"
    >
      <Link
        to="/"
        aria-label="Cerebral home"
        className="mb-3 flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"
      >
        <Brain className="size-5" />
      </Link>
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <Tooltip key={to}>
          <TooltipTrigger asChild>
            <NavLink
              to={to}
              end={end}
              aria-label={label}
              className={({ isActive }) =>
                cn(
                  "relative flex size-9 items-center justify-center rounded-lg text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  isActive && "bg-sidebar-accent text-sidebar-accent-foreground",
                )
              }
            >
              <Icon className="size-[18px]" />
              {to === "/review" && <DueBadge className="-top-1 -right-1" />}
            </NavLink>
          </TooltipTrigger>
          <TooltipContent side="right">{label}</TooltipContent>
        </Tooltip>
      ))}
      <div className="mt-auto">
        <ThemeMenu />
      </div>
    </nav>
  );
}

function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="flex shrink-0 border-t bg-background/95 pb-safe-bottom backdrop-blur"
    >
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground",
              isActive && "text-foreground",
            )
          }
        >
          <span className="relative">
            <Icon className="size-5" />
            {to === "/review" && <DueBadge className="-top-1.5 -right-3" />}
          </span>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppShell() {
  useApplyTheme();
  const isMobile = useIsMobile();
  const focusMode = useUi((s) => s.focusMode);
  const { pathname } = useLocation();
  const topLevel = pathname === "/" || pathname === "/review";

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      {!isMobile && !focusMode && <NavRail />}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1">
          <Outlet />
        </main>
        {isMobile && !focusMode && topLevel && <BottomNav />}
      </div>
    </div>
  );
}
