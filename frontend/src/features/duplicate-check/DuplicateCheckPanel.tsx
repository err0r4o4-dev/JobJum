import { AlertTriangle, CheckCircle2, Info, Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { Locale } from "@/shared/i18n/locale";
import { formatDate } from "@/shared/lib/dates";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/Field";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { type DuplicateCheckResult, useCreateAlias, useDuplicateCheck } from "./api";

export interface CheckContinuePayload {
  query: string;
  companyName: string;
  companyId?: string;
  url?: string;
}

export function DuplicateCheckPanel({
  mode,
  onContinue,
  onNavigateExisting,
}: {
  mode: "standalone" | "wizard";
  onContinue: (payload: CheckContinuePayload) => void;
  onNavigateExisting?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;
  const [query, setQuery] = useState("");
  const [extraCompany, setExtraCompany] = useState("");
  const [dismissedSimilar, setDismissedSimilar] = useState(false);

  const check = useDuplicateCheck();
  const alias = useCreateAlias();

  const runCheck = (q = query, cn = extraCompany) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setDismissedSimilar(false);
    check.mutate({ query: trimmed, companyName: cn.trim() || null });
  };

  const result: DuplicateCheckResult | undefined = check.data;

  const buildPayload = (override?: Partial<CheckContinuePayload>): CheckContinuePayload => {
    const trimmed = query.trim();
    const isUrl = result?.input.isUrl ?? /^https?:\/\//i.test(trimmed);
    const companyName =
      override?.companyName ??
      result?.company?.name ??
      (isUrl ? extraCompany.trim() || (!result?.input.sharedDomain && result?.input.domain ? result.input.domain : "") : trimmed);
    return {
      query: trimmed,
      companyName,
      companyId: override?.companyId ?? result?.company?.id,
      url: isUrl ? trimmed : undefined,
    };
  };

  const confirmSame = (companyId: string, existingName: string) => {
    const typedName = (result?.input.isUrl ? extraCompany : query).trim();
    if (!typedName) return;
    alias.mutate(
      { companyId, alias: typedName },
      {
        onSuccess: () => {
          // เช็กซ้ำอีกครั้งเพื่อแสดงรายการเดิมของบริษัทนี้
          check.mutate({ query: query.trim(), companyName: existingName });
        },
      },
    );
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runCheck();
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor={`dup-query-${mode}`} className="sr-only">
          {t("duplicateCheck.placeholder")}
        </label>
        <div className="relative flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" />
          <Input
            id={`dup-query-${mode}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("duplicateCheck.placeholder")}
            className="pl-9"
            autoComplete="off"
          />
        </div>
        <Button type="submit" disabled={!query.trim() || check.isPending}>
          {check.isPending ? t("duplicateCheck.checking") : t("duplicateCheck.checkButton")}
        </Button>
      </form>

      <div aria-live="polite" className="space-y-3">
        {check.isPending ? (
          <p className="text-sm text-text-muted">{t("duplicateCheck.checking")}</p>
        ) : null}

        {check.isError ? (
          <div role="alert" className="rounded-card border border-danger/40 bg-status-closed-bg p-3 text-sm text-status-closed-fg">
            <p>{t("duplicateCheck.error")}</p>
            {mode === "wizard" ? (
              <Button variant="secondary" size="sm" className="mt-2" onClick={() => onContinue(buildPayload())}>
                {t("duplicateCheck.continueSaving")}
              </Button>
            ) : null}
          </div>
        ) : null}

        {result ? (
          <div className="rounded-card border border-border bg-surface-raised p-4 text-sm">
            {result.outcome === "not_found" || dismissedSimilar ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-status-interview-fg" aria-hidden />
                  <p className="font-medium">{t("duplicateCheck.notFound")}</p>
                </div>
                {result.input.sharedDomain && !extraCompany.trim() ? (
                  <div className="space-y-2 border-t border-border pt-3">
                    <p className="text-xs text-text-muted">{t("duplicateCheck.sharedDomainHint")}</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        aria-label={t("duplicateCheck.companyNameForShared")}
                        placeholder={t("duplicateCheck.companyNameForShared")}
                        value={extraCompany}
                        onChange={(e) => setExtraCompany(e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={!extraCompany.trim() || check.isPending}
                        onClick={() => runCheck(query, extraCompany)}
                      >
                        {t("duplicateCheck.checkButton")}
                      </Button>
                    </div>
                  </div>
                ) : null}
                <div className="flex justify-end">
                  <Button type="button" onClick={() => onContinue(buildPayload())}>
                    {t("duplicateCheck.continueSaving")}
                  </Button>
                </div>
              </div>
            ) : null}

            {result.outcome === "same_position" ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-offer-fg" aria-hidden />
                  <div className="space-y-1">
                    {result.applications[0] ? (
                      <p className="font-medium">
                        {result.applications[0].appliedDate
                          ? t("duplicateCheck.samePosition", {
                              date: formatDate(result.applications[0].appliedDate, locale),
                              status: t(`status.${result.applications[0].status}`),
                            })
                          : t("duplicateCheck.samePositionNoDate", {
                              status: t(`status.${result.applications[0].status}`),
                            })}
                      </p>
                    ) : null}
                  </div>
                </div>
                <MatchedList apps={result.applications} locale={locale} onNavigate={onNavigateExisting} />
                <div className="flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="secondary" onClick={() => onContinue(buildPayload())}>
                    {t("duplicateCheck.continueSaving")}
                  </Button>
                </div>
              </div>
            ) : null}

            {result.outcome === "same_company" ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-offer-fg" aria-hidden />
                  <p className="font-medium">
                    {t("duplicateCheck.sameCompany", { count: result.applications.length })}
                  </p>
                </div>
                <MatchedList apps={result.applications} locale={locale} onNavigate={onNavigateExisting} />
                <div className="flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="secondary" onClick={() => onContinue(buildPayload())}>
                    {t("duplicateCheck.continueSaving")}
                  </Button>
                </div>
              </div>
            ) : null}

            {result.outcome === "interested" ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 size-4 shrink-0 text-status-waiting-fg" aria-hidden />
                  <p className="font-medium">{t("duplicateCheck.interested")}</p>
                </div>
                <MatchedList apps={result.applications} locale={locale} onNavigate={onNavigateExisting} />
                <div className="flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="secondary" onClick={() => onContinue(buildPayload())}>
                    {t("duplicateCheck.continueSaving")}
                  </Button>
                </div>
              </div>
            ) : null}

            {result.outcome === "similar" && !dismissedSimilar ? (
              <div className="space-y-3">
                {result.candidates.map((cand) => (
                  <div key={cand.companyId} className="space-y-2 border-b border-border pb-3 last:border-b-0 last:pb-0">
                    <p className="font-medium">
                      {t("duplicateCheck.similarQuestion", {
                        name: (result.input.isUrl ? extraCompany : query).trim(),
                        existing: cand.name,
                      })}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={alias.isPending}
                        onClick={() => confirmSame(cand.companyId, cand.name)}
                      >
                        {t("duplicateCheck.confirmSameCompany")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setDismissedSimilar(true);
                          if (mode === "wizard") {
                            onContinue(buildPayload({ companyId: undefined }));
                          }
                        }}
                      >
                        {t("duplicateCheck.notSameCompany")}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === "wizard" && !result && !check.isPending ? (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!query.trim()}
              onClick={() => onContinue(buildPayload())}
            >
              {t("duplicateCheck.continueSaving")}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MatchedList({
  apps,
  locale,
  onNavigate,
}: {
  apps: DuplicateCheckResult["applications"];
  locale: Locale;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ul className="space-y-2">
      {apps.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface px-3 py-2">
          <div className="min-w-0">
            <p className="truncate font-medium">
              {a.companyName} — {a.position}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
              <StatusBadge status={a.status} />
              {a.appliedDate ? <span className="tabular">{formatDate(a.appliedDate, locale)}</span> : null}
            </div>
          </div>
          <Link
            to={`/app/applications/${a.id}`}
            onClick={onNavigate}
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("duplicateCheck.openExisting")}
          </Link>
        </li>
      ))}
    </ul>
  );
}
