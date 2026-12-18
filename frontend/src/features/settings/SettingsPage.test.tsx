import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Me } from "@/features/auth/session";
import { th } from "@/shared/i18n/th";

let SettingsPage: typeof import("./SettingsPage").SettingsPage;
let meKey: typeof import("@/features/auth/session").meKey;

const sampleMe: Me = {
  id: "user-1",
  email: "somchai@example.com",
  name: "สมชาย ใจดี",
  pictureUrl: "",
  defaultJobTypes: ["internship"],
  locale: "th",
  emailNotificationsEnabled: true,
  onboarded: false,
};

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
  const [mod, sessionMod] = await Promise.all([import("./SettingsPage"), import("@/features/auth/session")]);
  SettingsPage = mod.SettingsPage;
  meKey = sessionMod.meKey;
});

afterAll(() => {
  vi.unstubAllGlobals();
});

async function renderSettings(me: Me = sampleMe): Promise<string> {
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
  queryClient.setQueryData(meKey, me);

  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("SettingsPage", () => {
  it("renders profile and email notifications without preferred job types checkboxes", async () => {
    const html = await renderSettings();

    expect(html).toContain(sampleMe.name);
    expect(html).toContain(sampleMe.email);
    expect(html).toContain(th.settings.notifications);
    expect(html).not.toContain("ประเภทงานที่สนใจ");
    expect(html).not.toContain(th.jobType.internship);
    expect(html).not.toContain(th.jobType.full_time);
  });
});
