import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { en } from "./en";
import { type Locale, readStoredLocale, resolveLocale, storeLocale } from "./locale";
import { th } from "./th";

const initial = resolveLocale(readStoredLocale(), typeof navigator === "undefined" ? undefined : navigator.language);

void i18n.use(initReactI18next).init({
  resources: { th: { translation: th }, en: { translation: en } },
  lng: initial,
  fallbackLng: "th",
  interpolation: { escapeValue: false },
});

document.documentElement.lang = initial;

// เปลี่ยนภาษาของ UI และตั้ง lang ของหน้า (DESIGN.md › A10)
export function applyLocale(locale: Locale) {
  storeLocale(locale);
  document.documentElement.lang = locale;
  if (i18n.language !== locale) void i18n.changeLanguage(locale);
}

export default i18n;
