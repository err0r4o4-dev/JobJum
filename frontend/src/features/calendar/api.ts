import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import type { components } from "@/shared/api/schema";

export type CalendarResponse = components["schemas"]["CalendarResponse"];
export type CalendarEvent = components["schemas"]["CalendarEvent"];
export type CalendarEventKind = components["schemas"]["CalendarEventKind"];

export function useCalendar(from: string, to: string) {
  return useQuery({
    queryKey: ["calendar", from, to],
    queryFn: () =>
      api<CalendarResponse>(`/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  });
}
