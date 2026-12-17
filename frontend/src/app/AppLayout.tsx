import { CalendarDays, CheckCircle2, FileText, Home, ListChecks, LogOut, Search, Settings, Sparkles, X } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { AddApplicationDialog } from "@/features/applications/AddApplicationDialog";
import type { Application } from "@/features/applications/api";
import { useLogout, useMe, useUpdateMe } from "@/features/auth/session";
import { ChatWidget } from "@/features/chat/ChatWidget";
import type { CheckContinuePayload } from "@/features/duplicate-check/DuplicateCheckPanel";
import { OnboardingDialog } from "@/features/onboarding/OnboardingDialog";
import { applyLocale } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { BrandWordmark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/button";
import { ThemePillToggle } from "@/shared/ui/ThemePillToggle";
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
  const { pathname } = useLocation();
  const isApplicationsList = pathname === "/app/applications";
  const me = useMe().data;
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

  const userInitial = (me?.name || me?.email || "?").slice(0, 1).toUpperCase();

  return (
    <AddJobContext.Provider value={{ openAddJob }}>
      <div className="jj-app-canvas relative min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
        <div
          aria-hidden
          className="pointer-events-none fixed -top-48 left-24 z-0 size-[30rem] rounded-full bg-[#3B82F6]/8 blur-3xl dark:bg-[#1D63DC]/14"
        />
        <div
          aria-hidden
          className="pointer-events-none fixed right-0 bottom-0 z-0 size-[26rem] rounded-full bg-[#0EA5E9]/6 blur-3xl dark:bg-[#0D47A1]/12"
        />

        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
        >
          {t("common.skipToContent")}
        </a>

        <aside className="relative z-20 hidden border-r border-border/80 bg-surface/85 backdrop-blur-md dark:border-[#1B2E52] dark:bg-[#081226]/90 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
          <div className="flex h-16 shrink-0 items-center justify-center border-b border-border/80 px-5 dark:border-[#1B2E52]">
            <Link
              to="/app"
              aria-label={t("app.name")}
              className="inline-flex items-center justify-center leading-none"
            >
              <BrandWordmark markClassName="size-7" className="text-lg leading-none" />
            </Link>
          </div>

          <nav aria-label={t("nav.main")} className="flex-1 px-3 py-4">
            <ul className="space-y-1.5">
              {navItems.map(({ to, end, icon: Icon, key }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-control border px-3.5 py-2.5 text-sm transition-all",
                        isActive
                          ? "border-primary/30 bg-primary-soft/90 font-semibold text-text shadow-xs dark:border-[#2B4E8A] dark:bg-[#102347]"
                          : "border-transparent font-medium text-text-muted hover:bg-surface-raised/80 hover:text-text",
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={cn("size-4.5 shrink-0", isActive ? "text-primary" : "text-text-muted")}
                          aria-hidden
                        />
                        <span>{t(key)}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="p-3">
            <section
              aria-label={t("plan.sectionLabel")}
              className="jj-glass-elevated rounded-card border border-border/90 p-3.5 dark:border-[#24385D]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text">
                  <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden />
                  {t("plan.freeName")}
                </span>
                <span className="rounded-full bg-status-waiting-bg px-2 py-0.5 text-[11px] font-semibold text-status-waiting-fg">
                  {t("plan.activeBadge")}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-text-muted">{t("plan.freeDescription")}</p>
              <div className="mt-3 flex items-center justify-between gap-2 rounded-control border border-border/80 bg-surface-raised/75 px-2.5 py-2 dark:border-[#203357] dark:bg-[#11203E]/85">
                <span className="text-xs font-semibold text-text">{t("plan.proName")}</span>
                <span className="rounded-full bg-status-offer-bg px-2 py-0.5 text-[11px] font-semibold text-status-offer-fg">
                  {t("plan.comingSoon")}
                </span>
              </div>
            </section>
          </div>
        </aside>

        <div className="relative z-10 flex min-w-0 flex-col pb-20 lg:pb-0">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-2.5 border-b border-border/80 bg-surface/82 px-4 backdrop-blur-md dark:border-[#1B2E52] dark:bg-[#081226]/82 sm:px-6 lg:px-8">
            <Link to="/app" aria-label={t("app.name")} className="lg:hidden">
              <BrandWordmark markClassName="size-6" className="text-base" />
            </Link>

            <div className="min-w-0 flex-1">
              {headerExtra ??
                (!isApplicationsList ? (
                  <form onSubmit={submitHeaderSearch} className="hidden max-w-md sm:block">
                    <label htmlFor="header-app-search" className="sr-only">
                      {t("applications.searchPlaceholder")}
                    </label>
                    <div className="relative">
                      <Search
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
                      />
                      <input
                        id="header-app-search"
                        value={headerQuery}
                        onChange={(e) => setHeaderQuery(e.target.value)}
                        placeholder={t("applications.searchPlaceholder")}
                        className="h-10 w-full rounded-full border border-border bg-input-bg pr-4 pl-10 text-sm text-text placeholder:text-text-muted transition-colors focus-visible:border-primary"
                      />
                    </div>
                  </form>
                ) : null)}
            </div>

            <Button asChild variant="secondary" size="sm" className="hidden sm:inline-flex">
            </Button>
            <Button asChild variant="ghost" size="icon" className="sm:hidden" aria-label={t("header.todoShortcut")}>
              <Link to="/app#todo">
                <ListChecks aria-hidden />
              </Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={switchLanguage} aria-label={t("header.switchLanguage")}>
              {t("header.languageShort")}
            </Button>
            <ThemePillToggle />
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button variant="ghost" size="icon" aria-label={t("header.profileMenu")} className="rounded-full">
                  <span className="flex size-8 items-center justify-center rounded-full bg-gradient-to-r from-cta-from to-cta-to text-xs font-bold text-cta-foreground shadow-xs">
                    {userInitial}
                  </span>
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={8}
                  className="jj-glass-elevated z-50 min-w-56 rounded-card border border-border p-1.5 text-sm text-text"
                >
                  {me ? (
                    <div className="border-b border-border/70 px-3 py-2.5">
                      <p className="truncate font-semibold text-text">{me.name || me.email}</p>
                      <p className="truncate text-xs text-text-muted">{me.email}</p>
                    </div>
                  ) : null}
                  <div className="pt-1">
                    <DropdownMenu.Item asChild>
                      <Link
                        to="/app/settings"
                        className="flex items-center gap-2.5 rounded-control px-3 py-2 font-medium outline-none data-[highlighted]:bg-surface-raised"
                      >
                        <Settings className="size-4 text-text-muted" aria-hidden />
                        {t("nav.settings")}
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      onSelect={() => logout.mutate()}
                      className="flex cursor-pointer items-center gap-2.5 rounded-control px-3 py-2 font-medium text-danger outline-none data-[highlighted]:bg-surface-raised"
                    >
                      <LogOut className="size-4" aria-hidden />
                      {t("header.logout")}
                    </DropdownMenu.Item>
                  </div>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </header>

          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-24">
            <Outlet />
          </main>

          <div aria-live="polite" className="fixed right-4 bottom-24 z-40 lg:right-6 lg:bottom-22">
            {savedToast ? (
              <div className="jj-glass-elevated flex items-center gap-3 rounded-card border border-border px-4 py-3 text-sm">
                <CheckCircle2 className="size-4 shrink-0 text-status-interview-fg" aria-hidden />
                <span>
                  {t("applications.savedToast")}: <strong>{savedToast.companyName}</strong>
                </span>
                <Link
                  to={`/app/applications/${savedToast.id}`}
                  onClick={() => setSavedToast(null)}
                  className="font-semibold text-primary hover:underline"
                >
                  {t("duplicateCheck.viewDetail")}
                </Link>
                <button
                  type="button"
                  aria-label={t("common.close")}
                  onClick={() => setSavedToast(null)}
                  className="inline-flex size-6 items-center justify-center rounded-lg text-text-muted hover:bg-surface-raised hover:text-text"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ) : null}
          </div>

          <div className="fixed right-4 bottom-20 z-30 flex items-center gap-2.5 lg:right-6 lg:bottom-6">
            {floating}
            <ChatWidget />
          </div>
        </div>

        <nav
          aria-label={t("nav.main")}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-surface/92 backdrop-blur-md dark:border-[#1B2E52] dark:bg-[#081226]/92 lg:hidden"
        >
          <ul className="grid grid-cols-4 px-1 py-1">
            {navItems.map(({ to, end, icon: Icon, key }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      "flex flex-col items-center gap-1 rounded-control py-1.5 text-[11px] transition-colors",
                      isActive ? "bg-primary-soft/80 font-semibold text-primary" : "font-medium text-text-muted",
                    )
                  }
                >
                  <Icon className="size-5" aria-hidden />
                  <span>{t(key)}</span>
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
