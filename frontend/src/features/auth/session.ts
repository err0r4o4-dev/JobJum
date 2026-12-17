import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api, ApiError, type Schemas } from "@/shared/api/client";
import { applyLocale } from "@/shared/i18n";

export type Me = Schemas["Me"];
export type MePatch = Schemas["MePatch"];
export type LoginRequest = Schemas["LoginRequest"];
export type RegisterRequest = Schemas["RegisterRequest"];
export type ForgotPasswordRequest = Schemas["ForgotPasswordRequest"];
export type ResetPasswordRequest = Schemas["ResetPasswordRequest"];
export const meKey = ["me"] as const;

export function useMe() {
  const query = useQuery({
    queryKey: meKey,
    queryFn: () => api<Me>("/me"),
    retry: (count, err) => !(err instanceof ApiError && err.status === 401) && count < 2,
    staleTime: 60_000,
  });
  // หลังล็อกอินใช้ภาษาจาก users.locale (DESIGN.md › A13)
  const locale = query.data?.locale;
  useEffect(() => {
    if (locale) applyLocale(locale);
  }, [locale]);
  return query;
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: MePatch) => api<Me>("/me", { method: "PATCH", body: patch }),
    onMutate: (patch) => {
      const prev = qc.getQueryData<Me>(meKey);
      if (prev) {
        qc.setQueryData<Me>(meKey, { ...prev, ...patch });
      }
      void qc.cancelQueries({ queryKey: meKey });
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(meKey, ctx.prev);
    },
    onSuccess: (me) => qc.setQueryData(meKey, me),
  });
}

export function useEmailLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: LoginRequest) => api<Me>("/auth/login", { method: "POST", body }),
    onSuccess: (me) => {
      qc.setQueryData<Me>(meKey, me);
    },
  });
}

export function useEmailRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RegisterRequest) => api<Me>("/auth/register", { method: "POST", body }),
    onSuccess: (me) => {
      qc.setQueryData<Me>(meKey, me);
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (body: ForgotPasswordRequest) =>
      api<Schemas["OkResponse"]>("/auth/forgot-password", { method: "POST", body }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: ResetPasswordRequest) =>
      api<Schemas["OkResponse"]>("/auth/reset-password", { method: "POST", body }),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>("/auth/logout", { method: "POST" }),
    onSettled: () => {
      qc.clear();
      window.location.assign("/login");
    },
  });
}
