import { describe, expect, it } from "vitest";
import { buildHistoryForRequest, isSafeProposalEndpoint } from "./helpers";

describe("chat helpers", () => {
  it("allows only known non-destructive application endpoints for proposed changes", () => {
    const id = "11111111-1111-1111-1111-111111111111";
    expect(isSafeProposalEndpoint("POST", "/applications")).toBe(true);
    expect(isSafeProposalEndpoint("POST", `/applications/${id}/status`)).toBe(true);
    expect(isSafeProposalEndpoint("PATCH", `/applications/${id}`)).toBe(true);
    expect(isSafeProposalEndpoint("POST", `/applications/${id}/interviews`)).toBe(true);
    expect(isSafeProposalEndpoint("PATCH", `/interviews/${id}`)).toBe(true);
    expect(isSafeProposalEndpoint("POST", `/applications/${id}/checklist-items`)).toBe(true);

    expect(isSafeProposalEndpoint("DELETE", `/applications/${id}`)).toBe(false);
    expect(isSafeProposalEndpoint("DELETE", `/interviews/${id}`)).toBe(false);
    expect(isSafeProposalEndpoint("POST", "/applications/extra")).toBe(false);
    expect(isSafeProposalEndpoint("POST", "/internal/jobs/daily-digest")).toBe(false);
    expect(isSafeProposalEndpoint("POST", "/applications/not-a-uuid/status")).toBe(false);
    expect(isSafeProposalEndpoint("GET", `/applications/${id}`)).toBe(false);
  });

  it("trims conversation history to the latest 12 non-empty messages", () => {
    const msgs = Array.from({ length: 16 }, (_, i) => ({
      role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `msg-${i}`,
    }));
    const trimmed = buildHistoryForRequest(msgs);
    expect(trimmed).toHaveLength(12);
    expect(trimmed[0].content).toBe("msg-4");
    expect(trimmed[11].content).toBe("msg-15");
  });
});
