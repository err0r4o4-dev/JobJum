import {
  AlertCircle,
  ArrowUpRight,
  Award,
  Bookmark,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Plus,
  SearchCheck,
  Video,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useAddJob } from "@/app/AddJobContext";
import { usePatchChecklistItem } from "@/features/checklist/api";
import { CompanyLogo } from "@/features/companies/CompanyLogo";
import { DuplicateCheckPanel } from "@/features/duplicate-check/DuplicateCheckPanel";
import type { Locale } from "@/shared/i18n/locale";
import { cn } from "@/shared/lib/cn";
import { diffDays, formatDate, formatDateTime } from "@/shared/lib/dates";
import type { ApplicationStatus } from "@/shared/lib/status";
import { Button } from "@/shared/ui/button";
import { SilentBadge, StatusBadge } from "@/shared/ui/StatusBadge";
import { useToday } from "./api";
import { groupChecklistByApplication } from "./grouping";
import { StatusDonutChart } from "./StatusDonutChart";

const DEFAULT_EXPANDED_CHECKLIST_GROUPS = 2;
const INITIAL_VISIBLE_CHECKLIST_GROUPS = 4;
const INITIAL_VISIBLE_LIST_ITEMS = 5;

const SUMMARY_CARDS: Array<{
  status: ApplicationStatus;
  icon: typeof Clock;
  badgeClass: string;
}> = [
  { status: "waiting", icon: Clock, badgeClass: "bg-status-waiting-bg text-status-waiting-fg" },
  { status: "interview", icon: Video, badgeClass: "bg-status-interview-bg text-status-interview-fg" },
  { status: "offer", icon: Award, badgeClass: "bg-status-offer-bg text-status-offer-fg" },
  { status: "rejected", icon: XCircle, badgeClass: "bg-status-closed-bg text-status-closed-fg" },
  { status: "interested", icon: Bookmark, badgeClass: "bg-status-interested-bg text-status-interested-fg" },
];

