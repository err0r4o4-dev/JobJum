const INTERACTIVE_ROW_SELECTOR = 'a, button, input, select, textarea, [role="menuitem"], [role="menu"]';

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
