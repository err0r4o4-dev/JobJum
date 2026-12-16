import { useTranslation } from "react-i18next";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/shared/lib/status";

// สีของแต่ละกลุ่มสถานะใช้ตัวแปร CSS token เดียวกับ StatusBadge (DESIGN.md › A12)
const STATUS_STROKE: Record<ApplicationStatus, string> = {
  interested: "var(--jj-status-interested-fg)",
  waiting: "var(--jj-status-waiting-fg)",
  interview: "var(--jj-status-interview-fg)",
  offer: "var(--jj-status-offer-fg)",
  accepted: "var(--jj-status-offer-fg)",
  rejected: "var(--jj-status-closed-fg)",
  declined: "var(--jj-status-closed-fg)",
  withdrawn: "var(--jj-status-closed-fg)",
};

export function StatusDonutChart({
  counts,
  total,
}: {
  counts: Record<string, number>;
  total: number;
}) {
  const { t } = useTranslation();

  const segments = APPLICATION_STATUSES.map((status) => ({
    status,
    count: counts[status] ?? 0,
  })).filter((s) => s.count > 0);

  if (total === 0 || segments.length === 0) {
    return <p className="text-sm text-text-muted">{t("today.chartEmpty")}</p>;
  }

  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="space-y-5">
      <div className="flex justify-center">
        <svg
          viewBox="0 0 144 144"
          className="size-40"
          role="img"
          aria-label={t("today.chartTitle")}
        >
          <circle
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke="var(--jj-surface-raised)"
            strokeWidth="19"
          />
          {segments.map((seg, idx) => {
            const prevSum = segments.slice(0, idx).reduce((acc, s) => acc + s.count, 0);
            const dash = (seg.count / total) * circumference;
            const offset = -(prevSum / total) * circumference;
            return (
              <circle
                key={seg.status}
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke={STATUS_STROKE[seg.status]}
                strokeWidth="19"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={offset}
                transform="rotate(-90 72 72)"
              />
            );
          })}
          <text
            x="72"
            y="69"
            textAnchor="middle"
            className="tabular fill-text text-2xl font-bold"
          >
            {total}
          </text>
          <text
            x="72"
            y="86"
            textAnchor="middle"
            className="fill-text-muted text-[11px] font-medium"
          >
            {t("today.chartTotal")}
          </text>
        </svg>
      </div>

      <ul className="space-y-2.5 text-sm">
        {segments.map((seg) => {
          const pct = Math.round((seg.count / total) * 100);
          return (
            <li key={seg.status} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: STATUS_STROKE[seg.status] }}
                  aria-hidden
                />
                <span className="truncate text-text">{t(`status.${seg.status}`)}</span>
              </span>
              <span className="tabular shrink-0 text-xs font-medium text-text-muted">
                {seg.count} ({pct}%)
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
