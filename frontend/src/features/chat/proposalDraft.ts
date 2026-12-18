import type { Schemas } from "@/shared/api/client";
import type { ChatProposedChange } from "./api";

export type JobTypeValue = Schemas["JobType"];
export type ApplicationStatusValue = Schemas["ApplicationStatus"];

export interface ProposalDraft {
  companyName: string;
  position: string;
  jobType: JobTypeValue;
  status: ApplicationStatusValue;
  url: string;
  channel: string;
  location: string;
  salaryMin: string;
  salaryMax: string;
  deadlineDate: string;
  appliedDate: string;
  followUpDate: string;
  notes: string;
  includeInterview: boolean;
  interviewRound: string;
  interviewStartsAtLocal: string;
  interviewLocationOrLink: string;
  moveToInterviewStatus: boolean;
  label: string;
}

export interface ProposalSubmission {
  payload: Record<string, unknown>;
  initialInterview?: {
    round: string;
    startsAt: string;
    locationOrLink: string;
  };
  moveToInterviewStatus?: boolean;
}

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function utcIsoToBangkokLocalInput(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const bkk = new Date(ms + BANGKOK_OFFSET_MS);
  return `${bkk.getUTCFullYear()}-${pad2(bkk.getUTCMonth() + 1)}-${pad2(bkk.getUTCDate())}T${pad2(bkk.getUTCHours())}:${pad2(bkk.getUTCMinutes())}`;
}

export function bangkokLocalInputToUtcIso(local: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }
  const bkkAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  const utcDate = new Date(bkkAsUtc - BANGKOK_OFFSET_MS);
  if (Number.isNaN(utcDate.getTime())) return null;
  return `${utcDate.getUTCFullYear()}-${pad2(utcDate.getUTCMonth() + 1)}-${pad2(utcDate.getUTCDate())}T${pad2(utcDate.getUTCHours())}:${pad2(utcDate.getUTCMinutes())}:00Z`;
}

