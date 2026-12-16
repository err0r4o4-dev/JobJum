// ธีม light/dark: ครั้งแรกใช้ตามเครื่อง เมื่อผู้ใช้กดสลับให้จำไว้ใน localStorage (DESIGN.md › A12)
import { useCallback, useState } from "react";

export type Theme = "light" | "dark";
const STORAGE_KEY = "jobjum.theme";

export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === "light" || stored === "dark") return stored;
  return prefersDark ? "dark" : "light";
}

function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => currentTheme());
  const toggle = useCallback(() => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ถ้าบันทึกไม่ได้ ธีมยังเปลี่ยนในหน้านี้ตามปกติ
    }
    setTheme(next);
  }, []);
  return { theme, toggle };
}
