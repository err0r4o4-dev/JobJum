import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { buttonVariants } from "@/shared/ui/button-variants";
import { GoogleMark } from "./GoogleMark";

export function LoginPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const failed = params.has("error");
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-frame border border-border bg-surface p-6">
        <Link to="/" className="text-lg font-semibold text-text">
          {t("app.name")}
        </Link>
        <h1 className="mt-6 text-2xl font-semibold">{t("login.title")}</h1>
        {failed ? (
          <p role="alert" className="mt-4 rounded-control border border-danger/40 bg-status-closed-bg p-3 text-sm text-status-closed-fg">
            {t("login.failed")}
          </p>
        ) : null}
        {/* ลิงก์ธรรมดา เพราะ /api/auth/google/start ต้อง redirect ทั้งหน้าไปที่ Google */}
        <a href="/api/auth/google/start" className={buttonVariants({ size: "lg", className: "mt-6 w-full" })}>
          <GoogleMark />
          {failed ? t("common.retry") : t("login.button")}
        </a>
        <p className="mt-4 text-sm text-text-muted">{t("login.scope")}</p>
      </div>
    </main>
  );
}
