import { useTranslation } from "react-i18next";
import { useAddJob } from "@/app/AddJobContext";
import { DuplicateCheckPanel } from "@/features/duplicate-check/DuplicateCheckPanel";

// Phase 3: ช่องเช็กก่อนยื่นเป็นจุดเด่นของหน้า ส่วนรายการวันนี้/donut chart ทำใน Phase 4
export function TodayPage() {
  const { t } = useTranslation();
  const { openAddJob } = useAddJob();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("placeholder.todayTitle")}</h1>
      <section
        aria-labelledby="dup-check-heading"
        className="rounded-frame border-2 border-primary/40 bg-surface p-5"
      >
        <h2 id="dup-check-heading" className="mb-3 text-base font-semibold">
          {t("duplicateCheck.title")}
        </h2>
        <DuplicateCheckPanel mode="standalone" onContinue={(payload) => openAddJob(payload)} />
      </section>
      <section id="todo" className="mt-6" />
    </div>
  );
}
