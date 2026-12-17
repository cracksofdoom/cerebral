import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { FileUp, Link2, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { galleryPath, IMAGE_EXTENSIONS } from "@/features/gallery/images";
import { errorMessage } from "@/lib/api";
import { isMobilePlatform } from "@/lib/platform";
import { LinkDialog } from "./LinkDialog";
import { useImportSources } from "./queries";

const EXTENSIONS = [
  "pdf",
  "epub",
  "txt",
  "md",
  "markdown",
  "docx",
  ...IMAGE_EXTENSIONS,
  "mp4",
  "m4v",
  "mov",
  "webm",
  "mkv",
  "mp3",
  "m4a",
  "aac",
  "wav",
  "ogg",
  "flac",
];

interface ImportOptions {
  /** Images only, for the gallery: the picker shows images, and results open there. */
  images?: boolean;
}

/** Imports files by path, reporting progress and the outcome as toasts. */
export function useImportPaths(notebookId: string, { images = false }: ImportOptions = {}) {
  const importSources = useImportSources();
  const navigate = useNavigate();

  return (paths: string[]) => {
    if (!paths.length) return;
    const noun = images ? "images" : "files";
    const id = toast.loading(
      paths.length === 1 ? "Importing…" : `Importing ${paths.length} ${noun}…`,
    );
    importSources.mutate(
      { notebookId, paths },
      {
        onSuccess: ({ imported, failed }) => {
          const first = imported[0];
          if (imported.length) {
            toast.success(
              imported.length === 1 && first
                ? `Added “${first.title}”`
                : `Added ${imported.length} ${images ? "images" : "sources"}`,
              {
                id,
                action:
                  imported.length === 1 && first
                    ? {
                        label: "Open",
                        onClick: () =>
                          navigate(
                            first.kind === "image"
                              ? galleryPath(notebookId, first.id)
                              : `/notebooks/${notebookId}/sources/${first.id}`,
                          ),
                      }
                    : undefined,
              },
            );
          } else {
            toast.dismiss(id);
          }
          for (const failure of failed) toast.error(failure.message, { description: failure.name });
        },
        onError: () => toast.dismiss(id),
      },
    );
  };
}

/** Picks files and imports them; returns a handler suitable for any button. */
export function useImportFiles(notebookId: string, { images = false }: ImportOptions = {}) {
  const importPaths = useImportPaths(notebookId, { images });

  return async () => {
    let picked: string | string[] | null;
    try {
      picked = await openDialog({
        multiple: true,
        directory: false,
        title: images ? "Add images to notebook" : "Import into notebook",
        // Android pickers filter by MIME type and mishandle many extensions; the backend
        // identifies files by content anyway.
        filters: isMobilePlatform
          ? undefined
          : images
            ? [{ name: "Images", extensions: IMAGE_EXTENSIONS }]
            : [{ name: "Documents, images and media", extensions: EXTENSIONS }],
      });
    } catch (error) {
      toast.error(errorMessage(error));
      return;
    }
    importPaths(Array.isArray(picked) ? picked : picked ? [picked] : []);
  };
}

export function AddSourceMenu({
  notebookId,
  trigger,
  align = "end",
  compact = false,
}: {
  notebookId: string;
  trigger?: ReactNode;
  align?: "start" | "end";
  /** A smaller trigger, for section headers. */
  compact?: boolean;
}) {
  const importFiles = useImportFiles(notebookId);
  const [linkOpen, setLinkOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {trigger ?? (
            <Button
              variant="ghost"
              size={compact ? "icon-xs" : "icon-sm"}
              aria-label="Add a source"
              className={compact ? "text-muted-foreground" : undefined}
            >
              <Plus />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} className="w-60">
          <DropdownMenuItem onSelect={importFiles}>
            <FileUp />
            <div className="grid">
              <span>Import files</span>
              <span className="text-xs text-muted-foreground">
                PDF, EPUB, Word, images, video, audio
              </span>
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setLinkOpen(true)}>
            <Link2 />
            <div className="grid">
              <span>Add a link</span>
              <span className="text-xs text-muted-foreground">YouTube or any web page</span>
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LinkDialog notebookId={notebookId} open={linkOpen} onOpenChange={setLinkOpen} />
    </>
  );
}
