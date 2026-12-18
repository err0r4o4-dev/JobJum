import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { applicationsKeys } from "@/features/applications/api";
import { api, type Schemas } from "@/shared/api/client";
import { isJobType, saveLastJobType } from "@/shared/lib/jobTypes";
import { isSafeProposalEndpoint } from "./helpers";

export type ChatUsage = Schemas["ChatUsage"];
export type ChatResponse = Schemas["ChatResponse"];
export type ChatRequest = Schemas["ChatRequest"];
export type ChatImageInput = Schemas["ChatImageInput"];
export type ChatProposedChange = Schemas["ChatProposedChange"];
export type ChatApplicationLink = Schemas["ChatApplicationLink"];
export type ChatSource = Schemas["ChatSource"];

export const chatKeys = {
  usage: ["chat", "usage"] as const,
};

export interface ApplyProposalInput {
  proposal: ChatProposedChange;
  payload: Record<string, unknown>;
  initialInterview?: {
    round: string;
    startsAt: string;
    locationOrLink: string;
  };
  moveToInterviewStatus?: boolean;
  createdApplicationId?: string;
}

export interface ApplyProposalResult {
  createdApplicationId?: string;
}

export class PartialProposalError extends Error {
  createdApplicationId: string;
  constructor(message: string, createdApplicationId: string) {
    super(message);
    this.name = "PartialProposalError";
    this.createdApplicationId = createdApplicationId;
  }
}

export function useChatUsage(enabled: boolean) {
  return useQuery({
    queryKey: chatKeys.usage,
    queryFn: () => api<ChatUsage>("/chat/usage"),
    enabled,
  });
}

export function useSendChatMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ChatRequest) => api<ChatResponse>("/chat", { method: "POST", body }),
    onSuccess: (data) => {
      qc.setQueryData(chatKeys.usage, data.usage);
    },
  });
}

export function useApplyProposedChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ApplyProposalInput): Promise<ApplyProposalResult> => {
      const { proposal, payload, initialInterview, moveToInterviewStatus, createdApplicationId } = input;
      if (!isSafeProposalEndpoint(proposal.method, proposal.endpoint)) {
        throw new Error("Unsupported proposed action");
      }

      if (proposal.action === "create_application") {
        let appId = createdApplicationId;
        if (!appId) {
          const created = await api<{ id: string; jobType?: unknown }>("/applications", {
            method: "POST",
            body: payload,
          });
          appId = created.id;
          if (isJobType(created.jobType)) {
            saveLastJobType(created.jobType, qc.getQueryData<Schemas["Me"]>(["me"])?.id);
          }
        }
        if (initialInterview) {
          try {
            await api<unknown>(`/applications/${appId}/interviews`, {
              method: "POST",
              body: initialInterview,
            });
            if (moveToInterviewStatus) {
              await api<unknown>(`/applications/${appId}/status`, {
                method: "POST",
                body: { status: "interview" },
              });
            }
          } catch (err) {
            throw new PartialProposalError(
              err instanceof Error ? err.message : "Interview creation failed",
              appId,
            );
          }
        }
        return { createdApplicationId: appId };
      }

      await api<unknown>(proposal.endpoint, {
        method: proposal.method,
        body: payload,
      });
      return {};
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.all });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
    onError: (err) => {
      if (err instanceof PartialProposalError) {
        void qc.invalidateQueries({ queryKey: applicationsKeys.all });
        void qc.invalidateQueries({ queryKey: ["today"] });
        void qc.invalidateQueries({ queryKey: ["calendar"] });
      }
    },
  });
}
