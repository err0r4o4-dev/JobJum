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
  overlayClassName,
  children,
  title,
  description,
  hideClose = false,
  ...props
}: ComponentProps<typeof D.Content> & {
  title: ReactNode;
  description?: ReactNode;
  hideClose?: boolean;
  overlayClassName?: string;
}) {
  const { t } = useTranslation();
  return (
    <D.Portal>
      <D.Overlay
        className={cn(
          "fixed inset-0 z-40 bg-[#030917]/60 backdrop-blur-xs data-[state=open]:animate-in data-[state=open]:fade-in-0",
          overlayClassName,
        )}
      />
      <D.Content
        className={cn(
          "jj-glass-elevated fixed z-50 flex max-h-[92dvh] w-full flex-col overflow-y-auto border border-border p-6 text-text outline-none sm:p-7",
          "inset-x-0 bottom-0 rounded-t-frame",
          "sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-frame",
          "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-4 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-95",
          className,
        )}
        {...(description ? {} : { "aria-describedby": undefined })}
        {...props}
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-border/70 pb-4">
          <div>
            <D.Title className="text-lg font-bold tracking-tight text-text">{title}</D.Title>
            {description ? <D.Description className="mt-1 text-sm text-text-muted">{description}</D.Description> : null}
          </div>
          {hideClose ? null : (
            <D.Close
              className="-m-1 inline-flex size-9 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors hover:bg-surface-raised hover:text-text"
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
