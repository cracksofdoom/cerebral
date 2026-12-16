import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { Link, Outlet, useParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { FullScreenSpinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { useNewPage } from "@/features/pages/PageTree";
import { useImportFiles } from "@/features/sources/AddSourceMenu";
import { LinkDialog } from "@/features/sources/LinkDialog";
import { useCommand } from "@/lib/app-commands";
import { useNotebook } from "./queries";

/** The notebook id from the route; the router only renders this layout when it exists. */
export function useNotebookId(): string {
  const { notebookId } = useParams();
  return notebookId ?? "";
}

export function NotebookLayout() {
  const notebookId = useNotebookId();
  const { data: notebook, isPending, isError } = useNotebook(notebookId);
  const newPage = useNewPage(notebookId);
  const importFiles = useImportFiles(notebookId);
  const [addingLink, setAddingLink] = useState(false);
  const ready = notebook !== undefined;
  useCommand("new-note", () => newPage(), ready);
  useCommand("import-files", importFiles, ready);
  useCommand("add-link", () => setAddingLink(true), ready);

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
    <>
      <Outlet />
      <LinkDialog notebookId={notebook.id} open={addingLink} onOpenChange={setAddingLink} />
    </>
  );
}
