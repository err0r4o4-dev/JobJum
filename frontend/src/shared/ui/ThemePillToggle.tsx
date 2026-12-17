import { Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/cn";
import { useTheme } from "@/shared/theme/theme";

// ปุ่มสลับธีมแบบ pill toggle (Sun / Moon) ตามภาพอ้างอิง คง aria-label บอกธีมถัดไปตาม DESIGN.md › A10
export function ThemePillToggle({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? t("header.switchToLight") : t("header.switchToDark")}
      className={cn(
        "relative inline-flex h-9 items-center gap-1 rounded-full border border-border bg-surface-raised/90 p-1 text-text-muted transition-colors hover:border-primary/40 dark:border-[#24385D] dark:bg-[#0D1A33]",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-7 items-center justify-center rounded-full transition-colors",
          !isDark ? "bg-surface text-primary shadow-xs" : "text-text-muted",
        )}
      >
        <Sun className="size-3.5" />
      </span>
      <span
        aria-hidden
        className={cn(
          "flex size-7 items-center justify-center rounded-full transition-colors",
          isDark ? "bg-gradient-to-r from-cta-from to-cta-to text-cta-foreground shadow-xs" : "text-text-muted",
        )}
      >
        <Moon className="size-3.5" />
      </span>
    </button>
  );
}
