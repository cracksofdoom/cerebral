import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commands, type GoalTarget, queryKeys, utcOffsetMinutes } from "@/lib/api";

export function useGoalStatuses(notebookId: string | null) {
  return useQuery({
    queryKey: queryKeys.goals(notebookId),
    queryFn: () => commands.listGoalStatuses(notebookId, utcOffsetMinutes()),
    // Minutes-today ticks over as the user reads.
    refetchInterval: 60_000,
  });
}

function useInvalidateGoals() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["goals"] });
}

export function useSetGoal() {
  const invalidate = useInvalidateGoals();
  return useMutation({
    mutationFn: ({ sourceId, target }: { sourceId: string; target: GoalTarget }) =>
      commands.setGoal(sourceId, target),
    onSuccess: invalidate,
  });
}

export function useClearGoal() {
  const invalidate = useInvalidateGoals();
  return useMutation({
    mutationFn: (sourceId: string) => commands.clearGoal(sourceId),
    onSuccess: invalidate,
  });
}
