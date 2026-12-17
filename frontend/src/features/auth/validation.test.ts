import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api/client";
import {
  forgotPasswordSchema,
  loginSchema,
  mapAuthErrorKey,
  registerSchema,
  resetPasswordSchema,
} from "./validation";

describe("auth validation schemas", () => {
  it("validates login credentials and rememberMe", () => {
    expect(loginSchema.safeParse({ email: "user@example.com", password: "secret", rememberMe: true }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "invalid", password: "secret", rememberMe: false }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "user@example.com", password: "", rememberMe: true }).success).toBe(false);
  });

  it("validates registration fields including password match and min length", () => {
    expect(
      registerSchema.safeParse({
        name: "Somchai",
        email: "somchai@example.com",
        password: "Password123",
        confirmPassword: "Password123",
      }).success,
    ).toBe(true);

    const shortPw = registerSchema.safeParse({
      name: "Somchai",
      email: "somchai@example.com",
      password: "short",
      confirmPassword: "short",
    });
    expect(shortPw.success).toBe(false);

    const mismatch = registerSchema.safeParse({
      name: "Somchai",
      email: "somchai@example.com",
      password: "Password123",
      confirmPassword: "Password456",
    });
    expect(mismatch.success).toBe(false);
  });

  it("validates forgot and reset password schemas", () => {
    expect(forgotPasswordSchema.safeParse({ email: "a@b.com" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "bad" }).success).toBe(false);

    expect(resetPasswordSchema.safeParse({ password: "Password123", confirmPassword: "Password123" }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ password: "Password123", confirmPassword: "diff" }).success).toBe(false);
  });
});

describe("mapAuthErrorKey", () => {
  it("maps API errors by status and flow", () => {
    expect(mapAuthErrorKey(new ApiError(401, "unauthorized"), "login")).toBe("login.errorInvalidCredentials");
    expect(mapAuthErrorKey(new ApiError(409, "conflict"), "register")).toBe("login.errorEmailTaken");
    expect(mapAuthErrorKey(new ApiError(429, "too_many_requests"), "login")).toBe("login.errorTooManyRequests");
    expect(mapAuthErrorKey(new ApiError(400, "invalid_request"), "reset")).toBe("login.errorInvalidResetToken");
    expect(mapAuthErrorKey(new Error("network"), "login")).toBe("login.errorGeneric");
  });
});
