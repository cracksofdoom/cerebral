import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * App-wide commands. The macOS menu bar, keyboard shortcuts on Windows and Linux, and
 * buttons all dispatch these; whichever screen can perform one registers a handler with
 * `useCommand`. The menu bar enables exactly the commands that have a handler, so its items
 * stay put and are disabled when they don't apply (HIG, The menu bar: "Always show the same
 * set of menu items").
 *
 * The ids double as the native menu item ids (src-tauri/src/menu.rs).
 */
export const APP_COMMANDS = [
  "new-notebook",
  "new-note",
  "import-files",
  "add-link",
  "toggle-sidebar",
  "toggle-notes",
  "toggle-contents",
  "toggle-focus",
  "text-bigger",
  "text-smaller",
  "text-reset",
  "appearance-system",
  "appearance-light",
  "appearance-dark",
  "go-today",
  "go-review",
  "go-to-page",
] as const;

export type AppCommand = (typeof APP_COMMANDS)[number];

export function isAppCommand(value: unknown): value is AppCommand {
  return typeof value === "string" && (APP_COMMANDS as readonly string[]).includes(value);
}

const bus = new EventTarget();
const handlerCounts = new Map<AppCommand, number>();
const subscribers = new Set<() => void>();
let available: AppCommand[] = [];

function changed() {
  available = APP_COMMANDS.filter((command) => (handlerCounts.get(command) ?? 0) > 0);
  for (const notify of subscribers) notify();
}

/** Runs a command if any screen currently handles it. Returns whether one did. */
export function dispatchCommand(command: AppCommand): boolean {
  if (!handlerCounts.get(command)) return false;
  bus.dispatchEvent(new Event(command));
  return true;
}

/** Handles `command` while the calling component is mounted (and `enabled`). */
export function useCommand(command: AppCommand, handler: () => void, enabled = true) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!enabled) return;
    const listener = () => latest.current();
    bus.addEventListener(command, listener);
    handlerCounts.set(command, (handlerCounts.get(command) ?? 0) + 1);
    changed();
    return () => {
      bus.removeEventListener(command, listener);
      handlerCounts.set(command, (handlerCounts.get(command) ?? 1) - 1);
      changed();
    };
  }, [command, enabled]);
}

/** The commands that can run right now. */
export function useAvailableCommands(): AppCommand[] {
  return useSyncExternalStore(
    (notify) => {
      subscribers.add(notify);
      return () => subscribers.delete(notify);
    },
    () => available,
  );
}