export function TodayPage() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;
  const { openAddJob } = useAddJob();
  const todayQuery = useToday();
  const patchChecklist = usePatchChecklistItem();
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [showAllChecklists, setShowAllChecklists] = useState(false);
  const [showAllDeadlines, setShowAllDeadlines] = useState(false);
  const [showAllSilent, setShowAllSilent] = useState(false);

  const data = todayQuery.data;

  const checklistGroups = data ? groupChecklistByApplication(data.pendingChecklist) : [];
  const visibleChecklistGroups = showAllChecklists
    ? checklistGroups
    : checklistGroups.slice(0, INITIAL_VISIBLE_CHECKLIST_GROUPS);
  const hiddenChecklistGroupsCount = checklistGroups.length - visibleChecklistGroups.length;

  const visibleDeadlines = data
    ? showAllDeadlines
      ? data.upcomingDeadlines
      : data.upcomingDeadlines.slice(0, INITIAL_VISIBLE_LIST_ITEMS)
    : [];
  const hiddenDeadlinesCount = data ? data.upcomingDeadlines.length - visibleDeadlines.length : 0;

  const visibleSilent = data
    ? showAllSilent
      ? data.silentApplications
      : data.silentApplications.slice(0, INITIAL_VISIBLE_LIST_ITEMS)
    : [];
  const hiddenSilentCount = data ? data.silentApplications.length - visibleSilent.length : 0;

  const toggleChecklistGroup = (applicationId: string, index: number) => {
    setExpandedOverrides((prev) => {
      const current = prev[applicationId] ?? index < DEFAULT_EXPANDED_CHECKLIST_GROUPS;
      return { ...prev, [applicationId]: !current };
    });
  };

  const hasTodo =
    data != null &&
    (data.followUpsDue.length > 0 ||
      data.upcomingInterviews.length > 0 ||
      data.pendingChecklist.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">{t("today.title")}</h1>
        {data ? (
          <p className="tabular inline-flex items-center gap-2 rounded-full border border-border bg-surface/85 px-3.5 py-1.5 text-xs font-medium text-text-muted">
            <span>{formatDate(data.today, locale)}</span>
            <span aria-hidden className="text-border">•</span>
            <span className="font-semibold text-text">
              {t("today.appliedCount", { count: data.appliedTotal })}
            </span>
          </p>
        ) : null}
      </div>

      <section
        aria-labelledby="dup-check-heading"
        className="jj-glass-elevated relative overflow-hidden rounded-frame border border-primary/35 p-5 dark:border-[#2B4E8A] sm:p-6"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-[#3B82F6]/12 blur-3xl dark:bg-[#1D63DC]/22"
        />
        <div className="relative space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary-soft text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
              <SearchCheck className="size-5" aria-hidden />
            </span>
            <div>
              <h2 id="dup-check-heading" className="text-base font-bold tracking-tight text-text sm:text-lg">
                {t("duplicateCheck.title")}
              </h2>
              <p className="text-xs text-text-muted">{t("login.feature1Body")}</p>
            </div>
          </div>
          <DuplicateCheckPanel mode="standalone" onContinue={(payload) => openAddJob(payload)} />
        </div>
      </section>

      {todayQuery.isPending ? (
        <div className="space-y-4" role="status" aria-label={t("common.loading")}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SUMMARY_CARDS.map((s) => (
              <div key={s.status} className="h-24 animate-pulse rounded-card border border-border bg-surface/70" />
            ))}
          </div>
          <div className="h-56 animate-pulse rounded-card border border-border bg-surface/70" />
        </div>
      ) : todayQuery.isError ? (
        <div role="alert" className="jj-glass-card rounded-card border border-border p-6 text-center">
          <p className="text-sm text-text-muted">{t("common.errorGeneric")}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => void todayQuery.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : data && data.total === 0 ? (
        <section className="jj-glass-card rounded-card border border-border p-10 text-center">
          <p className="text-base font-medium text-text-muted">{t("applications.emptyTitle")}</p>
          <Button className="mt-5" onClick={() => openAddJob()}>
            <Plus aria-hidden />
            {t("today.emptyAction")}
          </Button>
        </section>
      ) : data ? (
        <>
          <section aria-label={t("today.chartTitle")} className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SUMMARY_CARDS.map(({ status: st, icon: Icon, badgeClass }) => (
              <Link
                key={st}
                to={`/app/applications?status=${st}`}
                className="jj-glass-card group flex flex-col justify-between rounded-card border border-border p-4 transition-colors hover:border-primary/45"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-text-muted">{t(`status.${st}`)}</span>
                  <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", badgeClass)}>
                    <Icon className="size-4" aria-hidden />
                  </span>
                </div>
                <span className="tabular mt-3 text-2xl font-bold tracking-tight text-text sm:text-3xl">
                  {data.counts[st] ?? 0}
                </span>
              </Link>
            ))}
          </section>

          <div className="grid gap-6 lg:grid-cols-[1fr_21.5rem] lg:items-start">
            <div className="space-y-5">
              <section id="todo" aria-labelledby="todo-h" className="jj-glass-card space-y-4 rounded-card border border-border p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary-soft text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
                      <CheckSquare className="size-4" aria-hidden />
                    </span>
                    <h2 id="todo-h" className="text-base font-bold tracking-tight text-text">
                      {t("today.todoTitle")}
                    </h2>
                  </div>
                  <Link to="/app/calendar" className="text-xs font-semibold text-primary hover:underline">
                    {t("nav.calendar")}
                  </Link>
                </div>

                {!hasTodo ? (
                  <p className="rounded-control border border-dashed border-border px-4 py-5 text-center text-sm text-text-muted">
                    {t("today.todoEmpty")}
                  </p>
                ) : (
                  <div className="space-y-5">
                    {data.upcomingInterviews.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-text-muted">{t("today.interviewsGroup")}</h3>
                          <span className="tabular rounded-full border border-border bg-surface-raised px-2 py-0.5 text-[11px] font-semibold text-text-muted">
                            {data.upcomingInterviews.length}
                          </span>
                        </div>
                        <ul className="space-y-2">
                          {data.upcomingInterviews.map((iv) => (
                            <li key={iv.id}>
                              <Link
                                to={`/app/applications/${iv.applicationId}`}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-raised/75 px-4 py-3 text-sm transition-colors hover:border-primary/45"
                              >
                                <p className="flex min-w-0 items-center gap-2 font-medium">
                                  <Video className="size-4 shrink-0 text-event-interview" aria-hidden />
                                  <span className="shrink-0 font-semibold text-event-interview">
                                    {iv.isToday ? t("today.interviewToday") : t("today.interviewTomorrow")}
                                  </span>
                                  <CompanyLogo
                                    name={iv.companyName}
                                    domain={iv.companyDomain}
                                    logoUrl={iv.companyLogoUrl}
                                    size="xs"
                                  />
                                  <span className="truncate text-text">
                                    {iv.companyName} — {iv.position} ({iv.round})
                                  </span>
                                </p>
                                <span className="tabular text-xs font-medium text-text-muted">
                                  {formatDateTime(iv.startsAt, locale)}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {data.followUpsDue.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-text-muted">{t("today.followUpsGroup")}</h3>
                          <span className="tabular rounded-full border border-border bg-surface-raised px-2 py-0.5 text-[11px] font-semibold text-text-muted">
                            {data.followUpsDue.length}
                          </span>
                        </div>
                        <ul className="space-y-2">
                          {data.followUpsDue.map((fu) => (
                            <li key={fu.applicationId}>
                              <Link
                                to={`/app/applications/${fu.applicationId}`}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-raised/75 px-4 py-3 text-sm transition-colors hover:border-primary/45"
                              >
                                <p className="flex min-w-0 items-center gap-2 font-medium">
                                  <CalendarClock className="size-4 shrink-0 text-event-follow-up" aria-hidden />
                                  <span className="shrink-0 font-semibold text-event-follow-up">
                                    {t("today.followUpLabel")}
                                  </span>
                                  <CompanyLogo
                                    name={fu.companyName}
                                    domain={fu.companyDomain}
                                    logoUrl={fu.companyLogoUrl}
                                    size="xs"
                                  />
                                  <span className="truncate text-text">
                                    {fu.companyName} — {fu.position}
                                  </span>
                                </p>
                                <span className="tabular text-xs font-medium text-text-muted">
                                  {formatDate(fu.followUpDate, locale)}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {checklistGroups.length > 0 ? (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-text-muted">{t("today.checklistGroup")}</h3>
                          <span className="tabular rounded-full border border-border bg-surface-raised px-2 py-0.5 text-[11px] font-semibold text-text-muted">
                            {data.pendingChecklist.length}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {visibleChecklistGroups.map((group, idx) => {
                            const isExpanded =
                              expandedOverrides[group.applicationId] ?? idx < DEFAULT_EXPANDED_CHECKLIST_GROUPS;
                            return (
                              <div
                                key={group.applicationId}
                                className="overflow-hidden rounded-control border border-border bg-surface-raised/45"
                              >
                                <div className="flex items-center gap-1 pr-2">
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onClick={() => toggleChecklistGroup(group.applicationId, idx)}
                                    className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-raised/80"
                                  >
                                    <span className="flex min-w-0 items-center gap-2.5">
                                      {isExpanded ? (
                                        <ChevronDown className="size-4 shrink-0 text-text-muted" aria-hidden />
                                      ) : (
                                        <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
                                      )}
                                      <CompanyLogo
                                        name={group.companyName}
                                        domain={group.companyDomain}
                                        logoUrl={group.companyLogoUrl}
                                        size="sm"
                                      />
                                      <span className="min-w-0">
                                        <span className="block truncate text-sm font-semibold text-text">
                                          {group.companyName}
                                        </span>
                                        <span className="block truncate text-xs text-text-muted">
                                          {group.position}
                                        </span>
                                      </span>
                                    </span>
                                    <span className="tabular shrink-0 rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-medium text-text-muted">
                                      {t("today.checklistRemaining", { count: group.items.length })}
                                    </span>
                                  </button>
                                  <Link
                                    to={`/app/applications/${group.applicationId}`}
                                    aria-label={t("duplicateCheck.viewDetail")}
                                    title={t("duplicateCheck.viewDetail")}
                                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-surface hover:text-primary"
                                  >
                                    <ArrowUpRight className="size-4" aria-hidden />
                                  </Link>
                                </div>
                                {isExpanded ? (
                                  <ul className="divide-y divide-border/60 border-t border-border/70 bg-surface/55 px-3.5">
                                    {group.items.map((item) => (
                                      <li key={item.id} className="py-2 text-sm">
                                        <label className="flex min-h-7 cursor-pointer items-center gap-2.5">
                                          <input
                                            type="checkbox"
                                            checked={item.isDone}
                                            onChange={() => patchChecklist.mutate({ id: item.id, isDone: !item.isDone })}
                                            className="size-4 accent-[#1D63DC]"
                                          />
                                          <span className="text-text">{item.label}</span>
                                        </label>
                                      </li>
                                    ))}
                                  </ul>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                        {checklistGroups.length > INITIAL_VISIBLE_CHECKLIST_GROUPS ? (
                          <button
                            type="button"
                            onClick={() => setShowAllChecklists((prev) => !prev)}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            {showAllChecklists
                              ? t("common.showLess")
                              : t("common.showMore", { count: hiddenChecklistGroupsCount })}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )}
              </section>

              <section aria-labelledby="deadlines-h" className="jj-glass-card space-y-3 rounded-card border border-border p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-status-closed-bg text-status-closed-fg">
                      <Clock className="size-4" aria-hidden />
                    </span>
                    <h2 id="deadlines-h" className="text-base font-bold tracking-tight text-text">
                      {t("today.deadlinesTitle")}
                    </h2>
                  </div>
                  {data.upcomingDeadlines.length > 0 ? (
                    <span className="tabular rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-xs font-semibold text-text-muted">
                      {data.upcomingDeadlines.length}
                    </span>
                  ) : null}
                </div>
                {data.upcomingDeadlines.length === 0 ? (
                  <p className="text-sm text-text-muted">{t("today.deadlinesEmpty")}</p>
                ) : (
                  <>
                    <ul className="divide-y divide-border/70">
                      {visibleDeadlines.map((dl) => {
                        const daysUntil = diffDays(data.today, dl.deadlineDate);
                        const relativeLabel =
                          daysUntil === 0
                            ? t("today.deadlineToday")
                            : daysUntil === 1
                              ? t("today.deadlineTomorrow")
                              : daysUntil != null && daysUntil > 1
                                ? t("today.deadlineInDays", { count: daysUntil })
                                : null;
                        const isUrgent = daysUntil != null && daysUntil <= 1;
                        return (
                          <li key={dl.applicationId} className="py-2.5 first:pt-1 last:pb-0">
                            <Link
                              to={`/app/applications/${dl.applicationId}`}
                              className="flex flex-wrap items-center justify-between gap-2 text-sm transition-colors hover:text-primary"
                            >
                              <span className="flex min-w-0 items-center gap-2 font-medium text-text">
                                <CompanyLogo
                                  name={dl.companyName}
                                  domain={dl.companyDomain}
                                  logoUrl={dl.companyLogoUrl}
                                  size="xs"
                                />
                                <span className="truncate">
                                  {dl.companyName} <span className="font-normal text-text-muted">— {dl.position}</span>
                                </span>
                              </span>
                              <span className="tabular flex shrink-0 items-center gap-2">
                                {relativeLabel ? (
                                  <span
                                    className={cn(
                                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                      isUrgent
                                        ? "bg-status-closed-bg text-status-closed-fg"
                                        : "border border-border bg-surface-raised text-text",
                                    )}
                                  >
                                    {relativeLabel}
                                  </span>
                                ) : null}
                                <span className="text-xs font-medium text-text-muted">
                                  {formatDate(dl.deadlineDate, locale)}
                                </span>
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                    {data.upcomingDeadlines.length > INITIAL_VISIBLE_LIST_ITEMS ? (
                      <button
                        type="button"
                        onClick={() => setShowAllDeadlines((prev) => !prev)}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        {showAllDeadlines
                          ? t("common.showLess")
                          : t("common.showMore", { count: hiddenDeadlinesCount })}
                      </button>
                    ) : null}
                  </>
                )}
              </section>

              <section aria-labelledby="silent-h" className="jj-glass-card space-y-3 rounded-card border border-border p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-status-offer-bg text-status-offer-fg">
                      <AlertCircle className="size-4" aria-hidden />
                    </span>
                    <h2 id="silent-h" className="text-base font-bold tracking-tight text-text">
                      {t("today.silentTitle")}
                    </h2>
                  </div>
                  <span className="text-xs text-text-muted">{t("today.silentHint")}</span>
                </div>
                {data.silentApplications.length === 0 ? (
                  <p className="text-sm text-text-muted">{t("today.silentEmpty")}</p>
                ) : (
                  <>
                    <ul className="divide-y divide-border/70">
                      {visibleSilent.map((s) => {
                        const silentDays = diffDays(s.followUpDate, data.today);
                        return (
                          <li key={s.applicationId} className="py-2.5 first:pt-1 last:pb-0">
                            <Link
                              to={`/app/applications/${s.applicationId}`}
                              className="flex flex-wrap items-center justify-between gap-2 text-sm transition-colors hover:text-primary"
                            >
                              <span className="flex min-w-0 items-center gap-2 font-medium text-text">
                                <CompanyLogo
                                  name={s.companyName}
                                  domain={s.companyDomain}
                                  logoUrl={s.companyLogoUrl}
                                  size="xs"
                                />
                                <span className="truncate">
                                  {s.companyName} <span className="font-normal text-text-muted">— {s.position}</span>
                                </span>
                              </span>
                              <span className="tabular flex shrink-0 items-center gap-2">
                                {silentDays != null && silentDays > 0 ? (
                                  <>
                                    <span className="rounded-full bg-status-offer-bg px-2.5 py-0.5 text-xs font-semibold text-status-offer-fg">
                                      {t("today.silentDays", { count: silentDays })}
                                    </span>
                                    <span className="text-xs font-medium text-text-muted">
                                      {formatDate(s.followUpDate, locale)}
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-xs font-medium text-text-muted">
                                    {t("today.silentSince", { date: formatDate(s.followUpDate, locale) })}
                                  </span>
                                )}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                    {data.silentApplications.length > INITIAL_VISIBLE_LIST_ITEMS ? (
                      <button
                        type="button"
                        onClick={() => setShowAllSilent((prev) => !prev)}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        {showAllSilent
                          ? t("common.showLess")
                          : t("common.showMore", { count: hiddenSilentCount })}
                      </button>
                    ) : null}
                  </>
                )}
              </section>
            </div>

            <div className="space-y-5 lg:sticky lg:top-22">
              <aside aria-labelledby="chart-h" className="jj-glass-card rounded-card border border-border p-5 sm:p-6">
                <h2 id="chart-h" className="mb-4 text-base font-bold tracking-tight text-text">
                  {t("today.chartTitle")}
                </h2>
                <StatusDonutChart counts={data.counts} total={data.total} />
              </aside>

              <section aria-labelledby="recent-h" className="jj-glass-card space-y-3 rounded-card border border-border p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="recent-h" className="text-base font-bold tracking-tight text-text">
                    {t("today.recentTitle")}
                  </h2>
                  <Link to="/app/applications" className="text-xs font-semibold text-primary hover:underline">
                    {t("today.viewAll")}
                  </Link>
                </div>
                <ul className="divide-y divide-border/70">
                  {data.recentApplications.map((app) => (
                    <li key={app.id} className="py-3 first:pt-1 last:pb-0">
                      <Link
                        to={`/app/applications/${app.id}`}
                        className="flex items-start justify-between gap-2.5 text-sm transition-colors hover:text-primary"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <CompanyLogo
                            name={app.companyName}
                            domain={app.companyDomain}
                            logoUrl={app.companyLogoUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-text">{app.companyName}</p>
                            <p className="truncate text-xs text-text-muted">{app.position}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          <StatusBadge status={app.status} />
                          {app.isSilent ? <SilentBadge /> : null}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
