import { Ellipsis, Pencil, Target, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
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
import { GoalDialog } from "@/features/goals/GoalDialog";
import type { GoalStatus, Source } from "@/lib/api";
import { cn } from "@/lib/utils";
import { isReadable } from "./kinds";
import { useDeleteSource, useRenameSource } from "./queries";

interface SourceActionsProps {
  source: Source;
  goal?: GoalStatus;
  className?: string;
}

export function SourceActions({ source, goal, className }: SourceActionsProps) {
  const [dialog, setDialog] = useState<"rename" | "goal" | "delete" | null>(null);
  const rename = useRenameSource();
  const remove = useDeleteSource();
  const navigate = useNavigate();
  const { sourceId } = useParams();

  const close = (open: boolean) => !open && setDialog(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Actions for ${source.title}`}
            className={cn("text-muted-foreground", className)}
            onClick={(e) => e.stopPropagation()}
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem onSelect={() => setDialog("rename")}>
            <Pencil /> Rename
          </DropdownMenuItem>
          {isReadable(source.kind) && (
            <DropdownMenuItem onSelect={() => setDialog("goal")}>
              <Target /> {goal ? "Edit reading target" : "Set reading target"}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <PromptDialog
        open={dialog === "rename"}
        onOpenChange={close}
        title="Rename source"
        label="Title"
        initialValue={source.title}
        onSubmit={(title) => rename.mutate({ id: source.id, title })}
      />
      <GoalDialog source={source} status={goal} open={dialog === "goal"} onOpenChange={close} />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={close}
        title="Delete this source?"
        description={`“${source.title}” and its ${source.highlightCount} highlight${source.highlightCount === 1 ? "" : "s"} will be removed. Flashcards you made from it are kept.`}
        confirmLabel="Delete"
        onConfirm={() =>
          remove.mutate(source, {
            onSuccess: () => {
              if (sourceId === source.id) navigate(`/notebooks/${source.notebookId}`);
            },
          })
        }
      />
    </>
  );
}
