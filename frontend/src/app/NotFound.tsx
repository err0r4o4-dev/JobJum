import { ArrowLeft, Compass } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { buttonVariants } from "@/shared/ui/button-variants";

export function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[60dvh] items-center justify-center px-4 py-16">
      <div className="jj-glass-elevated flex max-w-md flex-col items-center rounded-frame border border-border p-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-full border border-primary/25 bg-primary-soft text-primary dark:border-[#2B4E8A] dark:bg-[#102347]">
          <Compass className="size-6" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-text">{t("common.notFound")}</h1>
        <Link to="/app" className={buttonVariants({ variant: "primary", className: "mt-6" })}>
          <ArrowLeft className="size-4" aria-hidden />
          {t("common.backHome")}
        </Link>
      </div>
    </div>
  );
}
