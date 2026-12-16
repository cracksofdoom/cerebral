import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commands, type DocumentMetadata, queryKeys, type Source } from "@/lib/api";

export function useSources(notebookId: string) {
  return useQuery({
    queryKey: queryKeys.sources(notebookId),
    queryFn: () => commands.listSources(notebookId),
  });
}

/** Opens a source for reading (records it as recently opened). */
export function useOpenSource(id: string) {
  return useQuery({
    queryKey: queryKeys.source(id),
    queryFn: () => commands.openSource(id),
    // The reader owns progress from here on; don't refetch it from under the user.
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });
}

export function useSourceText(source: Source) {
  return useQuery({
    queryKey: queryKeys.sourceText(source.id),
    queryFn: () => commands.readTextSource(source.id),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

function useInvalidateSources() {
  const queryClient = useQueryClient();
  return (notebookId: string) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.sources(notebookId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.notebooks });
    queryClient.invalidateQueries({ queryKey: queryKeys.overview });
  };
}

export function useImportSources() {
  const invalidate = useInvalidateSources();
  return useMutation({
    mutationFn: ({ notebookId, paths }: { notebookId: string; paths: string[] }) =>
      commands.importSources(notebookId, paths),
    onSuccess: (_, { notebookId }) => invalidate(notebookId),
  });
}

export function useAddLink() {
  const invalidate = useInvalidateSources();
  return useMutation({
    mutationFn: ({ notebookId, url, title }: { notebookId: string; url: string; title: string }) =>
      commands.addLinkSource(notebookId, url, title.trim() || null),
    onSuccess: (source) => invalidate(source.notebookId),
  });
}

export function useRenameSource() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateSources();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => commands.renameSource(id, title),
    onSuccess: (source) => {
      queryClient.setQueryData(queryKeys.source(source.id), source);
      invalidate(source.notebookId);
    },
  });
}

export function useApplyMetadata() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, metadata }: { id: string; metadata: DocumentMetadata }) =>
      commands.applySourceMetadata(id, metadata),
    onSuccess: (source) => {
      queryClient.setQueryData(queryKeys.source(source.id), source);
      queryClient.invalidateQueries({ queryKey: queryKeys.sources(source.notebookId) });
    },
    meta: { silent: true },
  });
}

export function useDeleteSource() {
  const invalidate = useInvalidateSources();
  return useMutation({
    mutationFn: (source: Source) => commands.deleteSource(source.id),
    onSuccess: (_, source) => invalidate(source.notebookId),
  });
}
