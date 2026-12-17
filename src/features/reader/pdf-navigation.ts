import type { PDFDocumentProxy } from "pdfjs-dist";

/** One entry of a PDF's table of contents (its outline, or bookmarks). */
export interface OutlineEntry {
  key: string;
  title: string;
  /** 1-based page the entry points to, when it points into the document. */
  page: number | null;
  /** The resolved destination, kept to find the exact spot on the page when followed. */
  dest: unknown[] | null;
  /** Expanded when the document first opens, as its author set it. */
  open: boolean;
  items: OutlineEntry[];
}

/** A place in the document: a page, and how far down it (0 at the top, 1 at the bottom). */
export interface PdfTarget {
  page: number;
  offset?: number;
}

type RawOutline = Awaited<ReturnType<PDFDocumentProxy["getOutline"]>>;

async function explicitDestination(
  pdf: PDFDocumentProxy,
  dest: string | unknown[] | null,
): Promise<unknown[] | null> {
  if (!dest) return null;
  if (Array.isArray(dest)) return dest;
  return pdf.getDestination(dest).catch(() => null);
}

async function pageOf(pdf: PDFDocumentProxy, dest: unknown[]): Promise<number | null> {
  const [ref] = dest;
  try {
    if (ref && typeof ref === "object") {
      return (await pdf.getPageIndex(ref as Parameters<PDFDocumentProxy["getPageIndex"]>[0])) + 1;
    }
    if (typeof ref === "number" && Number.isInteger(ref)) return ref + 1;
  } catch {
    // A destination pointing at a page that doesn't exist: show the entry, not a link.
  }
  return null;
}

/**
 * The document's table of contents, with each entry's page resolved. Empty when the PDF has
 * none. Resolving pages up front lets the list show page numbers and mark the current section.
 */
export async function loadOutline(pdf: PDFDocumentProxy): Promise<OutlineEntry[]> {
  const raw: RawOutline | null = await pdf.getOutline().catch(() => null);
  if (!raw?.length) return [];
  let next = 0;
  const convert = async (node: RawOutline[number]): Promise<OutlineEntry> => {
    const key = String(next++);
    const dest = await explicitDestination(pdf, node.dest);
    const [page, items] = await Promise.all([
      dest ? pageOf(pdf, dest) : null,
      Promise.all((node.items as RawOutline).map(convert)),
    ]);
    return {
      key,
      title: node.title.replace(/\s+/g, " ").trim() || "Untitled",
      page,
      dest,
      open: (node.count ?? 0) > 0,
      items,
    };
  };
  return Promise.all(raw.map(convert));
}

/**
 * Where an outline entry leads: its page and, when the destination says so, the height on
 * the page (most books point sections at their heading, part-way down a page).
 */
export async function locate(
  pdf: PDFDocumentProxy,
  entry: OutlineEntry,
): Promise<PdfTarget | null> {
  if (!entry.page) return null;
  const [, mode, ...args] = entry.dest ?? [];
  const name = (mode as { name?: string } | undefined)?.name;
  const top =
    name === "XYZ"
      ? args[1]
      : name === "FitH" || name === "FitBH"
        ? args[0]
        : name === "FitR"
          ? args[3]
          : null;
  if (typeof top !== "number") return { page: entry.page };
  try {
    const viewport = (await pdf.getPage(entry.page)).getViewport({ scale: 1 });
    const [, y] = viewport.convertToViewportPoint(0, top);
    return { page: entry.page, offset: Math.min(1, Math.max(0, y / viewport.height)) };
  } catch {
    return { page: entry.page };
  }
}

/** Entries in reading order, each with the keys of the entries that contain it. */
export function flattenOutline(
  entries: OutlineEntry[],
  ancestors: string[] = [],
): { entry: OutlineEntry; ancestors: string[] }[] {
  return entries.flatMap((entry) => [
    { entry, ancestors },
    ...flattenOutline(entry.items, [...ancestors, entry.key]),
  ]);
}

/** The entry for the section being read: the last one, in reading order, that starts on or before `page`. */
export function currentEntry(
  flat: { entry: OutlineEntry; ancestors: string[] }[],
  page: number,
): { entry: OutlineEntry; ancestors: string[] } | null {
  let found: { entry: OutlineEntry; ancestors: string[] } | null = null;
  for (const item of flat) {
    if (item.entry.page !== null && item.entry.page <= page) found = item;
  }
  return found;
}

/** The printed page labels (i, ii, 1, 2…), or null when the PDF defines none worth showing. */
export async function loadPageLabels(pdf: PDFDocumentProxy): Promise<string[] | null> {
  const labels = await pdf.getPageLabels().catch(() => null);
  if (!labels?.length) return null;
  // Labels identical to the page numbers add nothing.
  return labels.some((label, i) => label !== String(i + 1)) ? labels : null;
}

/** The label to show for a page. */
export function pageLabel(page: number, labels: string[] | null): string {
  return labels?.[page - 1] || String(page);
}

/**
 * The page someone typed. A printed label wins ("45" is the page printed 45, as in a
 * syllabus), then a plain number counts pages from the start. Null when neither matches.
 */
export function parsePageInput(
  input: string,
  total: number,
  labels: string[] | null,
): number | null {
  const text = input.trim().toLowerCase();
  if (!text) return null;
  const byLabel = labels?.findIndex((label) => label.toLowerCase() === text) ?? -1;
  if (byLabel >= 0) return byLabel + 1;
  if (!/^\d+$/.test(text)) return null;
  const page = Number(text);
  return page >= 1 && page <= total ? page : null;
}
