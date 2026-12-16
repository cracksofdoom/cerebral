import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commands, type PagePatch, queryKeys } from "@/lib/api";

export function usePages(notebookId: string) {
  return useQuery({
    queryKey: queryKeys.pages(notebookId),
    queryFn: () => commands.listPages(notebookId),
  });
}

export function usePage(id: string) {
  return useQuery({
    queryKey: queryKeys.page(id),
    queryFn: () => commands.getPage(id),
    // The open editor is the source of truth; only explicit invalidation reloads it.
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });
}

export function useCreatePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ notebookId, parentId }: { notebookId: string; parentId?: string | null }) =>
      commands.createPage(notebookId, parentId ?? null, null),
    onSuccess: (page) => {
      queryClient.setQueryData(queryKeys.page(page.id), page);
      queryClient.invalidateQueries({ queryKey: queryKeys.pages(page.notebookId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.notebooks });
    },
  });
}

/** Saves edits from the open editor. Does not reload the page it came from. */
export function useSavePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: PagePatch }) => commands.updatePage(id, patch),
    onSuccess: (summary, { patch }) => {
      if (patch.title !== undefined) {
        queryClient.invalidateQueries({ queryKey: queryKeys.pages(summary.notebookId) });
      }
    },
  });
}

export function useDeletePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; notebookId: string }) => commands.deletePage(id),
    onSuccess: (_, { notebookId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.pages(notebookId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.notebooks });
    },
  });
}
