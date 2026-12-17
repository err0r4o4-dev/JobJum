import { z } from "zod";
import { ApiError } from "@/shared/api/client";

export const loginSchema = z.object({
  email: z.string().trim().email("login.validationEmail"),
  password: z.string().min(1, "login.validationPasswordRequired").max(128),
  rememberMe: z.boolean(),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, "login.validationNameRequired").max(100),
    email: z.string().trim().email("login.validationEmail"),
    password: z
      .string()
      .min(8, "login.validationPasswordMin")
      .max(128)
      .refine((v) => v.trim().length > 0, "login.validationPasswordMin"),
    confirmPassword: z.string().min(1, "login.validationPasswordRequired"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "login.validationPasswordMatch",
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("login.validationEmail"),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "login.validationPasswordMin")
      .max(128)
      .refine((v) => v.trim().length > 0, "login.validationPasswordMin"),
    confirmPassword: z.string().min(1, "login.validationPasswordRequired"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "login.validationPasswordMatch",
  });

export type AuthFlow = "login" | "register" | "forgot" | "reset";

export function mapAuthErrorKey(err: unknown, flow: AuthFlow): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return "login.errorTooManyRequests";
    if (flow === "login" && err.status === 401) return "login.errorInvalidCredentials";
    if (flow === "register" && err.status === 409) return "login.errorEmailTaken";
    if (flow === "reset" && err.status === 400) return "login.errorInvalidResetToken";
  }
  return "login.errorGeneric";
}
