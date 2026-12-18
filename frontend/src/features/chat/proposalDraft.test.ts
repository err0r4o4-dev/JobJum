import { describe, expect, it } from "vitest";
import type { ChatProposedChange } from "./api";
import {
  bangkokLocalInputToUtcIso,
  buildSubmissionFromDraft,
  createProposalDraft,
  utcIsoToBangkokLocalInput,
} from "./proposalDraft";

describe("proposalDraft helpers", () => {
  it("converts UTC RFC3339 timestamps to and from Asia/Bangkok datetime-local values", () => {
    expect(utcIsoToBangkokLocalInput("2026-12-20T07:00:00Z")).toBe("2026-12-20T14:00");
    expect(utcIsoToBangkokLocalInput("2026-12-20T18:30:00Z")).toBe("2026-12-21T01:30");
    expect(bangkokLocalInputToUtcIso("2026-12-20T14:00")).toBe("2026-12-20T07:00:00Z");
    expect(bangkokLocalInputToUtcIso("2026-12-21T01:30")).toBe("2026-12-20T18:30:00Z");
    expect(bangkokLocalInputToUtcIso("invalid")).toBeNull();
  });

  it("initializes and edits a create_application proposal with optional initial interview", () => {
    const proposal: ChatProposedChange = {
      id: "p-1",
      action: "create_application",
      companyName: "Acme Co",
      position: "Backend Intern",
      summary: "เพิ่มใบสมัคร Acme Co",
      endpoint: "/applications",
      method: "POST",
      payload: {
        companyName: "Acme Co",
        position: "Backend Intern",
        jobType: "internship",
        status: "waiting",
        channel: "LinkedIn",
        appliedDate: "2026-12-18",
      },
      initialInterview: {
        round: "Technical",
        startsAt: "2026-12-20T07:00:00Z",
        locationOrLink: "https://meet.google.com/xyz",
      },
    };

    const draft = createProposalDraft(proposal);
    expect(draft.companyName).toBe("Acme Co");
    expect(draft.position).toBe("Backend Intern");
    expect(draft.jobType).toBe("internship");
    expect(draft.includeInterview).toBe(true);
    expect(draft.interviewStartsAtLocal).toBe("2026-12-20T14:00");

    const edited = {
      ...draft,
      companyName: "Acme Thailand",
      position: "Backend Engineer",
      jobType: "full_time" as const,
      interviewStartsAtLocal: "2026-12-21T09:30",
      moveToInterviewStatus: true,
    };

    const built = buildSubmissionFromDraft(proposal, edited);
    expect("error" in built).toBe(false);
    if (!("error" in built)) {
      expect(built.payload).toMatchObject({
        companyName: "Acme Thailand",
        position: "Backend Engineer",
        jobType: "full_time",
        status: "waiting",
        channel: "LinkedIn",
        appliedDate: "2026-12-18",
      });
      expect(built.initialInterview).toEqual({
        round: "Technical",
        startsAt: "2026-12-21T02:30:00Z",
        locationOrLink: "https://meet.google.com/xyz",
      });
      expect(built.moveToInterviewStatus).toBe(true);
    }
  });

  it("rejects create_application when required fields or salary bounds are invalid", () => {
    const proposal: ChatProposedChange = {
      id: "p-2",
      action: "create_application",
      companyName: "Acme",
      position: "Dev",
      summary: "add",
      endpoint: "/applications",
      method: "POST",
      payload: { companyName: "Acme", position: "Dev", jobType: "full_time", status: "waiting" },
    };
    const draft = createProposalDraft(proposal);

    const missingCompany = buildSubmissionFromDraft(proposal, { ...draft, companyName: "   " });
    expect("error" in missingCompany).toBe(true);

    const badSalary = buildSubmissionFromDraft(proposal, {
      ...draft,
      salaryMin: "80000",
      salaryMax: "50000",
    });
    expect("error" in badSalary).toBe(true);
  });

  it("builds update_interview payload from edited Bangkok time", () => {
    const proposal: ChatProposedChange = {
      id: "p-3",
      action: "update_interview",
      applicationId: "11111111-1111-1111-1111-111111111111",
      interviewId: "22222222-2222-2222-2222-222222222222",
      companyName: "Acme",
      position: "Dev",
      summary: "เลื่อนนัดสัมภาษณ์",
      endpoint: "/interviews/22222222-2222-2222-2222-222222222222",
      method: "PATCH",
      payload: {
        round: "Final",
        startsAt: "2026-12-22T03:00:00Z",
      },
    };
    const draft = createProposalDraft(proposal);
    expect(draft.interviewStartsAtLocal).toBe("2026-12-22T10:00");

    const built = buildSubmissionFromDraft(proposal, {
      ...draft,
      interviewRound: "Final Panel",
      interviewStartsAtLocal: "2026-12-22T15:00",
      interviewLocationOrLink: "Zoom",
    });
    expect("error" in built).toBe(false);
    if (!("error" in built)) {
      expect(built.payload).toEqual({
        round: "Final Panel",
        startsAt: "2026-12-22T08:00:00Z",
        locationOrLink: "Zoom",
      });
    }
  });
});
