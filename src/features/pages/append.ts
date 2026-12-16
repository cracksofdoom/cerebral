import { commands, type Highlight } from "@/lib/api";
import { formatTimestamp } from "@/lib/format";

/** Where a highlight sits, for citations: "p. 12", "at 3:21", or nothing. */
export function highlightLocation(highlight: Pick<Highlight, "anchor">): string | null {
  const { anchor } = highlight;
  if (anchor.type === "pdf") return `p. ${anchor.page}`;
  if (anchor.type === "media" && anchor.seconds != null) return formatTimestamp(anchor.seconds);
  return null;
}

/**
 * Appends a highlight to a note page as a quote with a citation (and the note, if any).
 * Blocks are written in BlockNote's partial-block format, which the editor accepts.
 */
export async function appendHighlightToPage(pageId: string, highlight: Highlight): Promise<void> {
  const page = await commands.getPage(pageId);
  let blocks: unknown[] = [];
  try {
    const parsed: unknown = JSON.parse(page.content);
    if (Array.isArray(parsed)) blocks = parsed;
  } catch {
    // Unreadable content: start from an empty document rather than lose the highlight.
  }
  const location = highlightLocation(highlight);
  const citation = `— ${highlight.sourceTitle}${location ? `, ${location}` : ""}`;
  const added: unknown[] = [];
  if (highlight.quote) added.push({ type: "quote", content: highlight.quote });
  if (highlight.note) added.push({ type: "paragraph", content: highlight.note });
  added.push({
    type: "paragraph",
    content: [{ type: "text", text: citation, styles: { italic: true, textColor: "gray" } }],
  });
  await commands.updatePage(pageId, { content: JSON.stringify([...blocks, ...added]) });
}
