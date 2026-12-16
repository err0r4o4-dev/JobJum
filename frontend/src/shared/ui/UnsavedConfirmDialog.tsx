import { useTranslation } from "react-i18next";
import { Button } from "./button";
import { Dialog, DialogContent } from "./dialog";

// ถามก่อนปิด popup เมื่อยังมีข้อมูลที่ไม่ได้บันทึก (DESIGN.md › A5, A11)
export function UnsavedConfirmDialog({
  open,
  onKeep,
  onDiscard,
}: {
  open: boolean;
  onKeep: () => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onKeep()}>
      <DialogContent title={t("common.unsavedTitle")} description={t("common.unsavedBody")} hideClose className="sm:max-w-md">
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={onKeep}>
            {t("common.unsavedKeep")}
          </Button>
          <Button variant="danger" onClick={onDiscard}>
            {t("common.unsavedDiscard")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
