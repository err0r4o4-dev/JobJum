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
        <h1 className="text-2xl font-semibold">{t("applications.title")}</h1>
        <Button onClick={() => openAddJob()}>
          <Plus aria-hidden />
          {t("common.addJob")}
        </Button>
      </div>

      {/* แท็บสถานะพร้อมจำนวนกำกับ */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("applications.colStatus")}>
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

      {/* ค้นหา, ประเภทงาน, เรียง */}
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem_11rem]">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" />
          <Input
            aria-label={t("applications.searchPlaceholder")}
            placeholder={t("applications.searchPlaceholder")}
            value={q}
            onChange={(e) => setParam("q", e.target.value || null)}
            className="pl-9"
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

      {/* Loading skeleton */}
      {list.isPending ? (
        <div className="space-y-2" role="status" aria-label={t("common.loading")}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-card border border-border bg-surface" />
          ))}
        </div>
      ) : null}

      {/* Error */}
      {list.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-danger/40 bg-status-closed-bg p-4 text-sm text-status-closed-fg">
          <p>{t("common.errorGeneric")}</p>
          <Button variant="secondary" size="sm" onClick={() => void list.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}

      {/* Empty */}
      {list.data && list.data.items.length === 0 ? (
        <div className="rounded-card border border-border bg-surface px-6 py-12 text-center">
          <p className="text-text-muted">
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

      {/* Desktop table + Mobile cards (ไม่แสดงโลโก้บริษัทตาม DESIGN.md › A5) */}
      {list.data && list.data.items.length > 0 ? (
        <>
          <div className="jj-surface-card hidden overflow-x-auto rounded-card border border-border bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-raised text-xs font-medium text-text-muted">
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
              <tbody className="divide-y divide-border">
                {list.data.items.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-surface-raised/60">
                    <td className="px-5 py-3.5 font-semibold">
                      <Link to={`/app/applications/${item.id}`} className="hover:text-primary hover:underline">
                        {item.companyName}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <Link to={`/app/applications/${item.id}`} className="block text-text hover:text-primary">
                        {item.position}
                      </Link>
                      <span className="text-xs text-text-muted">{t(`jobType.${item.jobType}`)}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={item.status} />
                        {item.isSilent ? <SilentBadge /> : null}
                      </div>
                    </td>
                    <td className="tabular px-4 py-3.5 text-text-muted">
                      {item.appliedDate ? formatDate(item.appliedDate, locale) : "—"}
                    </td>
                    <td className="px-3 py-3.5 text-right">
                      <RowActions item={item} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {list.data.items.map((item) => (
              <li key={item.id} className="jj-surface-card rounded-card border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/app/applications/${item.id}`} className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{item.companyName}</p>
                    <p className="truncate text-sm text-text-muted">{item.position}</p>
                  </Link>
                  <RowActions item={item} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={item.status} />
                    {item.isSilent ? <SilentBadge /> : null}
                  </div>
                  <span className="tabular text-xs text-text-muted">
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
        "inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-colors",
        active
          ? "border-primary/40 bg-primary-soft font-semibold text-text"
          : "border-border bg-surface text-text-muted hover:bg-surface-raised hover:text-text",
      )}
    >
      <span>{label}</span>
      <span
        className={cn(
          "tabular inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
          active ? "bg-primary text-primary-foreground" : "bg-surface-raised text-text-muted",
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
          sideOffset={4}
          className="z-50 min-w-36 rounded-card border border-border bg-surface p-1 text-sm text-text shadow-lg"
        >
          <DropdownMenu.Item
            onSelect={onEdit}
            className="flex cursor-pointer items-center gap-2 rounded-control px-3 py-2 outline-none data-[highlighted]:bg-surface-raised"
          >
            <Pencil className="size-4" aria-hidden />
            {t("common.edit")}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            onSelect={onDelete}
            className="flex cursor-pointer items-center gap-2 rounded-control px-3 py-2 text-danger outline-none data-[highlighted]:bg-surface-raised"
          >
            <Trash2 className="size-4" aria-hidden />
            {t("common.delete")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
