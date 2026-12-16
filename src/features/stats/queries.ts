import { useQuery } from "@tanstack/react-query";
import { commands, queryKeys, utcOffsetMinutes } from "@/lib/api";

export function useStudyOverview() {
  return useQuery({
    queryKey: queryKeys.overview,
    queryFn: () => commands.getStudyOverview(utcOffsetMinutes()),
    refetchInterval: 60_000,
  });
}
