import "@blocknote/shadcn/style.css";
import type { PartialBlock } from "@blocknote/core";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { ChevronLeft, FileQuestion, SmilePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { NOTEBOOK_ICONS } from "@/features/notebooks/appearance";
import { useDebouncedCallback } from "@/hooks/use-debounced-callback";
import { useIsMobile } from "@/hooks/use-media-query";
import { useResolvedTheme } from "@/hooks/use-theme";
import type { Page } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { useUi } from "@/stores/ui";
import { usePage, useSavePage } from "./queries";

function parseBlocks(content: string): PartialBlock[] | undefined {
  try {
    const value: unknown = JSON.parse(content);
    return Array.isArray(value) && value.length ? (value as PartialBlock[]) : undefined;
  } catch {
    return undefined;
  }
}

function PageEditor({ page }: { page: Page }) {
  const theme = useResolvedTheme();
  const isMobile = useIsMobile();
  const focusMode = useUi((s) => s.focusMode);
  const save = useSavePage();
  const [title, setTitle] = useState(page.title);
  const [icon, setIcon] = useState(page.icon);
  const [savedAt, setSavedAt] = useState(page.updatedAt);
  const lastSaved = useRef(page.content);

  const editor = useCreateBlockNote({ initialContent: parseBlocks(page.content) });

  const persist = (patch: Parameters<typeof save.mutate>[0]["patch"]) =>
    save.mutate({ id: page.id, patch }, { onSuccess: (summary) => setSavedAt(summary.updatedAt) });

  const saveContent = useDebouncedCallback(() => {
    const content = JSON.stringify(editor.document);
    if (content === lastSaved.current) return;
    lastSaved.current = content;
    persist({ content });
  }, 700);
  const saveTitle = useDebouncedCallback((value: string) => persist({ title: value }), 500);

  // Content changed outside the editor (a highlight was sent here): load it.
  useEffect(() => {
    if (page.content === lastSaved.current) return;
    lastSaved.current = page.content;
    editor.replaceBlocks(editor.document, parseBlocks(page.content) ?? [{ type: "paragraph" }]);
  }, [page.content, editor]);

  return (
    <div className="h-full overflow-y-auto">
      {isMobile && !focusMode && (
        <div
          className="sticky top-0 z-10 flex h-12 items-center justify-between border-b bg-background/95 px-2 backdrop-blur"
          style={{ paddingTop: "var(--safe-top)", boxSizing: "content-box" }}
        >
          <Button asChild variant="ghost" size="sm">
            <Link to={`/notebooks/${page.notebookId}`}>
              <ChevronLeft /> Notebook
            </Link>
          </Button>
          <span className="pr-2 text-xs text-muted-foreground">
            {save.isPending ? "Saving…" : `Saved ${formatRelative(savedAt)}`}
          </span>
        </div>
      )}
      <div className="mx-auto max-w-3xl px-2 pt-10 pb-[40vh] md:px-6 md:pt-16">
        <div className="space-y-3 px-[46px] md:px-[54px]">
          <Popover>
            <PopoverTrigger asChild>
              {icon ? (
                <button
                  type="button"
                  aria-label="Change icon"
                  className="rounded-lg p-1 text-5xl hover:bg-muted"
                >
                  {icon}
                </button>
              ) : (
                <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
                  <SmilePlus /> Add icon
                </Button>
              )}
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto">
              <div className="grid grid-cols-8 gap-1">
                {NOTEBOOK_ICONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Icon ${emoji}`}
                    className="flex size-8 items-center justify-center rounded-md text-lg hover:bg-muted"
                    onClick={() => {
                      setIcon(emoji);
                      persist({ icon: emoji });
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <textarea
            value={title}
            rows={1}
            placeholder="Untitled"
            aria-label="Page title"
            onChange={(e) => {
              const value = e.target.value.replace(/\n/g, "");
              setTitle(value);
              saveTitle(value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                editor.focus();
              }
            }}
            className="field-sizing-content w-full resize-none bg-transparent text-3xl leading-tight font-bold tracking-tight outline-none placeholder:text-muted-foreground/50 md:text-4xl"
          />
          {!isMobile && (
            <p className="text-xs text-muted-foreground">
              {save.isPending ? "Saving…" : `Saved ${formatRelative(savedAt)}`} · Type “/” for
              headings, lists, quotes and more
            </p>
          )}
        </div>
        <div className="mt-6">
          <BlockNoteView
            editor={editor}
            theme={theme}
            onChange={saveContent}
            className="cerebral-editor"
          />
        </div>
      </div>
    </div>
  );
}

export function PageEditorPage() {
  const { pageId = "", notebookId = "" } = useParams();
  const { data: page, isPending, isError } = usePage(pageId);
  if (isPending) return <FullScreenSpinner />;
  if (isError || !page) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="Page not found"
        className="h-full"
        action={
          <Button asChild variant="outline">
            <Link to={`/notebooks/${notebookId}`}>Back to notebook</Link>
          </Button>
        }
      >
        It may have been deleted.
      </EmptyState>
    );
  }
  return <PageEditor key={page.id} page={page} />;
}
