import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { AddJobContext } from "@/app/AddJobContext";
import { th } from "@/shared/i18n/th";
import type { TodayResponse } from "./api";
import { groupChecklistByApplication } from "./grouping";
import { TodayPage } from "./TodayPage";

function makeTodayResponse(overrides: Partial<TodayResponse> = {}): TodayResponse {
  return {
    today: "2026-12-19",
    counts: { waiting: 2, interview: 1, interested: 2, offer: 0, rejected: 0 },
    total: 5,
    appliedTotal: 3,
    upcomingInterviews: [],
    followUpsDue: [],
    pendingChecklist: [],
    upcomingDeadlines: [],
    silentApplications: [],
    recentApplications: [],
    ...overrides,
  };
}

async function renderTodayPage(data: TodayResponse): Promise<string> {
  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({
    resources: { th: { translation: th } },
    lng: "th",
    fallbackLng: "th",
    interpolation: { escapeValue: false },
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(["today"], data);

  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <AddJobContext.Provider value={{ openAddJob: () => {} }}>
          <MemoryRouter initialEntries={["/app"]}>
            <TodayPage />
          </MemoryRouter>
        </AddJobContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("groupChecklistByApplication", () => {
  it("groups items by applicationId preserving order and keeps same-company roles separate", () => {
    const groups = groupChecklistByApplication([
      { id: "c1", applicationId: "app-1", companyName: "KBTG", companyDomain: "kbtg.tech", companyLogoUrl: null, position: "Backend Intern", label: "ส่ง Resume", isDone: false },
      { id: "c2", applicationId: "app-2", companyName: "KBTG", companyDomain: "kbtg.tech", companyLogoUrl: null, position: "Frontend Intern", label: "ส่ง Portfolio", isDone: false },
      { id: "c3", applicationId: "app-1", companyName: "KBTG", companyDomain: "kbtg.tech", companyLogoUrl: null, position: "Backend Intern", label: "ขอหนังสือมหาวิทยาลัย", isDone: false },
      { id: "c4", applicationId: "app-3", companyName: "Agoda", companyDomain: null, companyLogoUrl: null, position: "Software Engineer", label: "เตรียมสัมภาษณ์", isDone: false },
    ]);

    expect(groups).toHaveLength(3);
    expect(groups[0]).toEqual({
      applicationId: "app-1",
      companyName: "KBTG",
      companyDomain: "kbtg.tech",
      companyLogoUrl: null,
      position: "Backend Intern",
      items: [
        { id: "c1", applicationId: "app-1", companyName: "KBTG", companyDomain: "kbtg.tech", companyLogoUrl: null, position: "Backend Intern", label: "ส่ง Resume", isDone: false },
        { id: "c3", applicationId: "app-1", companyName: "KBTG", companyDomain: "kbtg.tech", companyLogoUrl: null, position: "Backend Intern", label: "ขอหนังสือมหาวิทยาลัย", isDone: false },
      ],
    });
    expect(groups[1]?.applicationId).toBe("app-2");
    expect(groups[1]?.items).toHaveLength(1);
    expect(groups[2]?.companyName).toBe("Agoda");
  });
});

describe("TodayPage grouped lists and progressive disclosure", () => {
  it("groups pending checklist by application, expands first two groups by default, and omits repeated company name per row", async () => {
    const html = await renderTodayPage(
      makeTodayResponse({
        pendingChecklist: [
          { id: "c1", applicationId: "app-1", companyName: "KBTG", companyDomain: null, companyLogoUrl: null, position: "Backend Intern", label: "ส่ง Resume", isDone: false },
          { id: "c2", applicationId: "app-1", companyName: "KBTG", companyDomain: null, companyLogoUrl: null, position: "Backend Intern", label: "ขอหนังสือมหาวิทยาลัย", isDone: false },
          { id: "c3", applicationId: "app-2", companyName: "Agoda", companyDomain: null, companyLogoUrl: null, position: "Fullstack Engineer", label: "เตรียม LeetCode", isDone: false },
          { id: "c4", applicationId: "app-3", companyName: "LINE MAN", companyDomain: null, companyLogoUrl: null, position: "Data Analyst", label: "ตรวจสอบพอร์ต", isDone: false },
        ],
      }),
    );

    expect(html).toContain("เหลือ 2 ข้อ");
    expect(html).toContain("Backend Intern");
    expect(html).toContain("ส่ง Resume");
    expect(html).toContain("เตรียม LeetCode");
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("ตรวจสอบพอร์ต");
    expect((html.match(/KBTG/g) ?? []).length).toBe(1);
  });

  it("caps visible checklist groups and renders a show-more button when more than 4 applications have pending items", async () => {
    const pendingChecklist = [1, 2, 3, 4, 5, 6].map((n) => ({
      id: `c-${n}`,
      applicationId: `app-${n}`,
      companyName: `Company ${n}`,
      companyDomain: null,
      companyLogoUrl: null,
      position: `Role ${n}`,
      label: `Task ${n}`,
      isDone: false,
    }));

    const html = await renderTodayPage(makeTodayResponse({ pendingChecklist }));

    expect(html).toContain("Company 4");
    expect(html).not.toContain("Company 5");
    expect(html).toContain("แสดงเพิ่ม (+2)");
  });

  it("shows relative urgency badges for deadlines and elapsed silent days", async () => {
    const html = await renderTodayPage(
      makeTodayResponse({
        today: "2026-12-19",
        upcomingDeadlines: [
          { applicationId: "d1", companyName: "FastCo", companyDomain: null, companyLogoUrl: null, position: "Dev", deadlineDate: "2026-12-19" },
          { applicationId: "d2", companyName: "NextCo", companyDomain: null, companyLogoUrl: null, position: "QA", deadlineDate: "2026-12-20" },
          { applicationId: "d3", companyName: "LaterCo", companyDomain: null, companyLogoUrl: null, position: "PM", deadlineDate: "2026-12-22" },
        ],
        silentApplications: [
          { applicationId: "s1", companyName: "SilentCo", companyDomain: null, companyLogoUrl: null, position: "Backend", appliedDate: "2026-12-01", followUpDate: "2026-12-10" },
        ],
      }),
    );

    expect(html).toContain("วันนี้");
    expect(html).toContain("พรุ่งนี้");
    expect(html).toContain("อีก 3 วัน");
    expect(html).toContain("เงียบมา 9 วัน");
  });
});
