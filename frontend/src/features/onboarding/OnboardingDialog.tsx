import { useState } from "react";
import { useTranslation } from "react-i18next";
import { type Me, useUpdateMe } from "@/features/auth/session";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import type { JobType } from "@/shared/lib/jobTypes";
import { JobTypeChoices } from "@/shared/ui/JobTypeChoices";

// คำถามเดียวตอนเข้าใช้ครั้งแรก ข้ามได้ (DESIGN.md › A3)
export function OnboardingDialog({ me }: { me: Me }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<JobType[]>(me.defaultJobTypes);
  const update = useUpdateMe();
  const open = !me.onboarded;

  const finish = (jobTypes: JobType[] | undefined) =>
    update.mutate(jobTypes ? { defaultJobTypes: jobTypes, onboarded: true } : { onboarded: true });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && finish(undefined)}>
      <DialogContent title={t("onboarding.title")} description={t("onboarding.description")} hideClose>
        <JobTypeChoices legend={t("onboarding.title")} value={selected} onChange={setSelected} />
        {update.isError ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {t("common.saveFailed")}
          </p>
        ) : null}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => finish(undefined)} disabled={update.isPending}>
            {t("common.skip")}
          </Button>
          <Button onClick={() => finish(selected)} disabled={update.isPending}>
            {update.isPending ? t("common.saving") : t("onboarding.continue")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
