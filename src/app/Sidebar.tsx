import { CalendarDays, ChevronLeft, Images, Layers, PanelLeft, Plus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { NavLink, useMatch } from "react-router";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { galleryPath, isImage } from "@/features/gallery/images";
import { notebookColor } from "@/features/notebooks/appearance";
import { NamedIcon } from "@/features/notebooks/icons";
import { useNotebook, useNotebooks } from "@/features/notebooks/queries";
import { PageTree, useNewPage } from "@/features/pages/PageTree";
import { usePages } from "@/features/pages/queries";
import { AddSourceMenu, useImportFiles } from "@/features/sources/AddSourceMenu";
import { useSources } from "@/features/sources/queries";
import { SourceList } from "@/features/sources/SourceList";
import { useStudyOverview } from "@/features/stats/queries";
import type { Notebook } from "@/lib/api";
import { dispatchCommand } from "@/lib/app-commands";
import { isMac } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { AppearancePicker } from "./AppearancePicker";
import { sidebarHeaderStyle } from "./chrome";

const TOGGLE_SHORTCUT = isMac ? "⌃⌘S" : "Ctrl+\\";

/** The sidebar button: in the sidebar's top bar, or floating at the same spot when hidden. */
export function SidebarToggle({
  visible,
  className,
  style,
}: {
  visible: boolean;
  className?: string;
  style?: ComponentProps<"button">["style"];
}) {
  const label = visible ? "Hide sidebar" : "Show sidebar";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-expanded={visible}
          className={cn("text-muted-foreground", className)}
          style={style}
          onClick={() => dispatchCommand("toggle-sidebar")}
        >
          <PanelLeft />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label} <span className="ml-1 opacity-60">{TOGGLE_SHORTCUT}</span>
      </TooltipContent>
    </Tooltip>
  );
}

const ROW =
  "flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent";
const ROW_ACTIVE = "bg-sidebar-accent font-medium text-sidebar-accent-foreground";

function Count({ value, strong = false }: { value: number; strong?: boolean }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        "ml-auto shrink-0 text-xs tabular-nums",
        strong
          ? "rounded-full bg-primary px-1.5 leading-5 font-semibold text-primary-foreground"
          : "text-muted-foreground",
      )}
    >
      {value > 999 ? "999+" : value}
    </span>
  );
}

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
    <section className="space-y-0.5">
      <div className="flex h-7 items-center justify-between pr-0.5 pl-2">
        <h2 className="text-xs font-semibold text-muted-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function NotebookBadge({ notebook, size = "sm" }: { notebook: Notebook; size?: "sm" | "md" }) {
  const color = notebookColor(notebook.color);
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md",
        size === "md" ? "size-7" : "size-5",
        color.tint,
        color.text,
      )}
    >
      <NamedIcon icon={notebook.icon} className={size === "md" ? "size-4" : "size-3"} />
    </span>
  );
}

/** Today, Review and the list of notebooks. */
function LibraryNav() {
  const { data: overview } = useStudyOverview();
  const { data: notebooks } = useNotebooks();

  return (
    <div className="space-y-5 p-2">
      <nav aria-label="Main" className="space-y-px">
        <NavLink to="/" end className={({ isActive }) => cn(ROW, isActive && ROW_ACTIVE)}>
          <CalendarDays className="size-4 text-muted-foreground" />
          Today
        </NavLink>
        <NavLink to="/review" className={({ isActive }) => cn(ROW, isActive && ROW_ACTIVE)}>
          <Layers className="size-4 text-muted-foreground" />
          Review
          <Count value={overview?.dueCards ?? 0} strong />
        </NavLink>
      </nav>

      <Section
        title="Notebooks"
        action={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="New notebook"
            className="text-muted-foreground"
            onClick={() => dispatchCommand("new-notebook")}
          >
            <Plus />
          </Button>
        }
      >
        <ul className="space-y-px">
          {notebooks?.map((notebook) => (
            <li key={notebook.id}>
              <NavLink
                to={`/notebooks/${notebook.id}`}
                className={({ isActive }) => cn(ROW, isActive && ROW_ACTIVE)}
              >
                <NotebookBadge notebook={notebook} />
                <span className="min-w-0 flex-1 truncate">{notebook.title}</span>
                <Count value={notebook.dueCards} />
              </NavLink>
            </li>
          ))}
        </ul>
        {notebooks?.length === 0 && (
          <button
            type="button"
            onClick={() => dispatchCommand("new-notebook")}
            className={cn(ROW, "w-full text-muted-foreground")}
          >
            <Plus className="size-4" />
            New notebook
          </button>
        )}
      </Section>
    </div>
  );
}

