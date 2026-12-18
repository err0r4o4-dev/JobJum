import type { TFunction } from "i18next";
import {
  ArrowLeft,
  Banknote,
  Calendar,
  CalendarClock,
  CalendarPlus,
  Clock,
  Compass,
  ExternalLink,
  Globe,
  ImagePlus,
  MapPin,
  Pencil,
  Trash2,
  Video,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { ChecklistSection } from "@/features/checklist/ChecklistSection";
import { CompanyLogo } from "@/features/companies/CompanyLogo";
import { CompanyLogoDialog } from "@/features/companies/CompanyLogoDialog";
import { type Interview, useDeleteInterview } from "@/features/interviews/api";
import { InterviewDialog } from "@/features/interviews/InterviewDialog";
import { ApiError } from "@/shared/api/client";
import type { Locale } from "@/shared/i18n/locale";
import { cn } from "@/shared/lib/cn";
import { formatDate, formatDateTime, formatTimestamp } from "@/shared/lib/dates";
import { Button } from "@/shared/ui/button";
import { SilentBadge, StatusBadge } from "@/shared/ui/StatusBadge";
import { useApplication } from "./api";
import { ChangeStatusDialog } from "./ChangeStatusDialog";
import { DeleteApplicationDialog } from "./DeleteApplicationDialog";
import { EditApplicationDialog } from "./EditApplicationDialog";

type Tab = "details" | "timeline" | "checklist" | "notes";

function formatSalary(min: number | null, max: number | null, t: TFunction): string {
  const fmt = (n: number) => n.toLocaleString("en-US");
  if (min != null && max != null) return t("applications.salaryRange", { min: fmt(min), max: fmt(max) });
  if (min != null) return t("applications.salaryFrom", { min: fmt(min) });
  if (max != null) return t("applications.salaryUpTo", { max: fmt(max) });
  return "—";
}

function isHttpUrl(v: string): boolean {
  return /^https?:\/\/.+/i.test(v);
}

export function ApplicationDetailPage() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;
  const detail = useApplication(id);
  const deleteInterview = useDeleteInterview(id ?? "");

  const [tab, setTab] = useState<Tab>("details");
  const [statusOpen, setStatusOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [logoOpen, setLogoOpen] = useState(false);
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [editingInterview, setEditingInterview] = useState<Interview | null>(null);

  if (detail.isPending) {
    return (
      <div className="space-y-4" role="status" aria-label={t("common.loading")}>
        <div className="h-32 animate-pulse rounded-frame border border-border bg-surface/70" />
        <div className="h-56 animate-pulse rounded-card border border-border bg-surface/70" />
      </div>
    );
  }

  if (detail.isError) {
    const is404 = detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <div role="alert" className="jj-glass-card rounded-card border border-border p-8 text-center">
        <p className="font-medium text-text-muted">
          {is404 ? t("applications.notFound") : t("common.errorGeneric")}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button asChild variant="secondary">
            <Link to="/app/applications">{t("applications.title")}</Link>
          </Button>
          {!is404 ? (
            <Button onClick={() => void detail.refetch()}>{t("common.retry")}</Button>
          ) : null}
        </div>
      </div>
    );
  }

  const app = detail.data;
  if (!app) return null;

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "details", label: t("applications.tabDetails") },
    { id: "timeline", label: t("applications.tabTimeline") },
    { id: "checklist", label: t("applications.tabChecklist") },
    { id: "notes", label: t("applications.tabNotes") },
  ];

  const nowIso = new Date().toISOString();
  const nextInterview = app.interviews.find((iv) => iv.startsAt >= nowIso) ?? null;

  const nextStepText = nextInterview
    ? t("applications.nextStepInterview", {
        round: nextInterview.round,
        date: formatDateTime(nextInterview.startsAt, locale),
      })
    : app.status === "interested" && app.deadlineDate
      ? t("applications.nextStepDeadline", { date: formatDate(app.deadlineDate, locale) })
      : app.status === "waiting" && app.followUpDate
        ? t("applications.nextStepFollowUp", { date: formatDate(app.followUpDate, locale) })
        : t("applications.nextStepNone");

  const timelineItems = [
    ...app.events.map((ev) => ({
      key: `ev-${ev.id}`,
      at: ev.createdAt,
      kind: "status" as const,
      text: ev.fromStatus
        ? t("applications.timelineChanged", {
            from: t(`status.${ev.fromStatus}`),
            to: t(`status.${ev.toStatus}`),
          })
        : t("applications.timelineCreated", { status: t(`status.${ev.toStatus}`) }),
      sub: "",
    })),
    ...app.interviews.map((iv) => ({
      key: `iv-${iv.id}`,
      at: iv.startsAt,
      kind: "interview" as const,
      text: t("interviews.timelineLabel", { round: iv.round }),
      sub: iv.locationOrLink,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="space-y-6">
      <Link
        to="/app/applications"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("applications.backToList")}
      </Link>

      <section className="jj-glass-elevated rounded-frame border border-border p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <button
              type="button"
              onClick={() => setLogoOpen(true)}
              aria-label={t("companyLogo.editTrigger", { company: app.companyName })}
              title={t("companyLogo.editTrigger", { company: app.companyName })}
              className="group relative shrink-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <CompanyLogo
                name={app.companyName}
                domain={app.companyDomain}
                logoUrl={app.companyLogoUrl}
                size="lg"
              />
              <span
                aria-hidden
                className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border border-border bg-surface text-text-muted shadow-sm transition-colors group-hover:border-primary/40 group-hover:text-primary"
              >
                <ImagePlus className="size-3.5" />
              </span>
            </button>
            <div className="min-w-0 space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">{app.companyName}</h1>
              <p className="text-base font-medium text-text-muted">
                {app.position} · {t(`jobType.${app.jobType}`)}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <StatusBadge status={app.status} />
                {app.isSilent ? <SilentBadge /> : null}
                <span className="text-xs text-text-muted">
                  {t("applications.updatedByYou", { date: formatTimestamp(app.statusUpdatedAt, locale) })}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setStatusOpen(true)}>{t("applications.changeStatus")}</Button>
            <Button variant="secondary" onClick={() => setEditOpen(true)}>
              <Pencil aria-hidden />
              {t("common.edit")}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setDeleteOpen(true)} aria-label={t("common.delete")}>
              <Trash2 className="text-danger" aria-hidden />
            </Button>
          </div>
        </div>
      </section>

      <div
        role="tablist"
        className="inline-flex max-w-full gap-1 overflow-x-auto rounded-control border border-border bg-surface/80 p-1 backdrop-blur-sm"
      >
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => setTab(tb.id)}
            className={cn(
              "min-h-9 shrink-0 rounded-[9px] px-4 text-sm font-medium transition-all",
              tab === tb.id
                ? "bg-primary-soft font-semibold text-text shadow-xs dark:bg-[#102347]"
                : "text-text-muted hover:text-text",
            )}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === "details" ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_20rem] lg:items-start">
          <div className="space-y-5">
            <section className="jj-glass-card rounded-card border border-border p-5 sm:p-6">
              <h2 className="mb-5 text-base font-bold tracking-tight text-text">
                {t("applications.infoTitle")}
              </h2>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <DetailRow
                  icon={Clock}
                  label={t("applications.fieldDeadline")}
                  value={app.deadlineDate ? formatDate(app.deadlineDate, locale) : "—"}
                  tabular
                />
                <DetailRow
                  icon={Calendar}
                  label={t("applications.fieldAppliedDate")}
                  value={app.appliedDate ? formatDate(app.appliedDate, locale) : "—"}
                  tabular
                />
                <DetailRow
                  icon={CalendarClock}
                  label={t("applications.fieldFollowUp")}
                  value={app.followUpDate ? formatDate(app.followUpDate, locale) : "—"}
                  tabular
                />
                <DetailRow icon={Globe} label={t("applications.fieldChannel")} value={app.channel ?? "—"} />
                <DetailRow icon={MapPin} label={t("applications.fieldLocation")} value={app.location ?? "—"} />
                <DetailRow
                  icon={Banknote}
                  label={t("applications.fieldSalaryMin")}
                  value={formatSalary(app.salaryMin, app.salaryMax, t)}
                  tabular
                />
              </dl>
              {app.url ? (
                <div className="mt-5 border-t border-border/70 pt-4">
                  <a
                    href={app.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                  >
                    <ExternalLink className="size-4" aria-hidden />
                    {t("applications.openLink")}
                  </a>
                </div>
              ) : null}
            </section>

            <section className="jj-glass-card rounded-card border border-border p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold tracking-tight text-text">{t("interviews.title")}</h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingInterview(null);
                    setInterviewOpen(true);
                  }}
                >
                  <CalendarPlus aria-hidden />
                  {t("interviews.addButton")}
                </Button>
              </div>
              {app.interviews.length === 0 ? (
                <p className="mt-4 rounded-control border border-dashed border-border px-4 py-5 text-center text-sm text-text-muted">
                  {t("interviews.empty")}
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {app.interviews.map((iv) => (
                    <li
                      key={iv.id}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-control border border-border bg-surface-raised/70 p-3.5 text-sm"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="flex items-center gap-2 font-semibold text-text">
                          <Video className="size-4 shrink-0 text-event-interview" aria-hidden />
                          <span>{iv.round}</span>
                        </p>
                        <p className="tabular text-xs font-medium text-text-muted">
                          {formatDateTime(iv.startsAt, locale)}
                        </p>
                        {iv.locationOrLink ? (
                          isHttpUrl(iv.locationOrLink) ? (
                            <a
                              href={iv.locationOrLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 break-all text-xs font-medium text-primary hover:underline"
                            >
                              <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                              {iv.locationOrLink}
                            </a>
                          ) : (
                            <p className="text-xs text-text-muted">{iv.locationOrLink}</p>
                          )
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={t("common.edit")}
                          onClick={() => {
                            setEditingInterview(iv);
                            setInterviewOpen(true);
                          }}
                        >
                          <Pencil className="size-4" aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={t("common.delete")}
                          onClick={() => deleteInterview.mutate(iv.id)}
                        >
                          <Trash2 className="size-4 text-danger" aria-hidden />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside className="jj-glass-elevated rounded-card border border-primary/35 p-5 dark:border-[#2B4E8A] sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary-soft text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
                <Compass className="size-4" aria-hidden />
              </span>
              <h2 className="text-sm font-bold tracking-tight text-text">{t("applications.nextStepCard")}</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-text">{nextStepText}</p>
          </aside>
        </div>
      ) : null}

      {tab === "timeline" ? (
        <section className="jj-glass-card rounded-card border border-border p-5 sm:p-6">
          <ol className="relative space-y-5 pl-6 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-px before:bg-border">
            {timelineItems.map((item) => (
              <li key={item.key} className="relative flex flex-wrap items-start justify-between gap-2 text-sm">
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-1.5 -left-6 size-3.5 rounded-full border-2 border-surface",
                    item.kind === "interview" ? "bg-event-interview" : "bg-primary",
                  )}
                />
                <div className="min-w-0">
                  <p className="font-medium text-text">{item.text}</p>
                  {item.sub ? <p className="mt-0.5 text-xs text-text-muted">{item.sub}</p> : null}
                </div>
                <span className="tabular text-xs font-medium text-text-muted">
                  {formatDateTime(item.at, locale)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {tab === "checklist" ? (
        <ChecklistSection applicationId={app.id} items={app.checklistItems} />
      ) : null}

      {tab === "notes" ? (
        <section className="jj-glass-card rounded-card border border-border p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold tracking-tight text-text">{t("applications.tabNotes")}</h2>
            <Button variant="secondary" size="sm" onClick={() => setNotesOpen(true)}>
              <Pencil aria-hidden />
              {t("applications.editNotes")}
            </Button>
          </div>
          {app.notes ? (
            <p className="mt-4 whitespace-pre-wrap rounded-control border border-border bg-surface-raised/60 p-4 text-sm leading-relaxed text-text">
              {app.notes}
            </p>
          ) : (
            <p className="mt-4 rounded-control border border-dashed border-border px-4 py-6 text-center text-sm text-text-muted">
              {t("applications.emptyNotes")}
            </p>
          )}
        </section>
      ) : null}

      <ChangeStatusDialog application={app} open={statusOpen} onOpenChange={setStatusOpen} />
      <EditApplicationDialog application={app} open={editOpen} onOpenChange={setEditOpen} />
      <EditApplicationDialog application={app} open={notesOpen} notesOnly onOpenChange={setNotesOpen} />
      <DeleteApplicationDialog application={app} open={deleteOpen} onOpenChange={setDeleteOpen} redirectAfter />
      {logoOpen ? (
        <CompanyLogoDialog
          key={`${app.companyId}:${app.companyDomain ?? ""}:${app.companyLogoUrl ?? ""}`}
          company={{
            companyId: app.companyId,
            companyName: app.companyName,
            companyDomain: app.companyDomain,
            companyLogoUrl: app.companyLogoUrl,
          }}
          open={logoOpen}
          onOpenChange={setLogoOpen}
        />
      ) : null}
      <InterviewDialog
        applicationId={app.id}
        interview={editingInterview}
        open={interviewOpen}
        onOpenChange={(o) => {
          setInterviewOpen(o);
          if (!o) setEditingInterview(null);
        }}
      />
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
  tabular,
}: {
  icon: typeof Calendar;
  label: string;
  value: string;
  tabular?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 rounded-control border border-border/60 bg-surface-raised/45 p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary-soft text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-text-muted">{label}</dt>
        <dd className={cn("mt-0.5 font-semibold text-text", tabular && "tabular")}>{value}</dd>
      </div>
    </div>
  );
}
