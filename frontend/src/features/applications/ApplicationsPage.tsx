import { Building2, ChevronDown, ChevronRight, ImagePlus, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useAddJob } from "@/app/AddJobContext";
import { CompanyLogo } from "@/features/companies/CompanyLogo";
import { CompanyLogoDialog, type CompanyLogoTarget } from "@/features/companies/CompanyLogoDialog";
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
import { groupApplicationsByCompany, shouldNavigateRowClick } from "./helpers";

export function ApplicationsPage() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;
  const { openAddJob } = useAddJob();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const status = params.get("status") ?? "";
  const jobType = params.get("jobType") ?? "";
  const silent = params.get("silent") === "true";
  const q = params.get("q") ?? "";
  const sort = params.get("sort") === "deadline" ? "deadline" : "updated";
  const groupByCompany = params.get("group") === "company";

  const [editing, setEditing] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState<Application | null>(null);
  const [editingLogo, setEditingLogo] = useState<CompanyLogoTarget | null>(null);
  const [collapsedCompanies, setCollapsedCompanies] = useState<Record<string, boolean>>({});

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
  const companyGroups = groupByCompany && list.data ? groupApplicationsByCompany(list.data.items) : [];

  const toggleCompanyCollapse = (companyId: string) => {
    setCollapsedCompanies((prev) => ({ ...prev, [companyId]: !prev[companyId] }));
  };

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
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-pressed={groupByCompany}
            onClick={() => setParam("group", groupByCompany ? null : "company")}
            className={cn(
              groupByCompany && "border-primary/60 bg-primary-soft text-primary dark:bg-[#102347]",
            )}
          >
            <Building2 className="size-4" aria-hidden />
            {t("applications.viewGroupByCompany")}
          </Button>
          <Button onClick={() => openAddJob()}>
            <Plus aria-hidden />
            {t("common.addJob")}
          </Button>
        </div>
      </div>

      <section className="jj-glass-card rounded-card border border-border p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_11.5rem_11.5rem]">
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
            aria-label={t("applications.colStatus")}
            value={silent ? "silent" : status}
            onChange={(e) => {
              const value = e.target.value;
              const next = new URLSearchParams(params);
              if (!value) {
                next.delete("status");
                next.delete("silent");
              } else if (value === "silent") {
                next.delete("status");
                next.set("silent", "true");
              } else {
                next.set("status", value);
                next.delete("silent");
              }
              setParams(next, { replace: true });
            }}
          >
            <option value="">
              {t("applications.all")} ({total})
            </option>
            {APPLICATION_STATUSES.map((st: ApplicationStatus) => (
              <option key={st} value={st}>
                {t(`status.${st}`)} ({counts[st] ?? 0})
              </option>
            ))}
            <option value="silent">
              {t("status.silent")} ({silentCount})
            </option>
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

      {list.data && list.data.items.length > 0 && groupByCompany ? (
        <div className="space-y-3">
          {companyGroups.map((group) => {
            const isExpanded = !collapsedCompanies[group.companyId];
            return (
              <section
                key={group.companyId}
                className="jj-glass-card overflow-hidden rounded-card border border-border"
              >
                <div className="flex items-center justify-between gap-2 bg-surface-raised/55 pr-3 transition-colors hover:bg-surface-raised/85 sm:pr-4">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleCompanyCollapse(group.companyId)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 px-4 py-3 text-left sm:px-5"
                  >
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
                    <span className="truncate text-sm font-bold text-text sm:text-base">
                      {group.companyName}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-text-muted hover:text-primary"
                      aria-label={t("companyLogo.editTrigger", { company: group.companyName })}
                      title={t("companyLogo.editTrigger", { company: group.companyName })}
                      onClick={() =>
                        setEditingLogo({
                          companyId: group.companyId,
                          companyName: group.companyName,
                          companyDomain: group.companyDomain,
                          companyLogoUrl: group.companyLogoUrl,
                        })
                      }
                    >
                      <ImagePlus className="size-4" aria-hidden />
                    </Button>
                    <span className="tabular shrink-0 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-semibold text-text-muted">
                      {t("applications.companyPositionCount", { count: group.items.length })}
                    </span>
                  </div>
                </div>
                {isExpanded ? (
                  <ul className="divide-y divide-border/70 border-t border-border/70">
                    {group.items.map((item) => (
                      <li
                        key={item.id}
                        onClick={(e) => {
                          if (shouldNavigateRowClick(e)) {
                            void navigate(`/app/applications/${item.id}`);
                          }
                        }}
                        className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-sm transition-colors hover:bg-surface-raised/55 sm:flex-nowrap sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/app/applications/${item.id}`}
                            className="block truncate font-medium text-text hover:text-primary"
                          >
                            {item.position}
                          </Link>
                          <span className="text-xs text-text-muted">{t(`jobType.${item.jobType}`)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={item.status} />
                          {item.isSilent ? <SilentBadge /> : null}
                          <span className="tabular text-xs font-medium text-text-muted">
                            {item.appliedDate ? formatDate(item.appliedDate, locale) : "—"}
                          </span>
                          <div onClick={(e) => e.stopPropagation()}>
                            <RowActions item={item} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : list.data && list.data.items.length > 0 ? (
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
                  <tr
                    key={item.id}
                    onClick={(e) => {
                      if (shouldNavigateRowClick(e)) {
                        void navigate(`/app/applications/${item.id}`);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-surface-raised/55"
                  >
                    <td className="px-5 py-4 font-semibold text-text">
                      <Link
                        to={`/app/applications/${item.id}`}
                        className="inline-flex min-w-0 items-center gap-2.5 hover:text-primary hover:underline"
                      >
                        <CompanyLogo
                          name={item.companyName}
                          domain={item.companyDomain}
                          logoUrl={item.companyLogoUrl}
                          size="sm"
                        />
                        <span className="truncate">{item.companyName}</span>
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
                    <td className="px-3 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <RowActions item={item} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {list.data.items.map((item) => (
              <li
                key={item.id}
                onClick={(e) => {
                  if (shouldNavigateRowClick(e)) {
                    void navigate(`/app/applications/${item.id}`);
                  }
                }}
                className="jj-glass-card cursor-pointer rounded-card border border-border p-4 transition-colors hover:bg-surface-raised/55"
              >
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/app/applications/${item.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <CompanyLogo
                      name={item.companyName}
                      domain={item.companyDomain}
                      logoUrl={item.companyLogoUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-text">{item.companyName}</p>
                      <p className="truncate text-sm text-text-muted">{item.position}</p>
                    </div>
                  </Link>
                  <div onClick={(e) => e.stopPropagation()}>
                    <RowActions item={item} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
                  </div>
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
      {editingLogo ? (
        <CompanyLogoDialog
          key={`${editingLogo.companyId}:${editingLogo.companyDomain ?? ""}:${editingLogo.companyLogoUrl ?? ""}`}
          company={editingLogo}
          open
          onOpenChange={(o) => !o && setEditingLogo(null)}
        />
      ) : null}
    </div>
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
