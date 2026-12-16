import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/cn";
import { type ApplicationStatus, statusBadgeClass } from "@/shared/lib/status";

// ป้ายสถานะต้องมีข้อความกำกับเสมอ ห้ามใช้สีอย่างเดียว (DESIGN.md › A2, A10)
export function StatusBadge({ status, className }: { status: ApplicationStatus; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        statusBadgeClass(status),
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      {t(`status.${status}`)}
    </span>
  );
}

export function SilentBadge({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-status-closed-fg/30 bg-status-closed-bg px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-status-closed-fg",
        className,
      )}
    >
      {t("status.silent")}
    </span>
  );
}
