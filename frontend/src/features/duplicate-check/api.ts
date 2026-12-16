import { useMutation } from "@tanstack/react-query";
import { api, type Schemas } from "@/shared/api/client";

export type DuplicateCheckRequest = Schemas["DuplicateCheckRequest"];
export type DuplicateCheckResult = Schemas["DuplicateCheckResult"];
export type MatchedApplication = Schemas["MatchedApplication"];
export type CompanyAlias = Schemas["CompanyAlias"];

export function useDuplicateCheck() {
  return useMutation({
    mutationFn: (body: DuplicateCheckRequest) =>
      api<DuplicateCheckResult>("/duplicate-check", { method: "POST", body }),
  });
}

export function useCreateAlias() {
  return useMutation({
    mutationFn: ({ companyId, alias }: { companyId: string; alias: string }) =>
      api<CompanyAlias>(`/companies/${companyId}/aliases`, { method: "POST", body: { alias } }),
  });
}
