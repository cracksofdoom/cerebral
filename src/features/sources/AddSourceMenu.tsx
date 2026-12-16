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
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "bmp",
  "svg",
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

/** Picks files and imports them; returns a handler suitable for any button. */
export function useImportFiles(notebookId: string) {
  const importSources = useImportSources();
  const navigate = useNavigate();

  return async () => {
    let picked: string | string[] | null;
    try {
      picked = await openDialog({
        multiple: true,
        directory: false,
        title: "Import into notebook",
        // Android pickers filter by MIME type and mishandle many extensions; the backend
        // identifies files by content anyway.
        filters: isMobilePlatform
          ? undefined
          : [{ name: "Documents, images and media", extensions: EXTENSIONS }],
      });
    } catch (error) {
      toast.error(errorMessage(error));
      return;
    }
    const paths = Array.isArray(picked) ? picked : picked ? [picked] : [];
    if (!paths.length) return;

    const id = toast.loading(
      paths.length === 1 ? "Importing…" : `Importing ${paths.length} files…`,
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
                : `Added ${imported.length} sources`,
              {
                id,
                action:
                  imported.length === 1 && first
                    ? {
                        label: "Open",
                        onClick: () => navigate(`/notebooks/${notebookId}/sources/${first.id}`),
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
