/**
 * Demo mode: the real interface over an in-memory backend with sample data, for design
 * review and website screenshots. Open /demo.html?path=/notebooks/psych while `pnpm dev` runs.
 * Only index.html is a build entry, so none of this ships in the app.
 */
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import { handleCommand } from "./backend";

const params = new URLSearchParams(window.location.search);
// The router reads the real URL; start it on the requested screen.
window.history.replaceState(null, "", params.get("path") ?? "/");

mockWindows("main");
mockIPC((cmd, payload) => handleCommand(cmd, payload as Record<string, unknown> | undefined));
// Library files are served by the dev server from /demo instead of the asset protocol.
(
  window as unknown as { __TAURI_INTERNALS__: { convertFileSrc: (path: string) => string } }
).__TAURI_INTERNALS__.convertFileSrc = (path) => path;

void import("../main");
