import { CalendarDays, FileText, Home, ListChecks, LogOut, Moon, Plus, Search, Settings, Sun, X } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { AddApplicationDialog } from "@/features/applications/AddApplicationDialog";
import type { Application } from "@/features/applications/api";
import { useLogout, useMe, useUpdateMe } from "@/features/auth/session";
import type { CheckContinuePayload } from "@/features/duplicate-check/DuplicateCheckPanel";
import { OnboardingDialog } from "@/features/onboarding/OnboardingDialog";
import { applyLocale } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { useTheme } from "@/shared/theme/theme";
import { Button } from "@/shared/ui/button";
import { AddJobContext } from "./AddJobContext";

const navItems = [
  { to: "/app", end: true, icon: Home, key: "nav.today" },
  { to: "/app/applications", end: false, icon: FileText, key: "nav.applications" },
  { to: "/app/calendar", end: false, icon: CalendarDays, key: "nav.calendar" },
  { to: "/app/settings", end: false, icon: Settings, key: "nav.settings" },
] as const;

export function AppLayout({ headerExtra, floating }: { headerExtra?: ReactNode; floating?: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useMe().data;
  const { theme, toggle } = useTheme();
  const logout = useLogout();
  const updateMe = useUpdateMe();
  const nextLocale = me?.locale === "en" ? "th" : "en";

  const [headerQuery, setHeaderQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addPrefill, setAddPrefill] = useState<CheckContinuePayload | null>(null);
  const [savedToast, setSavedToast] = useState<Application | null>(null);

  const openAddJob = (prefill?: CheckContinuePayload) => {
    setAddPrefill(prefill ?? null);
    setAddOpen(true);
  };

  const switchLanguage = () => {
    applyLocale(nextLocale);
    updateMe.mutate({ locale: nextLocale });
  };

  const submitHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = headerQuery.trim();
    void navigate(q ? `/app/applications?q=${encodeURIComponent(q)}` : "/app/applications");
  };

  return (
    <AddJobContext.Provider value={{ openAddJob }}>
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:p-2">
        {t("common.skipToContent")}
      </a>
      {/* แถบนำทางด้านซ้ายบน desktop */}
      <aside className="hidden border-r border-border bg-surface lg:flex lg:flex-col">
        <Link to="/app" className="px-6 py-5 text-xl font-semibold tracking-tight">
          {t("app.name")}
        </Link>
        <nav aria-label={t("nav.main")} className="flex-1 px-3">
          <ul className="space-y-1">
            {navItems.map(({ to, end, icon: Icon, key }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-control px-3 py-2.5 text-sm",
                      isActive ? "bg-primary-soft font-medium text-text" : "text-text-muted hover:bg-surface-raised hover:text-text",
                    )
                  }
                >
                  <Icon className="size-5" aria-hidden />
                  {t(key)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {me ? (
          <div className="border-t border-border px-6 py-4 text-sm">
            <p className="truncate font-medium">{me.name || me.email}</p>
            <p className="truncate text-text-muted">{me.email}</p>
          </div>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-col pb-20 lg:pb-0">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur sm:px-6">
          <Link to="/app" className="text-lg font-semibold lg:hidden">
            {t("app.name")}
          </Link>
          <div className="min-w-0 flex-1">
            {headerExtra ?? (
              <form onSubmit={submitHeaderSearch} className="hidden max-w-xs sm:block">
                <label htmlFor="header-app-search" className="sr-only">
                  {t("applications.searchPlaceholder")}
                </label>
                <div className="relative">
                  <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" />
                  <input
                    id="header-app-search"
                    value={headerQuery}
                    onChange={(e) => setHeaderQuery(e.target.value)}
                    placeholder={t("applications.searchPlaceholder")}
                    className="h-9 w-full rounded-control border border-border bg-surface-raised pr-3 pl-9 text-sm text-text placeholder:text-text-muted focus-visible:border-primary"
                  />
                </div>
              </form>
            )}
          </div>
          <Button asChild variant="secondary" size="sm" className="hidden sm:inline-flex">
            <Link to="/app#todo">
              <ListChecks aria-hidden />
              {t("header.todoShortcut")}
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" className="sm:hidden" aria-label={t("header.todoShortcut")}>
            <Link to="/app#todo">
              <ListChecks aria-hidden />
            </Link>
          </Button>
          <Button variant="ghost" size="sm" onClick={switchLanguage} aria-label={t("header.switchLanguage")}>
            {t("header.languageShort")}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label={theme === "dark" ? t("header.switchToLight") : t("header.switchToDark")}
          >
            {theme === "dark" ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </Button>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button variant="ghost" size="icon" aria-label={t("header.profileMenu")}>
                <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-text">
                  {(me?.name || me?.email || "?").slice(0, 1).toUpperCase()}
                </span>
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-52 rounded-card border border-border bg-surface p-1 text-sm text-text shadow-lg"
              >
                {me ? (
                  <div className="px-3 py-2">
                    <p className="truncate font-medium">{me.name || me.email}</p>
                    <p className="truncate text-text-muted">{me.email}</p>
                  </div>
                ) : null}
                <DropdownMenu.Item asChild>
                  <Link to="/app/settings" className="flex items-center gap-2 rounded-control px-3 py-2 outline-none data-[highlighted]:bg-surface-raised">
                    <Settings className="size-4" aria-hidden />
                    {t("nav.settings")}
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  onSelect={() => logout.mutate()}
                  className="flex cursor-pointer items-center gap-2 rounded-control px-3 py-2 outline-none data-[highlighted]:bg-surface-raised"
                >
                  <LogOut className="size-4" aria-hidden />
                  {t("header.logout")}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6">
          <Outlet />
        </main>

        {/* แจ้งว่าบันทึกแล้ว พร้อมลิงก์ไปหน้ารายละเอียด (DESIGN.md › A3, A5) */}
        <div aria-live="polite" className="fixed right-4 bottom-20 z-40 lg:bottom-20">
          {savedToast ? (
            <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 text-sm shadow-lg">
              <span>
                {t("applications.savedToast")}: <strong>{savedToast.companyName}</strong>
              </span>
              <Link
                to={`/app/applications/${savedToast.id}`}
                onClick={() => setSavedToast(null)}
                className="font-medium text-primary hover:underline"
              >
                {t("duplicateCheck.viewDetail")}
              </Link>
              <button
                type="button"
                aria-label={t("common.close")}
                onClick={() => setSavedToast(null)}
                className="inline-flex size-6 items-center justify-center rounded-control text-text-muted hover:bg-surface-raised"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>

        {/* ปุ่มลอย "+ เพิ่มงาน" เปิดได้จากทุกหน้าใน /app */}
        <div className="fixed right-4 bottom-20 z-30 lg:right-6 lg:bottom-6">
          {floating}
          <Button size="lg" className="shadow-lg" onClick={() => openAddJob()}>
            <Plus aria-hidden />
            {t("common.addJob")}
          </Button>
        </div>
      </div>

      {/* แถบนำทางด้านล่างบนมือถือ */}
      <nav aria-label={t("nav.main")} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface lg:hidden">
        <ul className="grid grid-cols-4">
          {navItems.map(({ to, end, icon: Icon, key }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn("flex flex-col items-center gap-1 py-2 text-xs", isActive ? "font-medium text-primary" : "text-text-muted")
                }
              >
                <Icon className="size-5" aria-hidden />
                {t(key)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {me ? <OnboardingDialog me={me} /> : null}
      <AddApplicationDialog
        open={addOpen}
        initialPayload={addPrefill}
        onOpenChange={(o) => {
          setAddOpen(o);
          if (!o) setAddPrefill(null);
        }}
        onSaved={(created) => setSavedToast(created)}
      />
    </div>
    </AddJobContext.Provider>
  );
}
