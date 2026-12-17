import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  Copy,
  Ellipsis,
  FolderOpen,
  NotebookPen,
  Pencil,
  SquareArrowOutUpRight,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PromptDialog } from "@/components/PromptDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { errorMessage, type Source } from "@/lib/api";
import { isMobilePlatform, isTauri } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { useDeleteSource, useRenameSource } from "../sources/queries";
import { copyImage, forgetShape, REVEAL_LABEL } from "./images";

/** Opening the file elsewhere needs a desktop file manager and default apps. */
const hasFileManager = isTauri && !isMobilePlatform;

/** Copies an image, saying how it went. */
export function copyWithToast(source: Source) {
  copyImage(source).then(
    () => toast.success("Image copied"),
    (error) => toast.error("Couldn’t copy the image", { description: errorMessage(error) }),
  );
}

interface ImageActionsProps {
  source: Source;
  /**
   * Just before the image is deleted, e.g. for the viewer to move on to the next one. (After
   * would be too late: the image leaves the list, and the viewer with it.)
   */
  onDelete?: () => void;
  className?: string;
}

/** Everything you can do with one image, from the gallery or the viewer. */
export function ImageActions({ source, onDelete, className }: ImageActionsProps) {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const rename = useRenameSource();
  const remove = useDeleteSource();
  const navigate = useNavigate();
  const close = (open: boolean) => !open && setDialog(null);
  const path = source.filePath;

  const notes = source.highlightCount;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${source.title}`}
            className={className}
            onClick={(event) => event.stopPropagation()}
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onSelect={() => navigate(`/notebooks/${source.notebookId}/sources/${source.id}`)}
          >
            <NotebookPen />
            <span className="flex-1">Open with notes</span>
            {notes > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums">{notes}</span>
            )}
          </DropdownMenuItem>
          {hasFileManager && path && (
            <>
              <DropdownMenuItem
                onSelect={() =>
                  openPath(path).catch((error) =>
                    toast.error("Couldn’t open the image", { description: errorMessage(error) }),
                  )
                }
              >
                <SquareArrowOutUpRight /> Open in default app
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  revealItemInDir(path).catch((error) =>
                    toast.error("Couldn’t show the file", { description: errorMessage(error) }),
                  )
                }
              >
                <FolderOpen /> {REVEAL_LABEL}
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => copyWithToast(source)} disabled={!path}>
            <Copy /> Copy image
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("rename")}>
            <Pencil /> Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <PromptDialog
        open={dialog === "rename"}
        onOpenChange={close}
        title="Rename image"
        label="Title"
        initialValue={source.title}
        onSubmit={(title) => rename.mutate({ id: source.id, title })}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={close}
        title="Delete this image?"
        description={
          notes
            ? `“${source.title}” and its ${notes} note${notes === 1 ? "" : "s"} will be removed. Flashcards you made from it are kept.`
            : `“${source.title}” will be removed from this notebook.`
        }
        confirmLabel="Delete"
        onConfirm={() => {
          onDelete?.();
          forgetShape(source.id);
          remove.mutate(source);
        }}
      />
    </>
  );
}

/** The actions button beside a gallery tile's title: on hover, or always without a mouse. */
export const TILE_ACTIONS_CLASS = cn(
  "size-7 text-muted-foreground",
  "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100",
  "[@media(hover:none)]:opacity-100",
);
