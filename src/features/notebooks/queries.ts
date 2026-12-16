import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commands, type NotebookInput, type NotebookPatch, queryKeys } from "@/lib/api";

export function useNotebooks() {
  return useQuery({ queryKey: queryKeys.notebooks, queryFn: () => commands.listNotebooks() });
}

export function useNotebook(id: string) {
  return useQuery({ queryKey: queryKeys.notebook(id), queryFn: () => commands.getNotebook(id) });
}

export function useCreateNotebook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: NotebookInput) => commands.createNotebook(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notebooks }),
  });
}

export function useUpdateNotebook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: NotebookPatch }) =>
      commands.updateNotebook(id, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notebooks }),
  });
}

export function useDeleteNotebook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => commands.deleteNotebook(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notebooks });
      queryClient.invalidateQueries({ queryKey: queryKeys.overview });
    },
  });
}
