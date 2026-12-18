import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Me } from "@/features/auth/session";
import type { CheckContinuePayload } from "@/features/duplicate-check/DuplicateCheckPanel";
import type { DuplicateCheckResult } from "@/features/duplicate-check/api";
import type { TodayResponse } from "@/features/today/api";
import { th } from "@/shared/i18n/th";
import { type ApplicationList, applicationsKeys } from "./api";
import { buildPassiveDuplicateRequest, shouldShowPassiveWarning } from "./helpers";

type AddDialogModule = typeof import("./AddApplicationDialog");

let AddApplicationForm: AddDialogModule["AddApplicationForm"];
let PassiveDuplicateBanner: AddDialogModule["PassiveDuplicateBanner"];
let meKey: typeof import("@/features/auth/session").meKey;

const sampleMe: Me = {
  id: "user-1",
  email: "somchai@example.com",
  name: "สมชาย ใจดี",
  pictureUrl: "",
  defaultJobTypes: ["internship"],
  locale: "th",
  emailNotificationsEnabled: true,
  onboarded: true,
};

const storageMap = new Map<string, string>();

beforeAll(async () => {
  vi.stubGlobal("document", {
    documentElement: {
      lang: "th",
      classList: {
        contains: () => false,
        toggle: () => false,
      },
    },
  });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, value);
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
  });
  const [mod, sessionMod] = await Promise.all([import("./AddApplicationDialog"), import("@/features/auth/session")]);
  AddApplicationForm = mod.AddApplicationForm;
  PassiveDuplicateBanner = mod.PassiveDuplicateBanner;
  meKey = sessionMod.meKey;
});

