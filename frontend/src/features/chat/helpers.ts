import type { Schemas } from "@/shared/api/client";

export type ChatHistoryMessage = Schemas["ChatHistoryMessage"];

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ALLOWED_PROPOSAL_PATTERNS: Array<{ method: string; pattern: RegExp }> = [
  { method: "POST", pattern: /^\/applications$/ },
  { method: "POST", pattern: new RegExp(`^/applications/${UUID}/status$`, "i") },
  { method: "PATCH", pattern: new RegExp(`^/applications/${UUID}$`, "i") },
  { method: "POST", pattern: new RegExp(`^/applications/${UUID}/interviews$`, "i") },
  { method: "PATCH", pattern: new RegExp(`^/interviews/${UUID}$`, "i") },
  { method: "POST", pattern: new RegExp(`^/applications/${UUID}/checklist-items$`, "i") },
];

export function isSafeProposalEndpoint(method: string, endpoint: string): boolean {
  return ALLOWED_PROPOSAL_PATTERNS.some((rule) => rule.method === method && rule.pattern.test(endpoint));
}

export function buildHistoryForRequest(messages: ChatHistoryMessage[]): ChatHistoryMessage[] {
  return messages
    .filter((m) => m.content.trim() !== "")
    .slice(-12);
}
