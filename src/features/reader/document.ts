import { useQuery } from "@tanstack/react-query";
import { commands, queryKeys, type Source } from "@/lib/api";
import { fileUrl } from "@/lib/platform";

export type ReaderDocument =
  | { format: "plain" | "markdown"; text: string }
  /** Sanitised HTML, safe to insert into the page. */
  | { format: "html"; html: string };

/**
 * Converts a Word document to HTML in the webview. Mammoth keeps the document's structure
 * (headings, lists, tables, emphasis, embedded images as data URIs) and drops its styling, so
 * the reader's typography applies. DOMPurify removes anything executable before display.
 */
async function docxToHtml(source: Source): Promise<string> {
  if (!source.filePath) throw new Error("This document's file is missing.");
  const response = await fetch(fileUrl(source.filePath));
  if (!response.ok) throw new Error("This document's file couldn't be read.");
  const arrayBuffer = await response.arrayBuffer();
  const [{ default: mammoth }, { default: DOMPurify }] = await Promise.all([
    import("mammoth"),
    import("dompurify"),
  ]);
  const result = await mammoth.convertToHtml({ arrayBuffer });
  return DOMPurify.sanitize(result.value, { USE_PROFILES: { html: true } });
}

/** The readable content of a text, Markdown or Word source. */
export function useReaderDocument(source: Source) {
  return useQuery({
    queryKey: queryKeys.sourceText(source.id),
    queryFn: async (): Promise<ReaderDocument> => {
      if (source.kind === "docx") return { format: "html", html: await docxToHtml(source) };
      const text = await commands.readTextSource(source.id);
      return { format: source.kind === "markdown" ? "markdown" : "plain", text };
    },
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}
