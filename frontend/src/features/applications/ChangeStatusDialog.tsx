import { useEffect, useState } from "react";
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

export function ChangeStatusDialog({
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

  useEffect(() => {
    if (!open) return;
    change.reset();
    setSelected(recommendedNextStatuses(application.status)[0] ?? null);
    setAppliedDate(application.appliedDate ?? todayBangkok());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, application.id, application.status]);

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
              <legend className="text-xs font-medium text-text-muted">{t("applications.recommendedStatus")}</legend>
              <div className="grid gap-2">
                {recommended.map((st) => (
                  <label
                    key={st}
                    className="flex min-h-11 cursor-pointer items-center justify-between rounded-control border border-input-border px-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="next-status"
                        checked={selected === st}
                        onChange={() => setSelected(st)}
                        className="accent-[var(--jj-primary)]"
                      />
                      <StatusBadge status={st} />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-text-muted">{t("applications.otherStatus")}</legend>
            <div className="grid grid-cols-2 gap-2">
              {others.map((st) => (
                <label
                  key={st}
                  className="flex min-h-10 cursor-pointer items-center gap-2 rounded-control border border-input-border px-2.5 has-[:checked]:border-primary has-[:checked]:bg-primary-soft"
                >
                  <input
                    type="radio"
                    name="next-status"
                    checked={selected === st}
                    onChange={() => setSelected(st)}
                    className="accent-[var(--jj-primary)]"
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
