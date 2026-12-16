import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { todayBangkok } from "@/shared/lib/dates";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import { Field, Input } from "@/shared/ui/Field";
import { UnsavedConfirmDialog } from "@/shared/ui/UnsavedConfirmDialog";
import { type Interview, useCreateInterview, usePatchInterview } from "./api";

const schema = z.object({
  round: z.string().trim().min(1).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  locationOrLink: z.string().trim().max(1000).optional(),
});

type FormValues = z.infer<typeof schema>;

function splitBangkokDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { date: todayBangkok(), time: "10:00" };
  }
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return { date, time };
}

export function InterviewDialog(props: {
  applicationId: string;
  interview?: Interview | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!props.open) return null;
  return <InterviewDialogInner {...props} />;
}

function InterviewDialogInner({
  applicationId,
  interview,
  open,
  onOpenChange,
}: {
  applicationId: string;
  interview?: Interview | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateInterview(applicationId);
  const patch = usePatchInterview(applicationId);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const initial = interview
    ? splitBangkokDateTime(interview.startsAt)
    : { date: todayBangkok(), time: "10:00" };

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      round: interview?.round ?? "",
      date: initial.date,
      time: initial.time,
      locationOrLink: interview?.locationOrLink ?? "",
    },
  });

  const isPending = create.isPending || patch.isPending;
  const isError = create.isError || patch.isError;

  const requestClose = () => {
    if (form.formState.isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onOpenChange(false);
  };

  const onSubmit = form.handleSubmit((values) => {
    // ผู้ใช้กรอกเวลาตามเขต Asia/Bangkok (+07:00) แล้วส่งเป็น RFC3339
    const startsAt = `${values.date}T${values.time}:00+07:00`;
    const payload = {
      round: values.round,
      startsAt,
      locationOrLink: values.locationOrLink ?? "",
    };
    if (interview) {
      patch.mutate({ id: interview.id, body: payload }, { onSuccess: () => onOpenChange(false) });
    } else {
      create.mutate(payload, { onSuccess: () => onOpenChange(false) });
    }
  });

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => (!next ? requestClose() : onOpenChange(true))}>
        <DialogContent
          title={interview ? t("interviews.editTitle") : t("interviews.addButton")}
          className="sm:max-w-md"
        >
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <Field
              id="iv-round"
              label={t("interviews.fieldRound")}
              required
              error={form.formState.errors.round ? t("applications.validationRequired") : undefined}
            >
              <Input
                id="iv-round"
                placeholder={t("interviews.roundPlaceholder")}
                {...form.register("round")}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="iv-date"
                label={t("interviews.fieldDate")}
                required
                error={form.formState.errors.date ? t("applications.validationRequired") : undefined}
              >
                <Input id="iv-date" type="date" {...form.register("date")} />
              </Field>
              <Field
                id="iv-time"
                label={t("interviews.fieldTime")}
                required
                error={form.formState.errors.time ? t("applications.validationRequired") : undefined}
              >
                <Input id="iv-time" type="time" {...form.register("time")} />
              </Field>
            </div>
            <Field id="iv-loc" label={t("interviews.fieldLocation")}>
              <Input
                id="iv-loc"
                placeholder={t("interviews.locationPlaceholder")}
                {...form.register("locationOrLink")}
              />
            </Field>

            {isError ? (
              <p role="alert" className="text-sm text-danger">
                {t("common.saveFailed")}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={requestClose} disabled={isPending}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? t("common.saving") : t("common.save")}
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
