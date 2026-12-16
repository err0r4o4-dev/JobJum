import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { buttonVariants } from "@/shared/ui/button-variants";

export function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-start gap-4 py-16">
      <h1 className="text-2xl font-semibold">{t("common.notFound")}</h1>
      <Link to="/app" className={buttonVariants({ variant: "secondary" })}>
        {t("common.backHome")}
      </Link>
    </div>
  );
}
