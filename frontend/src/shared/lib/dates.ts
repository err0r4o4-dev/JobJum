import type { Locale } from "@/shared/i18n/locale";

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function renderYMD(year: number, month: number, day: number, locale: Locale): string {
  const m = (locale === "en" ? EN_MONTHS : TH_MONTHS)[month - 1];
  if (!m) return "";
  return `${day} ${m} ${year}`;
}

// แสดงวันที่แบบคริสต์ศักราช (DESIGN.md › A11, A13): "24 เม.ย. 2025" / "24 Apr 2025"
export function formatDate(isoDate: string | null | undefined, locale: Locale): string {
  if (!isoDate) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return "";
  return renderYMD(Number(m[1]), Number(m[2]), Number(m[3]), locale);
}

const bkkParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// แปลง UTC timestamp เป็นวันที่ตามเขต Asia/Bangkok (ค.ศ.)
export function formatTimestamp(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return formatDate(bkkParts.format(d), locale);
}

const bkkTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDateTime(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${formatDate(bkkParts.format(d), locale)} ${bkkTime.format(d)}`;
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return bkkTime.format(d);
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseIsoDateUtcMs(isoDate: string | null | undefined): number | null {
  if (!isoDate) return null;
  const m = ISO_DATE_RE.exec(isoDate);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function diffDays(
  fromIsoDate: string | null | undefined,
  toIsoDate: string | null | undefined,
): number | null {
  const fromMs = parseIsoDateUtcMs(fromIsoDate);
  const toMs = parseIsoDateUtcMs(toIsoDate);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

// คืนวันปัจจุบันในรูป YYYY-MM-DD ตามเขต Asia/Bangkok
export function todayBangkok(now: Date = new Date()): string {
  return bkkParts.format(now);
}
