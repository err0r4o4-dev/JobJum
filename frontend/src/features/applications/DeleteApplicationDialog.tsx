import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import { type Application, useDeleteApplication } from "./api";

export function DeleteApplicationDialog({
  application,
  open,
  onOpenChange,
  redirectAfter = false,
}: {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  redirectAfter?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useDeleteApplication();

  const confirmDelete = () => {
    remove.mutate(application.id, {
      onSuccess: () => {
        onOpenChange(false);
        if (redirectAfter) void navigate("/app/applications", { replace: true });
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("applications.deleteTitle")}
        description={t("applications.deleteConfirm", {
          company: application.companyName,
          position: application.position,
        })}
        className="sm:max-w-md"
      >
        {remove.isError ? (
          <p role="alert" className="text-sm text-danger">
            {t("common.errorGeneric")}
          </p>
        ) : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={remove.isPending}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" onClick={confirmDelete} disabled={remove.isPending}>
            {t("common.delete")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
