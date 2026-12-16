import type { TFunction } from "i18next";
import { ArrowLeft, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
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

type Tab = "details" | "timeline" | "notes";

function formatSalary(min: number | null, max: number | null, t: TFunction): string {
  const fmt = (n: number) => n.toLocaleString("en-US");
  if (min != null && max != null) return t("applications.salaryRange", { min: fmt(min), max: fmt(max) });
  if (min != null) return t("applications.salaryFrom", { min: fmt(min) });
  if (max != null) return t("applications.salaryUpTo", { max: fmt(max) });
  return "—";
}

export function ApplicationDetailPage() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;
  const detail = useApplication(id);

  const [tab, setTab] = useState<Tab>("details");
  const [statusOpen, setStatusOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (detail.isPending) {
    return (
      <div className="space-y-4" role="status" aria-label={t("common.loading")}>
        <div className="h-28 animate-pulse rounded-card border border-border bg-surface" />
        <div className="h-48 animate-pulse rounded-card border border-border bg-surface" />
      </div>
    );
  }

  if (detail.isError) {
    const is404 = detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <div role="alert" className="rounded-card border border-border bg-surface p-6 text-center">
        <p className="text-text-muted">{is404 ? t("applications.notFound") : t("common.errorGeneric")}</p>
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
    { id: "notes", label: t("applications.tabNotes") },
  ];

  const nextStepText =
    app.status === "interested" && app.deadlineDate
      ? t("applications.nextStepDeadline", { date: formatDate(app.deadlineDate, locale) })
      : app.status === "waiting" && app.followUpDate
        ? t("applications.nextStepFollowUp", { date: formatDate(app.followUpDate, locale) })
        : t("applications.nextStepNone");

  return (
    <div className="space-y-6">
      <Link
        to="/app/applications"
        className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("applications.title")}
      </Link>

      {/* ส่วนหัวอยู่ด้านบนเสมอ */}
      <section className="rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl font-semibold">{app.companyName}</h1>
            <p className="text-base text-text-muted">
              {app.position} · {t(`jobType.${app.jobType}`)}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <StatusBadge status={app.status} />
              {app.isSilent ? <SilentBadge /> : null}
              <span className="text-xs text-text-muted">
                {t("applications.updatedByYou", { date: formatTimestamp(app.statusUpdatedAt, locale) })}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setStatusOpen(true)}>{t("applications.changeStatus")}</Button>
            <Button variant="secondary" onClick={() => setEditOpen(true)}>
              <Pencil aria-hidden />
              {t("common.edit")}
            </Button>
            <Button variant="ghost" onClick={() => setDeleteOpen(true)} aria-label={t("common.delete")}>
              <Trash2 className="text-danger" aria-hidden />
            </Button>
          </div>
        </div>
      </section>

      {/* แท็บเนื้อหา (แท็บเอกสารยังไม่แสดงตาม OQ17) */}
      <div role="tablist" className="flex gap-1 border-b border-border">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => setTab(tb.id)}
            className={cn(
              "min-h-10 border-b-2 px-4 text-sm font-medium transition-colors",
              tab === tb.id
                ? "border-primary text-text"
                : "border-transparent text-text-muted hover:text-text",
            )}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === "details" ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
          <section className="rounded-card border border-border bg-surface p-5">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <DetailRow label={t("applications.fieldDeadline")} value={app.deadlineDate ? formatDate(app.deadlineDate, locale) : "—"} tabular />
              <DetailRow label={t("applications.fieldAppliedDate")} value={app.appliedDate ? formatDate(app.appliedDate, locale) : "—"} tabular />
              <DetailRow label={t("applications.fieldFollowUp")} value={app.followUpDate ? formatDate(app.followUpDate, locale) : "—"} tabular />
              <DetailRow label={t("applications.fieldChannel")} value={app.channel ?? "—"} />
              <DetailRow label={t("applications.fieldLocation")} value={app.location ?? "—"} />
              <DetailRow label={t("applications.fieldSalaryMin")} value={formatSalary(app.salaryMin, app.salaryMax, t)} tabular />
            </dl>
            {app.url ? (
              <div className="mt-5 border-t border-border pt-4">
                <a
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  <ExternalLink className="size-4" aria-hidden />
                  {t("applications.openLink")}
                </a>
              </div>
            ) : null}
          </section>

          <aside className="rounded-card border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold">{t("applications.nextStepCard")}</h2>
            <p className="mt-2 text-sm text-text-muted">{nextStepText}</p>
          </aside>
        </div>
      ) : null}

      {tab === "timeline" ? (
        <section className="rounded-card border border-border bg-surface p-5">
          <ol className="space-y-4">
            {app.events.map((ev) => (
              <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-primary pl-4 text-sm">
                <p>
                  {ev.fromStatus
                    ? t("applications.timelineChanged", {
                        from: t(`status.${ev.fromStatus}`),
                        to: t(`status.${ev.toStatus}`),
                      })
                    : t("applications.timelineCreated", { status: t(`status.${ev.toStatus}`) })}
                </p>
                <span className="tabular text-xs text-text-muted">{formatDateTime(ev.createdAt, locale)}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {tab === "notes" ? (
        <section className="rounded-card border border-border bg-surface p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">{t("applications.tabNotes")}</h2>
            <Button variant="secondary" size="sm" onClick={() => setNotesOpen(true)}>
              <Pencil aria-hidden />
              {t("applications.editNotes")}
            </Button>
          </div>
          {/* แสดงโน้ตเป็น text ธรรมดาเสมอ ห้าม render เป็น HTML (DESIGN.md › B10) */}
          {app.notes ? (
            <p className="mt-3 whitespace-pre-wrap text-sm">{app.notes}</p>
          ) : (
            <p className="mt-3 text-sm text-text-muted">{t("applications.emptyNotes")}</p>
          )}
        </section>
      ) : null}

      <ChangeStatusDialog application={app} open={statusOpen} onOpenChange={setStatusOpen} />
      <EditApplicationDialog application={app} open={editOpen} onOpenChange={setEditOpen} />
      <EditApplicationDialog application={app} open={notesOpen} notesOnly onOpenChange={setNotesOpen} />
      <DeleteApplicationDialog application={app} open={deleteOpen} onOpenChange={setDeleteOpen} redirectAfter />
    </div>
  );
}

function DetailRow({ label, value, tabular }: { label: string; value: string; tabular?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className={cn("mt-0.5 font-medium", tabular && "tabular")}>{value}</dd>
    </div>
  );
}
