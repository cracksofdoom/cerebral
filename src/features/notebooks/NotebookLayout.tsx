import { ChevronLeft, Layers, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Link, NavLink, Outlet, useParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PageTree, useNewPage } from "@/features/pages/PageTree";
import { usePages } from "@/features/pages/queries";
import { AddSourceMenu, useImportFiles } from "@/features/sources/AddSourceMenu";
import { useSources } from "@/features/sources/queries";
import { SourceList } from "@/features/sources/SourceList";
import { useIsMobile } from "@/hooks/use-media-query";
import type { Notebook } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { notebookColor } from "./appearance";
import { useNotebook } from "./queries";

/** The notebook id from the route; the router only renders this layout when it exists. */
export function useNotebookId(): string {
  const { notebookId } = useParams();
  return notebookId ?? "";
}

function SidebarSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-1">
      <div className="flex h-7 items-center justify-between pr-1 pl-2">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function NotebookSidebar({ notebook }: { notebook: Notebook }) {
  const { data: sources } = useSources(notebook.id);
  const { data: pages } = usePages(notebook.id);
  const newPage = useNewPage(notebook.id);
  const importFiles = useImportFiles(notebook.id);
  const color = notebookColor(notebook.color);

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
      <div className="space-y-2 border-b px-3 pt-3 pb-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-3.5" /> Notebooks
        </Link>
        <Link to={`/notebooks/${notebook.id}`} className="flex items-center gap-2.5">
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-md text-lg",
              color.tint,
            )}
            aria-hidden
          >
            {notebook.icon}
          </span>
          <span className="truncate font-semibold tracking-tight">{notebook.title}</span>
        </Link>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-5 p-2">
          <SidebarSection title="Sources" action={<AddSourceMenu notebookId={notebook.id} />}>
            {sources?.length === 0 ? (
              <button
                type="button"
                onClick={importFiles}
                className="w-full rounded-md border border-dashed px-3 py-3 text-left text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"
              >
                Import a PDF, book, notes or video to start studying.
              </button>
            ) : (
              <SourceList notebookId={notebook.id} />
            )}
          </SidebarSection>

          <SidebarSection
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
            {pages?.length === 0 ? (
              <button
                type="button"
                onClick={() => newPage()}
                className="w-full rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-sidebar-accent"
              >
                <Plus className="mr-1.5 inline size-4" />
                New note
              </button>
            ) : (
              <PageTree notebookId={notebook.id} />
            )}
          </SidebarSection>
        </div>
      </ScrollArea>

      <div className="border-t p-2">
        <NavLink
          to={`/notebooks/${notebook.id}/cards`}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2.5 rounded-md px-2 py-2 text-sm hover:bg-sidebar-accent",
              isActive && "bg-sidebar-accent font-medium",
            )
          }
        >
          <Layers className="size-4 text-muted-foreground" />
          Flashcards
          {notebook.dueCards > 0 && (
            <span className="ml-auto rounded-full bg-primary px-1.5 text-[11px] leading-5 font-semibold text-primary-foreground tabular-nums">
              {notebook.dueCards}
            </span>
          )}
        </NavLink>
      </div>
    </aside>
  );
}

export function NotebookLayout() {
  const notebookId = useNotebookId();
  const { data: notebook, isPending, isError } = useNotebook(notebookId);
  const isMobile = useIsMobile();
  const focusMode = useUi((s) => s.focusMode);

  if (isPending) return <FullScreenSpinner />;
  if (isError || !notebook) {
    return (
      <EmptyState
        icon={ChevronLeft}
        title="Notebook not found"
        className="h-full"
        action={
          <Button asChild variant="outline">
            <Link to="/">Back to your notebooks</Link>
          </Button>
        }
      >
        It may have been deleted.
      </EmptyState>
    );
  }

  return (
    <div className="flex h-full">
      {!isMobile && !focusMode && <NotebookSidebar notebook={notebook} />}
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
