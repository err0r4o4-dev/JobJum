import { CalendarClock, ChevronLeft, ChevronRight, Clock, Video } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { CompanyLogo } from "@/features/companies/CompanyLogo";
import type { Locale } from "@/shared/i18n/locale";
import { cn } from "@/shared/lib/cn";
import { diffDays, formatDate, formatTime, todayBangkok } from "@/shared/lib/dates";
import { Button } from "@/shared/ui/button";
import { type CalendarEvent, type CalendarEventKind, useCalendar } from "./api";
import { filterEventsByKinds, groupEventsByDate, partitionDayEvents } from "./grouping";
import {
  EVENT_KIND_ORDER,
  buildMonthGridCells,
  countEventsByKind,
  filterCalendarEvents,
  formatShortDayMonth,
  monthBounds,
  toggleSelectedDate,
} from "./helpers";

const TH_MONTH_LONG = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const EN_MONTH_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const ALL_KINDS: readonly CalendarEventKind[] = EVENT_KIND_ORDER;
const MAX_CELL_EVENTS = 3;
const INITIAL_UPCOMING_GROUPS = 5;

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

function kindBadgeClass(kind: CalendarEventKind): string {
  if (kind === "interview") return "bg-status-interview-bg text-event-interview border-event-interview/20";
  if (kind === "deadline") return "bg-status-closed-bg text-event-deadline border-event-deadline/20";
  return "bg-status-waiting-bg text-event-follow-up border-event-follow-up/20";
}

function kindLabelKey(kind: CalendarEventKind): "calendar.kindInterview" | "calendar.kindDeadline" | "calendar.kindFollowUp" {
  if (kind === "interview") return "calendar.kindInterview";
  if (kind === "deadline") return "calendar.kindDeadline";
  return "calendar.kindFollowUp";
}

function CalendarEventRow({
  event,
  today,
  locale,
  showDate = true,
}: {
  event: CalendarEvent;
  today: string;
  locale: Locale;
  showDate?: boolean;
}) {
  const { t } = useTranslation();
  const shortDate = formatShortDayMonth(event.date, locale);
  const timeText = formatTime(event.startsAt);
  const isToday = event.date === today;
  const detailParts = [event.position, event.round, event.locationOrLink].filter(
    (part): part is string => Boolean(part && part.trim()),
  );

  return (
    <li>
      <Link
        to={`/app/applications/${event.applicationId}`}
        aria-label={t("calendar.openApplication", { company: event.companyName, position: event.position })}
        className="group block px-4 py-3 transition-colors hover:bg-surface-raised/65"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
              kindBadgeClass(event.kind),
            )}
          >
            <EventIcon kind={event.kind} />
            <span>{t(kindLabelKey(event.kind))}</span>
          </span>

          <div className="flex shrink-0 items-center gap-1.5">
            {showDate ? (
              <span className={cn("tabular text-xs font-semibold whitespace-nowrap", isToday ? "text-primary" : "text-text-muted")}>
                {shortDate}
              </span>
            ) : null}
            {timeText ? (
              <span className="tabular rounded-md border border-border/80 bg-surface-raised px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">
                {timeText}
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-1.5 flex items-center gap-2 text-sm">
          <CompanyLogo
            name={event.companyName}
            domain={event.companyDomain}
            logoUrl={event.companyLogoUrl}
            size="xs"
          />
          <div className="min-w-0 flex-1 truncate">
            <span className="font-semibold text-text">{event.companyName}</span>
            {detailParts.length > 0 ? (
              <>
                <span className="mx-1 text-text-muted" aria-hidden>·</span>
                <span className="text-text-muted">{detailParts.join(" · ")}</span>
              </>
            ) : null}
          </div>
          <ChevronRight
            className="size-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
            aria-hidden
          />
        </div>
      </Link>
    </li>
  );
}

export interface FullCalendarGridProps {
  year: number;
  monthIndex: number;
  today: string;
  selectedDate: string | null;
  eventsByDate: Map<string, CalendarEvent[]>;
  weekdays: string[];
  locale: Locale;
  onSelectDate: (iso: string) => void;
}

