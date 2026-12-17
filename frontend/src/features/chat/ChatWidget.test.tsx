import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { describe, expect, it } from "vitest";
import { th } from "@/shared/i18n/th";
import { ChatWidget } from "./ChatWidget";

async function renderChatWidget(): Promise<string> {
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
        <ChatWidget />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("ChatWidget launcher button", () => {
  it("renders a circular icon-only button with an accessible label", async () => {
    const html = await renderChatWidget();
    const match = html.match(/<button\b([^>]*)>([\s\S]*?)<\/button>/);
    expect(match).not.toBeNull();

    const attrs = match?.[1] ?? "";
    const inner = match?.[2] ?? "";

    expect(attrs).toContain(`aria-label="${th.chat.openButton}"`);
    expect(attrs).toContain("rounded-full");
    expect(attrs).toContain("size-12");
    expect(attrs).not.toContain("px-5");
    expect(inner).toContain("<svg");

    const textContent = inner.replace(/<[^>]+>/g, "").trim();
    expect(textContent).toBe("");
  });
});
