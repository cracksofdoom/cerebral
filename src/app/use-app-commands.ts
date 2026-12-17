import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { commands } from "@/lib/api";
import {
  type AppCommand,
  dispatchCommand,
  isAppCommand,
  useAvailableCommands,
} from "@/lib/app-commands";
import { reportError } from "@/lib/logger";
import { isMac, isMobilePlatform, isTauri } from "@/lib/platform";
import { usePreferences } from "@/stores/preferences";
import { useUi } from "@/stores/ui";

/** The event the macOS menu bar sends (src-tauri/src/menu.rs). */
const MENU_EVENT = "menu-command";
const hasMenuBar = isTauri && isMac;

/**
 * Connects the macOS menu bar: runs the commands chosen there, and keeps its items enabled
 * and titled for the current screen.
 */
export function useMenuBar({ sidebarVisible }: { sidebarVisible: boolean }) {
  const available = useAvailableCommands();
  const notesVisible = usePreferences((s) => s.readerPanelOpen);
  const contentsVisible = usePreferences((s) => s.readerNavOpen);
  const appearance = usePreferences((s) => s.theme);
  const focusMode = useUi((s) => s.focusMode);

  useEffect(() => {
    if (!hasMenuBar) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    listen<string>(MENU_EVENT, ({ payload }) => {
      if (isAppCommand(payload)) dispatchCommand(payload);
    })
      .then((unlisten) => {
        if (cancelled) unlisten();
        else stop = unlisten;
      })
      .catch((error) => reportError("menu bar events unavailable", error));
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  useEffect(() => {
    if (!hasMenuBar) return;
    commands
      .updateMenu({
        enabled: available,
        sidebarVisible,
        notesVisible,
        contentsVisible,
        focusMode,
        appearance,
      })
      .catch((error) => reportError("menu bar update failed", error));
  }, [available, sidebarVisible, notesVisible, contentsVisible, focusMode, appearance]);
}

/** Ctrl shortcuts on Windows and Linux, matching the macOS menu bar's Cmd shortcuts. */
const SHORTCUTS: { key: string; shift?: boolean; command: AppCommand }[] = [
  { key: "n", command: "new-notebook" },
  { key: "n", shift: true, command: "new-note" },
  { key: "o", command: "import-files" },
  { key: "l", shift: true, command: "add-link" },
  { key: "\\", command: "toggle-sidebar" },
  { key: "=", command: "text-bigger" },
  { key: "+", command: "text-bigger" },
  { key: "+", shift: true, command: "text-bigger" },
  { key: "-", command: "text-smaller" },
  { key: "0", command: "text-reset" },
  { key: "1", command: "go-today" },
  { key: "2", command: "go-review" },
  { key: "g", command: "go-to-page" },
];

export function useKeyboardShortcuts() {
  useEffect(() => {
    // The macOS menu bar handles these; phones have no keyboard shortcuts.
    if (isMac || isMobilePlatform) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "F11" && !event.ctrlKey && !event.altKey) {
        if (dispatchCommand("toggle-focus")) event.preventDefault();
        return;
      }
      if (!event.ctrlKey || event.altKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      const shortcut = SHORTCUTS.find((s) => s.key === key && Boolean(s.shift) === event.shiftKey);
      if (shortcut && dispatchCommand(shortcut.command)) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
