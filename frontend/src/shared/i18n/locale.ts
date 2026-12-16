export type Locale = "th" | "en";
export const LOCALE_STORAGE_KEY = "jobjum.lang";

// ก่อนล็อกอิน: ใช้ค่าใน localStorage ถ้าไม่มีใช้ภาษาของ browser และค่าเริ่มต้นคือไทย (DESIGN.md › A13)
export function resolveLocale(stored: string | null, browser: string | undefined): Locale {
  if (stored === "th" || stored === "en") return stored;
  if (browser?.toLowerCase().startsWith("en")) return "en";
  return "th";
}

export function storeLocale(locale: Locale) {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ไม่มี localStorage ก็ยังใช้ภาษาที่เลือกในหน้านี้ได้
  }
}

export function readStoredLocale(): string | null {
  try {
    return localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}
