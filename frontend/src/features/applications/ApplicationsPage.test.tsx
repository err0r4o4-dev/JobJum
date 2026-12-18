import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { en } from "@/shared/i18n/en";
import { ApplicationsPage } from "./ApplicationsPage";
import { type Application, applicationsKeys } from "./api";
import { groupApplicationsByCompany, shouldNavigateRowClick } from "./helpers";

interface RenderOptions {
  initialEntry?: string;
  items?: Application[];
  total?: number;
  counts?: Record<string, number>;
  silentCount?: number;
}

const sampleApplication: Application = {
  id: "f4eab057-ac3b-4ebe-ad3d-9e3e0d1be1c5",
  companyId: "company-1",
  companyName: "Acme Corp",
  companyDomain: null,
  companyLogoUrl: null,
  position: "Frontend Intern",
  jobType: "internship",
  url: null,
  channel: null,
  location: null,
  salaryMin: null,
  salaryMax: null,
  status: "interested",
  deadlineDate: null,
  appliedDate: null,
  followUpDate: null,
  notes: "",
  isSilent: false,
  statusUpdatedAt: "2026-12-01T00:00:00Z",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

async function renderApplicationsPage(options: RenderOptions = {}): Promise<string> {
  const {
    initialEntry = "/app/applications",
    items = [],
    total = items.length,
    counts = {},
    silentCount = 0,
  } = options;

  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en } },
    lng: "en",
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  });

  const url = new URL(initialEntry, "http://localhost");
  const status = url.searchParams.get("status") ?? "";
  const jobType = url.searchParams.get("jobType") ?? "";
  const silent = url.searchParams.get("silent") === "true";
  const q = url.searchParams.get("q") ?? "";
  const sort = url.searchParams.get("sort") === "deadline" ? "deadline" : "updated";

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(
    applicationsKeys.list({
      status: status || undefined,
      jobType: jobType || undefined,
      silent: silent || undefined,
      q: q.trim() || undefined,
      sort,
    }),
    {
      items,
      total,
      counts,
      silentCount,
    },
  );

  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <ApplicationsPage />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

function extractStatusSelect(html: string) {
  const match = html.match(/<select[^>]*aria-label="Status"[^>]*>([\s\S]*?)<\/select>/);
  if (!match) return null;
  const options = [...match[1].matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].map((m) => ({
    value: m[1].match(/value="([^"]*)"/)?.[1] ?? "",
    selected: /\bselected\b/.test(m[1]),
    label: m[2],
  }));
  return { options };
}

describe("ApplicationsPage status filter dropdown", () => {
  it("replaces the sort dropdown and status pill bar with a status dropdown", async () => {
    const html = await renderApplicationsPage({
      total: 3,
      counts: { waiting: 2, interview: 1 },
      silentCount: 1,
    });

    expect(html).not.toContain('role="group" aria-label="Status"');
    expect(html).not.toContain(`aria-label="${en.applications.sortBy}"`);
    expect(extractStatusSelect(html)).not.toBeNull();
  });

  it("lists All, every application status, and No reply yet in the dropdown", async () => {
    const html = await renderApplicationsPage({
      total: 2,
      counts: {
        interested: 1,
        waiting: 1,
        interview: 0,
        offer: 0,
        accepted: 0,
        rejected: 0,
        declined: 0,
        withdrawn: 0,
      },
      silentCount: 0,
    });
    const select = extractStatusSelect(html);

    expect(select?.options).toEqual([
      { value: "", selected: true, label: `${en.applications.all} (2)` },
      { value: "interested", selected: false, label: `${en.status.interested} (1)` },
      { value: "waiting", selected: false, label: `${en.status.waiting} (1)` },
      { value: "interview", selected: false, label: `${en.status.interview} (0)` },
      { value: "offer", selected: false, label: `${en.status.offer} (0)` },
      { value: "accepted", selected: false, label: `${en.status.accepted} (0)` },
      { value: "rejected", selected: false, label: `${en.status.rejected} (0)` },
      { value: "declined", selected: false, label: `${en.status.declined} (0)` },
      { value: "withdrawn", selected: false, label: `${en.status.withdrawn} (0)` },
      { value: "silent", selected: false, label: `${en.status.silent} (0)` },
    ]);
  });

  it("marks the active status or silent option as selected from query params", async () => {
    const statusHtml = await renderApplicationsPage({
      initialEntry: "/app/applications?status=rejected",
      total: 1,
      counts: { waiting: 1, rejected: 0 },
      silentCount: 0,
    });
    const statusSelected = extractStatusSelect(statusHtml)?.options.filter((o) => o.selected);
    expect(statusSelected).toEqual([{ value: "rejected", selected: true, label: `${en.status.rejected} (0)` }]);

    const silentHtml = await renderApplicationsPage({
      initialEntry: "/app/applications?silent=true",
      total: 1,
      counts: { waiting: 1 },
      silentCount: 0,
    });
    const silentSelected = extractStatusSelect(silentHtml)?.options.filter((o) => o.selected);
    expect(silentSelected).toEqual([{ value: "silent", selected: true, label: `${en.status.silent} (0)` }]);
  });
});