function strVal(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function numStrVal(v: unknown): string {
  return typeof v === "number" && Number.isFinite(v) ? String(v) : "";
}

function parseJobType(v: unknown): JobTypeValue {
  if (v === "internship" || v === "full_time" || v === "part_time" || v === "contract") {
    return v;
  }
  return "full_time";
}

function parseStatus(v: unknown): ApplicationStatusValue {
  if (
    v === "interested" ||
    v === "waiting" ||
    v === "interview" ||
    v === "offer" ||
    v === "accepted" ||
    v === "rejected" ||
    v === "declined" ||
    v === "withdrawn"
  ) {
    return v;
  }
  return "waiting";
}

export function createProposalDraft(proposal: ChatProposedChange): ProposalDraft {
  const p = proposal.payload ?? {};
  const initIv = proposal.initialInterview;
  const interviewRound =
    proposal.action === "create_application"
      ? initIv?.round ?? ""
      : strVal(p.round);
  const interviewStartsIso =
    proposal.action === "create_application"
      ? initIv?.startsAt ?? ""
      : strVal(p.startsAt);
  const interviewLocationOrLink =
    proposal.action === "create_application"
      ? initIv?.locationOrLink ?? ""
      : strVal(p.locationOrLink);

  return {
    companyName: strVal(p.companyName) || proposal.companyName,
    position: strVal(p.position) || proposal.position,
    jobType: parseJobType(p.jobType),
    status: parseStatus(p.status),
    url: strVal(p.url),
    channel: strVal(p.channel),
    location: strVal(p.location),
    salaryMin: numStrVal(p.salaryMin),
    salaryMax: numStrVal(p.salaryMax),
    deadlineDate: strVal(p.deadlineDate),
    appliedDate: strVal(p.appliedDate),
    followUpDate: strVal(p.followUpDate),
    notes: strVal(p.notes),
    includeInterview: Boolean(initIv),
    interviewRound,
    interviewStartsAtLocal: interviewStartsIso ? utcIsoToBangkokLocalInput(interviewStartsIso) : "",
    interviewLocationOrLink,
    moveToInterviewStatus: Boolean(initIv),
    label: strVal(p.label),
  };
}

function parseOptionalInt(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return "invalid";
  const n = Number(trimmed);
  if (!Number.isSafeInteger(n) || n < 0) return "invalid";
  return n;
}

export function buildSubmissionFromDraft(
  proposal: ChatProposedChange,
  draft: ProposalDraft,
): ProposalSubmission | { error: string } {
  switch (proposal.action) {
    case "create_application": {
      const companyName = draft.companyName.trim();
      const position = draft.position.trim();
      if (!companyName || !position) {
        return { error: "company_and_position_required" };
      }
      const status = draft.status === "interested" ? "interested" : "waiting";
      const sMin = parseOptionalInt(draft.salaryMin);
      const sMax = parseOptionalInt(draft.salaryMax);
      if (sMin === "invalid" || sMax === "invalid") {
        return { error: "invalid_salary" };
      }
      if (sMin !== null && sMax !== null && sMin > sMax) {
        return { error: "invalid_salary_range" };
      }

      const payload: Record<string, unknown> = {
        companyName,
        position,
        jobType: draft.jobType,
        status,
      };
      if (draft.url.trim()) payload.url = draft.url.trim();
      if (draft.channel.trim()) payload.channel = draft.channel.trim();
      if (draft.location.trim()) payload.location = draft.location.trim();
      if (sMin !== null) payload.salaryMin = sMin;
      if (sMax !== null) payload.salaryMax = sMax;
      if (draft.deadlineDate.trim()) payload.deadlineDate = draft.deadlineDate.trim();
      if (draft.appliedDate.trim()) payload.appliedDate = draft.appliedDate.trim();
      if (draft.followUpDate.trim()) payload.followUpDate = draft.followUpDate.trim();
      if (draft.notes.trim()) payload.notes = draft.notes.trim();

      let initialInterview: ProposalSubmission["initialInterview"];
      if (draft.includeInterview) {
        const round = draft.interviewRound.trim();
        const startsAt = bangkokLocalInputToUtcIso(draft.interviewStartsAtLocal);
        if (!round || !startsAt) {
          return { error: "interview_fields_required" };
        }
        initialInterview = {
          round,
          startsAt,
          locationOrLink: draft.interviewLocationOrLink.trim(),
        };
      }

      return {
        payload,
        initialInterview,
        moveToInterviewStatus: draft.includeInterview && draft.moveToInterviewStatus,
      };
    }

    case "change_status": {
      const payload: Record<string, unknown> = { status: draft.status };
      if (draft.appliedDate.trim()) {
        payload.appliedDate = draft.appliedDate.trim();
      }
      return { payload };
    }

    case "update_application": {
      const orig = proposal.payload ?? {};
      const payload: Record<string, unknown> = {};
      const sMin = parseOptionalInt(draft.salaryMin);
      const sMax = parseOptionalInt(draft.salaryMax);
      if (sMin === "invalid" || sMax === "invalid") {
        return { error: "invalid_salary" };
      }
      if (sMin !== null && sMax !== null && sMin > sMax) {
        return { error: "invalid_salary_range" };
      }

      const dateKeys = ["deadlineDate", "appliedDate", "followUpDate"] as const;
      for (const k of dateKeys) {
        const val = draft[k].trim();
        if (val) payload[k] = val;
        else if (k in orig) payload[k] = null;
      }
      const strKeys = ["channel", "location", "notes"] as const;
      for (const k of strKeys) {
        const val = k === "notes" ? draft[k] : draft[k].trim();
        if (val !== "" || k in orig) payload[k] = val;
      }
      if (sMin !== null) payload.salaryMin = sMin;
      if (sMax !== null) payload.salaryMax = sMax;

      if (Object.keys(payload).length === 0) {
        return { error: "no_fields_to_update" };
      }
      return { payload };
    }

    case "add_interview": {
      const round = draft.interviewRound.trim();
      const startsAt = bangkokLocalInputToUtcIso(draft.interviewStartsAtLocal);
      if (!round || !startsAt) {
        return { error: "interview_fields_required" };
      }
      const payload: Record<string, unknown> = { round, startsAt };
      if (draft.interviewLocationOrLink.trim()) {
        payload.locationOrLink = draft.interviewLocationOrLink.trim();
      }
      return { payload };
    }

    case "update_interview": {
      const orig = proposal.payload ?? {};
      const payload: Record<string, unknown> = {};
      if (draft.interviewRound.trim() || "round" in orig) {
        const round = draft.interviewRound.trim();
        if (!round) return { error: "interview_fields_required" };
        payload.round = round;
      }
      if (draft.interviewStartsAtLocal.trim() || "startsAt" in orig) {
        const startsAt = bangkokLocalInputToUtcIso(draft.interviewStartsAtLocal);
        if (!startsAt) return { error: "interview_fields_required" };
        payload.startsAt = startsAt;
      }
      if (draft.interviewLocationOrLink.trim() || "locationOrLink" in orig) {
        payload.locationOrLink = draft.interviewLocationOrLink.trim();
      }
      if (Object.keys(payload).length === 0) {
        return { error: "no_fields_to_update" };
      }
      return { payload };
    }

    case "add_checklist_item": {
      const label = draft.label.trim();
      if (!label) {
        return { error: "label_required" };
      }
      return { payload: { label } };
    }
  }
}
