import type { Locale } from "@/shared/i18n/locale";
import type { CalendarEvent, CalendarEventKind } from "./api";

const TH_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const EN_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const EVENT_KIND_ORDER: readonly CalendarEventKind[] = ["interview", "deadline", "follow_up"] as const;

const KIND_PRIORITY: Record<CalendarEventKind, number> = {
  interview: 0,
  deadline: 1,
  follow_up: 2,
};

const bkkTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export interface MonthBounds {
  from: string;
  to: string;
  daysInMonth: number;
  firstWeekday: number;
}

export interface CalendarStripDay {
  day: number;
  iso: string;
  weekdayIndex: number;
  isToday: boolean;
  events: CalendarEvent[];
  kinds: CalendarEventKind[];
}

export interface CalendarGridCell {
  day: number | null;
  iso: string | null;
}

export type CalendarKindFilter = CalendarEventKind | "all";

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function monthBounds(year: number, monthIndex: number): MonthBounds {
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const ym = `${year}-${pad2(monthIndex + 1)}`;
  return {
    from: `${ym}-01`,
    to: `${ym}-${pad2(daysInMonth)}`,
    daysInMonth,
    firstWeekday,
  };
}

export function buildMonthDays(
  year: number,
  monthIndex: number,
  eventsByDate: Map<string, CalendarEvent[]>,
  today: string,
): CalendarStripDay[] {
  const { daysInMonth, firstWeekday } = monthBounds(year, monthIndex);
  const ym = `${year}-${pad2(monthIndex + 1)}`;
  const days: CalendarStripDay[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${ym}-${pad2(day)}`;
    const events = eventsByDate.get(iso) ?? [];
    const presentKinds = new Set(events.map((ev) => ev.kind));
    const kinds = EVENT_KIND_ORDER.filter((k) => presentKinds.has(k));

    days.push({
      day,
      iso,
      weekdayIndex: (firstWeekday + day - 1) % 7,
      isToday: iso === today,
      events,
      kinds,
    });
  }

  return days;
}

export function buildMonthGridCells(year: number, monthIndex: number): CalendarGridCell[] {
  const { daysInMonth, firstWeekday } = monthBounds(year, monthIndex);
  const ym = `${year}-${pad2(monthIndex + 1)}`;
  const cells: CalendarGridCell[] = [];

  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ day: null, iso: null });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ day, iso: `${ym}-${pad2(day)}` });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, iso: null });
  }
  return cells;
}

export function filterCalendarEvents(
  events: CalendarEvent[],
  options: { selectedDate: string | null; kindFilter: CalendarKindFilter },
): CalendarEvent[] {
  const { selectedDate, kindFilter } = options;
  return events
    .filter((ev) => {
      if (selectedDate && ev.date !== selectedDate) return false;
      if (kindFilter !== "all" && ev.kind !== kindFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.startsAt && b.startsAt) {
        const diff = new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
        if (diff !== 0) return diff;
      } else if (a.startsAt) {
        return -1;
      } else if (b.startsAt) {
        return 1;
      }
      return KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind];
    });
}

export function countEventsByKind(events: CalendarEvent[]): Record<CalendarKindFilter, number> {
  const counts: Record<CalendarKindFilter, number> = {
    all: events.length,
    interview: 0,
    deadline: 0,
    follow_up: 0,
  };
  for (const ev of events) {
    counts[ev.kind] += 1;
  }
  return counts;
}

export function formatEventTimeBangkok(startsAt: string | null | undefined): string {
  if (!startsAt) return "";
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) return "";
  return bkkTimeFormatter.format(d);
}

export function formatShortDayMonth(isoDate: string, locale: Locale): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "";
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthLabel = (locale === "en" ? EN_MONTHS_SHORT : TH_MONTHS_SHORT)[monthIdx];
  if (!monthLabel) return "";
  return `${day} ${monthLabel}`;
}

export function toggleSelectedDate(current: string | null, clickedIso: string): string | null {
  return current === clickedIso ? null : clickedIso;
}
