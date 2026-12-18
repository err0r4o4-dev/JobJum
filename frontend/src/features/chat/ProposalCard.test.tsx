import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { th } from "@/shared/i18n/th";
import type { ChatProposedChange } from "./api";
import { ProposalCard } from "./ProposalCard";

async function renderCard(proposal: ChatProposedChange): Promise<string> {
  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({
    resources: { th: { translation: th } },
    lng: "th",
    fallbackLng: "th",
    interpolation: { escapeValue: false },
  });
  return renderToStaticMarkup(
    <MemoryRouter>
      <I18nextProvider i18n={i18n}>
        <ProposalCard
          proposal={proposal}
          state="pending"
          onConfirm={() => {}}
          onDismiss={() => {}}
        />
      </I18nextProvider>
    </MemoryRouter>,
  );
}

describe("ProposalCard", () => {
  it("renders create_application details, duplicate warning, initial interview, and Edit button", async () => {
    const proposal: ChatProposedChange = {
      id: "prop-1",
      action: "create_application",
      companyName: "Acme Thailand",
      position: "Backend Engineer",
      summary: "เพิ่มใบสมัคร Acme Thailand ตำแหน่ง Backend Engineer",
      endpoint: "/applications",
      method: "POST",
      payload: {
        companyName: "Acme Thailand",
        position: "Backend Engineer",
        jobType: "full_time",
        status: "waiting",
        channel: "LinkedIn",
        appliedDate: "2026-12-18",
      },
      initialInterview: {
        round: "Technical",
        startsAt: "2026-12-20T07:00:00Z",
        locationOrLink: "https://meet.google.com/abc",
      },
      duplicateWarning: {
        outcome: "same_company",
        matchedBy: "name",
        matches: [
          {
            applicationId: "11111111-1111-1111-1111-111111111111",
            companyName: "Acme Thailand",
            position: "Frontend Engineer",
            status: "waiting",
          },
        ],
      },
    };

    const html = await renderCard(proposal);
    expect(html).toContain("Acme Thailand");
    expect(html).toContain("Backend Engineer");
    expect(html).toContain("Technical");
    expect(html).toContain("2026-12-20 14:00");
    expect(html).toContain("Frontend Engineer");
    expect(html).toContain(th.chat.proposalEdit);
    expect(html).toContain(th.chat.proposalConfirm);
    expect(html).toContain(th.chat.proposalDuplicateHint);
  });
});
