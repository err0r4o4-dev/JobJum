import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/cn";

// popup กรอกข้อมูล: ดัก focus, Esc ปิด, คืน focus ให้ปุ่มที่เปิด (Radix ทำให้)
// บนมือถือเปิดเป็น bottom sheet เต็มความกว้าง (DESIGN.md › A9, A10)
export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  className,
  children,
  title,
  description,
  hideClose = false,
  ...props
}: ComponentProps<typeof D.Content> & { title: ReactNode; description?: ReactNode; hideClose?: boolean }) {
  const { t } = useTranslation();
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <D.Content
        className={cn(
          "fixed z-50 flex max-h-[92dvh] w-full flex-col overflow-y-auto border border-border bg-surface p-5 text-text shadow-xl outline-none",
          "inset-x-0 bottom-0 rounded-t-frame",
          "sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-frame",
          "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-4 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-95",
          className,
        )}
        {...(description ? {} : { "aria-describedby": undefined })}
        {...props}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <D.Title className="text-lg font-semibold">{title}</D.Title>
            {description ? <D.Description className="mt-1 text-sm text-text-muted">{description}</D.Description> : null}
          </div>
          {hideClose ? null : (
            <D.Close
              className="-m-1 inline-flex size-9 shrink-0 items-center justify-center rounded-control text-text-muted hover:bg-surface-raised"
              aria-label={t("common.close")}
            >
              <X className="size-5" aria-hidden />
            </D.Close>
          )}
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
}