describe("ApplicationsPage clickable rows and cards", () => {
  it("marks desktop table rows and mobile cards as clickable with cursor-pointer", async () => {
    const html = await renderApplicationsPage({
      items: [sampleApplication],
      total: 1,
      counts: { interested: 1 },
    });

    const rowMatch = html.match(/<tbody[^>]*><tr class="([^"]*)"/);
    expect(rowMatch).not.toBeNull();
    expect(rowMatch?.[1].split(/\s+/)).toContain("cursor-pointer");

    const cardMatch = html.match(/<ul class="space-y-3 md:hidden"><li class="([^"]*)"/);
    expect(cardMatch).not.toBeNull();
    expect(cardMatch?.[1].split(/\s+/)).toContain("cursor-pointer");
  });

  it("navigates on non-interactive cell clicks and ignores interactive controls or modifier clicks", () => {
    const plainCell = { closest: () => null };
    const insideButton = { closest: (sel: string) => (sel.includes("button") ? {} : null) };
    const insideLink = { closest: (sel: string) => (sel.includes("a") ? {} : null) };
    const insideMenuItem = { closest: (sel: string) => (sel.includes("menuitem") ? {} : null) };

    expect(shouldNavigateRowClick({ target: plainCell })).toBe(true);
    expect(shouldNavigateRowClick({ target: insideButton })).toBe(false);
    expect(shouldNavigateRowClick({ target: insideLink })).toBe(false);
    expect(shouldNavigateRowClick({ target: insideMenuItem })).toBe(false);
    expect(shouldNavigateRowClick({ target: plainCell, metaKey: true })).toBe(false);
    expect(shouldNavigateRowClick({ target: plainCell, ctrlKey: true })).toBe(false);
    expect(shouldNavigateRowClick({ target: plainCell, button: 1 })).toBe(false);
  });
});

describe("ApplicationsPage optional group-by-company view", () => {
  it("groups applications by companyId preserving first-seen company order", () => {
    const a1: Application = { ...sampleApplication, id: "a1", companyId: "co-1", companyName: "Acme Corp", position: "Frontend Intern" };
    const a2: Application = { ...sampleApplication, id: "a2", companyId: "co-2", companyName: "Beta Co", position: "Backend Engineer" };
    const a3: Application = { ...sampleApplication, id: "a3", companyId: "co-1", companyName: "Acme Corp", position: "Backend Intern" };

    const groups = groupApplicationsByCompany([a1, a2, a3]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toEqual({
      companyId: "co-1",
      companyName: "Acme Corp",
      companyDomain: null,
      companyLogoUrl: null,
      items: [a1, a3],
    });
    expect(groups[1]).toEqual({
      companyId: "co-2",
      companyName: "Beta Co",
      companyDomain: null,
      companyLogoUrl: null,
      items: [a2],
    });
  });

  it("renders a group-by-company toggle and groups rows under company headers when group=company is active", async () => {
    const a1: Application = {
      ...sampleApplication,
      id: "a1",
      companyId: "co-1",
      companyName: "Acme Corp",
      companyLogoUrl: "/api/companies/co-1/logo?v=9",
      position: "Frontend Intern",
    };
    const a2: Application = {
      ...sampleApplication,
      id: "a2",
      companyId: "co-1",
      companyName: "Acme Corp",
      companyLogoUrl: "/api/companies/co-1/logo?v=9",
      position: "Backend Intern",
    };
    const a3: Application = { ...sampleApplication, id: "a3", companyId: "co-2", companyName: "Beta Co", position: "QA Engineer" };

    const groupedHtml = await renderApplicationsPage({
      initialEntry: "/app/applications?group=company",
      items: [a1, a2, a3],
      total: 3,
      counts: { interested: 3 },
    });

    expect(groupedHtml).toContain(`aria-pressed="true"`);
    expect(groupedHtml).toContain("2 role(s)");
    expect(groupedHtml).toContain("1 role(s)");
    expect(groupedHtml).toContain("Frontend Intern");
    expect(groupedHtml).toContain("Backend Intern");
    expect(groupedHtml).toContain("QA Engineer");
    expect(groupedHtml).toContain('src="/api/companies/co-1/logo?v=9"');
    expect(groupedHtml).toContain("Edit logo and domain for Acme Corp");
    expect(groupedHtml).not.toContain("<table");
  });
});
