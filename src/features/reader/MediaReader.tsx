import { openUrl } from "@tauri-apps/plugin-opener";
import { CircleCheckBig, ExternalLink, Globe, Headphones } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { parseLocation, type Source } from "@/lib/api";
import { formatTimestamp } from "@/lib/format";
import { fileUrl } from "@/lib/platform";
import { youtubeEmbedUrl, youtubeId } from "@/lib/youtube";
import type { ReaderProps } from "./types";

/** Local video and audio files. */
function FilePlayer({ source, onProgress, onActivity, ref }: ReaderProps) {
  const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const startAt = useRef(parseLocation<{ seconds: number }>(source.location).seconds ?? 0);
  const lastReport = useRef(0);
  const isAudio = source.kind === "audio";

  useImperativeHandle(
    ref,
    () => ({
      jumpTo: (highlight) => {
        const media = mediaRef.current;
        if (!media || highlight.anchor.type !== "media" || highlight.anchor.seconds == null) return;
        media.currentTime = highlight.anchor.seconds;
        media.play().catch(() => {});
      },
      clearSelection: () => {},
      noteAnchor: () => ({ type: "media", seconds: mediaRef.current?.currentTime ?? null }),
    }),
    [],
  );

  const report = (force = false) => {
    const media = mediaRef.current;
    if (!media || !Number.isFinite(media.duration) || media.duration === 0) return;
    const now = Date.now();
    if (!force && now - lastReport.current < 2000) return;
    lastReport.current = now;
    const ended = media.ended || media.currentTime >= media.duration - 1;
    onProgress(ended ? 1 : media.currentTime / media.duration, { seconds: media.currentTime });
  };

  const props = {
    ref: mediaRef,
    src: source.filePath ? fileUrl(source.filePath) : undefined,
    controls: true,
    preload: "metadata" as const,
    onLoadedMetadata: () => {
      const media = mediaRef.current;
      if (media && startAt.current > 0 && startAt.current < media.duration - 2) {
        media.currentTime = startAt.current;
      }
    },
    onTimeUpdate: () => {
      // Watching counts as studying even without touching anything.
      if (!mediaRef.current?.paused) onActivity();
      report();
    },
    onPause: () => report(true),
    onEnded: () => report(true),
  };

  if (isAudio) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-8 px-6">
        <div className="flex size-28 items-center justify-center rounded-3xl bg-primary/10 text-primary">
          <Headphones className="size-12" />
        </div>
        <h2 className="max-w-xl text-center font-serif text-xl text-balance">{source.title}</h2>
        <audio {...props} className="w-full max-w-xl" />
      </div>
    );
  }
  return (
    <div className="flex h-full items-center justify-center bg-black/90 p-0 md:p-6">
      <video
        {...props}
        playsInline
        className="max-h-full w-full max-w-6xl rounded-none md:rounded-lg"
      />
    </div>
  );
}

/** YouTube via the privacy-enhanced embed; notes can't read the player's clock. */
function YoutubePlayer({ source, onProgress, onActivity, ref }: ReaderProps) {
  const id = youtubeId(source.url);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [start, setStart] = useState<number | undefined>(undefined);

  useImperativeHandle(
    ref,
    () => ({
      jumpTo: (highlight) => {
        if (highlight.anchor.type === "media" && highlight.anchor.seconds != null) {
          setStart(highlight.anchor.seconds);
        }
      },
      clearSelection: () => {},
      noteAnchor: () => ({ type: "media", seconds: null }),
    }),
    [],
  );

  // Clicking into the player moves focus to the iframe; while it has focus, count time.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.activeElement === frameRef.current) onActivity();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [onActivity]);

  if (!id) return <LinkCard source={source} onProgress={onProgress} />;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-black/90 p-0 md:p-6">
      <div className="aspect-video w-full max-w-6xl overflow-hidden md:rounded-lg">
        <iframe
          ref={frameRef}
          key={start ?? "start"}
          title={source.title}
          src={youtubeEmbedUrl(id, start)}
          className="size-full"
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 px-4 pb-4">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => openUrl(source.url ?? "").catch(() => {})}
        >
          <ExternalLink /> Open on YouTube
        </Button>
        <WatchedButton source={source} onProgress={onProgress} />
      </div>
    </div>
  );
}

function WatchedButton({ source, onProgress }: Pick<ReaderProps, "source" | "onProgress">) {
  const [done, setDone] = useState((source.progress ?? 0) >= 1);
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => {
        const next = !done;
        setDone(next);
        onProgress(next ? 1 : 0, {});
      }}
    >
      <CircleCheckBig className={done ? "text-success" : undefined} />
      {done ? "Finished" : "Mark as finished"}
    </Button>
  );
}

/** Web pages open in the system browser; notes about them stay here. */
function LinkCard({ source, onProgress }: Pick<ReaderProps, "source" | "onProgress">) {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-lg space-y-5 rounded-2xl border bg-card p-8 text-center text-card-foreground">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Globe className="size-7" />
        </div>
        <div className="space-y-1">
          <h2 className="font-serif text-xl text-balance">{source.title}</h2>
          <p className="truncate text-sm text-muted-foreground">{source.url}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => openUrl(source.url ?? "").catch(() => {})}>
            <ExternalLink /> Open in browser
          </Button>
          <WatchedButton source={source} onProgress={onProgress} />
        </div>
        <p className="text-xs text-muted-foreground">
          Read it in your browser and keep notes in the panel alongside.
        </p>
      </div>
    </div>
  );
}

export function MediaReader(props: ReaderProps) {
  switch (props.source.kind) {
    case "video":
    case "audio":
      return <FilePlayer {...props} />;
    case "youtube":
      return <YoutubePlayer {...props} />;
    default:
      return <LinkCard source={props.source} onProgress={props.onProgress} />;
  }
}

/** Label for the note composer when the reader is a timed medium. */
export function mediaNoteLabel(source: Source, seconds: number | null): string | undefined {
  if (source.kind !== "video" && source.kind !== "audio") return undefined;
  return seconds == null ? "at the current time" : `at ${formatTimestamp(seconds)}`;
}
