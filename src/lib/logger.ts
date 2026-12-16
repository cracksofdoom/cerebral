import { error as logError, info as logInfo } from "@tauri-apps/plugin-log";
import { errorMessage } from "./api";
import { isTauri } from "./platform";

/**
 * Frontend problems go to the backend log as well as the devtools console, so they land in the
 * app's log file (and the `tauri dev` terminal) where they can be found after the fact.
 */
export function reportError(context: string, error: unknown): void {
  console.error(context, error);
  if (!isTauri) return;
  const stack = error instanceof Error && error.stack ? `\n${error.stack}` : "";
  logError(`[webview] ${context}: ${errorMessage(error)}${stack}`).catch(() => {});
}

export function reportInfo(message: string): void {
  if (isTauri) logInfo(`[webview] ${message}`).catch(() => {});
}

/** Catches anything that escapes React and the query layer. Call once at startup. */
export function installErrorReporting(): void {
  window.addEventListener("error", (event) => {
    reportError("uncaught error", event.error ?? event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    reportError("unhandled rejection", event.reason);
  });
}
