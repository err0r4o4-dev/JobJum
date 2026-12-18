import { useMutation, useQueryClient } from "@tanstack/react-query";
import { applicationsKeys } from "@/features/applications/api";
import { api, type Schemas } from "@/shared/api/client";

export type Company = Schemas["Company"];
export type PatchCompany = Schemas["PatchCompany"];
export type UploadCompanyLogo = Schemas["UploadCompanyLogo"];

function invalidateCompanyViews(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: applicationsKeys.all });
  void qc.invalidateQueries({ queryKey: ["today"] });
  void qc.invalidateQueries({ queryKey: ["calendar"] });
}

export function useUpdateCompanyDomain(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: PatchCompany) =>
      api<Company>(`/companies/${companyId}`, { method: "PATCH", body }),
    onSuccess: () => invalidateCompanyViews(qc),
  });
}

export function useUploadCompanyLogo(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UploadCompanyLogo) =>
      api<Company>(`/companies/${companyId}/logo`, { method: "PUT", body }),
    onSuccess: () => invalidateCompanyViews(qc),
  });
}

export function useDeleteCompanyLogo(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<Company>(`/companies/${companyId}/logo`, { method: "DELETE" }),
    onSuccess: () => invalidateCompanyViews(qc),
  });
}
