import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  commands,
  type Highlight,
  type HighlightInput,
  type HighlightPatch,
  queryKeys,
} from "@/lib/api";

export function useHighlights(sourceId: string) {
  return useQuery({
    queryKey: queryKeys.highlights(sourceId),
    queryFn: () => commands.listHighlights(sourceId),
  });
}

export function useNotebookHighlights(notebookId: string) {
  return useQuery({
    queryKey: queryKeys.notebookHighlights(notebookId),
    queryFn: () => commands.listNotebookHighlights(notebookId),
  });
}

function useInvalidateHighlights() {
  const queryClient = useQueryClient();
  return (sourceId: string) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.highlights(sourceId) });
    queryClient.invalidateQueries({ queryKey: ["highlights", "notebook"] });
    queryClient.invalidateQueries({ queryKey: ["sources"] });
  };
}

export function useCreateHighlight() {
  const invalidate = useInvalidateHighlights();
  return useMutation({
    mutationFn: (input: HighlightInput) => commands.createHighlight(input),
    onSuccess: (highlight) => invalidate(highlight.sourceId),
  });
}

export function useUpdateHighlight() {
  const invalidate = useInvalidateHighlights();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: HighlightPatch }) =>
      commands.updateHighlight(id, patch),
    onSuccess: (highlight) => invalidate(highlight.sourceId),
  });
}

export function useDeleteHighlight() {
  const invalidate = useInvalidateHighlights();
  return useMutation({
    mutationFn: (highlight: Highlight) => commands.deleteHighlight(highlight.id),
    onSuccess: (_, highlight) => invalidate(highlight.sourceId),
  });
}
