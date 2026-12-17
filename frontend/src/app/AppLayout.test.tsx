import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { th } from "@/shared/i18n/th";

let AppLayout: typeof import("./AppLayout").AppLayout;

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
  const mod = await import("./AppLayout");
  AppLayout = mod.AppLayout;
});

afterAll(() => {
  vi.unstubAllGlobals();
});

async function renderAppLayout(pathname: string): Promise<string> {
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

describe("AppLayout floating controls", () => {
  it("does not render the floating add-job button on /app or /app/calendar", async () => {
    for (const path of ["/app", "/app/calendar"]) {
      const html = await renderAppLayout(path);
      expect(html).not.toContain(th.common.addJob);
      expect(html).toContain(`aria-label="${th.chat.openButton}"`);
    }
  });
});
