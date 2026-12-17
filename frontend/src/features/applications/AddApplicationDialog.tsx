import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, ChevronDown, ChevronUp, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { z } from "zod";
import { useMe } from "@/features/auth/session";
import type { CheckContinuePayload } from "@/features/duplicate-check/DuplicateCheckPanel";
import {
  type DuplicateCheckRequest,
  type DuplicateCheckResult,
  useCreateAlias,
} from "@/features/duplicate-check/api";
import { api } from "@/shared/api/client";
import type { Locale } from "@/shared/i18n/locale";
import { formatDate, todayBangkok } from "@/shared/lib/dates";
import { JOB_TYPES, type JobType } from "@/shared/lib/jobTypes";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import { Field, Input, Textarea } from "@/shared/ui/Field";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { UnsavedConfirmDialog } from "@/shared/ui/UnsavedConfirmDialog";
import { type Application, useCreateApplication } from "./api";
import { buildPassiveDuplicateRequest, shouldShowPassiveWarning } from "./helpers";

const PASSIVE_CHECK_DEBOUNCE_MS = 400;

const schema = z
  .object({
    companyName: z.string().trim().min(1),
    position: z.string().trim().min(1),
    jobType: z.enum(["internship", "full_time", "part_time", "contract"]),
    status: z.enum(["waiting", "interested"]),
    url: z.string().trim().optional(),
    channel: z.string().trim().optional(),
    location: z.string().trim().optional(),
    salaryMin: z.string().trim().optional(),
    salaryMax: z.string().trim().optional(),
    deadlineDate: z.string().trim().optional(),
    appliedDate: z.string().trim().optional(),
    followUpDate: z.string().trim().optional(),
    notes: z.string().optional(),
  })
  .refine(
    (v) => {
      if (!v.url) return true;
      return /^https?:\/\/.+/i.test(v.url);
    },
    { path: ["url"], message: "url" },
  )
  .refine(
    (v) => {
      if (!v.salaryMin || !v.salaryMax) return true;
      return Number(v.salaryMin) <= Number(v.salaryMax);
    },
    { path: ["salaryMin"], message: "salary" },
  );

type FormValues = z.infer<typeof schema>;

function parseSalary(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
}

function serializeCheckRequest(req: DuplicateCheckRequest | null): string | null {
  if (!req) return null;
  return `${req.query}\0${req.companyName ?? ""}`;
}

export function AddApplicationDialog(props: {
  open: boolean;
  initialPayload?: CheckContinuePayload | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (app: Application) => void;
}) {
  if (!props.open) return null;
  return <AddApplicationDialogInner {...props} />;
}

