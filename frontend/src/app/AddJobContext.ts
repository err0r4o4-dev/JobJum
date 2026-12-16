import { createContext, useContext } from "react";
import type { CheckContinuePayload } from "@/features/duplicate-check/DuplicateCheckPanel";

interface AddJobContextValue {
  openAddJob: (prefill?: CheckContinuePayload) => void;
}

export const AddJobContext = createContext<AddJobContextValue>({
  openAddJob: () => {},
});

export function useAddJob() {
  return useContext(AddJobContext);
}