afterEach(() => {
  storageMap.clear();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

async function createI18n() {
  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({
    resources: { th: { translation: th } },
    lng: "th",
    fallbackLng: "th",
    interpolation: { escapeValue: false },
  });
  return i18n;
}

async function renderAddForm(options: {
  initialPayload?: CheckContinuePayload | null;
  me?: Me;
  today?: Partial<TodayResponse>;
  applicationsList?: Partial<ApplicationList>;
} = {}): Promise<string> {
  const i18n = await createI18n();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(meKey, options.me ?? sampleMe);
  if (options.today) {
    queryClient.setQueryData(["today"], options.today);
  }
  if (options.applicationsList) {
    queryClient.setQueryData(applicationsKeys.list({}), options.applicationsList);
  }

  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AddApplicationForm
            initialPayload={options.initialPayload}
            onCancel={() => {}}
            onSaved={() => {}}
            onNavigateExisting={() => {}}
            onDirtyChange={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

async function renderBanner(options: {
  result?: DuplicateCheckResult;
  dismissedSimilar?: boolean;
  typedCompanyName?: string;
}): Promise<string> {
  const i18n = await createI18n();
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <PassiveDuplicateBanner
          result={options.result}
          dismissedSimilar={options.dismissedSimilar ?? false}
          typedCompanyName={options.typedCompanyName ?? "Agoda"}
          aliasPending={false}
          onConfirmSame={() => {}}
          onDismissSimilar={() => {}}
          onNavigateExisting={() => {}}
        />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe("buildPassiveDuplicateRequest", () => {
  it("returns null when company name is too short and url is empty or invalid", () => {
    expect(buildPassiveDuplicateRequest({ companyName: "", url: "" })).toBeNull();
    expect(buildPassiveDuplicateRequest({ companyName: "A", url: "" })).toBeNull();
    expect(buildPassiveDuplicateRequest({ companyName: " ", url: "not-a-url" })).toBeNull();
  });

  it("uses trimmed company name when no valid url is provided", () => {
    expect(buildPassiveDuplicateRequest({ companyName: "  Agoda  ", url: "" })).toEqual({
      query: "Agoda",
      companyName: null,
    });
  });

  it("prioritizes a valid http/https url as query and passes company name alongside it", () => {
    expect(
      buildPassiveDuplicateRequest({
        companyName: "LINE MAN Wongnai",
        url: " https://jobs.example.com/123?utm_source=fb ",
      }),
    ).toEqual({
      query: "https://jobs.example.com/123?utm_source=fb",
      companyName: "LINE MAN Wongnai",
    });
  });

  it("passes null companyName when only a valid url is provided", () => {
    expect(
      buildPassiveDuplicateRequest({
        companyName: "",
        url: "https://careers.agoda.com/job/1",
      }),
    ).toEqual({
      query: "https://careers.agoda.com/job/1",
      companyName: null,
    });
  });
});

describe("shouldShowPassiveWarning", () => {
  const baseInput = { isUrl: false, sharedDomain: false };

  it("hides banner for undefined, not_found, and dismissed similar results", () => {
    expect(shouldShowPassiveWarning(undefined, false)).toBe(false);
    expect(
      shouldShowPassiveWarning(
        {
          outcome: "not_found",
          matchedBy: null,
          company: null,
          applications: [],
          candidates: [],
          input: baseInput,
        },
        false,
      ),
    ).toBe(false);
    expect(
      shouldShowPassiveWarning(
        {
          outcome: "similar",
          matchedBy: "name",
          company: null,
          applications: [],
          candidates: [{ companyId: "c1", name: "Agoda", score: 0.8 }],
          input: baseInput,
        },
        true,
      ),
    ).toBe(false);
  });

  it("shows banner for same_company, same_position, interested, and active similar matches", () => {
    for (const outcome of ["same_company", "same_position", "interested"] as const) {
      expect(
        shouldShowPassiveWarning(
          {
            outcome,
            matchedBy: "name",
            company: { id: "c1", name: "Agoda" },
            applications: [],
            candidates: [],
            input: baseInput,
          },
          false,
        ),
      ).toBe(true);
    }
    expect(
      shouldShowPassiveWarning(
        {
          outcome: "similar",
          matchedBy: "name",
          company: null,
          applications: [],
          candidates: [{ companyId: "c1", name: "Agoda", score: 0.8 }],
          input: baseInput,
        },
        false,
      ),
    ).toBe(true);
  });
});

describe("AddApplicationForm direct entry layout", () => {
  it("opens directly into the application form without step 1 duplicate check or back button", async () => {
    const html = await renderAddForm();

    expect(html).toContain(`for="add-company"`);
    expect(html).toContain(`for="add-position"`);
    expect(html).toContain(th.common.save);
    expect(html).not.toContain(th.duplicateCheck.placeholder);
    expect(html).not.toContain(`>${th.common.back}<`);
  });

  it("renders job types as pill radio choices and falls back to full_time ignoring me.defaultJobTypes", async () => {
    const html = await renderAddForm();

    expect(html).not.toContain("<select");
    expect(html).toContain(`name="jobType"`);
    expect(html).toMatch(/<input[^>]*name="jobType"[^>]*checked=""[^>]*value="full_time"[^>]*\/>/);
    expect(html).toContain(th.jobType.internship);
    expect(html).toContain(th.jobType.full_time);
    expect(html).toContain(th.jobType.part_time);
    expect(html).toContain(th.jobType.contract);
  });

  it("uses the last saved job type from localStorage for the signed-in user", async () => {
    storageMap.set(`jobjum.lastJobType.${sampleMe.id}`, "part_time");
    const html = await renderAddForm();

    expect(html).toMatch(/<input[^>]*name="jobType"[^>]*checked=""[^>]*value="part_time"[^>]*\/>/);
  });

  it("falls back to the latest application job type from query cache when localStorage is empty", async () => {
    const html = await renderAddForm({
      today: {
        recentApplications: [
          {
            id: "app-latest",
            companyId: "comp-1",
            companyName: "KBTG",
            companyDomain: null,
            companyLogoUrl: null,
            position: "Software Contractor",
            jobType: "contract",
            url: null,
            channel: null,
            location: null,
            salaryMin: null,
            salaryMax: null,
            status: "waiting",
            deadlineDate: null,
            appliedDate: "2026-12-18",
            followUpDate: null,
            notes: "",
            isSilent: false,
            statusUpdatedAt: "2026-12-18T00:00:00Z",
            createdAt: "2026-12-18T00:00:00Z",
            updatedAt: "2026-12-18T00:00:00Z",
          },
        ],
      },
    });

    expect(html).toMatch(/<input[^>]*name="jobType"[^>]*checked=""[^>]*value="contract"[^>]*\/>/);
  });

  it("shows all optional field groups immediately without a collapsible toggle button", async () => {
    const html = await renderAddForm();

    expect(html).not.toContain('aria-controls="add-optional-section"');
    expect(html).not.toContain('aria-expanded=');
    expect(html).toContain(th.applications.groupSource);
    expect(html).toContain(th.applications.groupDates);
    expect(html).toContain(th.applications.groupCompensation);
    expect(html).toContain(th.applications.groupNotes);
    expect(html).toContain(`id="add-url"`);
    expect(html).toContain(`id="add-notes"`);
  });

  it("prefills companyName and url when initialPayload is provided", async () => {
    const html = await renderAddForm({
      initialPayload: {
        query: "https://careers.agoda.com/job/1",
        companyName: "Agoda",
        url: "https://careers.agoda.com/job/1",
      },
    });

    expect(html).toContain(`value="Agoda"`);
    expect(html).toContain(`value="https://careers.agoda.com/job/1"`);
  });
});

describe("PassiveDuplicateBanner", () => {
  const matchedApp = {
    id: "app-123",
    companyName: "LINE MAN Wongnai",
    position: "Frontend Engineer",
    jobType: "full_time" as const,
    status: "waiting" as const,
    appliedDate: "2026-12-10",
    updatedAt: "2026-12-10T00:00:00Z",
  };

  it("renders empty output for not_found", async () => {
    const html = await renderBanner({
      result: {
        outcome: "not_found",
        matchedBy: null,
        company: null,
        applications: [],
        candidates: [],
        input: { isUrl: false, sharedDomain: false },
      },
    });
    expect(html).toBe("");
  });

  it("renders same_company warning with existing application link", async () => {
    const html = await renderBanner({
      result: {
        outcome: "same_company",
        matchedBy: "name",
        company: { id: "c1", name: "LINE MAN Wongnai" },
        applications: [matchedApp],
        candidates: [],
        input: { isUrl: false, sharedDomain: false },
      },
    });
    expect(html).toContain("คุณเคยบันทึกบริษัทนี้ไว้ 1 รายการ");
    expect(html).toContain("/app/applications/app-123");
    expect(html).toContain(th.duplicateCheck.openExisting);
  });

  it("renders similar company confirmation buttons", async () => {
    const html = await renderBanner({
      typedCompanyName: "Agoda Thailand",
      result: {
        outcome: "similar",
        matchedBy: "name",
        company: null,
        applications: [],
        candidates: [{ companyId: "c1", name: "Agoda", score: 0.72 }],
        input: { isUrl: false, sharedDomain: false },
      },
    });
    expect(html).toContain("Agoda Thailand กับ Agoda เป็นบริษัทเดียวกันไหม");
    expect(html).toContain(th.duplicateCheck.confirmSameCompany);
    expect(html).toContain(th.duplicateCheck.notSameCompany);
  });
});
