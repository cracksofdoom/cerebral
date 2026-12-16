/**
 * Anchoring highlights to rendered text.
 *
 * A highlight is stored as its quote plus a short run of the text before it. To find it
 * again we compare *compacted* text (all whitespace removed), because the same passage
 * renders with different line breaks and spacing at every zoom level, font size and
 * screen width, and pdf.js splits lines into separately positioned spans.
 */

const WHITESPACE = /\s/;
export const PREFIX_LENGTH = 32;

export function compact(text: string): string {
  return text.replace(/\s+/g, "");
}

interface CompactIndex {
  /** Every non-whitespace character under the root, in document order. */
  text: string;
  /** For each character of `text`, the text node it came from… */
  nodes: Text[];
  /** …and its offset inside that node. */
  offsets: number[];
}

function indexText(root: Node): CompactIndex {
  const doc = root.ownerDocument ?? document;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const chars: string[] = [];
  const nodes: Text[] = [];
  const offsets: number[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const value = text.data;
    for (let i = 0; i < value.length; i += 1) {
      const ch = value[i] as string;
      if (WHITESPACE.test(ch)) continue;
      chars.push(ch);
      nodes.push(text);
      offsets.push(i);
    }
  }
  return { text: chars.join(""), nodes, offsets };
}

/**
 * Finds `quote` under `root` and returns a DOM range covering it. When the quote occurs
 * more than once, the occurrence whose preceding text ends with `prefix` wins.
 */
export function findQuoteRange(root: Node, quote: string, prefix = ""): Range | null {
  const needle = compact(quote);
  if (!needle) return null;
  const index = indexText(root);
  const wantedPrefix = compact(prefix);

  let chosen = -1;
  for (let at = index.text.indexOf(needle); at !== -1; at = index.text.indexOf(needle, at + 1)) {
    if (chosen === -1) chosen = at;
    if (!wantedPrefix) break;
    const before = index.text.slice(Math.max(0, at - wantedPrefix.length), at);
    if (before === wantedPrefix || (before.length > 0 && wantedPrefix.endsWith(before))) {
      chosen = at;
      break;
    }
  }
  if (chosen === -1) return null;

  const last = chosen + needle.length - 1;
  const startNode = index.nodes[chosen];
  const endNode = index.nodes[last];
  const startOffset = index.offsets[chosen];
  const endOffset = index.offsets[last];
  if (!startNode || !endNode || startOffset === undefined || endOffset === undefined) return null;

  const range = (root.ownerDocument ?? document).createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset + 1);
  return range;
}

/** What to store for a selection inside `root`: a clean quote and its preceding context. */
export function describeSelection(
  root: Node,
  range: Range,
): { quote: string; prefix: string } | null {
  if (!root.contains(range.commonAncestorContainer)) return null;
  const quote = range.toString().replace(/\s+/g, " ").trim();
  if (!quote) return null;
  const before = (root.ownerDocument ?? document).createRange();
  before.setStart(root, 0);
  before.setEnd(range.startContainer, range.startOffset);
  return { quote, prefix: compact(before.toString()).slice(-PREFIX_LENGTH) };
}
