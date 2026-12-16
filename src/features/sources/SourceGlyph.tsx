import { useState } from "react";
import type { Source } from "@/lib/api";
import { fileUrl } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { KIND_META } from "./kinds";

/** A source's kind icon, or a small thumbnail for images. */
export function SourceGlyph({ source, className }: { source: Source; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (source.kind === "image" && source.filePath && !broken) {
    return (
      <img
        src={fileUrl(source.filePath)}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setBroken(true)}
        className={cn("shrink-0 rounded-[3px] bg-muted object-cover ring-1 ring-border", className)}
      />
    );
  }
  const { icon: Icon } = KIND_META[source.kind];
  return <Icon className={cn("shrink-0 text-muted-foreground", className)} aria-hidden />;
}
