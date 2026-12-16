import {
  BookOpen,
  FilePen,
  FileText,
  FileType,
  FileVideo,
  Globe,
  Headphones,
  Image as ImageIcon,
  type LucideIcon,
  SquarePlay,
} from "lucide-react";
import type { Source, SourceKind } from "@/lib/api";
import { formatBytes } from "@/lib/format";

export const KIND_META: Record<SourceKind, { label: string; icon: LucideIcon }> = {
  pdf: { label: "PDF", icon: FileText },
  epub: { label: "Book", icon: BookOpen },
  text: { label: "Text", icon: FileType },
  markdown: { label: "Markdown", icon: FileType },
  docx: { label: "Word document", icon: FilePen },
  image: { label: "Image", icon: ImageIcon },
  video: { label: "Video", icon: FileVideo },
  audio: { label: "Audio", icon: Headphones },
  youtube: { label: "YouTube", icon: SquarePlay },
  link: { label: "Web page", icon: Globe },
};

/** Kinds whose progress is meaningful to read through. */
export function isReadable(kind: SourceKind): boolean {
  return kind !== "link" && kind !== "image";
}

/** A short descriptive line: author, pages or size. */
export function sourceSubtitle(source: Source): string {
  const parts: string[] = [];
  if (source.author) parts.push(source.author);
  if (source.kind === "pdf" && source.totalUnits) parts.push(`${source.totalUnits} pages`);
  if (source.kind === "youtube" || source.kind === "link") {
    try {
      parts.push(new URL(source.url ?? "").hostname.replace(/^www\./, ""));
    } catch {
      // Not a URL we can parse; leave it out.
    }
  } else if (!parts.length && source.sizeBytes) {
    parts.push(formatBytes(source.sizeBytes));
  }
  return parts.join(" · ") || KIND_META[source.kind].label;
}
