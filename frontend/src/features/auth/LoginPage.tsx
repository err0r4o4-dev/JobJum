import { ArrowLeft, CalendarCheck2, MailCheck, SearchCheck, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { applyLocale } from "@/shared/i18n";
import { BrandMark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { ThemePillToggle } from "@/shared/ui/ThemePillToggle";
import { GoogleMark } from "./GoogleMark";

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const [params] = useSearchParams();
  const failed = params.has("error");
  const nextLocale = i18n.language === "en" ? "th" : "en";

  const features = [
    { icon: SearchCheck, title: t("login.feature1Title"), body: t("login.feature1Body") },
    { icon: CalendarCheck2, title: t("login.feature2Title"), body: t("login.feature2Body") },
    { icon: MailCheck, title: t("login.feature3Title"), body: t("login.feature3Body") },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text">
      {/* แถบด้านบน: โลโก้ + สลับภาษา + สลับธีม */}
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-text">
          <BrandMark className="size-7" />
          <span>{t("app.name")}</span>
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
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-8 sm:px-8">
        <div className="grid w-full items-center gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
          {/* ฝั่งซ้ายบน desktop: แนะนำคุณค่าหลักของ JobJum แบบตรงไปตรงมา ไม่มีตัวเลขหรือรีวิวที่แต่งขึ้น */}
          <section className="hidden space-y-8 lg:block" aria-label={t("app.name")}>
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-text-muted">
                <ShieldCheck className="size-4 text-primary" aria-hidden />
                <span>{t("login.privacyBadge")}</span>
              </div>
              <p className="text-3xl font-semibold tracking-tight text-text leading-snug">
                {t("app.tagline")}
              </p>
              <p className="max-w-lg text-base text-text-muted">
                {t("login.subtitle")}
              </p>
            </div>

            <ul className="space-y-4">
              {features.map(({ icon: Icon, title, body }) => (
                <li
                  key={title}
                  className="jj-surface-card flex items-start gap-4 rounded-card border border-border bg-surface p-4"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-text">{title}</h2>
                    <p className="mt-0.5 text-sm text-text-muted">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* ฝั่งขวา (และกึ่งกลางบนมือถือ): การ์ดเข้าสู่ระบบ */}
          <section className="mx-auto w-full max-w-md lg:mx-0 lg:ml-auto">
            <div className="jj-surface-card rounded-frame border border-border bg-surface p-6 sm:p-8">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-card bg-primary-soft">
                  <BrandMark className="size-6" />
                </span>
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight">{t("login.title")}</h1>
                  <p className="text-sm text-text-muted">{t("app.name")}</p>
                </div>
              </div>

              <p className="mt-4 text-sm text-text-muted lg:hidden">
                {t("login.subtitle")}
              </p>

              {failed ? (
                <p
                  role="alert"
                  className="mt-5 rounded-control border border-danger/40 bg-status-closed-bg p-3.5 text-sm font-medium text-status-closed-fg"
                >
                  {t("login.failed")}
                </p>
              ) : null}

              {/* ลิงก์ธรรมดา เพราะ /api/auth/google/start ต้อง redirect ทั้งหน้าไปที่ Google */}
              <a
                href="/api/auth/google/start"
                className={buttonVariants({
                  size: "lg",
                  className: "mt-6 w-full shadow-sm",
                })}
              >
                <GoogleMark />
                {failed ? t("common.retry") : t("login.button")}
              </a>

              <div className="mt-6 rounded-card border border-border bg-surface-raised p-4">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <p className="text-xs leading-relaxed text-text-muted">{t("login.scope")}</p>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-xs text-text-muted">
                <Link to="/" className="inline-flex items-center gap-1.5 font-medium text-text-muted hover:text-text">
                  <ArrowLeft className="size-3.5" aria-hidden />
                  {t("login.backToLanding")}
                </Link>
                <span className="lg:hidden">{t("login.privacyBadge")}</span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
