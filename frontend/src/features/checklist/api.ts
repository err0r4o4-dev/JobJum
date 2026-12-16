import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ApplicationDetail, applicationsKeys } from "@/features/applications/api";
import { api } from "@/shared/api/client";
import type { components } from "@/shared/api/schema";

export type ChecklistItem = components["schemas"]["ChecklistItem"];

export function useAddChecklistItem(applicationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (label: string) =>
      api<ChecklistItem>(`/applications/${applicationId}/checklist-items`, {
        method: "POST",
        body: { label },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.detail(applicationId) });
      void qc.invalidateQueries({ queryKey: ["today"] });
    },
  });
}

export function usePatchChecklistItem(applicationId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isDone, label }: { id: string; isDone?: boolean; label?: string }) =>
      api<ChecklistItem>(`/checklist-items/${id}`, {
        method: "PATCH",
        body: { isDone, label },
      }),
    onMutate: ({ id, isDone, label }) => {
      if (!applicationId) return undefined;
      const key = applicationsKeys.detail(applicationId);
      const prev = qc.getQueryData<ApplicationDetail>(key);
      if (prev) {
        qc.setQueryData<ApplicationDetail>(key, {
          ...prev,
          checklistItems: prev.checklistItems.map((it) =>
            it.id === id
              ? { ...it, isDone: isDone ?? it.isDone, label: label ?? it.label }
              : it,
          ),
        });
      }
      void qc.cancelQueries({ queryKey: key });
      return { prev, key };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(ctx.key, ctx.prev);
    },
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.detail(applicationId ?? updated.applicationId) });
      void qc.invalidateQueries({ queryKey: ["today"] });
    },
  });
}

export function useDeleteChecklistItem(applicationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/checklist-items/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.detail(applicationId) });
      void qc.invalidateQueries({ queryKey: ["today"] });
    },
  });
}
