import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import type { components } from "@/shared/api/schema";

export type TodayResponse = components["schemas"]["TodayResponse"];

export function useToday() {
  return useQuery({
    queryKey: ["today"],
    queryFn: () => api<TodayResponse>("/today"),
  });
}
