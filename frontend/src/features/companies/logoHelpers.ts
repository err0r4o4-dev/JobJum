import { ApiError } from "@/shared/api/client";

export type LogoTier = "custom" | "favicon" | "monogram";

export const AVATAR_TONE_COUNT = 6;

const LATIN_WORD = /^[A-Za-z0-9]/;

export function domainFaviconUrl(domain: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
}

export function companyInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length >= 2) {
    const first = Array.from(words[0])[0] ?? "";
    const second = Array.from(words[1])[0] ?? "";
    return (first + second).toUpperCase();
  }
  const chars = Array.from(words[0]);
  if (LATIN_WORD.test(words[0])) {
    return chars.slice(0, 2).join("").toUpperCase();
  }
  return (chars[0] ?? "?").toUpperCase();
}

export function companyMonogramIndex(name: string): number {
  const key = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_TONE_COUNT;
}

export function resolveLogoSrc(
  preferredTier: LogoTier,
  logoUrl: string | null | undefined,
  domain: string | null | undefined,
): { tier: LogoTier; src: string | null } {
  const cleanLogo = logoUrl?.trim() || null;
  const cleanDomain = domain?.trim() || null;

  if (preferredTier === "custom" && cleanLogo) {
    return { tier: "custom", src: cleanLogo };
  }
  if (preferredTier !== "monogram" && cleanDomain) {
    return { tier: "favicon", src: domainFaviconUrl(cleanDomain) };
  }
  return { tier: "monogram", src: null };
}

export function nextLogoTier(currentTier: LogoTier, domain: string | null | undefined): LogoTier {
  if (currentTier === "custom" && domain?.trim()) {
    return "favicon";
  }
  return "monogram";
}

export function isGenericTinyFavicon(naturalWidth: number, naturalHeight: number): boolean {
  return naturalWidth <= 16 && naturalHeight <= 16;
}

export function mapDomainErrorKey(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 409) return "companyLogo.errorDomainConflict";
    if (err.status === 400) return "companyLogo.errorDomainInvalid";
  }
  return "common.saveFailed";
}

export function mapLogoUploadErrorKey(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 415) return "companyLogo.errorUnsupportedType";
    if (err.status === 413) return "companyLogo.errorTooLarge";
    return "common.saveFailed";
  }
  if (err instanceof Error) {
    if (err.message === "unsupported_type") return "companyLogo.errorUnsupportedType";
    if (err.message === "too_large") return "companyLogo.errorTooLarge";
    if (err.message === "read_failed") return "companyLogo.errorReadFailed";
  }
  return "common.saveFailed";
}
