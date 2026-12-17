import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useMe } from "@/features/auth/session";
import { type CheckContinuePayload, DuplicateCheckPanel } from "@/features/duplicate-check/DuplicateCheckPanel";
import { todayBangkok } from "@/shared/lib/dates";
import { JOB_TYPES, type JobType } from "@/shared/lib/jobTypes";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import { Field, Input, Select, Textarea } from "@/shared/ui/Field";
import { UnsavedConfirmDialog } from "@/shared/ui/UnsavedConfirmDialog";
import { type Application, useCreateApplication } from "./api";

const schema = z
  .object({
    companyId: z.string().optional(),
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
  const me = useMe().data;
  const create = useCreateApplication();
  const defaultJobType: JobType = me?.defaultJobTypes[0] ?? "full_time";

  // popup เพิ่มงานเริ่มที่ขั้นเช็กซ้ำเสมอ (DESIGN.md › A5) เว้นแต่ส่งผลเช็กมาจากหน้าหลัก
  const [step, setStep] = useState<1 | 2>(initialPayload ? 2 : 1);
  const [showOptional, setShowOptional] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      companyId: initialPayload?.companyId,
      companyName: initialPayload?.companyName ?? "",
      position: "",
      jobType: defaultJobType,
      status: "waiting",
      url: initialPayload?.url ?? "",
      appliedDate: todayBangkok(),
      notes: "",
    },
  });

  const statusValue = useWatch({ control: form.control, name: "status" });

  const requestClose = () => {
    if (step === 2 && form.formState.isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onOpenChange(false);
  };

  const handleContinueFromCheck = (payload: CheckContinuePayload) => {
    form.reset({
      companyId: payload.companyId,
      companyName: payload.companyName,
      position: "",
      jobType: defaultJobType,
      status: "waiting",
      url: payload.url ?? "",
      appliedDate: todayBangkok(),
      notes: "",
    });
    setStep(2);
  };

  const onSubmit = form.handleSubmit((values) => {
    create.mutate(
      {
        companyId: values.companyId || null,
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
          onOpenChange(false);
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
    <>
      <Dialog open={open} onOpenChange={(next) => (!next ? requestClose() : onOpenChange(true))}>
        <DialogContent
          title={t("applications.addModalTitle")}
          description={step === 1 ? t("applications.addStep1") : t("applications.addStep2")}
          className="sm:max-w-xl"
        >
          {step === 1 ? (
            <DuplicateCheckPanel
              mode="wizard"
              onContinue={handleContinueFromCheck}
              onNavigateExisting={() => onOpenChange(false)}
            />
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="add-company" label={t("applications.fieldCompany")} required error={errMsg("companyName")}>
                  <Input
                    id="add-company"
                    aria-invalid={Boolean(form.formState.errors.companyName)}
                    aria-describedby={form.formState.errors.companyName ? "add-company-error" : undefined}
                    {...form.register("companyName")}
                  />
                </Field>
                <Field id="add-position" label={t("applications.fieldPosition")} required error={errMsg("position")}>
                  <Input
                    id="add-position"
                    aria-invalid={Boolean(form.formState.errors.position)}
                    aria-describedby={form.formState.errors.position ? "add-position-error" : undefined}
                    {...form.register("position")}
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="add-jobtype" label={t("applications.fieldJobType")} required>
                  <Select id="add-jobtype" {...form.register("jobType")}>
                    {JOB_TYPES.map((jt) => (
                      <option key={jt} value={jt}>
                        {t(`jobType.${jt}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <fieldset className="space-y-1.5">
                  <legend className="text-sm font-medium text-text">{t("applications.fieldInitialStatus")}</legend>
                  <div className="flex gap-2">
                    {(["waiting", "interested"] as const).map((st) => (
                      <label
                        key={st}
                        className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-control border border-border bg-input-bg px-2.5 text-sm transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/80 has-[:checked]:font-semibold"
                      >
                        <input
                          type="radio"
                          value={st}
                          className="accent-[#1D63DC]"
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
              </div>

              <button
                type="button"
                onClick={() => setShowOptional((v) => !v)}
                className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              >
                {showOptional ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                {t("applications.optionalSection")}
              </button>

              {showOptional ? (
                <div className="space-y-4 rounded-card border border-border bg-surface-raised p-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="add-url" label={t("applications.fieldUrl")} error={errMsg("url")}>
                      <Input id="add-url" type="url" placeholder="https://…" {...form.register("url")} />
                    </Field>
                    <Field id="add-channel" label={t("applications.fieldChannel")}>
                      <Input id="add-channel" {...form.register("channel")} />
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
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
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field id="add-location" label={t("applications.fieldLocation")}>
                      <Input id="add-location" {...form.register("location")} />
                    </Field>
                    <Field id="add-smin" label={t("applications.fieldSalaryMin")} error={errMsg("salaryMin")}>
                      <Input id="add-smin" type="number" min={0} {...form.register("salaryMin")} />
                    </Field>
                    <Field id="add-smax" label={t("applications.fieldSalaryMax")}>
                      <Input id="add-smax" type="number" min={0} {...form.register("salaryMax")} />
                    </Field>
                  </div>
                  <Field id="add-notes" label={t("applications.fieldNotes")}>
                    <Textarea id="add-notes" {...form.register("notes")} />
                  </Field>
                </div>
              ) : null}

              {create.isError ? (
                <p role="alert" className="text-sm text-danger">
                  {t("common.saveFailed")}
                </p>
              ) : null}

              <div className="flex flex-wrap justify-between gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setStep(1)} disabled={create.isPending}>
                  {t("common.back")}
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={requestClose} disabled={create.isPending}>
                    {t("common.cancel")}
                  </Button>
                  <Button type="submit" disabled={create.isPending}>
                    {create.isPending ? t("common.saving") : t("common.save")}
                  </Button>
                </div>
              </div>
            </form>
          )}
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
