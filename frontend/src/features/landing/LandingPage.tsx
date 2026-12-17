import { ArrowRight, Briefcase, GraduationCap, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import loginHeroImg from "@/assets/login-hero-unified.png";
import { GoogleMark } from "@/features/auth/GoogleMark";
import { applyLocale } from "@/shared/i18n";
import { BrandWordmark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { ThemePillToggle } from "@/shared/ui/ThemePillToggle";

export function LandingPage() {
  const { t, i18n } = useTranslation();
  const nextLocale = i18n.language === "en" ? "th" : "en";
  const steps = [t("landing.step1"), t("landing.step2"), t("landing.step3")];

  return (
    <div className="jj-app-canvas relative flex min-h-dvh flex-col overflow-hidden text-text">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 -left-32 size-[34rem] rounded-full bg-[#3B82F6]/12 blur-3xl dark:bg-[#1D63DC]/20"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute right-0 bottom-0 size-[32rem] rounded-full bg-[#0EA5E9]/10 blur-3xl dark:bg-[#0D47A1]/18"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-[1200px] items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5">
        <Link to="/" aria-label={t("app.name")}>
          <BrandWordmark />
        </Link>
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

      <main className="relative z-10 mx-auto w-full max-w-[1200px] flex-1 px-4 pt-6 pb-20 sm:px-8 sm:pt-10">
        <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_minmax(0,440px)] lg:gap-12">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary-soft/80 px-3.5 py-1.5 text-xs font-medium text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
              <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
              <span>{t("login.privacyBadge")}</span>
            </div>

            <div className="space-y-3">
              <h1 className="max-w-2xl text-3xl font-bold tracking-tight text-text sm:text-5xl sm:leading-[1.16]">
                {t("app.tagline")}
              </h1>
              <p className="max-w-xl text-base text-text-muted sm:text-lg">
                {t("login.subtitle")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="/api/auth/google/start"
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-white p-0.5">
                  <GoogleMark />
                </span>
                <span>{t("landing.login")}</span>
                <ArrowRight className="size-4" aria-hidden />
              </a>
              <Link
                to="/login"
                className={buttonVariants({ variant: "secondary", size: "lg" })}
              >
                {t("login.title")}
              </Link>
            </div>
          </div>

          <div className="jj-glass-elevated relative overflow-hidden rounded-frame border border-border p-6 sm:p-8">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-10 rounded-full bg-[#3B82F6]/12 blur-3xl dark:bg-[#2563EB]/25"
            />
            <img
              src={loginHeroImg}
              alt={t("login.illustrationAlt")}
              className="relative mx-auto aspect-square w-full max-w-[340px] object-contain drop-shadow-[0_14px_26px_rgba(37,99,235,0.14)] dark:brightness-[0.88] dark:contrast-[1.07] dark:saturate-[1.1] dark:drop-shadow-[0_18px_36px_rgba(2,6,23,0.72)]"
            />
          </div>
        </section>

        <section className="mt-16 grid gap-5 sm:grid-cols-2">
          <article className="jj-glass-card rounded-card border border-border p-6 sm:p-7">
            <span className="flex size-11 items-center justify-center rounded-full border border-primary/25 bg-primary-soft text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
              <GraduationCap className="size-5" aria-hidden />
            </span>
            <h2 className="mt-4 text-lg font-bold tracking-tight text-text">{t("landing.studentsTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">{t("landing.studentsBody")}</p>
          </article>
          <article className="jj-glass-card rounded-card border border-border p-6 sm:p-7">
            <span className="flex size-11 items-center justify-center rounded-full border border-primary/25 bg-primary-soft text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
              <Briefcase className="size-5" aria-hidden />
            </span>
            <h2 className="mt-4 text-lg font-bold tracking-tight text-text">{t("landing.seekersTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">{t("landing.seekersBody")}</p>
          </article>
        </section>

        <section className="mt-14">
          <h2 className="text-xl font-bold tracking-tight text-text">{t("landing.howTitle")}</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-3">
            {steps.map((s, i) => (
              <li
                key={s}
                className="jj-glass-card flex items-start gap-3.5 rounded-card border border-border p-5"
              >
                <span className="tabular flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-cta-from to-cta-to text-sm font-bold text-cta-foreground shadow-xs">
                  {i + 1}
                </span>
                <span className="text-sm leading-relaxed text-text">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-14">
          <div className="jj-glass-card flex flex-col items-start gap-4 rounded-card border border-border p-6 sm:flex-row sm:items-center sm:p-7">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary-soft text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-text">{t("landing.privacyTitle")}</h2>
              <p className="mt-1 text-sm leading-relaxed text-text-muted">{t("landing.privacyBody")}</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border/70">
        <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-4 py-5 text-xs text-text-muted sm:px-8">
          <span>
            <strong className="font-semibold text-text">{t("app.name")}</strong> · {t("login.footerTagline")}
          </span>
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t("login.title")}
          </Link>
        </div>
      </footer>
    </div>
  );
}
