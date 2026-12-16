import { Award, Bookmark, CalendarClock, Clock, Plus, SearchCheck, Video, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useAddJob } from "@/app/AddJobContext";
import { usePatchChecklistItem } from "@/features/checklist/api";
import { DuplicateCheckPanel } from "@/features/duplicate-check/DuplicateCheckPanel";
import type { Locale } from "@/shared/i18n/locale";
import { cn } from "@/shared/lib/cn";
import { formatDate, formatDateTime } from "@/shared/lib/dates";
import type { ApplicationStatus } from "@/shared/lib/status";
import { Button } from "@/shared/ui/button";
import { SilentBadge, StatusBadge } from "@/shared/ui/StatusBadge";
import { useToday } from "./api";
import { StatusDonutChart } from "./StatusDonutChart";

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

  const data = todayQuery.data;

  const hasTodo =
    data != null &&
    (data.followUpsDue.length > 0 ||
      data.upcomingInterviews.length > 0 ||
      data.pendingChecklist.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("today.title")}</h1>
        {data ? (
          <p className="tabular text-sm text-text-muted">
            {formatDate(data.today, locale)} · {t("today.appliedCount", { count: data.appliedTotal })}
          </p>
        ) : null}
      </div>

      {/* 1. ช่องเช็กก่อนยื่น: จุดเด่นของหน้า (DESIGN.md › A5, A12) */}
      <section
        aria-labelledby="dup-check-heading"
        className="jj-surface-card rounded-frame border-2 border-primary/35 bg-surface p-5"
      >
        <div className="mb-3 flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-control bg-primary-soft text-primary">
            <SearchCheck className="size-4" aria-hidden />
          </span>
          <h2 id="dup-check-heading" className="text-base font-semibold">
            {t("duplicateCheck.title")}
          </h2>
        </div>
        <DuplicateCheckPanel mode="standalone" onContinue={(payload) => openAddJob(payload)} />
      </section>

      {todayQuery.isPending ? (
        <div className="space-y-4" role="status" aria-label={t("common.loading")}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SUMMARY_CARDS.map((s) => (
              <div key={s.status} className="h-24 animate-pulse rounded-card border border-border bg-surface" />
            ))}
          </div>
          <div className="h-48 animate-pulse rounded-card border border-border bg-surface" />
        </div>
      ) : todayQuery.isError ? (
        <div role="alert" className="jj-surface-card rounded-card border border-border bg-surface p-5 text-center">
          <p className="text-sm text-text-muted">{t("common.errorGeneric")}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => void todayQuery.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : data && data.total === 0 ? (
        <section className="jj-surface-card rounded-card border border-border bg-surface p-8 text-center">
          <p className="text-text-muted">{t("applications.emptyTitle")}</p>
          <Button className="mt-4" onClick={() => openAddJob()}>
            <Plus aria-hidden />
            {t("common.addJob")}
          </Button>
        </section>
      ) : data ? (
        <>
          {/* 2. สรุปจำนวนแยกตามสถานะ กดไปหน้ารายการที่กรองไว้ได้ */}
          <section aria-label={t("today.chartTitle")} className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SUMMARY_CARDS.map(({ status: st, icon: Icon, badgeClass }) => (
              <Link
                key={st}
                to={`/app/applications?status=${st}`}
                className="jj-surface-card group flex flex-col justify-between rounded-card border border-border bg-surface p-4 transition-colors hover:border-primary/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-text-muted">{t(`status.${st}`)}</span>
                  <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-control", badgeClass)}>
                    <Icon className="size-3.5" aria-hidden />
                  </span>
                </div>
                <span className="tabular mt-3 text-2xl font-bold tracking-tight text-text">
                  {data.counts[st] ?? 0}
                </span>
              </Link>
            ))}
          </section>

          {/* 3–6. งานที่ต้องทำ / ใกล้ถึงกำหนด / ยังเงียบ มาก่อนสัดส่วนสถานะ (DESIGN.md › A2, A5) */}
          <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
            <div className="space-y-6">
              {/* 3. งานที่ต้องทำ */}
              <section id="todo" aria-labelledby="todo-h" className="jj-surface-card rounded-card border border-border bg-surface p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="todo-h" className="font-semibold">
                    {t("today.todoTitle")}
                  </h2>
                  <Link to="/app/calendar" className="text-xs font-medium text-primary hover:underline">
                    {t("nav.calendar")}
                  </Link>
                </div>
                {!hasTodo ? (
                  <p className="text-sm text-text-muted">{t("today.todoEmpty")}</p>
                ) : (
                  <div className="space-y-4">
                    {data.upcomingInterviews.length > 0 ? (
                      <ul className="space-y-2">
                        {data.upcomingInterviews.map((iv) => (
                          <li key={iv.id}>
                            <Link
                              to={`/app/applications/${iv.applicationId}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-raised px-3.5 py-2.5 text-sm transition-colors hover:border-primary/50"
                            >
                              <div className="min-w-0">
                                <p className="flex items-center gap-2 font-medium">
                                  <Video className="size-4 shrink-0 text-event-interview" aria-hidden />
                                  <span className="text-event-interview">
                                    {iv.isToday ? t("today.interviewToday") : t("today.interviewTomorrow")}
                                  </span>
                                  <span className="truncate">
                                    · {iv.companyName} — {iv.position} ({iv.round})
                                  </span>
                                </p>
                              </div>
                              <span className="tabular text-xs text-text-muted">
                                {formatDateTime(iv.startsAt, locale)}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {data.followUpsDue.length > 0 ? (
                      <ul className="space-y-2">
                        {data.followUpsDue.map((fu) => (
                          <li key={fu.applicationId}>
                            <Link
                              to={`/app/applications/${fu.applicationId}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-raised px-3.5 py-2.5 text-sm transition-colors hover:border-primary/50"
                            >
                              <p className="flex min-w-0 items-center gap-2 font-medium">
                                <CalendarClock className="size-4 shrink-0 text-event-follow-up" aria-hidden />
                                <span className="text-event-follow-up">{t("today.followUpLabel")}</span>
                                <span className="truncate">
                                  · {fu.companyName} — {fu.position}
                                </span>
                              </p>
                              <span className="tabular text-xs text-text-muted">
                                {formatDate(fu.followUpDate, locale)}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {data.pendingChecklist.length > 0 ? (
                      <div className="space-y-2">
                        <h3 className="text-xs font-medium text-text-muted">{t("today.checklistGroup")}</h3>
                        <ul className="divide-y divide-border">
                          {data.pendingChecklist.map((item) => (
                            <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                              <label className="flex min-h-7 flex-1 cursor-pointer items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={item.isDone}
                                  onChange={() => patchChecklist.mutate({ id: item.id, isDone: !item.isDone })}
                                  className="size-4 accent-[var(--jj-primary)]"
                                />
                                <span>{item.label}</span>
                              </label>
                              <Link
                                to={`/app/applications/${item.applicationId}`}
                                className="shrink-0 text-xs text-text-muted hover:text-primary hover:underline"
                              >
                                {item.companyName}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                )}
              </section>

              {/* 4. ใกล้ถึงกำหนด (วันปิดรับของ interested ภายใน 7 วัน) */}
              <section aria-labelledby="deadlines-h" className="jj-surface-card rounded-card border border-border bg-surface p-5 space-y-3">
                <h2 id="deadlines-h" className="font-semibold">
                  {t("today.deadlinesTitle")}
                </h2>
                {data.upcomingDeadlines.length === 0 ? (
                  <p className="text-sm text-text-muted">{t("today.deadlinesEmpty")}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {data.upcomingDeadlines.map((dl) => (
                      <li key={dl.applicationId} className="py-2.5">
                        <Link
                          to={`/app/applications/${dl.applicationId}`}
                          className="flex flex-wrap items-center justify-between gap-2 text-sm hover:text-primary"
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <Clock className="size-4 text-event-deadline" aria-hidden />
                            {dl.companyName} — {dl.position}
                          </span>
                          <span className="tabular text-xs font-medium text-event-deadline">
                            {formatDate(dl.deadlineDate, locale)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* 5. ยังเงียบ (waiting ที่เลย follow_up_date) */}
              <section aria-labelledby="silent-h" className="jj-surface-card rounded-card border border-border bg-surface p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="silent-h" className="font-semibold">
                    {t("today.silentTitle")}
                  </h2>
                  <span className="text-xs text-text-muted">{t("today.silentHint")}</span>
                </div>
                {data.silentApplications.length === 0 ? (
                  <p className="text-sm text-text-muted">{t("today.silentEmpty")}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {data.silentApplications.map((s) => (
                      <li key={s.applicationId} className="py-2.5">
                        <Link
                          to={`/app/applications/${s.applicationId}`}
                          className="flex flex-wrap items-center justify-between gap-2 text-sm hover:text-primary"
                        >
                          <span className="font-medium">
                            {s.companyName} — {s.position}
                          </span>
                          <span className="tabular text-xs text-text-muted">
                            {t("today.silentSince", { date: formatDate(s.followUpDate, locale) })}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* 6. สัดส่วนสถานะ (donut + legend) อยู่ด้านขวาบน desktop และล่างสุดบนมือถือ */}
            <aside aria-labelledby="chart-h" className="jj-surface-card self-start rounded-card border border-border bg-surface p-5">
              <h2 id="chart-h" className="mb-4 font-semibold">
                {t("today.chartTitle")}
              </h2>
              <StatusDonutChart counts={data.counts} total={data.total} />
            </aside>
          </div>

          {/* 7. ใบสมัครล่าสุด 5 รายการ */}
          <section aria-labelledby="recent-h" className="jj-surface-card rounded-card border border-border bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="recent-h" className="font-semibold">
                {t("today.recentTitle")}
              </h2>
              <Link to="/app/applications" className="text-sm font-medium text-primary hover:underline">
                {t("today.viewAll")}
              </Link>
            </div>
            <ul className="divide-y divide-border">
              {data.recentApplications.map((app) => (
                <li key={app.id} className="py-3 first:pt-1 last:pb-1">
                  <Link
                    to={`/app/applications/${app.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm hover:text-primary"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-text">{app.companyName}</p>
                      <p className="truncate text-xs text-text-muted">{app.position}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={app.status} />
                      {app.isSilent ? <SilentBadge /> : null}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}