function AddApplicationDialogInner({
  open,
  initialPayload,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  initialPayload?: CheckContinuePayload | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (app: Application) => void;
}) {
  const { t } = useTranslation();
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const requestClose = () => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => (!next ? requestClose() : onOpenChange(true))}>
        <DialogContent
          title={t("applications.addModalTitle")}
          description={t("applications.addModalDescription")}
          className="sm:max-w-xl"
        >
          <AddApplicationForm
            initialPayload={initialPayload}
            onCancel={requestClose}
            onSaved={(created) => {
              onOpenChange(false);
              onSaved(created);
            }}
            onNavigateExisting={() => onOpenChange(false)}
            onDirtyChange={setIsDirty}
          />
        </DialogContent>
      </Dialog>

      <UnsavedConfirmDialog
        open={confirmDiscard}
        onKeep={() => setConfirmDiscard(false)}
        onDiscard={() => {
          setConfirmDiscard(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}

export function AddApplicationForm({
  initialPayload,
  defaultShowOptional,
  onCancel,
  onSaved,
  onNavigateExisting,
  onDirtyChange,
}: {
  initialPayload?: CheckContinuePayload | null;
  defaultShowOptional?: boolean;
  onCancel: () => void;
  onSaved: (app: Application) => void;
  onNavigateExisting: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const me = useMe().data;
  const create = useCreateApplication();
  const alias = useCreateAlias();
  const defaultJobType: JobType = me?.defaultJobTypes[0] ?? "full_time";

  const [showOptional, setShowOptional] = useState(
    defaultShowOptional ?? Boolean(initialPayload?.url),
  );
  const [linkedCompany, setLinkedCompany] = useState<{ id: string; name: string } | null>(
    initialPayload?.companyId && initialPayload.companyName
      ? { id: initialPayload.companyId, name: initialPayload.companyName.trim() }
      : null,
  );
  const [passiveState, setPassiveState] = useState<{
    key: string;
    result: DuplicateCheckResult;
  } | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      companyName: initialPayload?.companyName ?? "",
      position: "",
      jobType: defaultJobType,
      status: "waiting",
      url: initialPayload?.url ?? "",
      channel: "",
      location: "",
      salaryMin: "",
      salaryMax: "",
      deadlineDate: "",
      appliedDate: todayBangkok(),
      followUpDate: "",
      notes: "",
    },
  });

  const statusValue = useWatch({ control: form.control, name: "status" });
  const watchedCompany = useWatch({ control: form.control, name: "companyName" }) ?? "";
  const watchedUrl = useWatch({ control: form.control, name: "url" }) ?? "";

  const isDirty = form.formState.isDirty;
  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const initialSkipKey = initialPayload
    ? serializeCheckRequest(
        buildPassiveDuplicateRequest({
          companyName: initialPayload.companyName,
          url: initialPayload.url,
        }),
      )
    : null;

  const checkRequest = buildPassiveDuplicateRequest({
    companyName: watchedCompany,
    url: watchedUrl,
  });
  const checkKey = serializeCheckRequest(checkRequest);
  const checkQuery = checkRequest?.query ?? "";
  const checkCompanyName = checkRequest?.companyName ?? null;
  const shouldRunCheck = Boolean(checkQuery && checkKey && checkKey !== initialSkipKey);

  useEffect(() => {
    if (!shouldRunCheck || !checkKey) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void api<DuplicateCheckResult>("/duplicate-check", {
        method: "POST",
        body: { query: checkQuery, companyName: checkCompanyName },
        signal: controller.signal,
      })
        .then((result) => {
          if (!controller.signal.aborted) {
            setPassiveState({ key: checkKey, result });
          }
        })
        .catch(() => {});
    }, PASSIVE_CHECK_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [shouldRunCheck, checkKey, checkQuery, checkCompanyName]);

  const activeResult =
    shouldRunCheck && checkKey && passiveState?.key === checkKey ? passiveState.result : undefined;
  const dismissedSimilar = Boolean(checkKey && dismissedKey === checkKey);

  const handleConfirmSame = (companyId: string, existingName: string) => {
    const typedName = watchedCompany.trim();
    if (!typedName || !checkRequest || !checkKey) return;
    alias.mutate(
      { companyId, alias: typedName },
      {
        onSuccess: () => {
          setLinkedCompany({ id: companyId, name: typedName });
          void api<DuplicateCheckResult>("/duplicate-check", {
            method: "POST",
            body: { query: checkRequest.query, companyName: existingName },
          })
            .then((result) => {
              setPassiveState({ key: checkKey, result });
            })
            .catch(() => {});
        },
      },
    );
  };

  const handleDismissSimilar = () => {
    if (checkKey) setDismissedKey(checkKey);
    setLinkedCompany(null);
  };

  const onSubmit = form.handleSubmit((values) => {
    const trimmedCompany = values.companyName.trim();
    const resolvedCompanyId =
      linkedCompany && linkedCompany.name.toLowerCase() === trimmedCompany.toLowerCase()
        ? linkedCompany.id
        : null;

    create.mutate(
      {
        companyId: resolvedCompanyId,
        companyName: values.companyName,
        position: values.position,
        jobType: values.jobType,
        status: values.status,
        url: values.url || null,
        channel: values.channel || null,
        location: values.location || null,
        salaryMin: parseSalary(values.salaryMin),
        salaryMax: parseSalary(values.salaryMax),
        deadlineDate: values.deadlineDate || null,
        appliedDate: values.status === "waiting" ? values.appliedDate || todayBangkok() : null,
        followUpDate: values.followUpDate || null,
        notes: values.notes || null,
      },
      {
        onSuccess: (created) => {
          onSaved(created);
        },
      },
    );
  });

  const errMsg = (key: keyof FormValues) => {
    const e = form.formState.errors[key];
    if (!e) return undefined;
    if (e.message === "url") return t("applications.validationUrl");
    if (e.message === "salary") return t("applications.validationSalary");
    return t("applications.validationRequired");
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="add-company" label={t("applications.fieldCompany")} required error={errMsg("companyName")}>
          <Input
            id="add-company"
            autoFocus={!initialPayload?.companyName}
            defaultValue={initialPayload?.companyName ?? ""}
            placeholder={t("applications.companyPlaceholder")}
            aria-invalid={Boolean(form.formState.errors.companyName)}
            aria-describedby={form.formState.errors.companyName ? "add-company-error" : undefined}
            {...form.register("companyName")}
          />
        </Field>
        <Field id="add-position" label={t("applications.fieldPosition")} required error={errMsg("position")}>
          <Input
            id="add-position"
            autoFocus={Boolean(initialPayload?.companyName)}
            placeholder={t("applications.positionPlaceholder")}
            aria-invalid={Boolean(form.formState.errors.position)}
            aria-describedby={form.formState.errors.position ? "add-position-error" : undefined}
            {...form.register("position")}
          />
        </Field>
      </div>

      <div aria-live="polite">
        <PassiveDuplicateBanner
          result={activeResult}
          dismissedSimilar={dismissedSimilar}
          typedCompanyName={watchedCompany.trim()}
          aliasPending={alias.isPending}
          onConfirmSame={handleConfirmSame}
          onDismissSimilar={handleDismissSimilar}
          onNavigateExisting={onNavigateExisting}
        />
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-text">
          {t("applications.fieldJobType")}
          <span aria-hidden className="ml-0.5 text-danger">
            *
          </span>
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {JOB_TYPES.map((jt) => (
            <label
              key={jt}
              className="flex min-h-10 cursor-pointer items-center justify-center rounded-control border border-border bg-input-bg px-2.5 py-2 text-center text-sm font-medium text-text transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/85 has-[:checked]:font-semibold has-[:checked]:shadow-xs has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="radio"
                value={jt}
                defaultChecked={jt === defaultJobType}
                className="sr-only"
                {...form.register("jobType")}
              />
              <span>{t(`jobType.${jt}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-text">{t("applications.fieldInitialStatus")}</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {(["waiting", "interested"] as const).map((st) => (
            <label
              key={st}
              className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-border bg-input-bg px-3 text-sm transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/85 has-[:checked]:font-semibold has-[:checked]:shadow-xs has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="radio"
                value={st}
                defaultChecked={st === "waiting"}
                className="sr-only"
                {...form.register("status")}
              />
              <span
                aria-hidden
                className={
                  st === "waiting"
                    ? "size-2 shrink-0 rounded-full bg-status-waiting-fg"
                    : "size-2 shrink-0 rounded-full bg-status-interested-fg"
                }
              />
              <span>{st === "waiting" ? t("applications.initialApplied") : t("applications.initialInterested")}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="rounded-card border border-border bg-surface-raised/60">
        <button
          type="button"
          aria-expanded={showOptional}
          aria-controls="add-optional-section"
          onClick={() => setShowOptional((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-raised/90"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-text">{t("applications.optionalSection")}</p>
            <p className="text-xs text-text-muted">{t("applications.optionalSectionHint")}</p>
          </div>
          {showOptional ? (
            <ChevronUp className="size-4 shrink-0 text-text-muted" aria-hidden />
          ) : (
            <ChevronDown className="size-4 shrink-0 text-text-muted" aria-hidden />
          )}
        </button>

        {showOptional ? (
          <div id="add-optional-section" className="divide-y divide-border/70 border-t border-border/70 px-4">
            <section className="space-y-3 py-4">
              <h3 className="text-xs font-semibold tracking-wide text-text-muted">{t("applications.groupSource")}</h3>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field id="add-url" label={t("applications.fieldUrl")} error={errMsg("url")}>
                  <Input
                    id="add-url"
                    type="url"
                    defaultValue={initialPayload?.url ?? ""}
                    placeholder="https://…"
                    {...form.register("url")}
                  />
                </Field>
                <Field id="add-channel" label={t("applications.fieldChannel")}>
                  <Input
                    id="add-channel"
                    placeholder={t("applications.channelPlaceholder")}
                    {...form.register("channel")}
                  />
                </Field>
              </div>
            </section>

            <section className="space-y-3 py-4">
              <h3 className="text-xs font-semibold tracking-wide text-text-muted">{t("applications.groupDates")}</h3>
              <div className="grid gap-3.5 sm:grid-cols-3">
                <Field id="add-deadline" label={t("applications.fieldDeadline")}>
                  <Input id="add-deadline" type="date" {...form.register("deadlineDate")} />
                </Field>
                {statusValue === "waiting" ? (
                  <Field id="add-applied" label={t("applications.fieldAppliedDate")}>
                    <Input id="add-applied" type="date" {...form.register("appliedDate")} />
                  </Field>
                ) : null}
                <Field id="add-followup" label={t("applications.fieldFollowUp")}>
                  <Input id="add-followup" type="date" {...form.register("followUpDate")} />
                </Field>
              </div>
            </section>

            <section className="space-y-3 py-4">
              <h3 className="text-xs font-semibold tracking-wide text-text-muted">
                {t("applications.groupCompensation")}
              </h3>
              <div className="grid gap-3.5 sm:grid-cols-3">
                <Field id="add-location" label={t("applications.fieldLocation")}>
                  <Input
                    id="add-location"
                    placeholder={t("applications.locationPlaceholder")}
                    {...form.register("location")}
                  />
                </Field>
                <Field id="add-smin" label={t("applications.fieldSalaryMin")} error={errMsg("salaryMin")}>
                  <Input id="add-smin" type="number" min={0} {...form.register("salaryMin")} />
                </Field>
                <Field id="add-smax" label={t("applications.fieldSalaryMax")}>
                  <Input id="add-smax" type="number" min={0} {...form.register("salaryMax")} />
                </Field>
              </div>
            </section>

            <section className="space-y-3 py-4">
              <h3 className="text-xs font-semibold tracking-wide text-text-muted">{t("applications.groupNotes")}</h3>
              <Field id="add-notes" label={t("applications.fieldNotes")}>
                <Textarea
                  id="add-notes"
                  placeholder={t("applications.notesPlaceholder")}
                  {...form.register("notes")}
                />
              </Field>
            </section>
          </div>
        ) : null}
      </div>

      {create.isError ? (
        <p role="alert" className="text-sm text-danger">
          {t("common.saveFailed")}
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={create.isPending}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? t("common.saving") : t("common.save")}
        </Button>
      </div>
    </form>
  );
}

export function PassiveDuplicateBanner({
  result,
  dismissedSimilar,
  typedCompanyName,
  aliasPending,
  onConfirmSame,
  onDismissSimilar,
  onNavigateExisting,
}: {
  result: DuplicateCheckResult | undefined;
  dismissedSimilar: boolean;
  typedCompanyName: string;
  aliasPending: boolean;
  onConfirmSame: (companyId: string, existingName: string) => void;
  onDismissSimilar: () => void;
  onNavigateExisting: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "en" ? "en" : "th") as Locale;

  if (!shouldShowPassiveWarning(result, dismissedSimilar) || !result) {
    return null;
  }

  const isInfo = result.outcome === "interested";

  return (
    <div
      className={
        isInfo
          ? "space-y-2.5 rounded-control border border-status-waiting-fg/30 bg-status-waiting-bg/45 p-3.5 text-sm"
          : "space-y-2.5 rounded-control border border-status-offer-fg/35 bg-status-offer-bg/45 p-3.5 text-sm"
      }
    >
      {result.outcome === "same_position" ? (
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-offer-fg" aria-hidden />
          <div className="min-w-0 space-y-0.5">
            {result.applications[0] ? (
              <p className="font-medium text-text">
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
            <p className="text-xs text-text-muted">{t("applications.duplicateHintLabel")}</p>
          </div>
        </div>
      ) : null}

      {result.outcome === "same_company" ? (
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-offer-fg" aria-hidden />
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium text-text">
              {t("duplicateCheck.sameCompany", { count: result.applications.length })}
            </p>
            <p className="text-xs text-text-muted">{t("applications.duplicateHintLabel")}</p>
          </div>
        </div>
      ) : null}

      {result.outcome === "interested" ? (
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 size-4 shrink-0 text-status-waiting-fg" aria-hidden />
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium text-text">{t("duplicateCheck.interested")}</p>
            <p className="text-xs text-text-muted">{t("applications.duplicateHintLabel")}</p>
          </div>
        </div>
      ) : null}

      {result.outcome === "similar" ? (
        <div className="space-y-2.5">
          {result.candidates.map((cand) => (
            <div key={cand.companyId} className="space-y-2 border-b border-border/70 pb-2.5 last:border-b-0 last:pb-0">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-offer-fg" aria-hidden />
                <p className="font-medium text-text">
                  {t("duplicateCheck.similarQuestion", {
                    name: typedCompanyName,
                    existing: cand.name,
                  })}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={aliasPending}
                  onClick={() => onConfirmSame(cand.companyId, cand.name)}
                >
                  {t("duplicateCheck.confirmSameCompany")}
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={onDismissSimilar}>
                  {t("duplicateCheck.notSameCompany")}
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {result.applications.length > 0 ? (
        <ul className="space-y-1.5">
          {result.applications.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface/90 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-text">
                  {a.companyName} — {a.position}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                  <StatusBadge status={a.status} />
                  {a.appliedDate ? <span className="tabular">{formatDate(a.appliedDate, locale)}</span> : null}
                </div>
              </div>
              <Link
                to={`/app/applications/${a.id}`}
                onClick={onNavigateExisting}
                className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
              >
                {t("duplicateCheck.openExisting")}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
