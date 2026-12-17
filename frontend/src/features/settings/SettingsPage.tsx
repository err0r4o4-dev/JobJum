import { LogOut, Mail, ShieldCheck, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLogout, useMe, useUpdateMe } from "@/features/auth/session";
import { Button } from "@/shared/ui/button";
import { JobTypeChoices } from "@/shared/ui/JobTypeChoices";

export function SettingsPage() {
  const { t } = useTranslation();
  const me = useMe().data;
  const update = useUpdateMe();
  const logout = useLogout();
  if (!me) return null;

  const initial = (me.name || me.email || "J").trim().charAt(0).toUpperCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">{t("settings.title")}</h1>
        <div aria-live="polite" className="min-h-5 text-sm">
          {update.isError ? <span className="font-medium text-danger">{t("common.saveFailed")}</span> : null}
          {update.isSuccess ? (
            <span className="inline-flex items-center rounded-full border border-border bg-surface/85 px-3 py-1 text-xs font-medium text-text-muted">
              {t("settings.saved")}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[20rem_1fr] lg:items-start">
        <div className="space-y-5">
          <section className="jj-glass-card rounded-card border border-border p-5 sm:p-6" aria-labelledby="profile-h">
            <div className="flex items-center gap-3.5">
              <div
                aria-hidden
                className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cta-from to-cta-to text-base font-bold text-cta-foreground shadow-sm"
              >
                {initial}
              </div>
              <div className="min-w-0">
                <h2 id="profile-h" className="font-bold tracking-tight text-text">
                  {t("settings.profile")}
                </h2>
                <p className="text-xs text-text-muted">{t("settings.profileHint")}</p>
              </div>
            </div>

            <dl className="mt-5 space-y-3 border-t border-border/70 pt-4 text-sm">
              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden />
                <div className="min-w-0">
                  <dt className="text-xs text-text-muted">{t("settings.name")}</dt>
                  <dd className="font-medium text-text">{me.name}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden />
                <div className="min-w-0">
                  <dt className="text-xs text-text-muted">{t("settings.email")}</dt>
                  <dd className="break-all font-medium text-text">{me.email}</dd>
                </div>
              </div>
            </dl>
          </section>

          <section className="jj-glass-card rounded-card border border-border p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              <h2 className="font-bold tracking-tight text-text">{t("settings.account")}</h2>
            </div>
            <Button
              variant="secondary"
              className="mt-4 w-full"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
            >
              <LogOut aria-hidden />
              {t("header.logout")}
            </Button>
          </section>
        </div>

        <div className="space-y-5">
          <section className="jj-glass-card rounded-card border border-border p-5 sm:p-6">
            <JobTypeChoices
              legend={t("settings.jobTypes")}
              value={me.defaultJobTypes}
              onChange={(next) => update.mutate({ defaultJobTypes: next })}
            />
          </section>

          <section
            className="jj-glass-card rounded-card border border-border p-5 sm:p-6"
            aria-labelledby="notifications-h"
          >
            <h2 id="notifications-h" className="text-base font-bold tracking-tight text-text">
              {t("settings.notifications")}
            </h2>
            <label className="mt-4 flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-control border border-border bg-input-bg px-4 py-3 text-sm transition-colors hover:border-primary/40">
              <span className="space-y-1">
                <span className="block font-semibold text-text">{t("settings.notificationsToggle")}</span>
                <span className="block text-xs leading-relaxed text-text-muted">
                  {t("settings.notificationsHint")}
                </span>
              </span>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={me.emailNotificationsEnabled}
                  checked={me.emailNotificationsEnabled}
                  onChange={(e) => update.mutate({ emailNotificationsEnabled: e.target.checked })}
                  className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                />
                <span
                  aria-hidden
                  className="h-6 w-11 rounded-full border border-border bg-surface-raised transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus peer-checked:border-transparent peer-checked:bg-gradient-to-r peer-checked:from-cta-from peer-checked:to-cta-to"
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5"
                />
              </span>
            </label>
          </section>
        </div>
      </div>
    </div>
  );
}
