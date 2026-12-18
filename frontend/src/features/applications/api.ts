import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Schemas } from "@/shared/api/client";
import { saveLastJobType } from "@/shared/lib/jobTypes";

export type Application = Schemas["Application"];
export type ApplicationDetail = Schemas["ApplicationDetail"];
export type ApplicationList = Schemas["ApplicationList"];
export type CreateApplication = Schemas["CreateApplication"];
export type PatchApplication = Schemas["PatchApplication"];

export const applicationsKeys = {
  all: ["applications"] as const,
  list: (params: ListParams) => ["applications", "list", params] as const,
  detail: (id: string) => ["applications", "detail", id] as const,
};

export interface ListParams {
  status?: string;
  jobType?: string;
  silent?: boolean;
  q?: string;
  sort?: "updated" | "deadline";
}

function toQueryString(params: ListParams): string {
  const sp = new URLSearchParams();
  if (params.status) sp.set("status", params.status);
  if (params.jobType) sp.set("jobType", params.jobType);
  if (params.silent) sp.set("silent", "true");
  if (params.q) sp.set("q", params.q);
  if (params.sort && params.sort !== "updated") sp.set("sort", params.sort);
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function useApplications(params: ListParams) {
  return useQuery({
    queryKey: applicationsKeys.list(params),
    queryFn: () => api<ApplicationList>(`/applications${toQueryString(params)}`),
  });
}

export function useApplication(id: string | undefined) {
  return useQuery({
    queryKey: applicationsKeys.detail(id ?? ""),
    queryFn: () => api<ApplicationDetail>(`/applications/${id}`),
    enabled: Boolean(id),
  });
}

export function useCreateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateApplication) => api<Application>("/applications", { method: "POST", body }),
    onSuccess: (created) => {
      saveLastJobType(created.jobType, qc.getQueryData<Schemas["Me"]>(["me"])?.id);
      void qc.invalidateQueries({ queryKey: applicationsKeys.all });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}

export function usePatchApplication(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: PatchApplication) => api<Application>(`/applications/${id}`, { method: "PATCH", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.all });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}

export function useChangeStatus(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { status: Schemas["ApplicationStatus"]; appliedDate?: string | null }) =>
      api<Application>(`/applications/${id}/status`, { method: "POST", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.all });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}

export function useDeleteApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/applications/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.all });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}
