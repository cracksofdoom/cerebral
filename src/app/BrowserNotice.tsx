import { useApplyTheme } from "@/hooks/use-theme";

/**
 * Shown instead of the app when the frontend is opened in a plain browser (`pnpm dev`,
 * `vite preview`). There is no Rust backend there, so every command would fail.
 */
export function BrowserNotice() {
  useApplyTheme();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground">
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <img src="/icon.png" alt="" className="size-14" />
        <h1 className="font-serif text-2xl text-balance">Open Cerebral in its app window</h1>
        <p className="text-sm text-pretty text-muted-foreground">
          This browser tab shows only the app's interface. Your notebooks, files and progress are
          stored by the app itself, so nothing can be loaded or saved from here.
        </p>
        <p className="text-sm text-muted-foreground">Start the app from the project folder with</p>
        <code className="rounded-md bg-muted px-3 py-1.5 font-mono text-sm">pnpm tauri dev</code>
      </div>
    </main>
  );
}
