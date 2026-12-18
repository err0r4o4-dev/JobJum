import type { CalendarEvent, CalendarEventKind } from "./api";

export interface CalendarDateGroup {
  date: string;
  events: CalendarEvent[];
}

export function groupEventsByDate(events: readonly CalendarEvent[]): CalendarDateGroup[] {
  const map = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const existing = map.get(ev.date);
    if (existing) {
      existing.push(ev);
    } else {
      map.set(ev.date, [ev]);
    }
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, events: list }));
}

export function filterEventsByKinds(
  events: readonly CalendarEvent[],
  activeKinds: ReadonlySet<CalendarEventKind>,
): CalendarEvent[] {
  return events.filter((ev) => activeKinds.has(ev.kind));
}

export function partitionDayEvents(
  events: readonly CalendarEvent[],
  maxVisible = 3,
): { visible: CalendarEvent[]; overflowCount: number } {
  if (events.length <= maxVisible) {
    return { visible: [...events], overflowCount: 0 };
  }
  return {
    visible: events.slice(0, maxVisible),
    overflowCount: events.length - maxVisible,
  };
}
