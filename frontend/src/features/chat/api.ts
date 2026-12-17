import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Schemas } from "@/shared/api/client";
import { applicationsKeys } from "@/features/applications/api";
import { isSafeProposalEndpoint } from "./helpers";

export type ChatUsage = Schemas["ChatUsage"];
export type ChatResponse = Schemas["ChatResponse"];
export type ChatRequest = Schemas["ChatRequest"];
export type ChatProposedChange = Schemas["ChatProposedChange"];
export type ChatApplicationLink = Schemas["ChatApplicationLink"];
export type ChatSource = Schemas["ChatSource"];

export const chatKeys = {
  usage: ["chat", "usage"] as const,
};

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
    mutationFn: async (proposal: ChatProposedChange) => {
      if (!isSafeProposalEndpoint(proposal.method, proposal.endpoint)) {
        throw new Error("Unsupported proposed action");
      }
      return api<unknown>(proposal.endpoint, {
        method: proposal.method,
        body: proposal.payload,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: applicationsKeys.all });
      void qc.invalidateQueries({ queryKey: ["today"] });
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}
