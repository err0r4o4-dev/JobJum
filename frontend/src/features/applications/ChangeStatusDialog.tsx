import { useState } from "react";
import { useTranslation } from "react-i18next";
import { todayBangkok } from "@/shared/lib/dates";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  recommendedNextStatuses,
} from "@/shared/lib/status";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import { Field, Input } from "@/shared/ui/Field";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { type Application, useChangeStatus } from "./api";

export function ChangeStatusDialog(props: {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!props.open) return null;
  return <ChangeStatusDialogInner {...props} />;
}

function ChangeStatusDialogInner({
  application,
  open,
  onOpenChange,
}: {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const change = useChangeStatus(application.id);
  const recommended = recommendedNextStatuses(application.status);
  const others = APPLICATION_STATUSES.filter((s) => s !== application.status && !recommended.includes(s));

  const [selected, setSelected] = useState<ApplicationStatus | null>(recommended[0] ?? null);
  const [appliedDate, setAppliedDate] = useState(application.appliedDate ?? todayBangkok());

  const showAppliedDate = application.status === "interested" && selected === "waiting";

  const submit = () => {
    if (!selected) return;
    change.mutate(
      { status: selected, appliedDate: showAppliedDate ? appliedDate || todayBangkok() : undefined },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("applications.changeStatusTitle")} className="sm:max-w-md">
        <div className="space-y-4">
          {recommended.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-text-muted">{t("applications.recommendedStatus")}</legend>
              <div className="grid gap-2">
                {recommended.map((st) => (
                  <label
                    key={st}
                    className="flex min-h-12 cursor-pointer items-center justify-between rounded-control border border-border bg-input-bg px-3.5 transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/80"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="next-status"
                        checked={selected === st}
                        onChange={() => setSelected(st)}
                        className="accent-[#1D63DC]"
                      />
                      <StatusBadge status={st} />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-text-muted">{t("applications.otherStatus")}</legend>
            <div className="grid grid-cols-2 gap-2">
              {others.map((st) => (
                <label
                  key={st}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-border bg-input-bg px-3 transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/80"
                >
                  <input
                    type="radio"
                    name="next-status"
                    checked={selected === st}
                    onChange={() => setSelected(st)}
                    className="accent-[#1D63DC]"
                  />
                  <StatusBadge status={st} />
                </label>
              ))}
            </div>
          </fieldset>

          {showAppliedDate ? (
            <Field id="status-applied-date" label={t("applications.fieldAppliedDate")}>
              <Input
                id="status-applied-date"
                type="date"
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
              />
            </Field>
          ) : null}

          {change.isError ? (
            <p role="alert" className="text-sm text-danger">
              {t("common.saveFailed")}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={change.isPending}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submit} disabled={!selected || change.isPending}>
              {change.isPending ? t("common.saving") : t("common.confirm")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
