import { CalendarClock, ChevronLeft, ChevronRight, Clock, Video } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { Locale } from "@/shared/i18n/locale";
import { cn } from "@/shared/lib/cn";
import { formatDate, formatDateTime, todayBangkok } from "@/shared/lib/dates";
import { Button } from "@/shared/ui/button";
import { type CalendarEvent, type CalendarEventKind, useCalendar } from "./api";

const TH_MONTH_LONG = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const EN_MONTH_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function monthBounds(year: number, monthIndex: number): { from: string; to: string; daysInMonth: number; firstWeekday: number } {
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

function EventIcon({ kind, className }: { kind: CalendarEventKind; className?: string }) {
  if (kind === "interview") return <Video className={cn("size-3.5 shrink-0 text-event-interview", className)} aria-hidden />;
  if (kind === "deadline") return <Clock className={cn("size-3.5 shrink-0 text-event-deadline", className)} aria-hidden />;
  return <CalendarClock className={cn("size-3.5 shrink-0 text-event-follow-up", className)} aria-hidden />;
}

function kindTextClass(kind: CalendarEventKind): string {
  if (kind === "interview") return "text-event-interview";
  if (kind === "deadline") return "text-event-deadline";
  return "text-event-follow-up";
}

function kindLabelKey(kind: CalendarEventKind): "calendar.kindInterview" | "calendar.kindDeadline" | "calendar.kindFollowUp" {
  if (kind === "interview") return "calendar.kindInterview";
  if (kind === "deadline") return "calendar.kindDeadline";
  return "calendar.kindFollowUp";
}

export function CalendarPage() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;

  const initialToday = todayBangkok();
  const [initY, initM] = initialToday.split("-").map(Number);
  const [cursor, setCursor] = useState({ year: initY ?? 2026, monthIndex: (initM ?? 1) - 1 });

  const { from, to, daysInMonth, firstWeekday } = monthBounds(cursor.year, cursor.monthIndex);
  const calQuery = useCalendar(from, to);

  const today = calQuery.data?.today ?? initialToday;
  const events = calQuery.data?.events ?? [];

  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const arr = eventsByDate.get(ev.date) ?? [];
    arr.push(ev);
    eventsByDate.set(ev.date, arr);
  }

  const upcomingEvents = events.filter((ev) => ev.date >= today);

  const monthTitle = `${(locale === "en" ? EN_MONTH_LONG : TH_MONTH_LONG)[cursor.monthIndex]} ${cursor.year}`;
  const weekdays = t("calendar.weekdays").split(",");

  const prevMonth = () =>
    setCursor((c) => (c.monthIndex === 0 ? { year: c.year - 1, monthIndex: 11 } : { year: c.year, monthIndex: c.monthIndex - 1 }));
  const nextMonth = () =>
    setCursor((c) => (c.monthIndex === 11 ? { year: c.year + 1, monthIndex: 0 } : { year: c.year, monthIndex: c.monthIndex + 1 }));
  const goToday = () => {
    const [ty, tm] = today.split("-").map(Number);
    setCursor({ year: ty ?? cursor.year, monthIndex: (tm ?? 1) - 1 });
  };

  // สร้างช่องในตารางเดือน (7 คอลัมน์)
  const cells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ day: null, iso: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, iso: `${cursor.year}-${pad2(cursor.monthIndex + 1)}-${pad2(d)}` });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, iso: null });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("calendar.title")}</h1>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={goToday}>
            {t("calendar.todayButton")}
          </Button>
          <div className="inline-flex items-center rounded-control border border-border bg-surface p-0.5">
            <Button variant="ghost" size="icon" className="size-8" onClick={prevMonth} aria-label={t("calendar.prevMonth")}>
              <ChevronLeft aria-hidden />
            </Button>
            <span className="tabular min-w-36 px-2 text-center text-sm font-semibold">{monthTitle}</span>
            <Button variant="ghost" size="icon" className="size-8" onClick={nextMonth} aria-label={t("calendar.nextMonth")}>
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
      </div>

      {/* คำอธิบายประเภทเหตุการณ์: ไอคอน + ข้อความเสมอ ไม่ใช้สีอย่างเดียว (DESIGN.md › A5, A10) */}
      <div className="flex flex-wrap items-center gap-4 text-xs">
        {(["interview", "deadline", "follow_up"] as const).map((kind) => (
          <span key={kind} className="inline-flex items-center gap-1.5 font-medium">
            <EventIcon kind={kind} />
            <span className={kindTextClass(kind)}>{t(kindLabelKey(kind))}</span>
          </span>
        ))}
      </div>

      {calQuery.isPending ? (
        <div className="h-80 animate-pulse rounded-card border border-border bg-surface" role="status" aria-label={t("common.loading")} />
      ) : calQuery.isError ? (
        <div role="alert" className="rounded-card border border-border bg-surface p-6 text-center">
          <p className="text-sm text-text-muted">{t("common.errorGeneric")}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => void calQuery.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        <>
          {/* Desktop: ตารางเดือน */}
          <section className="jj-surface-card hidden overflow-hidden rounded-card border border-border bg-surface md:block">
            <div className="grid grid-cols-7 border-b border-border bg-surface-raised text-center text-xs font-medium text-text-muted">
              {weekdays.map((wd) => (
                <div key={wd} className="py-2.5">
                  {wd}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-border">
              {cells.map((cell, idx) => {
                if (!cell.iso || cell.day == null) {
                  return <div key={`empty-${idx}`} className="min-h-28 bg-bg/40 p-2" />;
                }
                const dayEvents = eventsByDate.get(cell.iso) ?? [];
                const isToday = cell.iso === today;
                return (
                  <div
                    key={cell.iso}
                    className={cn("min-h-28 p-2 space-y-1.5", isToday && "bg-primary-soft/40")}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "tabular inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold",
                          isToday ? "bg-primary text-primary-foreground shadow-xs" : "text-text-muted",
                        )}
                      >
                        {cell.day}
                      </span>
                    </div>
                    <ul className="space-y-1">
                      {dayEvents.map((ev) => (
                        <li key={ev.id}>
                          <Link
                            to={`/app/applications/${ev.applicationId}`}
                            className="flex items-start gap-1 rounded-control border border-border bg-surface px-1.5 py-1 text-xs hover:border-primary/60"
                          >
                            <EventIcon kind={ev.kind} className="mt-0.5" />
                            <span className="min-w-0">
                              <span className={cn("block font-medium", kindTextClass(ev.kind))}>
                                {t(kindLabelKey(ev.kind))}
                              </span>
                              <span className="block truncate text-text">{ev.companyName}</span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Mobile: รายการเรียงตามวัน */}
          <section className="space-y-3 md:hidden">
            {events.length === 0 ? (
              <div className="rounded-card border border-border bg-surface p-6 text-center text-sm text-text-muted">
                {t("calendar.emptyMonth")}
              </div>
            ) : (
              Array.from(eventsByDate.entries()).map(([date, list]) => (
                <div key={date} className="rounded-card border border-border bg-surface p-4 space-y-2.5">
                  <h2 className={cn("tabular text-sm font-semibold", date === today && "text-primary")}>
                    {formatDate(date, locale)}
                  </h2>
                  <ul className="divide-y divide-border">
                    {list.map((ev) => (
                      <li key={ev.id} className="py-2 first:pt-0 last:pb-0">
                        <Link to={`/app/applications/${ev.applicationId}`} className="block space-y-0.5 text-sm">
                          <p className="flex items-center gap-1.5 font-medium">
                            <EventIcon kind={ev.kind} />
                            <span className={kindTextClass(ev.kind)}>{t(kindLabelKey(ev.kind))}</span>
                            <span className="truncate text-text">· {ev.companyName}</span>
                          </p>
                          <p className="text-xs text-text-muted">
                            {ev.position}
                            {ev.round ? ` · ${ev.round}` : ""}
                            {ev.startsAt ? ` · ${formatDateTime(ev.startsAt, locale)}` : ""}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>

          {events.length === 0 ? (
            <p className="hidden text-center text-sm text-text-muted md:block">{t("calendar.emptyMonth")}</p>
          ) : null}

          {/* กำหนดการที่กำลังจะถึง (DESIGN.md › A5) */}
          <section aria-labelledby="upcoming-cal-h" className="jj-surface-card rounded-card border border-border bg-surface p-5 space-y-3">
            <h2 id="upcoming-cal-h" className="font-semibold">
              {t("calendar.upcomingTitle")}
            </h2>
            {upcomingEvents.length === 0 ? (
              <p className="text-sm text-text-muted">{t("calendar.upcomingEmpty")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {upcomingEvents.map((ev) => (
                  <li key={ev.id} className="py-2.5">
                    <Link
                      to={`/app/applications/${ev.applicationId}`}
                      className="flex flex-wrap items-center justify-between gap-2 text-sm hover:text-primary"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-medium">
                          <EventIcon kind={ev.kind} />
                          <span className={kindTextClass(ev.kind)}>{t(kindLabelKey(ev.kind))}</span>
                          <span className="truncate text-text">
                            · {ev.companyName} — {ev.position}
                          </span>
                        </p>
                        {ev.round ? <p className="text-xs text-text-muted">{ev.round}</p> : null}
                      </div>
                      <span className="tabular text-xs text-text-muted">
                        {ev.startsAt ? formatDateTime(ev.startsAt, locale) : formatDate(ev.date, locale)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
