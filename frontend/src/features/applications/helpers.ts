import type { DuplicateCheckRequest, DuplicateCheckResult } from "@/features/duplicate-check/api";
import type { Application } from "./api";

export interface CompanyApplicationGroup {
  companyId: string;
  companyName: string;
  companyDomain: string | null;
  companyLogoUrl: string | null;
  items: Application[];
}

export function groupApplicationsByCompany(items: readonly Application[]): CompanyApplicationGroup[] {
  const map = new Map<string, CompanyApplicationGroup>();
  for (const item of items) {
    const existing = map.get(item.companyId);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(item.companyId, {
        companyId: item.companyId,
        companyName: item.companyName,
        companyDomain: item.companyDomain,
        companyLogoUrl: item.companyLogoUrl,
        items: [item],
      });
    }
  }
  return Array.from(map.values());
}

const INTERACTIVE_ROW_SELECTOR = 'a, button, input, select, textarea, [role="menuitem"], [role="menu"]';
const HTTP_URL_RE = /^https?:\/\/.+/i;

export function shouldNavigateRowClick(event: {
  target: unknown;
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}): boolean {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (typeof event.button === "number" && event.button !== 0) return false;
  const target = event.target as { closest?: (selector: string) => unknown } | null;
  if (target && typeof target.closest === "function" && target.closest(INTERACTIVE_ROW_SELECTOR)) {
    return false;
  }
  if (typeof window !== "undefined" && window.getSelection?.()?.toString()) {
    return false;
  }
  return true;
}

export function buildPassiveDuplicateRequest(input: {
  companyName?: string;
  url?: string;
}): DuplicateCheckRequest | null {
  const companyName = input.companyName?.trim() ?? "";
  const url = input.url?.trim() ?? "";
  if (url && HTTP_URL_RE.test(url)) {
    return {
      query: url,
      companyName: companyName || null,
    };
  }
  if (companyName.length >= 2) {
    return {
      query: companyName,
      companyName: null,
    };
  }
  return null;
}

export function shouldShowPassiveWarning(
  result: DuplicateCheckResult | undefined,
  dismissedSimilar: boolean,
): boolean {
  if (!result) return false;
  if (result.outcome === "not_found") return false;
  if (result.outcome === "similar") {
    return !dismissedSimilar && result.candidates.length > 0;
  }
  return true;
}
