import { MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { useAddJob } from "@/app/AddJobContext";
import type { Locale } from "@/shared/i18n/locale";
import { cn } from "@/shared/lib/cn";
import { formatDate } from "@/shared/lib/dates";
import { JOB_TYPES } from "@/shared/lib/jobTypes";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/shared/lib/status";
import { Button } from "@/shared/ui/button";
import { Input, Select } from "@/shared/ui/Field";
import { SilentBadge, StatusBadge } from "@/shared/ui/StatusBadge";
import { type Application, useApplications } from "./api";
import { DeleteApplicationDialog } from "./DeleteApplicationDialog";
import { EditApplicationDialog } from "./EditApplicationDialog";

export function ApplicationsPage() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;
  const { openAddJob } = useAddJob();
  const [params, setParams] = useSearchParams();

  const status = params.get("status") ?? "";
  const jobType = params.get("jobType") ?? "";
  const silent = params.get("silent") === "true";
  const q = params.get("q") ?? "";
  const sort = params.get("sort") === "deadline" ? "deadline" : "updated";

  const [editing, setEditing] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState<Application | null>(null);

  const list = useApplications({
    status: status || undefined,
    jobType: jobType || undefined,
    silent: silent || undefined,
    q: q.trim() || undefined,
    sort,
  });

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const clearFilters = () => setParams({}, { replace: true });
  const hasFilters = Boolean(status || jobType || silent || q.trim());

  const counts = list.data?.counts ?? {};
  const total = list.data?.total ?? 0;
  const silentCount = list.data?.silentCount ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">
            {t("applications.title")}
          </h1>
          <span className="tabular rounded-full border border-border bg-surface/85 px-2.5 py-0.5 text-xs font-semibold text-text-muted">
            {total}
          </span>
        </div>
        <Button onClick={() => openAddJob()}>
          <Plus aria-hidden />
          {t("common.addJob")}
        </Button>
      </div>

      <section className="jj-glass-card space-y-4 rounded-card border border-border p-4 sm:p-5">
        <div
          className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label={t("applications.colStatus")}
        >
          <FilterTab
            active={!status && !silent}
            label={t("applications.all")}
            count={total}
            onClick={() => {
              const next = new URLSearchParams(params);
              next.delete("status");
              next.delete("silent");
              setParams(next, { replace: true });
            }}
          />
          {APPLICATION_STATUSES.map((st: ApplicationStatus) => (
            <FilterTab
              key={st}
              active={status === st && !silent}
              label={t(`status.${st}`)}
              count={counts[st] ?? 0}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set("status", st);
                next.delete("silent");
                setParams(next, { replace: true });
              }}
            />
          ))}
          <FilterTab
            active={silent}
            label={t("status.silent")}
            count={silentCount}
            onClick={() => {
              const next = new URLSearchParams(params);
              next.delete("status");
              next.set("silent", "true");
              setParams(next, { replace: true });
            }}
          />
        </div>

        <div className="grid gap-3 border-t border-border/70 pt-4 sm:grid-cols-[1fr_11.5rem_11.5rem]">
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
            />
            <Input
              aria-label={t("applications.searchPlaceholder")}
              placeholder={t("applications.searchPlaceholder")}
              value={q}
              onChange={(e) => setParam("q", e.target.value || null)}
              className="pl-10"
            />
          </div>
          <Select
            aria-label={t("applications.filterJobType")}
            value={jobType}
            onChange={(e) => setParam("jobType", e.target.value || null)}
          >
            <option value="">{t("applications.allJobTypes")}</option>
            {JOB_TYPES.map((jt) => (
              <option key={jt} value={jt}>
                {t(`jobType.${jt}`)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t("applications.sortBy")}
            value={sort}
            onChange={(e) => setParam("sort", e.target.value === "deadline" ? "deadline" : null)}
          >
            <option value="updated">{t("applications.sortUpdated")}</option>
            <option value="deadline">{t("applications.sortDeadline")}</option>
          </Select>
        </div>
      </section>

      {list.isPending ? (
        <div className="space-y-2.5" role="status" aria-label={t("common.loading")}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-card border border-border bg-surface/70" />
          ))}
        </div>
      ) : null}

      {list.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-danger/40 bg-status-closed-bg p-4 text-sm text-status-closed-fg"
        >
          <p className="font-medium">{t("common.errorGeneric")}</p>
          <Button variant="secondary" size="sm" onClick={() => void list.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}

      {list.data && list.data.items.length === 0 ? (
        <div className="jj-glass-card rounded-card border border-border px-6 py-12 text-center">
          <p className="text-sm font-medium text-text-muted">
            {hasFilters ? t("applications.emptyFiltered") : t("applications.emptyTitle")}
          </p>
          <div className="mt-4 flex justify-center">
            {hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                {t("common.clearFilters")}
              </Button>
            ) : (
              <Button onClick={() => openAddJob()}>
                <Plus aria-hidden />
                {t("common.addJob")}
              </Button>
            )}
          </div>
        </div>
      ) : null}

      {list.data && list.data.items.length > 0 ? (
        <>
          <div className="jj-glass-card hidden overflow-x-auto rounded-card border border-border md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-raised/70 text-xs font-semibold text-text-muted">
                <tr>
                  <th className="px-5 py-3.5">{t("applications.colCompany")}</th>
                  <th className="px-4 py-3.5">{t("applications.colPosition")}</th>
                  <th className="px-4 py-3.5">{t("applications.colStatus")}</th>
                  <th className="px-4 py-3.5">{t("applications.colAppliedDate")}</th>
                  <th className="w-12 px-3 py-3.5 text-right">
                    <span className="sr-only">{t("applications.colActions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {list.data.items.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-surface-raised/55">
                    <td className="px-5 py-4 font-semibold text-text">
                      <Link to={`/app/applications/${item.id}`} className="hover:text-primary hover:underline">
                        {item.companyName}
                      </Link>
                    </td>
                    <td className="px-4 py-4">
                      <Link to={`/app/applications/${item.id}`} className="block font-medium text-text hover:text-primary">
                        {item.position}
                      </Link>
                      <span className="text-xs text-text-muted">{t(`jobType.${item.jobType}`)}</span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={item.status} />
                        {item.isSilent ? <SilentBadge /> : null}
                      </div>
                    </td>
                    <td className="tabular px-4 py-4 text-text-muted">
                      {item.appliedDate ? formatDate(item.appliedDate, locale) : "—"}
                    </td>
                    <td className="px-3 py-4 text-right">
                      <RowActions item={item} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {list.data.items.map((item) => (
              <li key={item.id} className="jj-glass-card rounded-card border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/app/applications/${item.id}`} className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-text">{item.companyName}</p>
                    <p className="truncate text-sm text-text-muted">{item.position}</p>
                  </Link>
                  <RowActions item={item} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={item.status} />
                    {item.isSilent ? <SilentBadge /> : null}
                  </div>
                  <span className="tabular text-xs font-medium text-text-muted">
                    {item.appliedDate ? formatDate(item.appliedDate, locale) : t(`jobType.${item.jobType}`)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {editing ? (
        <EditApplicationDialog application={editing} open onOpenChange={(o) => !o && setEditing(null)} />
      ) : null}
      {deleting ? (
        <DeleteApplicationDialog application={deleting} open onOpenChange={(o) => !o && setDeleting(null)} />
      ) : null}
    </div>
  );
}

function FilterTab({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-all",
        active
          ? "border-primary/45 bg-primary-soft font-semibold text-text shadow-xs dark:border-[#2B4E8A] dark:bg-[#102347]"
          : "border-border bg-surface/75 text-text-muted hover:border-primary/30 hover:bg-surface-raised hover:text-text",
      )}
    >
      <span>{label}</span>
      <span
        className={cn(
          "tabular inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
          active
            ? "bg-gradient-to-r from-cta-from to-cta-to text-cta-foreground"
            : "bg-surface-raised text-text-muted",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function RowActions({
  item,
  onEdit,
  onDelete,
}: {
  item: Application;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={t("applications.actionsMenu", { company: item.companyName })}
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="jj-glass-elevated z-50 min-w-40 rounded-card border border-border p-1.5 text-sm text-text"
        >
          <DropdownMenu.Item
            onSelect={onEdit}
            className="flex cursor-pointer items-center gap-2.5 rounded-control px-3 py-2 font-medium outline-none data-[highlighted]:bg-surface-raised"
          >
            <Pencil className="size-4 text-text-muted" aria-hidden />
            {t("common.edit")}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            onSelect={onDelete}
            className="flex cursor-pointer items-center gap-2.5 rounded-control px-3 py-2 font-medium text-danger outline-none data-[highlighted]:bg-surface-raised"
          >
            <Trash2 className="size-4" aria-hidden />
            {t("common.delete")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