export function FullCalendarGrid({
  year,
  monthIndex,
  today,
  selectedDate,
  eventsByDate,
  weekdays,
  locale,
  onSelectDate,
}: FullCalendarGridProps) {
  const { t } = useTranslation();
  const cells = buildMonthGridCells(year, monthIndex);

  return (
    <section className="jj-glass-card overflow-hidden rounded-card border border-border">
      <div className="grid grid-cols-7 border-b border-border bg-surface-raised/75 text-center text-xs font-semibold text-text-muted">
        {weekdays.map((wd) => (
          <div key={wd} className="py-3">
            {wd}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 divide-x divide-y divide-border/75">
        {cells.map((cell, idx) => {
          if (!cell.iso || cell.day == null) {
            return <div key={`empty-${idx}`} className="min-h-18 bg-bg/45 p-1.5 md:min-h-28 md:p-2" />;
          }
          const iso = cell.iso;
          const dayEvents = eventsByDate.get(iso) ?? [];
          const { visible, overflowCount } = partitionDayEvents(dayEvents, MAX_CELL_EVENTS);
          const presentKinds = ALL_KINDS.filter((kind) => dayEvents.some((ev) => ev.kind === kind));
          const isToday = iso === today;
          const isSelected = iso === selectedDate;
          const formatted = formatDate(iso, locale);
          const dayAriaLabel =
            dayEvents.length > 0
              ? t("calendar.dayEventsCount", { date: formatted, count: dayEvents.length })
              : t("calendar.dayNoEvents", { date: formatted });

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(iso)}
              aria-pressed={isSelected}
              aria-label={dayAriaLabel}
              className={cn(
                "flex min-h-18 flex-col items-stretch gap-1.5 p-1.5 text-left transition-colors hover:bg-surface-raised/65 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:min-h-28 md:p-2",
                isToday && !isSelected && "bg-primary-soft/50 dark:bg-[#102347]/50",
                isSelected && "bg-primary-soft/75 ring-2 ring-inset ring-primary dark:bg-[#102347]/80",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={cn(
                    "tabular inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold",
                    isToday
                      ? "bg-gradient-to-r from-cta-from to-cta-to text-cta-foreground shadow-xs"
                      : isSelected
                        ? "bg-primary/15 text-primary"
                        : "text-text-muted",
                  )}
                >
                  {cell.day}
                </span>
                {dayEvents.length > 0 ? (
                  <span className="tabular rounded-full border border-border/80 bg-surface px-1.5 py-0.5 text-[10px] font-semibold leading-none text-text-muted">
                    {dayEvents.length}
                  </span>
                ) : null}
              </div>

              {dayEvents.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center gap-1 md:hidden" aria-hidden>
                    {presentKinds.map((kind) => (
                      <EventIcon key={kind} kind={kind} className="size-3" />
                    ))}
                  </div>

                  <ul className="hidden space-y-1 md:block">
                    {visible.map((ev) => {
                      const timeText = formatTime(ev.startsAt);
                      return (
                        <li
                          key={ev.id}
                          className="flex items-start gap-1.5 rounded-control border border-border/85 bg-surface/95 px-2 py-1 text-xs"
                        >
                          <EventIcon kind={ev.kind} className="mt-0.5" />
                          <span className="min-w-0">
                            <span className={cn("block truncate font-semibold", kindTextClass(ev.kind))}>
                              {t(kindLabelKey(ev.kind))}
                              {timeText ? ` · ${timeText}` : ""}
                            </span>
                            <span className="block truncate text-text">{ev.companyName}</span>
                          </span>
                        </li>
                      );
                    })}
                    {overflowCount > 0 ? (
                      <li className="tabular px-1 text-[11px] font-semibold text-primary">
                        {t("calendar.moreEvents", { count: overflowCount })}
                      </li>
                    ) : null}
                  </ul>
                </>
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function CalendarPage() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;

  const initialToday = todayBangkok();
  const [initY, initM] = initialToday.split("-").map(Number);
  const [cursor, setCursor] = useState({ year: initY ?? 2026, monthIndex: (initM ?? 1) - 1 });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [activeKinds, setActiveKinds] = useState<Set<CalendarEventKind>>(() => new Set(ALL_KINDS));
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);

  const { from, to } = monthBounds(cursor.year, cursor.monthIndex);
  const calQuery = useCalendar(from, to);

  const today = calQuery.data?.today ?? initialToday;
  const events = calQuery.data?.events ?? [];
  const kindFilteredEvents = filterEventsByKinds(events, activeKinds);

  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const ev of kindFilteredEvents) {
    const arr = eventsByDate.get(ev.date) ?? [];
    arr.push(ev);
    eventsByDate.set(ev.date, arr);
  }

  const kindCounts = countEventsByKind(events);
  const visibleEvents = filterCalendarEvents(kindFilteredEvents, { selectedDate, kindFilter: "all" });

  const upcomingEvents = filterCalendarEvents(
    kindFilteredEvents.filter((ev) => ev.date >= today),
    { selectedDate: null, kindFilter: "all" },
  );
  const upcomingGroups = groupEventsByDate(upcomingEvents);
  const visibleUpcomingGroups = showAllUpcoming ? upcomingGroups : upcomingGroups.slice(0, INITIAL_UPCOMING_GROUPS);
  const hiddenUpcomingGroupCount = Math.max(0, upcomingGroups.length - visibleUpcomingGroups.length);

  const monthTitle = `${(locale === "en" ? EN_MONTH_LONG : TH_MONTH_LONG)[cursor.monthIndex]} ${cursor.year}`;
  const weekdays = t("calendar.weekdays").split(",");

  const toggleKind = (kind: CalendarEventKind) => {
    setActiveKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) {
        next.delete(kind);
      } else {
        next.add(kind);
      }
      return next;
    });
  };

  const resetKinds = () => setActiveKinds(new Set(ALL_KINDS));

  const prevMonth = () => {
    setSelectedDate(null);
    setShowAllUpcoming(false);
    setCursor((c) => (c.monthIndex === 0 ? { year: c.year - 1, monthIndex: 11 } : { year: c.year, monthIndex: c.monthIndex - 1 }));
  };

  const nextMonth = () => {
    setSelectedDate(null);
    setShowAllUpcoming(false);
    setCursor((c) => (c.monthIndex === 11 ? { year: c.year + 1, monthIndex: 0 } : { year: c.year, monthIndex: c.monthIndex + 1 }));
  };

  const goToday = () => {
    const [ty, tm] = today.split("-").map(Number);
    setSelectedDate(null);
    setShowAllUpcoming(false);
    setCursor({ year: ty ?? cursor.year, monthIndex: (tm ?? 1) - 1 });
  };

  const handleSelectDate = (iso: string) => {
    setSelectedDate((current) => toggleSelectedDate(current, iso));
  };

  const formatUpcomingHeading = (isoDate: string): string => {
    const formatted = formatDate(isoDate, locale);
    const diff = diffDays(today, isoDate);
    if (diff === 0) return `${t("calendar.dayToday")} · ${formatted}`;
    if (diff === 1) return `${t("calendar.dayTomorrow")} · ${formatted}`;
    return formatted;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">{t("calendar.title")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={goToday}>
            {t("calendar.todayButton")}
          </Button>
          <div className="jj-glass-card inline-flex items-center rounded-full border border-border p-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-full"
              onClick={prevMonth}
              aria-label={t("calendar.prevMonth")}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <span className="tabular min-w-36 px-2.5 text-center text-sm font-semibold text-text">{monthTitle}</span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-full"
              onClick={nextMonth}
              aria-label={t("calendar.nextMonth")}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
      </div>

      <div
        role="group"
        aria-label={t("calendar.kindFilterLabel")}
        className="flex flex-wrap items-center gap-2 text-xs"
      >
        {ALL_KINDS.map((kind) => {
          const active = activeKinds.has(kind);
          return (
            <button
              key={kind}
              type="button"
              onClick={() => toggleKind(kind)}
              aria-pressed={active}
              className={cn(
                "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium transition-colors",
                active
                  ? "border-primary/45 bg-surface/95 text-text shadow-2xs hover:bg-surface-raised/80"
                  : "border-dashed border-border bg-surface/40 text-text-muted opacity-55 hover:opacity-85",
              )}
            >
              <EventIcon kind={kind} />
              <span className={kindTextClass(kind)}>{t(kindLabelKey(kind))}</span>
              <span className="tabular rounded-full bg-surface-raised px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">
                {kindCounts[kind]}
              </span>
            </button>
          );
        })}
        {activeKinds.size < ALL_KINDS.length ? (
          <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={resetKinds}>
            {t("calendar.filterReset")}
          </Button>
        ) : null}
      </div>

      {calQuery.isPending ? (
        <div
          className="grid gap-5 xl:grid-cols-[1fr_24rem]"
          role="status"
          aria-label={t("common.loading")}
        >
          <div className="h-96 animate-pulse rounded-card border border-border bg-surface/70" />
          <div className="space-y-4">
            <div className="h-44 animate-pulse rounded-card border border-border bg-surface/70" />
            <div className="h-44 animate-pulse rounded-card border border-border bg-surface/70" />
          </div>
        </div>
      ) : calQuery.isError ? (
        <div role="alert" className="jj-glass-card rounded-card border border-border p-6 text-center">
          <p className="text-sm text-text-muted">{t("common.errorGeneric")}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => void calQuery.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1fr_24rem] xl:items-start">
          <div className="min-w-0 space-y-3">
            <FullCalendarGrid
              year={cursor.year}
              monthIndex={cursor.monthIndex}
              today={today}
              selectedDate={selectedDate}
              eventsByDate={eventsByDate}
              weekdays={weekdays}
              locale={locale}
              onSelectDate={handleSelectDate}
            />
          </div>

          <aside className="space-y-4 xl:sticky xl:top-24">
            <section
              aria-labelledby="month-events-h"
              className="jj-glass-card overflow-hidden rounded-card border border-border"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-surface-raised/45 px-4 py-3">
                <div className="flex items-center gap-2">
                  <h2 id="month-events-h" className="text-base font-bold tracking-tight text-text">
                    {selectedDate
                      ? t("calendar.selectedDayTitle", { date: formatDate(selectedDate, locale) })
                      : t("calendar.monthEventsTitle")}
                  </h2>
                  <span className="tabular rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-semibold text-text-muted">
                    {visibleEvents.length}
                  </span>
                </div>
                {selectedDate ? (
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSelectedDate(null)}>
                    {t("calendar.clearSelectedDay")}
                  </Button>
                ) : null}
              </div>

              {visibleEvents.length === 0 ? (
                <div className="px-4 py-7 text-center text-sm text-text-muted">
                  {activeKinds.size === 0 ? (
                    <div className="space-y-3">
                      <p>{t("calendar.filterAllHidden")}</p>
                      <Button variant="secondary" size="sm" onClick={resetKinds}>
                        {t("calendar.filterReset")}
                      </Button>
                    </div>
                  ) : events.length === 0 ? (
                    <p>{t("calendar.emptyMonth")}</p>
                  ) : selectedDate ? (
                    <div className="space-y-3">
                      <p>{t("calendar.emptySelectedDay")}</p>
                      <Button variant="secondary" size="sm" onClick={() => setSelectedDate(null)}>
                        {t("calendar.clearSelectedDay")}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p>{t("calendar.emptyFilteredKind")}</p>
                      <Button variant="secondary" size="sm" onClick={resetKinds}>
                        {t("calendar.filterReset")}
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {visibleEvents.map((ev) => (
                    <CalendarEventRow
                      key={ev.id}
                      event={ev}
                      today={today}
                      locale={locale}
                      showDate={!selectedDate}
                    />
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="upcoming-cal-h"
              className="jj-glass-card overflow-hidden rounded-card border border-border"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-surface-raised/45 px-4 py-3">
                <h2 id="upcoming-cal-h" className="text-base font-bold tracking-tight text-text">
                  {t("calendar.upcomingTitle")}
                </h2>
                <span className="tabular rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-semibold text-text-muted">
                  {upcomingEvents.length}
                </span>
              </div>
              {upcomingGroups.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-text-muted">
                  {t("calendar.upcomingEmpty")}
                </p>
              ) : (
                <div className="divide-y divide-border/80">
                  {visibleUpcomingGroups.map((group) => (
                    <div key={group.date}>
                      <div className="flex items-center justify-between bg-surface-raised/25 px-4 py-2">
                        <h3
                          className={cn(
                            "tabular text-xs font-bold",
                            group.date === today ? "text-primary" : "text-text-muted",
                          )}
                        >
                          {formatUpcomingHeading(group.date)}
                        </h3>
                        <span className="tabular text-[11px] font-medium text-text-muted">{group.events.length}</span>
                      </div>
                      <ul className="divide-y divide-border/60">
                        {group.events.map((ev) => (
                          <CalendarEventRow key={ev.id} event={ev} today={today} locale={locale} showDate={false} />
                        ))}
                      </ul>
                    </div>
                  ))}
                  {upcomingGroups.length > INITIAL_UPCOMING_GROUPS ? (
                    <div className="px-4 py-2.5 text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => setShowAllUpcoming((prev) => !prev)}
                      >
                        {showAllUpcoming
                          ? t("common.showLess")
                          : t("calendar.upcomingMoreDays", { count: hiddenUpcomingGroupCount })}
                      </Button>
                    </div>
                  ) : null}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
