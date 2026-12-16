import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { JOB_TYPES } from "@/shared/lib/jobTypes";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import { Field, Input, Select, Textarea } from "@/shared/ui/Field";
import { UnsavedConfirmDialog } from "@/shared/ui/UnsavedConfirmDialog";
import { type Application, usePatchApplication } from "./api";

const schema = z
  .object({
    companyName: z.string().trim().min(1),
    position: z.string().trim().min(1),
    jobType: z.enum(["internship", "full_time", "part_time", "contract"]),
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
  .refine((v) => !v.url || /^https?:\/\/.+/i.test(v.url), { path: ["url"], message: "url" })
  .refine((v) => !v.salaryMin || !v.salaryMax || Number(v.salaryMin) <= Number(v.salaryMax), {
    path: ["salaryMin"],
    message: "salary",
  });

type FormValues = z.infer<typeof schema>;

function parseSalary(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
}

export function EditApplicationDialog({
  application,
  open,
  notesOnly = false,
  onOpenChange,
}: {
  application: Application;
  open: boolean;
  notesOnly?: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const patch = usePatchApplication(application.id);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      companyName: application.companyName,
      position: application.position,
      jobType: application.jobType,
      url: application.url ?? "",
      channel: application.channel ?? "",
      location: application.location ?? "",
      salaryMin: application.salaryMin != null ? String(application.salaryMin) : "",
      salaryMax: application.salaryMax != null ? String(application.salaryMax) : "",
      deadlineDate: application.deadlineDate ?? "",
      appliedDate: application.appliedDate ?? "",
      followUpDate: application.followUpDate ?? "",
      notes: application.notes,
    },
  });

  useEffect(() => {
    if (!open) return;
    patch.reset();
    setConfirmDiscard(false);
    form.reset({
      companyName: application.companyName,
      position: application.position,
      jobType: application.jobType,
      url: application.url ?? "",
      channel: application.channel ?? "",
      location: application.location ?? "",
      salaryMin: application.salaryMin != null ? String(application.salaryMin) : "",
      salaryMax: application.salaryMax != null ? String(application.salaryMax) : "",
      deadlineDate: application.deadlineDate ?? "",
      appliedDate: application.appliedDate ?? "",
      followUpDate: application.followUpDate ?? "",
      notes: application.notes,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, application.id]);

  const requestClose = () => {
    if (form.formState.isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onOpenChange(false);
  };

  const onSubmit = form.handleSubmit((values) => {
    const body = notesOnly
      ? { notes: values.notes ?? "" }
      : {
          companyName: values.companyName,
          position: values.position,
          jobType: values.jobType,
          url: values.url || null,
          channel: values.channel || null,
          location: values.location || null,
          salaryMin: parseSalary(values.salaryMin),
          salaryMax: parseSalary(values.salaryMax),
          deadlineDate: values.deadlineDate || null,
          appliedDate: values.appliedDate || null,
          followUpDate: values.followUpDate || null,
          notes: values.notes ?? "",
        };
    patch.mutate(body, { onSuccess: () => onOpenChange(false) });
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
          title={notesOnly ? t("applications.editNotes") : t("applications.editModalTitle")}
          className="sm:max-w-xl"
        >
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {!notesOnly ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="edit-company" label={t("applications.fieldCompany")} required error={errMsg("companyName")}>
                    <Input id="edit-company" {...form.register("companyName")} />
                  </Field>
                  <Field id="edit-position" label={t("applications.fieldPosition")} required error={errMsg("position")}>
                    <Input id="edit-position" {...form.register("position")} />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="edit-jobtype" label={t("applications.fieldJobType")} required>
                    <Select id="edit-jobtype" {...form.register("jobType")}>
                      {JOB_TYPES.map((jt) => (
                        <option key={jt} value={jt}>
                          {t(`jobType.${jt}`)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field id="edit-channel" label={t("applications.fieldChannel")}>
                    <Input id="edit-channel" {...form.register("channel")} />
                  </Field>
                </div>
                <Field id="edit-url" label={t("applications.fieldUrl")} error={errMsg("url")}>
                  <Input id="edit-url" type="url" {...form.register("url")} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field id="edit-deadline" label={t("applications.fieldDeadline")}>
                    <Input id="edit-deadline" type="date" {...form.register("deadlineDate")} />
                  </Field>
                  <Field id="edit-applied" label={t("applications.fieldAppliedDate")}>
                    <Input id="edit-applied" type="date" {...form.register("appliedDate")} />
                  </Field>
                  <Field id="edit-followup" label={t("applications.fieldFollowUp")}>
                    <Input id="edit-followup" type="date" {...form.register("followUpDate")} />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field id="edit-location" label={t("applications.fieldLocation")}>
                    <Input id="edit-location" {...form.register("location")} />
                  </Field>
                  <Field id="edit-smin" label={t("applications.fieldSalaryMin")} error={errMsg("salaryMin")}>
                    <Input id="edit-smin" type="number" min={0} {...form.register("salaryMin")} />
                  </Field>
                  <Field id="edit-smax" label={t("applications.fieldSalaryMax")}>
                    <Input id="edit-smax" type="number" min={0} {...form.register("salaryMax")} />
                  </Field>
                </div>
              </>
            ) : null}

            <Field id="edit-notes" label={t("applications.fieldNotes")}>
              <Textarea id="edit-notes" rows={notesOnly ? 6 : 3} {...form.register("notes")} />
            </Field>

            {patch.isError ? (
              <p role="alert" className="text-sm text-danger">
                {t("common.saveFailed")}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={requestClose} disabled={patch.isPending}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={patch.isPending}>
                {patch.isPending ? t("common.saving") : t("common.save")}
              </Button>
            </div>
          </form>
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