/** One notebook: its flashcards, images, sources and notes. */
function NotebookNav({ notebookId }: { notebookId: string }) {
  const { data: notebook } = useNotebook(notebookId);
  const { data: sources } = useSources(notebookId);
  const { data: pages } = usePages(notebookId);
  const newPage = useNewPage(notebookId);
  const importFiles = useImportFiles(notebookId);
  // An image open with its notes still belongs to the gallery.
  const openSourceId = useMatch("/notebooks/:notebookId/sources/:sourceId")?.params.sourceId;
  if (!notebook) return null;

  const imageCount = sources?.filter(isImage).length ?? 0;
  const documentCount = sources ? sources.length - imageCount : undefined;
  const inGallery = sources?.some((source) => source.id === openSourceId && isImage(source));

  return (
    <div className="space-y-5 p-2">
      <div className="space-y-1">
        <NavLink to="/" className={cn(ROW, "h-7 gap-1 text-muted-foreground")}>
          <ChevronLeft className="size-4" />
          All notebooks
        </NavLink>
        <NavLink
          to={`/notebooks/${notebook.id}`}
          end
          className={({ isActive }) => cn(ROW, "h-10 font-semibold", isActive && ROW_ACTIVE)}
        >
          <NotebookBadge notebook={notebook} size="md" />
          <span className="min-w-0 flex-1 truncate tracking-tight">{notebook.title}</span>
        </NavLink>
        <NavLink
          to={`/notebooks/${notebook.id}/cards`}
          className={({ isActive }) => cn(ROW, isActive && ROW_ACTIVE)}
        >
          <Layers className="size-4 text-muted-foreground" />
          Flashcards
          <Count value={notebook.dueCards} strong />
        </NavLink>
        <NavLink
          to={galleryPath(notebook.id)}
          className={({ isActive }) => cn(ROW, (isActive || inGallery) && ROW_ACTIVE)}
        >
          <Images className="size-4 text-muted-foreground" />
          Images
          <Count value={imageCount} />
        </NavLink>
      </div>

      <Section title="Sources" action={<AddSourceMenu notebookId={notebook.id} compact />}>
        {documentCount === 0 ? (
          <button
            type="button"
            onClick={importFiles}
            className="w-full rounded-md border border-dashed px-3 py-3 text-left text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"
          >
            Import a PDF, book, Word document or video to start studying.
          </button>
        ) : (
          <SourceList notebookId={notebook.id} />
        )}
      </Section>

      <Section
        title="Notes"
        action={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="New note"
            className="text-muted-foreground"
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
            className={cn(ROW, "w-full text-muted-foreground")}
          >
            <Plus className="size-4" />
            New note
          </button>
        ) : (
          <PageTree notebookId={notebook.id} />
        )}
      </Section>
    </div>
  );
}

/**
 * The app's one sidebar. At the top level it lists Today, Review and the notebooks; inside a
 * notebook it lists that notebook's flashcards, sources and notes, with a way back. Two
 * levels at most, nothing critical at the bottom, and it can be hidden (HIG, Sidebars). The
 * footer holds the appearance setting, which is also under View > Appearance on macOS.
 */
export function Sidebar() {
  const match = useMatch("/notebooks/:notebookId/*");
  const notebookId = match?.params.notebookId;

  return (
    <aside
      aria-label="Sidebar"
      className="flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <div
        data-tauri-drag-region
        className="flex h-13 shrink-0 items-center"
        style={sidebarHeaderStyle}
      >
        <SidebarToggle visible />
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {notebookId ? <NotebookNav notebookId={notebookId} /> : <LibraryNav />}
      </ScrollArea>
      <div className="flex h-11 shrink-0 items-center justify-between border-t border-sidebar-border pr-2 pl-4">
        <span className="text-xs text-muted-foreground">Appearance</span>
        <AppearancePicker />
      </div>
    </aside>
  );
}
