import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { JOB_TYPES, type JobType } from "@/shared/lib/jobTypes";

// กลุ่ม checkbox ของประเภทงาน ใช้ใน onboarding และหน้าตั้งค่า
export function JobTypeChoices({
  value,
  onChange,
  legend,
}: {
  value: JobType[];
  onChange: (next: JobType[]) => void;
  legend: string;
}) {
  const { t } = useTranslation();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {JOB_TYPES.map((jt) => {
          const checked = value.includes(jt);
          return (
            <label
              key={jt}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-border bg-input-bg px-3.5 transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/80 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="checkbox"
                className="peer sr-only"
                checked={checked}
                onChange={() => onChange(checked ? value.filter((v) => v !== jt) : [...value, jt])}
              />
              <span
                aria-hidden
                className="flex size-5 shrink-0 items-center justify-center rounded-[6px] border border-input-border bg-surface/60 transition-colors peer-checked:border-cta-from peer-checked:bg-gradient-to-r peer-checked:from-cta-from peer-checked:to-cta-to peer-checked:text-cta-foreground"
              >
                {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
              </span>
              <span className="text-sm font-medium text-text">{t(`jobType.${jt}`)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
