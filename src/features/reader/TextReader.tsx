import { openUrl } from "@tauri-apps/plugin-opener";
import { FileType } from "lucide-react";
import {
  type CSSProperties,
  type MouseEvent,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { errorMessage, parseLocation } from "@/lib/api";
import { clearAllScopes, highlightAt, paintScope } from "@/lib/highlight-painter";
import { describeSelection, findQuoteRange } from "@/lib/text-anchor";
import { usePreferences } from "@/stores/preferences";
import { type ReaderDocument, useReaderDocument } from "./document";
import { clearDocumentSelection, type ReaderProps } from "./types";
import { useDomSelection } from "./use-dom-selection";

const SCOPE = "text";

function Plain({ text }: { text: string }) {
  const paragraphs = useMemo(
    () =>
      text
        .split(/\r?\n\s*\r?\n/)
        .map((p) => p.trim())
        .filter(Boolean),
    [text],
  );
  return (
    <>
      {paragraphs.map((paragraph, i) => (
        // Paragraphs have no identity beyond their position in an immutable text.
        // biome-ignore lint/suspicious/noArrayIndexKey: static content
        <p key={i} className="whitespace-pre-line">
          {paragraph}
        </p>
      ))}
    </>
  );
}

function Content({ document }: { document: ReaderDocument }) {
  switch (document.format) {
    case "markdown":
      return <Markdown remarkPlugins={[remarkGfm]}>{document.text}</Markdown>;
    case "plain":
      return <Plain text={document.text} />;
    case "html":
      // Sanitised with DOMPurify in useReaderDocument.
      // biome-ignore lint/security/noDangerouslySetInnerHtml: converted Word document, sanitised
      return <div dangerouslySetInnerHTML={{ __html: document.html }} />;
  }
}

/** Reads plain text, Markdown and Word documents. */
export function TextReader({
  source,
  highlights,
  onProgress,
  onSelection,
  onHighlightClick,
  ref,
}: ReaderProps) {
  const { data: text, isPending, error } = useReaderDocument(source);
  const fontSize = usePreferences((s) => s.fontSize);
  const lineHeight = usePreferences((s) => s.lineHeight);
  const scrollRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const restored = useRef(false);
  const savedScroll = useRef(parseLocation<{ scroll: number }>(source.location).scroll ?? 0);

  // Restore the reading position once the text is laid out.
  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root || text === undefined || restored.current) return;
    root.scrollTop = savedScroll.current * (root.scrollHeight - root.clientHeight);
    restored.current = true;
  }, [text]);

  useEffect(() => {
    const article = articleRef.current;
    if (!article || text === undefined) return;
    const items = highlights.flatMap((h) => {
      if (h.anchor.type !== "text" || !h.quote) return [];
      const range = findQuoteRange(article, h.quote, h.anchor.prefix);
      return range ? [{ id: h.id, color: h.color, range }] : [];
    });
    paintScope(SCOPE, items);
  }, [highlights, text]);

  useEffect(() => () => clearAllScopes(), []);

  useImperativeHandle(
    ref,
    () => ({
      jumpTo: (highlight) => {
        const article = articleRef.current;
        const root = scrollRef.current;
        if (!article || !root || highlight.anchor.type !== "text") return;
        const range = findQuoteRange(article, highlight.quote, highlight.anchor.prefix);
        if (!range) return;
        const top = range.getBoundingClientRect().top - root.getBoundingClientRect().top;
        root.scrollTo({ top: root.scrollTop + top - root.clientHeight / 3, behavior: "smooth" });
      },
      clearSelection: clearDocumentSelection,
      noteAnchor: () => ({ type: "note" }),
    }),
    [],
  );

  useDomSelection(
    scrollRef,
    (range) => {
      const article = articleRef.current;
      const described = article ? describeSelection(article, range) : null;
      if (!described) return null;
      return {
        quote: described.quote,
        anchor: { type: "text", prefix: described.prefix },
        rect: range.getBoundingClientRect(),
      };
    },
    onSelection,
  );

  const onScroll = () => {
    const root = scrollRef.current;
    if (!root || !restored.current) return;
    const max = root.scrollHeight - root.clientHeight;
    const fraction = max > 0 ? root.scrollTop / max : 1;
    onProgress(fraction >= 0.995 ? 1 : fraction, { scroll: fraction });
  };

  const onClick = (event: MouseEvent) => {
    const link = (event.target as HTMLElement).closest("a");
    if (link?.href) {
      event.preventDefault();
      openUrl(link.href).catch(() => {});
      return;
    }
    if (!window.getSelection()?.isCollapsed) return;
    const hit = highlightAt(event.clientX, event.clientY);
    if (hit) onHighlightClick(hit.id);
  };

  if (isPending) return <FullScreenSpinner />;
  if (error || text === undefined) {
    return (
      <EmptyState icon={FileType} title="This document couldn’t be opened" className="h-full">
        {errorMessage(error)}
      </EmptyState>
    );
  }

  const style = {
    "--reader-font-size": `${fontSize}px`,
    "--reader-line-height": lineHeight,
  } as CSSProperties;

  return (
    <div ref={scrollRef} onScroll={onScroll} className="scrollbar-thin h-full overflow-y-auto">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: link and highlight clicks; links stay keyboard-focusable */}
      <article
        ref={articleRef}
        onClick={onClick}
        style={style}
        className="prose-reader mx-auto max-w-[68ch] px-6 pt-10 pb-[40vh] md:px-8 md:pt-16"
      >
        <Content document={text} />
      </article>
    </div>
  );
}
