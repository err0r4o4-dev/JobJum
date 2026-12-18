import type { TodayResponse } from "./api";

export type TodayChecklistTask = TodayResponse["pendingChecklist"][number];

export interface ChecklistGroup {
  applicationId: string;
  companyName: string;
  companyDomain: string | null;
  companyLogoUrl: string | null;
  position: string;
  items: TodayChecklistTask[];
}

export function groupChecklistByApplication(items: readonly TodayChecklistTask[]): ChecklistGroup[] {
  const map = new Map<string, ChecklistGroup>();
  for (const item of items) {
    const existing = map.get(item.applicationId);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(item.applicationId, {
        applicationId: item.applicationId,
        companyName: item.companyName,
        companyDomain: item.companyDomain,
        companyLogoUrl: item.companyLogoUrl,
        position: item.position,
        items: [item],
      });
    }
  }
  return Array.from(map.values());
}
