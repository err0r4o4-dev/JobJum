import { useTranslation } from "react-i18next";
import { useLogout, useMe, useUpdateMe } from "@/features/auth/session";
import { applyLocale } from "@/shared/i18n";
import { Button } from "@/shared/ui/button";
import { JobTypeChoices } from "@/shared/ui/JobTypeChoices";

// หน้าตั้งค่า: สวิตช์และตัวเลือกบันทึกทันที ไม่ใช้ popup (DESIGN.md › A5)
export function SettingsPage() {
  const { t } = useTranslation();
  const me = useMe().data;
  const update = useUpdateMe();
  const logout = useLogout();
  if (!me) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>

      <section className="rounded-card border border-border bg-surface p-5" aria-labelledby="profile-h">
        <h2 id="profile-h" className="font-semibold">
          {t("settings.profile")}
        </h2>
        <p className="mt-1 text-sm text-text-muted">{t("settings.profileHint")}</p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-text-muted">{t("settings.name")}</dt>
          <dd>{me.name}</dd>
          <dt className="text-text-muted">{t("settings.email")}</dt>
          <dd className="break-all">{me.email}</dd>
        </dl>
      </section>

      <section className="rounded-card border border-border bg-surface p-5">
        <JobTypeChoices
          legend={t("settings.jobTypes")}
          value={me.defaultJobTypes}
          onChange={(next) => update.mutate({ defaultJobTypes: next })}
        />
      </section>

      <section className="rounded-card border border-border bg-surface p-5">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t("settings.language")}</legend>
          <div className="flex gap-2">
            {(["th", "en"] as const).map((loc) => (
              <label
                key={loc}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-input-border px-4 has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
              >
                <input
                  type="radio"
                  name="locale"
                  className="accent-[var(--jj-primary)]"
                  checked={me.locale === loc}
                  onChange={() => {
                    applyLocale(loc);
                    update.mutate({ locale: loc });
                  }}
                />
                {loc === "th" ? t("settings.languageTh") : t("settings.languageEn")}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="rounded-card border border-border bg-surface p-5" aria-labelledby="notifications-h">
        <h2 id="notifications-h" className="font-semibold">
          {t("settings.notifications")}
        </h2>
        <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            role="switch"
            aria-checked={me.emailNotificationsEnabled}
            checked={me.emailNotificationsEnabled}
            onChange={(e) => update.mutate({ emailNotificationsEnabled: e.target.checked })}
            className="mt-1 size-4 accent-[var(--jj-primary)]"
          />
          <span className="space-y-1">
            <span className="block font-medium text-text">{t("settings.notificationsToggle")}</span>
            <span className="block text-xs text-text-muted">{t("settings.notificationsHint")}</span>
          </span>
        </label>
      </section>

      <div aria-live="polite" className="min-h-5 text-sm">
        {update.isError ? <span className="text-danger">{t("common.saveFailed")}</span> : null}
        {update.isSuccess ? <span className="text-text-muted">{t("settings.saved")}</span> : null}
      </div>

      <section className="rounded-card border border-border bg-surface p-5">
        <h2 className="font-semibold">{t("settings.account")}</h2>
        <Button variant="secondary" className="mt-3" onClick={() => logout.mutate()} disabled={logout.isPending}>
          {t("header.logout")}
        </Button>
      </section>
    </div>
  );
}
