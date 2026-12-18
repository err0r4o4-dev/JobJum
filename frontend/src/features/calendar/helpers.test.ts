import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "./api";
import {
  buildMonthDays,
  buildMonthGridCells,
  countEventsByKind,
  filterCalendarEvents,
  formatEventTimeBangkok,
  formatShortDayMonth,
  monthBounds,
  toggleSelectedDate,
} from "./helpers";

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: "ev-1",
    kind: "deadline",
    date: "2026-05-11",
    startsAt: null,
    applicationId: "app-1",
    companyName: "Agoda",
    companyDomain: null,
    companyLogoUrl: null,
    position: "Backend Engineer",
    status: "waiting",
    round: null,
    locationOrLink: null,
    ...overrides,
  };
}

describe("calendar helpers", () => {
  it("computes month bounds and 7-column grid cells", () => {
    const bounds = monthBounds(2026, 4); // May 2026 (starts Friday = 5, 31 days)
    expect(bounds).toEqual({
      from: "2026-05-01",
      to: "2026-05-31",
      daysInMonth: 31,
      firstWeekday: 5,
    });

    const cells = buildMonthGridCells(2026, 4);
    expect(cells.length % 7).toBe(0);
    expect(cells[0]).toEqual({ day: null, iso: null });
    expect(cells[5]).toEqual({ day: 1, iso: "2026-05-01" });
    expect(cells[5 + 30]).toEqual({ day: 31, iso: "2026-05-31" });
  });

  it("builds single-line month strip days with deduplicated event kinds in canonical order", () => {
    const e1 = makeEvent({ id: "1", kind: "follow_up", date: "2026-05-11" });
    const e2 = makeEvent({ id: "2", kind: "interview", date: "2026-05-11", startsAt: "2026-05-11T07:30:00Z" });
    const e3 = makeEvent({ id: "3", kind: "interview", date: "2026-05-11", startsAt: "2026-05-11T09:00:00Z" });
    const byDate = new Map<string, CalendarEvent[]>([["2026-05-11", [e1, e2, e3]]]);

    const days = buildMonthDays(2026, 4, byDate, "2026-05-11");
    expect(days).toHaveLength(31);

    const may11 = days[10];
    expect(may11).toBeDefined();
    expect(may11?.iso).toBe("2026-05-11");
    expect(may11?.weekdayIndex).toBe(1); // Monday
    expect(may11?.isToday).toBe(true);
    expect(may11?.events).toHaveLength(3);
    expect(may11?.kinds).toEqual(["interview", "follow_up"]);
  });

  it("filters events by selectedDate and kindFilter and sorts chronologically", () => {
    const events: CalendarEvent[] = [
      makeEvent({ id: "later", kind: "follow_up", date: "2026-05-13" }),
      makeEvent({ id: "no-time", kind: "deadline", date: "2026-05-11", startsAt: null }),
      makeEvent({ id: "iv-pm", kind: "interview", date: "2026-05-11", startsAt: "2026-05-11T08:00:00Z" }),
      makeEvent({ id: "iv-am", kind: "interview", date: "2026-05-11", startsAt: "2026-05-11T03:00:00Z" }),
    ];

    const allSorted = filterCalendarEvents(events, { selectedDate: null, kindFilter: "all" });
    expect(allSorted.map((e) => e.id)).toEqual(["iv-am", "iv-pm", "no-time", "later"]);

    const dayOnly = filterCalendarEvents(events, { selectedDate: "2026-05-11", kindFilter: "all" });
    expect(dayOnly.map((e) => e.id)).toEqual(["iv-am", "iv-pm", "no-time"]);

    const interviewOnly = filterCalendarEvents(events, { selectedDate: "2026-05-11", kindFilter: "interview" });
    expect(interviewOnly.map((e) => e.id)).toEqual(["iv-am", "iv-pm"]);
  });

  it("counts events per kind accurately", () => {
    const events: CalendarEvent[] = [
      makeEvent({ id: "1", kind: "interview" }),
      makeEvent({ id: "2", kind: "interview" }),
      makeEvent({ id: "3", kind: "deadline" }),
      makeEvent({ id: "4", kind: "follow_up" }),
    ];
    expect(countEventsByKind(events)).toEqual({
      all: 4,
      interview: 2,
      deadline: 1,
      follow_up: 1,
    });
  });

  it("formats Bangkok 24h time and short day-month labels", () => {
    expect(formatEventTimeBangkok("2026-05-11T07:30:00Z")).toBe("14:30");
    expect(formatEventTimeBangkok(null)).toBe("");
    expect(formatEventTimeBangkok("invalid")).toBe("");

    expect(formatShortDayMonth("2026-05-11", "th")).toBe("11 พ.ค.");
    expect(formatShortDayMonth("2026-05-11", "en")).toBe("11 May");
    expect(formatShortDayMonth("bad", "th")).toBe("");
  });

  it("toggles selected date off when clicking the same date again", () => {
    expect(toggleSelectedDate(null, "2026-05-11")).toBe("2026-05-11");
    expect(toggleSelectedDate("2026-05-11", "2026-05-11")).toBeNull();
    expect(toggleSelectedDate("2026-05-11", "2026-05-12")).toBe("2026-05-12");
  });
});
