import { useMutation, useQueryClient } from "@tanstack/react-query";
import { applicationsKeys } from "@/features/applications/api";
import { api } from "@/shared/api/client";
import type { components } from "@/shared/api/schema";

export type Interview = components["schemas"]["Interview"];
export type CreateInterview = components["schemas"]["CreateInterview"];
export type PatchInterview = components["schemas"]["PatchInterview"];

export function useCreateInterview(applicationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateInterview) =>
      api<Interview>(`/applications/${applicationId}/interviews`, {
        method: "POST",
        body,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.detail(applicationId) });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}

export function usePatchInterview(applicationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: PatchInterview }) =>
      api<Interview>(`/interviews/${id}`, {
        method: "PATCH",
        body,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.detail(applicationId) });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}

export function useDeleteInterview(applicationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/interviews/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.detail(applicationId) });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}
