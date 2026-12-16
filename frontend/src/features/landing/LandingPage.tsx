import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { GoogleMark } from "@/features/auth/GoogleMark";
import { applyLocale } from "@/shared/i18n";
import { BrandMark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { ThemePillToggle } from "@/shared/ui/ThemePillToggle";

// หน้าแนะนำเว็บ: ห้ามมีรีวิว ตัวเลขผู้ใช้ หรือโลโก้บริษัทที่แต่งขึ้น (DESIGN.md › A5)
export function LandingPage() {
  const { t, i18n } = useTranslation();
  const nextLocale = i18n.language === "en" ? "th" : "en";
  const steps = [t("landing.step1"), t("landing.step2"), t("landing.step3")];
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <span className="inline-flex items-center gap-2.5 text-xl font-semibold tracking-tight">
          <BrandMark className="size-7" />
          <span>{t("app.name")}</span>
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => applyLocale(nextLocale)}
            aria-label={t("header.switchLanguage")}
          >
            {t("header.languageShort")}
          </Button>
          <ThemePillToggle />
          <Link to="/app" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {t("landing.openApp")}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        <section className="py-12 sm:py-20">
          <h1 className="max-w-2xl text-3xl font-semibold sm:text-5xl sm:leading-tight">{t("app.tagline")}</h1>
          <a href="/api/auth/google/start" className={buttonVariants({ size: "lg", className: "mt-8 shadow-sm" })}>
            <GoogleMark />
            {t("landing.login")}
          </a>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <article className="jj-surface-card rounded-card border border-border bg-surface p-6">
            <h2 className="text-lg font-semibold">{t("landing.studentsTitle")}</h2>
            <p className="mt-2 text-text-muted">{t("landing.studentsBody")}</p>
          </article>
          <article className="jj-surface-card rounded-card border border-border bg-surface p-6">
            <h2 className="text-lg font-semibold">{t("landing.seekersTitle")}</h2>
            <p className="mt-2 text-text-muted">{t("landing.seekersBody")}</p>
          </article>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-semibold">{t("landing.howTitle")}</h2>
          {/* เป็นลำดับขั้นจริง จึงใช้รายการแบบมีลำดับ */}
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s} className="jj-surface-card flex gap-3 rounded-card border border-border bg-surface p-4">
                <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                  {i + 1}
                </span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-12 max-w-2xl">
          <h2 className="text-xl font-semibold">{t("landing.privacyTitle")}</h2>
          <p className="mt-2 text-text-muted">{t("landing.privacyBody")}</p>
        </section>
      </main>
    </div>
  );
}
