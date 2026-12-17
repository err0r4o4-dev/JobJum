import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarCheck2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageSquareText,
  User,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { z } from "zod";
import loginHeroImg from "@/assets/login-hero.png";
import loginHeroLightImg from "@/assets/login-hero-light.png";
import { applyLocale } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { BrandMark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/button";
import { ThemePillToggle } from "@/shared/ui/ThemePillToggle";
import { GoogleMark } from "./GoogleMark";
import {
  useEmailLogin,
  useEmailRegister,
  useForgotPassword,
  useResetPassword,
} from "./session";
import {
  forgotPasswordSchema,
  loginSchema,
  mapAuthErrorKey,
  registerSchema,
  resetPasswordSchema,
} from "./validation";

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;
type ForgotValues = z.infer<typeof forgotPasswordSchema>;
type ResetValues = z.infer<typeof resetPasswordSchema>;
type AuthView = "login" | "register" | "forgot" | "reset";

const primaryGradientBtn =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1D63DC] to-[#1472C4] px-5 text-base font-semibold text-white shadow-md shadow-[#1D63DC]/25 transition-all hover:from-[#1856C4] hover:to-[#1064AE] active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60";

const inputBaseClass =
  "h-11 w-full rounded-xl border border-input-border bg-surface-raised/60 pl-10 pr-3 text-sm text-text placeholder:text-text-muted transition-colors focus-visible:border-primary dark:border-[#2A3E63] dark:bg-[#0D1A33]/90 dark:focus-visible:border-[#3B82F6] disabled:opacity-60";

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const nextLocale = i18n.language === "en" ? "th" : "en";

  const oauthError = params.get("error");
  const resetToken = params.get("token") ?? "";
  const initialMode = params.get("mode");
  const derivedInitialView: AuthView =
    initialMode === "reset" && resetToken
      ? "reset"
      : initialMode === "register"
        ? "register"
        : initialMode === "forgot"
          ? "forgot"
          : "login";

  const [view, setView] = useState<AuthView>(derivedInitialView);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loginMutation = useEmailLogin();
  const registerMutation = useEmailRegister();
  const forgotMutation = useForgotPassword();
  const resetMutation = useResetPassword();

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: true },
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const resetForm = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const switchView = (next: AuthView) => {
    setView(next);
    setServerError(null);
    setStatusMessage(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (params.has("error") || params.has("mode") || params.has("token")) {
      setParams({}, { replace: true });
    }
  };

  const onLoginSubmit = loginForm.handleSubmit(async (values) => {
    setServerError(null);
    setStatusMessage(null);
    try {
      await loginMutation.mutateAsync({
        email: values.email,
        password: values.password,
        rememberMe: values.rememberMe,
      });
      void navigate("/app", { replace: true });
    } catch (err) {
      setServerError(t(mapAuthErrorKey(err, "login")));
    }
  });

  const onRegisterSubmit = registerForm.handleSubmit(async (values) => {
    setServerError(null);
    setStatusMessage(null);
    try {
      await registerMutation.mutateAsync({
        name: values.name,
        email: values.email,
        password: values.password,
        rememberMe: true,
      });
      void navigate("/app", { replace: true });
    } catch (err) {
      setServerError(t(mapAuthErrorKey(err, "register")));
    }
  });

  const onForgotSubmit = forgotForm.handleSubmit(async (values) => {
    setServerError(null);
    setStatusMessage(null);
    try {
      await forgotMutation.mutateAsync({ email: values.email });
      setStatusMessage(t("login.forgotSent"));
    } catch (err) {
      setServerError(t(mapAuthErrorKey(err, "forgot")));
    }
  });

  const onResetSubmit = resetForm.handleSubmit(async (values) => {
    setServerError(null);
    setStatusMessage(null);
    try {
      await resetMutation.mutateAsync({
        token: resetToken,
        password: values.password,
      });
      setStatusMessage(t("login.resetSuccess"));
      resetForm.reset();
    } catch (err) {
      setServerError(t(mapAuthErrorKey(err, "reset")));
    }
  });

  const features = [
    { icon: CheckCircle2, title: t("login.feature1Title"), body: t("login.feature1Body") },
    { icon: CalendarCheck2, title: t("login.feature2Title"), body: t("login.feature2Body") },
    { icon: Bell, title: t("login.feature3Title"), body: t("login.feature3Body") },
    { icon: MessageSquareText, title: t("login.feature4Title"), body: t("login.feature4Body") },
  ];

  const oauthAlertText =
    oauthError === "email_exists"
      ? t("login.errorEmailExists")
      : oauthError
        ? t("login.failed")
        : null;

  const headingByView: Record<AuthView, { title: string; subtitle: string }> = {
    login: { title: t("login.title"), subtitle: t("login.cardSubtitle") },
    register: { title: t("login.registerTitle"), subtitle: t("login.registerSubtitle") },
    forgot: { title: t("login.forgotTitle"), subtitle: t("login.forgotSubtitle") },
    reset: { title: t("login.resetTitle"), subtitle: t("login.resetSubtitle") },
  };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-gradient-to-br from-[#EDF3FF] via-bg to-[#F8FAFF] text-text dark:from-[#030917] dark:via-[#061229] dark:to-[#0A1833]">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 -left-32 size-[34rem] rounded-full bg-[#3B82F6]/12 blur-3xl dark:bg-[#1D63DC]/20"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute right-0 bottom-0 size-[32rem] rounded-full bg-[#0EA5E9]/10 blur-3xl dark:bg-[#0D47A1]/18"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-[56%] border-r border-primary/10 bg-gradient-to-br from-primary/[0.04] via-transparent to-transparent [border-top-right-radius:100%_60%] [border-bottom-right-radius:40%_40%] dark:border-[#1E3A6E]/35 dark:from-[#0F244D]/40 lg:block"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-[1260px] items-center justify-between px-4 py-4 sm:px-8 sm:py-5">
        <Link
          to="/"
          aria-label={t("app.name")}
          className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight"
        >
          <BrandMark className="size-8" />
          <span aria-hidden className="uppercase tracking-wide">
            <span className="text-text">JOB</span>
            <span className="text-primary">JUM</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => applyLocale(nextLocale)}
            aria-label={t("header.switchLanguage")}
          >
            {t("header.languageShort")}
          </Button>
          <ThemePillToggle />
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1260px] flex-1 items-center px-4 py-4 sm:px-8 sm:py-6">
        <div className="grid w-full items-center gap-10 lg:grid-cols-[1.18fr_minmax(0,456px)] lg:gap-12">
          <section className="hidden flex-col justify-between gap-8 lg:flex" aria-label={t("app.name")}>
            <div className="space-y-3">
              <p className="text-4xl font-bold tracking-tight text-text xl:text-[2.85rem] leading-[1.15]">
                {t("login.heroPrefix")}{" "}
                <span className="text-primary dark:text-[#3B9EFF]">{t("login.heroHighlight")}</span>
              </p>
              <p className="text-xl font-medium text-text/90 xl:text-2xl">
                {t("login.heroHeadline")}
              </p>
              <p className="max-w-xl text-base text-text-muted">
                {t("login.heroSubheadline")}
              </p>
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] items-center gap-6">
              <ul className="space-y-5">
                {features.map(({ icon: Icon, title, body }) => (
                  <li key={title} className="flex items-start gap-3.5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary dark:border-[#2B4E8A] dark:bg-[#102347] dark:text-[#60A5FA]">
                      <Icon className="size-4.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-text">{title}</h2>
                      <p className="mt-0.5 text-xs leading-relaxed text-text-muted">{body}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="relative flex items-center justify-center">
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-4 rounded-full bg-[#3B82F6]/15 blur-3xl dark:bg-[#2563EB]/25"
                />
                <img
                  src={loginHeroLightImg}
                  alt={t("login.illustrationAlt")}
                  className="relative block aspect-square w-full max-w-[368px] object-cover [mask-image:radial-gradient(ellipse_80%_80%_at_50%_48%,black_60%,transparent_100%)] dark:hidden"
                />
                <img
                  src={loginHeroImg}
                  alt={t("login.illustrationAlt")}
                  className="relative hidden aspect-square w-full max-w-[368px] object-cover [mask-image:radial-gradient(ellipse_78%_78%_at_50%_50%,black_58%,transparent_100%)] dark:block"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 text-xs text-text-muted">
              <span>
                <strong className="font-semibold text-text">{t("app.name")}</strong> · {t("login.footerTagline")}
              </span>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 font-medium text-text-muted transition-colors hover:text-text"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                {t("login.backToLanding")}
              </Link>
            </div>
          </section>

          <section className="mx-auto w-full max-w-[456px] lg:mx-0 lg:ml-auto">
            <div className="rounded-2xl border border-border bg-surface/95 p-6 shadow-[0_20px_50px_rgba(15,23,42,0.08)] backdrop-blur-md dark:border-[#203357] dark:bg-[#0C172D]/90 dark:shadow-[0_24px_64px_rgba(0,0,0,0.48)] sm:p-8">
              <div className="flex flex-col items-center text-center">
                <BrandMark className="size-11" />
                <h1 className="mt-3 text-2xl font-bold tracking-tight text-text">
                  {headingByView[view].title}
                </h1>
                <p className="mt-1 text-sm text-text-muted">{headingByView[view].subtitle}</p>
              </div>

              {oauthAlertText ? (
                <p
                  role="alert"
                  className="mt-5 rounded-xl border border-danger/40 bg-status-closed-bg p-3.5 text-sm font-medium text-status-closed-fg"
                >
                  {oauthAlertText}
                </p>
              ) : null}

              {serverError ? (
                <p
                  role="alert"
                  className="mt-5 rounded-xl border border-danger/40 bg-status-closed-bg p-3.5 text-sm font-medium text-status-closed-fg"
                >
                  {serverError}
                </p>
              ) : null}

              {statusMessage ? (
                <p
                  role="status"
                  className="mt-5 rounded-xl border border-status-interview-fg/30 bg-status-interview-bg p-3.5 text-sm font-medium text-status-interview-fg"
                >
                  {statusMessage}
                </p>
              ) : null}

              {view === "login" ? (
                <form onSubmit={onLoginSubmit} noValidate className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="login-email" className="block text-sm font-medium text-text">
                      {t("login.emailLabel")}
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        placeholder={t("login.emailPlaceholder")}
                        aria-invalid={Boolean(loginForm.formState.errors.email)}
                        aria-describedby={loginForm.formState.errors.email ? "login-email-error" : undefined}
                        className={inputBaseClass}
                        {...loginForm.register("email")}
                      />
                    </div>
                    {loginForm.formState.errors.email?.message ? (
                      <p id="login-email-error" role="alert" className="text-xs text-danger">
                        {t(loginForm.formState.errors.email.message)}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="login-password" className="block text-sm font-medium text-text">
                      {t("login.passwordLabel")}
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder={t("login.passwordPlaceholder")}
                        aria-invalid={Boolean(loginForm.formState.errors.password)}
                        aria-describedby={loginForm.formState.errors.password ? "login-password-error" : undefined}
                        className={cn(inputBaseClass, "pr-11")}
                        {...loginForm.register("password")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                        className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-text-muted transition-colors hover:text-text"
                      >
                        {showPassword ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                      </button>
                    </div>
                    {loginForm.formState.errors.password?.message ? (
                      <p id="login-password-error" role="alert" className="text-xs text-danger">
                        {t(loginForm.formState.errors.password.message)}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5 text-sm">
                    <label className="inline-flex min-h-6 cursor-pointer items-center gap-2 text-text-muted select-none hover:text-text">
                      <input
                        type="checkbox"
                        className="size-4 rounded border-input-border accent-[#1D63DC]"
                        {...loginForm.register("rememberMe")}
                      />
                      <span>{t("login.rememberMe")}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => switchView("forgot")}
                      className="min-h-6 font-medium text-primary hover:underline dark:text-[#60A5FA]"
                    >
                      {t("login.forgotPassword")}
                    </button>
                  </div>

                  <button type="submit" disabled={loginMutation.isPending} className={primaryGradientBtn}>
                    <span>{loginMutation.isPending ? t("login.submitting") : t("login.submitLogin")}</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="h-px flex-1 bg-border dark:bg-[#1E3154]" />
                    <span className="px-3 text-xs text-text-muted">{t("login.dividerOr")}</span>
                    <div className="h-px flex-1 bg-border dark:bg-[#1E3154]" />
                  </div>

                  <a
                    href="/api/auth/google/start"
                    className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-surface-raised/60 px-4 text-sm font-medium text-text transition-colors hover:bg-surface-raised dark:border-[#24385D] dark:bg-[#101E38] dark:hover:bg-[#152748]"
                  >
                    <GoogleMark />
                    <span>{oauthError ? t("common.retry") : t("login.button")}</span>
                  </a>

                  <p className="pt-1 text-center text-sm text-text-muted">
                    {t("login.noAccount")}{" "}
                    <button
                      type="button"
                      onClick={() => switchView("register")}
                      className="font-semibold text-primary hover:underline dark:text-[#60A5FA]"
                    >
                      {t("login.signUpLink")}
                    </button>
                  </p>
                </form>
              ) : null}

              {view === "register" ? (
                <form onSubmit={onRegisterSubmit} noValidate className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="register-name" className="block text-sm font-medium text-text">
                      {t("login.nameLabel")}
                    </label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="register-name"
                        type="text"
                        autoComplete="name"
                        placeholder={t("login.namePlaceholder")}
                        aria-invalid={Boolean(registerForm.formState.errors.name)}
                        aria-describedby={registerForm.formState.errors.name ? "register-name-error" : undefined}
                        className={inputBaseClass}
                        {...registerForm.register("name")}
                      />
                    </div>
                    {registerForm.formState.errors.name?.message ? (
                      <p id="register-name-error" role="alert" className="text-xs text-danger">
                        {t(registerForm.formState.errors.name.message)}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="register-email" className="block text-sm font-medium text-text">
                      {t("login.emailLabel")}
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="register-email"
                        type="email"
                        autoComplete="email"
                        placeholder={t("login.emailPlaceholder")}
                        aria-invalid={Boolean(registerForm.formState.errors.email)}
                        aria-describedby={registerForm.formState.errors.email ? "register-email-error" : undefined}
                        className={inputBaseClass}
                        {...registerForm.register("email")}
                      />
                    </div>
                    {registerForm.formState.errors.email?.message ? (
                      <p id="register-email-error" role="alert" className="text-xs text-danger">
                        {t(registerForm.formState.errors.email.message)}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="register-password" className="block text-sm font-medium text-text">
                      {t("login.passwordLabel")}
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="register-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder={t("login.passwordPlaceholder")}
                        aria-invalid={Boolean(registerForm.formState.errors.password)}
                        aria-describedby={registerForm.formState.errors.password ? "register-password-error" : undefined}
                        className={cn(inputBaseClass, "pr-11")}
                        {...registerForm.register("password")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                        className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-text-muted transition-colors hover:text-text"
                      >
                        {showPassword ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                      </button>
                    </div>
                    {registerForm.formState.errors.password?.message ? (
                      <p id="register-password-error" role="alert" className="text-xs text-danger">
                        {t(registerForm.formState.errors.password.message)}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="register-confirm-password" className="block text-sm font-medium text-text">
                      {t("login.confirmPasswordLabel")}
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="register-confirm-password"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder={t("login.passwordPlaceholder")}
                        aria-invalid={Boolean(registerForm.formState.errors.confirmPassword)}
                        aria-describedby={
                          registerForm.formState.errors.confirmPassword ? "register-confirm-error" : undefined
                        }
                        className={cn(inputBaseClass, "pr-11")}
                        {...registerForm.register("confirmPassword")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? t("login.hidePassword") : t("login.showPassword")}
                        className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-text-muted transition-colors hover:text-text"
                      >
                        {showConfirmPassword ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                      </button>
                    </div>
                    {registerForm.formState.errors.confirmPassword?.message ? (
                      <p id="register-confirm-error" role="alert" className="text-xs text-danger">
                        {t(registerForm.formState.errors.confirmPassword.message)}
                      </p>
                    ) : null}
                  </div>

                  <button type="submit" disabled={registerMutation.isPending} className={primaryGradientBtn}>
                    <span>{registerMutation.isPending ? t("login.submitting") : t("login.submitRegister")}</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="h-px flex-1 bg-border dark:bg-[#1E3154]" />
                    <span className="px-3 text-xs text-text-muted">{t("login.dividerOr")}</span>
                    <div className="h-px flex-1 bg-border dark:bg-[#1E3154]" />
                  </div>

                  <a
                    href="/api/auth/google/start"
                    className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-surface-raised/60 px-4 text-sm font-medium text-text transition-colors hover:bg-surface-raised dark:border-[#24385D] dark:bg-[#101E38] dark:hover:bg-[#152748]"
                  >
                    <GoogleMark />
                    <span>{t("login.button")}</span>
                  </a>

                  <p className="pt-1 text-center text-sm text-text-muted">
                    {t("login.haveAccount")}{" "}
                    <button
                      type="button"
                      onClick={() => switchView("login")}
                      className="font-semibold text-primary hover:underline dark:text-[#60A5FA]"
                    >
                      {t("login.signInLink")}
                    </button>
                  </p>
                </form>
              ) : null}

              {view === "forgot" ? (
                <form onSubmit={onForgotSubmit} noValidate className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="forgot-email" className="block text-sm font-medium text-text">
                      {t("login.emailLabel")}
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="forgot-email"
                        type="email"
                        autoComplete="email"
                        placeholder={t("login.emailPlaceholder")}
                        aria-invalid={Boolean(forgotForm.formState.errors.email)}
                        aria-describedby={forgotForm.formState.errors.email ? "forgot-email-error" : undefined}
                        className={inputBaseClass}
                        {...forgotForm.register("email")}
                      />
                    </div>
                    {forgotForm.formState.errors.email?.message ? (
                      <p id="forgot-email-error" role="alert" className="text-xs text-danger">
                        {t(forgotForm.formState.errors.email.message)}
                      </p>
                    ) : null}
                  </div>

                  <button type="submit" disabled={forgotMutation.isPending} className={primaryGradientBtn}>
                    <span>{forgotMutation.isPending ? t("login.submitting") : t("login.submitForgot")}</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </button>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => switchView("login")}
                      className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-text-muted hover:text-text"
                    >
                      <ArrowLeft className="size-4" aria-hidden />
                      {t("login.backToLogin")}
                    </button>
                  </div>
                </form>
              ) : null}

              {view === "reset" ? (
                <form onSubmit={onResetSubmit} noValidate className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="reset-password" className="block text-sm font-medium text-text">
                      {t("login.newPasswordLabel")}
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="reset-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder={t("login.passwordPlaceholder")}
                        aria-invalid={Boolean(resetForm.formState.errors.password)}
                        aria-describedby={resetForm.formState.errors.password ? "reset-password-error" : undefined}
                        className={cn(inputBaseClass, "pr-11")}
                        {...resetForm.register("password")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                        className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-text-muted transition-colors hover:text-text"
                      >
                        {showPassword ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                      </button>
                    </div>
                    {resetForm.formState.errors.password?.message ? (
                      <p id="reset-password-error" role="alert" className="text-xs text-danger">
                        {t(resetForm.formState.errors.password.message)}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="reset-confirm-password" className="block text-sm font-medium text-text">
                      {t("login.confirmPasswordLabel")}
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden
                      />
                      <input
                        id="reset-confirm-password"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder={t("login.passwordPlaceholder")}
                        aria-invalid={Boolean(resetForm.formState.errors.confirmPassword)}
                        aria-describedby={
                          resetForm.formState.errors.confirmPassword ? "reset-confirm-error" : undefined
                        }
                        className={cn(inputBaseClass, "pr-11")}
                        {...resetForm.register("confirmPassword")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? t("login.hidePassword") : t("login.showPassword")}
                        className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-text-muted transition-colors hover:text-text"
                      >
                        {showConfirmPassword ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                      </button>
                    </div>
                    {resetForm.formState.errors.confirmPassword?.message ? (
                      <p id="reset-confirm-error" role="alert" className="text-xs text-danger">
                        {t(resetForm.formState.errors.confirmPassword.message)}
                      </p>
                    ) : null}
                  </div>

                  <button type="submit" disabled={resetMutation.isPending} className={primaryGradientBtn}>
                    <span>{resetMutation.isPending ? t("login.submitting") : t("login.submitReset")}</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </button>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => switchView("login")}
                      className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-text-muted hover:text-text"
                    >
                      <ArrowLeft className="size-4" aria-hidden />
                      {t("login.backToLogin")}
                    </button>
                  </div>
                </form>
              ) : null}

              <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-xs text-text-muted dark:border-[#1E3154] lg:hidden">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 font-medium text-text-muted hover:text-text"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  {t("login.backToLanding")}
                </Link>
                <span>{t("login.footerTagline")}</span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
