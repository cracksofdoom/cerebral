import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  Highlighter,
  ImagePlus,
  Images,
  Layers,
  Link2,
  Pencil,
  Plus,
  Target,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { Shelf } from "@/components/Shelf";
import { Button } from "@/components/ui/button";
import { galleryPath, isImage, learnShape } from "@/features/gallery/images";
import { GoalBadge } from "@/features/goals/GoalBadge";
import { useGoalStatuses } from "@/features/goals/queries";
import { HIGHLIGHT_SWATCH } from "@/features/highlights/colors";
import { useNotebookHighlights } from "@/features/highlights/queries";
import { PageTree, useNewPage } from "@/features/pages/PageTree";
import { usePages } from "@/features/pages/queries";
import { AddSourceMenu, useImportFiles } from "@/features/sources/AddSourceMenu";
import { KIND_META } from "@/features/sources/kinds";
import { LinkDialog } from "@/features/sources/LinkDialog";
import { useSources } from "@/features/sources/queries";
import { SourceList } from "@/features/sources/SourceList";
import { useIsMobile } from "@/hooks/use-media-query";
import { formatPercent, formatRelative } from "@/lib/format";
import { SCREEN } from "@/lib/layout";
import { fileUrl } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { notebookColor } from "./appearance";
import { NamedIcon } from "./icons";
import { NotebookDialog } from "./NotebookDialog";
import { useNotebookId } from "./NotebookLayout";
import { useNotebook } from "./queries";

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function GetStarted({ notebookId }: { notebookId: string }) {
  const importFiles = useImportFiles(notebookId);
  const addImages = useImportFiles(notebookId, { images: true });
  const newPage = useNewPage(notebookId);
  const [linkOpen, setLinkOpen] = useState(false);
  const options = [
    {
      icon: FileUp,
      title: "Import files",
      text: "PDFs, EPUB books, Word documents, text notes, lecture videos and audio.",
      onClick: importFiles,
    },
    {
      icon: ImagePlus,
      title: "Add images",
      text: "Diagrams, slides and whiteboard photos, gathered in a gallery.",
      onClick: addImages,
    },
    {
      icon: Link2,
      title: "Add a YouTube video or link",
      text: "Watch inside Cerebral and keep time-stamped notes.",
      onClick: () => setLinkOpen(true),
    },
    {
      icon: Pencil,
      title: "Write a note",
      text: "A blank page for summaries, outlines and questions.",
      onClick: () => newPage(),
    },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-4">
      {options.map(({ icon: Icon, title, text, onClick }) => (
        <button
          key={title}
          type="button"
          onClick={onClick}
          className="flex flex-col gap-2 rounded-xl border border-dashed bg-card p-5 text-left transition-colors hover:border-primary/50"
        >
          <Icon className="size-5 text-primary" />
          <span className="font-medium">{title}</span>
          <span className="text-sm text-muted-foreground">{text}</span>
        </button>
      ))}
      <LinkDialog notebookId={notebookId} open={linkOpen} onOpenChange={setLinkOpen} />
    </div>
  );
}

function ReadingTargets({ notebookId }: { notebookId: string }) {
  const { data: goals } = useGoalStatuses(notebookId);
  const { data: sources } = useSources(notebookId);
  const rows = (goals ?? [])
    .map((goal) => ({ goal, source: sources?.find((s) => s.id === goal.sourceId) }))
    .filter((row) => row.source);
  if (!rows.length) return null;

  return (
    <Section title="Reading targets">
      <ul className="grid gap-3 @3xl:grid-cols-2 @6xl:grid-cols-3">
        {rows.map(({ goal, source }) =>
          source ? (
            <li key={source.id}>
              <Link
                to={`/notebooks/${notebookId}/sources/${source.id}`}
                className="flex h-full items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:bg-muted/50"
              >
                <Target className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-sm font-medium">{source.title}</p>
                  <GoalBadge status={goal} totalPages={source.totalUnits} />
                </div>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {formatPercent(source.progress)}
                </span>
              </Link>
            </li>
          ) : null,
        )}
      </ul>
    </Section>
  );
}

/** The newest images, a step into the gallery. */
function ImagesPreview({ notebookId }: { notebookId: string }) {
  const { data: sources } = useSources(notebookId);
  const images = sources?.filter(isImage) ?? [];
  if (!images.length) return null;

  return (
    <Shelf
      title="Images"
      className="space-y-2"
      action={
        <Button asChild variant="ghost" size="sm" className="-mr-2 text-muted-foreground">
          <Link to={galleryPath(notebookId)}>
            {images.length > 1 ? `All ${images.length}` : "Open gallery"}
            <ChevronRight />
          </Link>
        </Button>
      }
      items={images.slice(0, 12)}
      keyOf={(image) => image.id}
      // Every tile the same shape, cropped to fill, so the row reads as one even strip; the
      // gallery shows each image whole.
      render={(image) => (
        <Link
          to={galleryPath(notebookId, image.id)}
          state={{ viewer: true }}
          className="group block rounded-lg ring-offset-2 ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-muted after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:ring-1 after:ring-foreground/8 after:ring-inset">
            {image.filePath && (
              <img
                src={fileUrl(image.filePath)}
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
                onLoad={(event) => learnShape(image.id, event.currentTarget)}
                className="size-full object-cover"
              />
            )}
          </span>
          <span className="mt-1.5 block truncate px-0.5 text-xs text-muted-foreground group-hover:text-foreground">
            {image.title}
          </span>
        </Link>
      )}
      sizing="[--shelf-gap:0.5rem] [--shelf-per:2] @lg:[--shelf-per:3] @2xl:[--shelf-per:4] @4xl:[--shelf-per:5] @6xl:[--shelf-per:6]"
    />
  );
}

