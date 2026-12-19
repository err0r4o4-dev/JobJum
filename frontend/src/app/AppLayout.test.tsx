import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Me } from "@/features/auth/session";
import { th } from "@/shared/i18n/th";

let AppLayout: typeof import("./AppLayout").AppLayout;
let meKey: typeof import("@/features/auth/session").meKey;

const sampleMe: Me = {
  id: "user-1",
  email: "somchai@example.com",
  name: "สมชาย ใจดี",
  pictureUrl: "",
  defaultJobTypes: ["full_time"],
  locale: "th",
  emailNotificationsEnabled: true,
  onboarded: true,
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
  const [mod, sessionMod] = await Promise.all([import("./AppLayout"), import("@/features/auth/session")]);
  AppLayout = mod.AppLayout;
  meKey = sessionMod.meKey;
});

afterAll(() => {
  vi.unstubAllGlobals();
});

async function renderAppLayout(pathname: string, me?: Me): Promise<string> {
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
  if (me) {
    queryClient.setQueryData(meKey, me);
  }
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[pathname]}>
          <AppLayout />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

function extractTag(html: string, tag: "aside" | "header"): string {
  const match = html.match(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`));
  return match ? match[0] : "";
}

describe("AppLayout floating controls", () => {
  it("does not render the floating add-job button on /app or /app/calendar", async () => {
    for (const path of ["/app", "/app/calendar"]) {
      const html = await renderAppLayout(path);
      expect(html).not.toContain(th.common.addJob);
      expect(html).toContain(`aria-label="${th.chat.openButton}"`);
    }
  });
});

describe("AppLayout sidebar and header structure", () => {
  it("centers the sidebar logo on both axes and renders a divider above the navigation menu", async () => {
    const html = await renderAppLayout("/app", sampleMe);
    const aside = extractTag(html, "aside");
    const logoHeaderMatch = aside.match(/<div class="([^"]*h-16[^"]*)">/);
    const logoLinkMatch = aside.match(/<a aria-label="JobJum"[^>]*class="([^"]*)"/);
    expect(logoHeaderMatch).not.toBeNull();
    expect(logoHeaderMatch?.[1]).toContain("border-b");
    expect(logoHeaderMatch?.[1]).toContain("items-center");
    expect(logoHeaderMatch?.[1]).toContain("justify-center");
    expect(logoHeaderMatch?.[1]).toContain("shrink-0");
    expect(logoLinkMatch).not.toBeNull();
    expect(logoLinkMatch?.[1]).toContain("inline-flex");
    expect(logoLinkMatch?.[1]).toContain("items-center");
    expect(logoLinkMatch?.[1]).toContain("justify-center");
    expect(logoLinkMatch?.[1]).toContain("leading-none");
  });

  it("keeps the profile menu only in the header and removes the duplicate sidebar profile", async () => {
    const html = await renderAppLayout("/app", sampleMe);
    const aside = extractTag(html, "aside");
    const header = extractTag(html, "header");

    expect(header).toContain(`aria-label="${th.header.profileMenu}"`);
    expect(aside).not.toContain(sampleMe.email);
    expect(aside).not.toContain(sampleMe.name);
  });

  it("renders a plain profile icon without gradient fill or initial letter in the header profile button", async () => {
    const html = await renderAppLayout("/app", { ...sampleMe, name: "Taitun", email: "taitun@example.com" });
    const header = extractTag(html, "header");
    const profileBtnMatch = header.match(
      new RegExp(`<button[^>]*aria-label="${th.header.profileMenu}"[^>]*>[\\s\\S]*?</button>`),
    );

    expect(profileBtnMatch).not.toBeNull();
    expect(profileBtnMatch?.[0]).toContain("<svg");
    expect(profileBtnMatch?.[0]).not.toContain(">T<");
    expect(profileBtnMatch?.[0]).not.toContain("bg-gradient-to-r");
    expect(profileBtnMatch?.[0]).not.toContain("from-cta-from");
    expect(profileBtnMatch?.[0]).not.toContain("to-cta-to");
    expect(profileBtnMatch?.[0]).not.toContain("text-cta-foreground");
  });

  it("renders the launch free plan and Pro coming soon card floating in the sidebar footer without a top divider line", async () => {
    const html = await renderAppLayout("/app", sampleMe);
    const aside = extractTag(html, "aside");
    const planWrapperMatch = aside.match(/<div class="([^"]*)"><section aria-label="แพ็กเกจของคุณ" class="([^"]*)"/);

    expect(planWrapperMatch).not.toBeNull();
    expect(planWrapperMatch?.[1]).not.toContain("border-t");
    expect(planWrapperMatch?.[2]).toContain("jj-glass-elevated");
    expect(aside).toContain("แพ็กเกจฟรี");
    expect(aside).toContain("ใช้งานอยู่");
    expect(aside).toContain("แพ็กเกจ Pro");
    expect(aside).toContain("เร็ว ๆ นี้");
  });

  it("does not render an onboarding dialog even when the user has not onboarded", async () => {
    const html = await renderAppLayout("/app", { ...sampleMe, onboarded: false });
    expect(html).not.toContain("กำลังหางานประเภทไหน");
  });
});
