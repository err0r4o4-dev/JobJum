import { useState } from "react";
import { cn } from "@/shared/lib/cn";
import {
  companyInitials,
  companyMonogramIndex,
  isGenericTinyFavicon,
  type LogoTier,
  nextLogoTier,
  resolveLogoSrc,
} from "./logoHelpers";

export type CompanyLogoSize = "xs" | "sm" | "md" | "lg";

export interface CompanyLogoProps {
  name: string;
  domain?: string | null;
  logoUrl?: string | null;
  size?: CompanyLogoSize;
  className?: string;
}

const AVATAR_TONES = [
  "bg-avatar-0-bg text-avatar-0-fg",
  "bg-avatar-1-bg text-avatar-1-fg",
  "bg-avatar-2-bg text-avatar-2-fg",
  "bg-avatar-3-bg text-avatar-3-fg",
  "bg-avatar-4-bg text-avatar-4-fg",
  "bg-avatar-5-bg text-avatar-5-fg",
] as const;

const SIZE_CLASSES: Record<CompanyLogoSize, string> = {
  xs: "size-6 rounded-md text-[10px]",
  sm: "size-8 rounded-lg text-xs",
  md: "size-10 rounded-xl text-sm",
  lg: "size-14 rounded-2xl text-lg",
};

export function CompanyLogo({
  name,
  domain,
  logoUrl,
  size = "sm",
  className,
}: CompanyLogoProps) {
  const sourceKey = `${logoUrl ?? ""}\0${domain ?? ""}`;
  const [fallback, setFallback] = useState<{ key: string; tier: LogoTier }>({
    key: sourceKey,
    tier: "custom",
  });

  const activePreference: LogoTier = fallback.key === sourceKey ? fallback.tier : "custom";
  const resolved = resolveLogoSrc(activePreference, logoUrl, domain);
  const tone = AVATAR_TONES[companyMonogramIndex(name)];

  const advance = () => {
    setFallback({ key: sourceKey, tier: nextLogoTier(resolved.tier, domain) });
  };

  if (resolved.src) {
    return (
      <span
        aria-hidden
        className={cn(
          "inline-flex shrink-0 items-center justify-center overflow-hidden border border-border/80 bg-surface p-0.5 shadow-xs",
          SIZE_CLASSES[size],
          className,
        )}
      >
        <img
          src={resolved.src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy={resolved.tier === "favicon" ? "no-referrer" : undefined}
          onError={advance}
          onLoad={
            resolved.tier === "favicon"
              ? (e) => {
                  if (isGenericTinyFavicon(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)) {
                    advance();
                  }
                }
              : undefined
          }
          className="size-full rounded-[inherit] object-contain"
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center border border-border/60 font-bold tracking-tight",
        SIZE_CLASSES[size],
        tone,
        className,
      )}
    >
      {companyInitials(name)}
    </span>
  );
}
