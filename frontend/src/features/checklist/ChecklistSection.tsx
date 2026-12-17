import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/Field";
import {
  type ChecklistItem,
  useAddChecklistItem,
  useDeleteChecklistItem,
  usePatchChecklistItem,
} from "./api";

export function ChecklistSection({
  applicationId,
  items,
}: {
  applicationId: string;
  items: ChecklistItem[];
}) {
  const { t } = useTranslation();
  const [newLabel, setNewLabel] = useState("");
  const add = useAddChecklistItem(applicationId);
  const patch = usePatchChecklistItem(applicationId);
  const del = useDeleteChecklistItem(applicationId);

  const doneCount = items.filter((i) => i.isDone).length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  const submitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    add.mutate(label, {
      onSuccess: () => setNewLabel(""),
    });
  };

  return (
    <section className="jj-glass-card space-y-4 rounded-card border border-border p-5 sm:p-6">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold tracking-tight text-text">{t("checklist.title")}</h2>
          {items.length > 0 ? (
            <span className="tabular rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-xs font-semibold text-text-muted">
              {t("checklist.progress", { done: doneCount, total: items.length })}
            </span>
          ) : null}
        </div>
        {items.length > 0 ? (
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-raised">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cta-from to-cta-to transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        ) : null}
      </div>

      {items.length === 0 ? (
        <p className="rounded-control border border-dashed border-border px-4 py-6 text-center text-sm text-text-muted">
          {t("checklist.empty")}
        </p>
      ) : (
        <ul className="divide-y divide-border/70 rounded-control border border-border bg-surface-raised/45 px-3.5">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-3">
              <label className="flex min-h-8 flex-1 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={item.isDone}
                  onChange={() => patch.mutate({ id: item.id, isDone: !item.isDone })}
                  className="size-4 accent-[#1D63DC]"
                />
                <span className={cn("font-medium text-text", item.isDone && "text-text-muted line-through")}>
                  {item.label}
                </span>
              </label>
              <button
                type="button"
                onClick={() => del.mutate(item.id)}
                aria-label={t("checklist.deleteItem", { label: item.label })}
                className="inline-flex size-8 items-center justify-center rounded-control text-text-muted transition-colors hover:bg-surface-raised hover:text-danger"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submitNew} className="flex gap-2.5 pt-1">
        <label htmlFor="new-checklist-item" className="sr-only">
          {t("checklist.addPlaceholder")}
        </label>
        <Input
          id="new-checklist-item"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder={t("checklist.addPlaceholder")}
          maxLength={200}
        />
        <Button type="submit" variant="secondary" className="h-11" disabled={!newLabel.trim() || add.isPending}>
          <Plus aria-hidden />
          {t("checklist.addButton")}
        </Button>
      </form>

      {add.isError || patch.isError || del.isError ? (
        <p role="alert" className="text-sm text-danger">
          {t("common.saveFailed")}
        </p>
      ) : null}
    </section>
  );
}
