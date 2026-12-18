import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { th } from "@/shared/i18n/th";
import { todayBangkok } from "@/shared/lib/dates";
import { CalendarPage, FullCalendarGrid } from "./CalendarPage";
import type { CalendarEvent, CalendarEventKind } from "./api";
import { filterEventsByKinds, groupEventsByDate, partitionDayEvents } from "./grouping";

function makeEvent(overrides: Partial<CalendarEvent> & { id: string; date: string; kind: CalendarEventKind }): CalendarEvent {
  return {
    applicationId: `app-${overrides.id}`,
    companyName: `Company ${overrides.id}`,
    companyDomain: null,
    companyLogoUrl: null,
    position: `Role ${overrides.id}`,
    status: "waiting",
    startsAt: null,
    round: null,
    locationOrLink: null,
    ...overrides,
  };
}

function currentMonthDate(day: number): { from: string; to: string; iso: string; today: string; year: number; monthIndex: number } {
  const today = todayBangkok();
  const [yStr, mStr] = today.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    from: `${y}-${pad(m)}-01`,
    to: `${y}-${pad(m)}-${pad(daysInMonth)}`,
    iso: `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth))}`,
    today,
    year: y,
    monthIndex: m - 1,
  };
}

async function createThaiI18n() {
  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({
    resources: { th: { translation: th } },
    lng: "th",
    fallbackLng: "th",
    interpolation: { escapeValue: false },
  });
  return i18n;
}

async function renderCalendarPage(events: CalendarEvent[], todayOverride?: string): Promise<string> {
  const i18n = await createThaiI18n();
  const { from, to, today } = currentMonthDate(1);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(["calendar", from, to], {
    today: todayOverride ?? today,
    events,
  });

  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/app/calendar"]}>
          <CalendarPage />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("calendar grouping helpers", () => {
  it("groups events chronologically by date while preserving intra-day order", () => {
    const groups = groupEventsByDate([
      makeEvent({ id: "b", date: "2026-12-22", kind: "deadline" }),
      makeEvent({ id: "a1", date: "2026-12-19", kind: "interview" }),
      makeEvent({ id: "a2", date: "2026-12-19", kind: "follow_up" }),
    ]);

    expect(groups.map((g) => g.date)).toEqual(["2026-12-19", "2026-12-22"]);
    expect(groups[0]?.events.map((e) => e.id)).toEqual(["a1", "a2"]);
  });

  it("filters events by active kind set", () => {
    const events = [
      makeEvent({ id: "1", date: "2026-12-19", kind: "interview" }),
      makeEvent({ id: "2", date: "2026-12-19", kind: "deadline" }),
      makeEvent({ id: "3", date: "2026-12-19", kind: "follow_up" }),
    ];
    const filtered = filterEventsByKinds(events, new Set<CalendarEventKind>(["interview", "follow_up"]));
    expect(filtered.map((e) => e.id)).toEqual(["1", "3"]);
  });

  it("partitions day cell events with an overflow count beyond maxVisible", () => {
    const events = [1, 2, 3, 4, 5].map((n) =>
      makeEvent({ id: String(n), date: "2026-12-19", kind: "deadline" }),
    );
    expect(partitionDayEvents(events, 3)).toEqual({
      visible: events.slice(0, 3),
      overflowCount: 2,
    });
    expect(partitionDayEvents(events.slice(0, 3), 3)).toEqual({
      visible: events.slice(0, 3),
      overflowCount: 0,
    });
  });
});

describe("CalendarPage inline monthly calendar with right-hand detail & upcoming panels", () => {
  it("renders interactive aria-pressed legend filter buttons", async () => {
    const html = await renderCalendarPage([]);
    expect((html.match(/aria-pressed="true"/g) ?? []).length).toBe(3);
  });

  it("renders the monthly calendar grid directly on the page (no strip or modal trigger) with both right-hand sections", async () => {
    const d1 = currentMonthDate(10).iso;
    const d2 = currentMonthDate(11).iso;
    const events: CalendarEvent[] = [
      makeEvent({
        id: "1",
        date: d1,
        kind: "interview",
        companyName: "Alpha",
        position: "Backend",
        startsAt: `${d1}T07:30:00Z`,
        round: "รอบ 1",
        locationOrLink: "Google Meet",
      }),
      makeEvent({ id: "2", date: d1, kind: "deadline", companyName: "Beta", position: "Frontend" }),
      makeEvent({ id: "3", date: d2, kind: "follow_up", companyName: "Epsilon", position: "PM" }),
    ];

    const html = await renderCalendarPage(events, d1);

    expect(html).not.toContain(th.calendar.openFullCalendar);
    expect(html).not.toContain(th.calendar.dateStripLabel);
    expect(html).toContain("อา.");
    expect(html).toContain("ส.");
    expect(html).toContain('aria-labelledby="month-events-h"');
    expect(html).toContain('aria-labelledby="upcoming-cal-h"');
    expect(html).toContain("วันนี้ · ");
    expect(html).toContain("พรุ่งนี้ · ");
    expect(html).toContain("14:30");
    expect(html).toContain("Alpha");
    expect(html).toContain("Backend · รอบ 1 · Google Meet");
    expect(html).toContain('href="/app/applications/app-1"');
    expect(html).toContain('href="/app/applications/app-2"');
  });

  it("renders empty month copy when there are no events", async () => {
    const html = await renderCalendarPage([]);
    expect(html).toContain(th.calendar.emptyMonth);
    expect(html).toContain(th.calendar.upcomingEmpty);
  });

  it("renders FullCalendarGrid with clickable day cells, event indicators, and +N overflow cap", async () => {
    const i18n = await createThaiI18n();
    const { iso: d1, year, monthIndex } = currentMonthDate(10);
    const events: CalendarEvent[] = [
      makeEvent({
        id: "1",
        date: d1,
        kind: "interview",
        companyName: "Alpha",
        position: "Backend",
        startsAt: `${d1}T07:30:00Z`,
      }),
      makeEvent({ id: "2", date: d1, kind: "deadline", companyName: "Beta", position: "Frontend" }),
      makeEvent({ id: "3", date: d1, kind: "follow_up", companyName: "Gamma", position: "QA" }),
      makeEvent({ id: "4", date: d1, kind: "deadline", companyName: "Delta", position: "DevOps" }),
    ];

    const html = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <FullCalendarGrid
            year={year}
            monthIndex={monthIndex}
            today={d1}
            selectedDate={d1}
            eventsByDate={new Map([[d1, events]])}
            weekdays={th.calendar.weekdays.split(",")}
            locale="th"
            onSelectDate={() => {}}
          />
        </MemoryRouter>
      </I18nextProvider>,
    );

    expect(html).toContain("อา.");
    expect(html).toContain("ส.");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("Alpha");
    expect(html).toContain("Gamma");
    expect(html).not.toContain("Delta");
    expect(html).toContain("+1 เพิ่มเติม");
  });
});