function RecentHighlights({ notebookId }: { notebookId: string }) {
  const { data: highlights } = useNotebookHighlights(notebookId);
  const recent = (highlights ?? []).slice(0, 6);
  if (!recent.length) return null;
  return (
    <Section title="Recent highlights & notes">
      <ul className="grid gap-3 @2xl:grid-cols-2 @6xl:grid-cols-3">
        {recent.map((highlight) => {
          const { icon: Icon } = KIND_META[highlight.sourceKind];
          return (
            <li key={highlight.id}>
              <Link
                to={`/notebooks/${notebookId}/sources/${highlight.sourceId}?highlight=${highlight.id}`}
                className="flex h-full flex-col gap-2 rounded-xl border bg-card p-4 hover:border-primary/40"
              >
                {highlight.quote && (
                  <blockquote
                    className={cn(
                      "line-clamp-4 border-l-[3px] pl-3 font-serif text-[15px] leading-relaxed",
                      HIGHLIGHT_SWATCH[highlight.color].border,
                    )}
                  >
                    {highlight.quote}
                  </blockquote>
                )}
                {highlight.note && <p className="line-clamp-3 text-sm">{highlight.note}</p>}
                <p className="mt-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Icon className="size-3.5" />
                  <span className="truncate">{highlight.sourceTitle}</span>
                  <span>· {formatRelative(highlight.createdAt)}</span>
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function NotebookOverview() {
  const notebookId = useNotebookId();
  const { data: notebook } = useNotebook(notebookId);
  const { data: sources } = useSources(notebookId);
  const { data: pages } = usePages(notebookId);
  const { data: highlights } = useNotebookHighlights(notebookId);
  const newPage = useNewPage(notebookId);
  const isMobile = useIsMobile();
  const [editing, setEditing] = useState(false);
  if (!notebook) return null;

  const empty = sources?.length === 0 && pages?.length === 0;
  const documents = sources?.filter((source) => !isImage(source));
  const color = notebookColor(notebook.color);

  return (
    <div className="h-full overflow-y-auto">
      <div className={cn(SCREEN, "space-y-8 pt-[calc(1.5rem+var(--safe-top))] pb-12 md:pt-4")}>
        <header className="space-y-4">
          {isMobile && (
            <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
              <ChevronLeft className="size-4" /> Notebooks
            </Link>
          )}
          <div className="flex items-start gap-4">
            <span
              className={cn(
                "flex size-14 shrink-0 items-center justify-center rounded-xl",
                color.tint,
                color.text,
              )}
              aria-hidden
            >
              <NamedIcon icon={notebook.icon} className="size-7" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <h1 className="text-2xl font-semibold tracking-tight text-balance">
                {notebook.title}
              </h1>
              {notebook.description && (
                <p className="text-muted-foreground">{notebook.description}</p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Edit notebook"
              onClick={() => setEditing(true)}
            >
              <Pencil />
            </Button>
          </div>
          {!empty && (
            <div className="flex flex-wrap gap-2">
              <AddSourceMenu
                notebookId={notebookId}
                align="start"
                trigger={
                  <Button variant="outline" size="sm">
                    <Plus /> Add source
                  </Button>
                }
              />
              <Button variant="outline" size="sm" onClick={() => newPage()}>
                <Pencil /> New note
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to={galleryPath(notebookId)}>
                  <Images /> Images
                </Link>
              </Button>
              <Button asChild size="sm" variant={notebook.dueCards ? "default" : "outline"}>
                <Link
                  to={
                    notebook.dueCards
                      ? `/review?notebook=${notebookId}`
                      : `/notebooks/${notebookId}/cards`
                  }
                >
                  <Layers />
                  {notebook.dueCards ? `Review ${notebook.dueCards} due` : "Flashcards"}
                </Link>
              </Button>
            </div>
          )}
        </header>

        {empty ? (
          <Section title="Add something to study">
            <GetStarted notebookId={notebookId} />
          </Section>
        ) : (
          <>
            {isMobile && (
              <>
                <Section title="Sources" action={<AddSourceMenu notebookId={notebookId} />}>
                  {documents?.length ? (
                    <div className="rounded-xl border bg-card p-1">
                      <SourceList notebookId={notebookId} comfortable />
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No sources yet.</p>
                  )}
                </Section>
                <Section
                  title="Notes"
                  action={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="New note"
                      onClick={() => newPage()}
                    >
                      <Plus />
                    </Button>
                  }
                >
                  {pages?.length ? (
                    <div className="rounded-xl border bg-card p-1">
                      <PageTree notebookId={notebookId} comfortable />
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No notes yet.</p>
                  )}
                </Section>
              </>
            )}
            <ImagesPreview notebookId={notebookId} />
            <ReadingTargets notebookId={notebookId} />
            <RecentHighlights notebookId={notebookId} />
            {!isMobile && highlights?.length === 0 && (
              <EmptyState
                icon={Highlighter}
                title="Read, mark, recall"
                className="rounded-xl border border-dashed py-8"
              >
                Open a source from the sidebar. Select text to highlight it, attach a note or turn
                it into a flashcard; set a reading target from the source’s menu.
              </EmptyState>
            )}
          </>
        )}
      </div>
      <NotebookDialog open={editing} onOpenChange={setEditing} notebook={notebook} />
    </div>
  );
}
