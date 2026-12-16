import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router";
import { isUnauthorized } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { useMe } from "./session";

// route guard ของ /app/*: ไม่มี session ให้ไป /login
export function RequireAuth({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const me = useMe();
  const location = useLocation();
  if (me.isPending) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-text-muted" role="status">
        {t("common.loading")}
      </div>
    );
  }
  if (me.isError) {
    if (isUnauthorized(me.error)) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3" role="alert">
        <p>{t("common.errorGeneric")}</p>
        <Button variant="secondary" onClick={() => void me.refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }
  return children;
}
