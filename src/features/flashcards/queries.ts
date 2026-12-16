import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  commands,
  type Flashcard,
  type FlashcardInput,
  type FlashcardPatch,
  queryKeys,
  type Rating,
} from "@/lib/api";

export function useFlashcards(notebookId: string) {
  return useQuery({
    queryKey: queryKeys.flashcards(notebookId),
    queryFn: () => commands.listFlashcards(notebookId),
  });
}

export function useReviewQueue(notebookId: string | null) {
  return useQuery({
    queryKey: queryKeys.reviewQueue(notebookId),
    queryFn: () => commands.getReviewQueue(notebookId, 200),
    // A session works through a snapshot of the queue.
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });
}

function useInvalidateCards() {
  const queryClient = useQueryClient();
  return (notebookId?: string) => {
    if (notebookId) queryClient.invalidateQueries({ queryKey: queryKeys.flashcards(notebookId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.notebooks });
    queryClient.invalidateQueries({ queryKey: queryKeys.overview });
  };
}

export function useCreateFlashcard() {
  const invalidate = useInvalidateCards();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FlashcardInput) => commands.createFlashcard(input),
    onSuccess: (card) => {
      invalidate(card.notebookId);
      queryClient.invalidateQueries({ queryKey: ["review-queue"] });
    },
  });
}

export function useUpdateFlashcard() {
  const invalidate = useInvalidateCards();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: FlashcardPatch }) =>
      commands.updateFlashcard(id, patch),
    onSuccess: (card) => invalidate(card.notebookId),
  });
}

export function useDeleteFlashcard() {
  const invalidate = useInvalidateCards();
  return useMutation({
    mutationFn: (card: Flashcard) => commands.deleteFlashcard(card.id),
    onSuccess: (_, card) => invalidate(card.notebookId),
  });
}

export function useReviewFlashcard() {
  const invalidate = useInvalidateCards();
  return useMutation({
    mutationFn: ({ id, rating }: { id: string; rating: Rating }) =>
      commands.reviewFlashcard(id, rating),
    onSuccess: (card) => invalidate(card.notebookId),
  });
}
