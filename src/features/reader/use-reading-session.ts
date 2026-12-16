import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { commands, queryKeys } from "@/lib/api";

/** No input for this long and reading time stops counting. */
const IDLE_MS = 3 * 60_000;
/** How often the growing session is written, so a crash loses little. */
const FLUSH_MS = 30_000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

/**
 * Measures *active* reading time for a source: seconds count only while the window is
 * visible and the reader has interacted recently. The session is upserted periodically
 * and when the reader closes.
 */
export function useReadingSession(sourceId: string, getProgress: () => number) {
  const queryClient = useQueryClient();
  const progressRef = useRef(getProgress);
  progressRef.current = getProgress;
  const state = useRef({ lastActive: Date.now(), seconds: 0 });

  const markActive = useCallback(() => {
    state.current.lastActive = Date.now();
  }, []);

  useEffect(() => {
    const session = {
      id: crypto.randomUUID(),
      startedAt: Date.now(),
      seconds: 0,
      progressStart: progressRef.current(),
    };
    state.current = { lastActive: Date.now(), seconds: 0 };

    const flush = () => {
      session.seconds = state.current.seconds;
      if (session.seconds < 1) return;
      commands
        .logReadingSession({
          id: session.id,
          sourceId,
          startedAt: session.startedAt,
          endedAt: Date.now(),
          durationSecs: session.seconds,
          progressStart: session.progressStart,
          progressEnd: progressRef.current(),
        })
        .catch(() => {
          // Retried by the next flush; reading must never be interrupted by stats.
        });
    };

    const tick = window.setInterval(() => {
      const visible = document.visibilityState === "visible";
      if (visible && Date.now() - state.current.lastActive < IDLE_MS) state.current.seconds += 1;
    }, 1000);
    const flusher = window.setInterval(flush, FLUSH_MS);
    const onActivity = () => {
      state.current.lastActive = Date.now();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
      else onActivity();
    };

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, onActivity, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);

    return () => {
      flush();
      window.clearInterval(tick);
      window.clearInterval(flusher);
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, onActivity, { capture: true });
      }
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
    };
  }, [sourceId, queryClient]);

  const activeSeconds = useCallback(() => state.current.seconds, []);
  return { markActive, activeSeconds };
}
