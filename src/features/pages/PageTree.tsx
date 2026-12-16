import { ChevronRight, Ellipsis, FileText, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { NavLink, useNavigate, useParams } from "react-router";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NamedIcon } from "@/features/notebooks/icons";
import type { PageSummary } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useCreatePage, useDeletePage, usePages } from "./queries";

export function pageTitle(page: Pick<PageSummary, "title">): string {
  return page.title.trim() || "Untitled";
}

/** Creates a page (optionally under a parent) and opens it. */
export function useNewPage(notebookId: string) {
  const createPage = useCreatePage();
  const navigate = useNavigate();
  return (parentId?: string) =>
    createPage.mutate(
      { notebookId, parentId },
      { onSuccess: (page) => navigate(`/notebooks/${notebookId}/pages/${page.id}`) },
    );
}

interface PageNodeProps {
  page: PageSummary;
  childrenOf: Map<string | null, PageSummary[]>;
  depth: number;
  comfortable: boolean;
}

function PageNode({ page, childrenOf, depth, comfortable }: PageNodeProps) {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const children = childrenOf.get(page.id) ?? [];
  const [expanded, setExpanded] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const newPage = useNewPage(page.notebookId);
  const deletePage = useDeletePage();

  const remove = () =>
    deletePage.mutate(
      { id: page.id, notebookId: page.notebookId },
      {
        onSuccess: () => {
          if (pageId === page.id) navigate(`/notebooks/${page.notebookId}`);
        },
      },
    );

  return (
    <li>
      <div className="group relative flex items-center">
        <NavLink
          to={`/notebooks/${page.notebookId}/pages/${page.id}`}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className={({ isActive }) =>
            cn(
              "flex min-w-0 flex-1 items-center gap-1.5 rounded-md pr-14 text-sm transition-colors hover:bg-sidebar-accent",
              comfortable ? "py-2.5" : "py-1.5",
              isActive && "bg-sidebar-accent font-medium",
            )
          }
        >
          {children.length > 0 ? (
            <button
              type="button"
              aria-label={expanded ? "Collapse" : "Expand"}
              className="-ml-1 rounded p-0.5 text-muted-foreground hover:bg-border"
              onClick={(e) => {
                e.preventDefault();
                setExpanded((v) => !v);
              }}
            >
              <ChevronRight
                className={cn("size-3.5 transition-transform", expanded && "rotate-90")}
              />
            </button>
          ) : (
            <span className="w-[18px]" />
          )}
          <NamedIcon
            icon={page.icon}
            fallback={FileText}
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span className={cn("truncate", !page.title.trim() && "text-muted-foreground")}>
            {pageTitle(page)}
          </span>
        </NavLink>
        <div
          className={cn(
            "absolute right-1 flex items-center",
            !comfortable &&
              "opacity-0 group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100",
          )}
        >
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Add a sub-page"
            className="text-muted-foreground"
            onClick={() => newPage(page.id)}
          >
            <Plus />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Page actions"
                className="text-muted-foreground"
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {expanded && children.length > 0 && (
        <ul>
          {children.map((child) => (
            <PageNode
              key={child.id}
              page={child}
              childrenOf={childrenOf}
              depth={depth + 1}
              comfortable={comfortable}
            />
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this page?"
        description={
          children.length
            ? `“${pageTitle(page)}” and its sub-pages will be deleted.`
            : `“${pageTitle(page)}” will be deleted.`
        }
        confirmLabel="Delete"
        onConfirm={remove}
      />
    </li>
  );
}

export function PageTree({
  notebookId,
  comfortable = false,
}: {
  notebookId: string;
  comfortable?: boolean;
}) {
  const { data: pages } = usePages(notebookId);
  const childrenOf = useMemo(() => {
    const map = new Map<string | null, PageSummary[]>();
    for (const page of pages ?? []) {
      const key = page.parentId ?? null;
      map.set(key, [...(map.get(key) ?? []), page]);
    }
    return map;
  }, [pages]);

  const roots = childrenOf.get(null) ?? [];
  if (!roots.length) return null;
  return (
    <ul className="space-y-px">
      {roots.map((page) => (
        <PageNode
          key={page.id}
          page={page}
          childrenOf={childrenOf}
          depth={0}
          comfortable={comfortable}
        />
      ))}
    </ul>
  );
}
