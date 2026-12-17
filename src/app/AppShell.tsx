import { CalendarDays, Layers } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation, useMatch, useNavigate } from "react-router";
import { NotebookDialog } from "@/features/notebooks/NotebookDialog";
import { useStudyOverview } from "@/features/stats/queries";
import { useIsMobile } from "@/hooks/use-media-query";
import { useApplyTheme } from "@/hooks/use-theme";
import { useCommand } from "@/lib/app-commands";
import { cn } from "@/lib/utils";
import { usePreferences } from "@/stores/preferences";
import { useUi } from "@/stores/ui";
import { chromeInset, overlayTitleBar, sidebarToggleStyle } from "./chrome";
import { Sidebar, SidebarToggle } from "./Sidebar";
import { useKeyboardShortcuts, useMenuBar } from "./use-app-commands";

const TABS = [
  { to: "/", label: "Today", icon: CalendarDays, end: true },
  { to: "/review", label: "Review", icon: Layers, end: false },
] as const;

function DueBadge() {
  const { data } = useStudyOverview();
  const due = data?.dueCards ?? 0;
  if (!due) return null;
  return (
    <span className="absolute -top-1.5 -right-3 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-primary-foreground tabular-nums">
      {due > 99 ? "99+" : due}
    </span>
  );
}

/** Phones: a tab bar on the top-level screens. */
function TabBar() {
  return (
    <nav
      aria-label="Main"
      className="flex shrink-0 border-t bg-background/95 pb-safe-bottom backdrop-blur"
    >
      {TABS.map(({ to, label, icon: Icon, end }) => (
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
            {to === "/review" && <DueBadge />}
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
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const focusMode = useUi((s) => s.focusMode);
  const sidebarOpen = usePreferences((s) => s.sidebarOpen);
  const setPreferences = usePreferences((s) => s.set);
  const [creatingNotebook, setCreatingNotebook] = useState(false);

  const desktop = !isMobile;
  const sidebarVisible = desktop && sidebarOpen && !focusMode;
  // The reader's own top bar doubles as the title bar; other screens get an empty one.
  const inReader = useMatch("/notebooks/:notebookId/sources/:sourceId") !== null;
  const titleBar = desktop && !focusMode && !inReader && (overlayTitleBar || !sidebarVisible);
  const topLevel = pathname === "/" || pathname === "/review";

  useCommand("new-notebook", () => setCreatingNotebook(true));
  useCommand("appearance-system", () => setPreferences({ theme: "system" }));
  useCommand("appearance-light", () => setPreferences({ theme: "light" }));
  useCommand("appearance-dark", () => setPreferences({ theme: "dark" }));
  useCommand("go-today", () => navigate("/"));
  useCommand("go-review", () => navigate("/review"));
  useCommand(
    "toggle-sidebar",
    () => setPreferences({ sidebarOpen: !usePreferences.getState().sidebarOpen }),
    desktop && !focusMode,
  );
  useMenuBar({ sidebarVisible });
  useKeyboardShortcuts();

  return (
    <div className="flex h-dvh overflow-hidden bg-background" style={chromeInset(sidebarVisible)}>
      {sidebarVisible && <Sidebar />}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {desktop && !focusMode && !sidebarVisible && (
          <SidebarToggle
            visible={false}
            className="absolute top-2.5 z-30"
            style={sidebarToggleStyle}
          />
        )}
        {titleBar && <div data-tauri-drag-region className="h-13 shrink-0" />}
        <main className="min-h-0 flex-1">
          <Outlet />
        </main>
        {isMobile && !focusMode && topLevel && <TabBar />}
      </div>
      <NotebookDialog open={creatingNotebook} onOpenChange={setCreatingNotebook} />
    </div>
  );
}
