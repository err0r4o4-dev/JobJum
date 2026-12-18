import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CompanyLogo } from "./CompanyLogo";
import {
  companyInitials,
  companyMonogramIndex,
  domainFaviconUrl,
  isGenericTinyFavicon,
  nextLogoTier,
  resolveLogoSrc,
} from "./logoHelpers";

describe("companyInitials", () => {
  it("extracts up to 2 initials from multi-word English names", () => {
    expect(companyInitials("LINE MAN Wongnai")).toBe("LM");
    expect(companyInitials("Agoda")).toBe("AG");
    expect(companyInitials("KBTG")).toBe("KB");
  });

  it("handles Thai names and leading whitespace cleanly", () => {
    expect(companyInitials("  กสิกร บิซิเนส  ")).toBe("กบ");
    expect(companyInitials("ไทยพาณิชย์")).toBe("ไ");
  });

  it("falls back to question mark for blank names", () => {
    expect(companyInitials("   ")).toBe("?");
  });
});

describe("companyMonogramIndex", () => {
  it("returns a deterministic index in 0..5 regardless of case/spacing", () => {
    const a = companyMonogramIndex("Agoda");
    const b = companyMonogramIndex("  agoda ");
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(6);
  });
});

describe("3-tier logo state machine", () => {
  it("prefers custom logoUrl, then domain favicon, then monogram", () => {
    expect(resolveLogoSrc("custom", "/api/companies/co-1/logo?v=1", "agoda.com")).toEqual({
      tier: "custom",
      src: "/api/companies/co-1/logo?v=1",
    });
    expect(resolveLogoSrc("favicon", "/api/companies/co-1/logo?v=1", "agoda.com")).toEqual({
      tier: "favicon",
      src: domainFaviconUrl("agoda.com"),
    });
    expect(resolveLogoSrc("custom", null, "agoda.com")).toEqual({
      tier: "favicon",
      src: domainFaviconUrl("agoda.com"),
    });
    expect(resolveLogoSrc("custom", null, null)).toEqual({
      tier: "monogram",
      src: null,
    });
    expect(resolveLogoSrc("monogram", "/api/companies/co-1/logo?v=1", "agoda.com")).toEqual({
      tier: "monogram",
      src: null,
    });
  });

  it("advances tiers cleanly from custom -> favicon -> monogram", () => {
    expect(nextLogoTier("custom", "agoda.com")).toBe("favicon");
    expect(nextLogoTier("custom", null)).toBe("monogram");
    expect(nextLogoTier("favicon", "agoda.com")).toBe("monogram");
    expect(nextLogoTier("monogram", "agoda.com")).toBe("monogram");
  });

  it("detects Google generic 16px globe favicon fallback", () => {
    expect(isGenericTinyFavicon(16, 16)).toBe(true);
    expect(isGenericTinyFavicon(0, 0)).toBe(true);
    expect(isGenericTinyFavicon(64, 64)).toBe(false);
    expect(isGenericTinyFavicon(128, 128)).toBe(false);
  });
});

describe("CompanyLogo markup", () => {
  it("renders uploaded logoUrl when present", () => {
    const html = renderToStaticMarkup(
      <CompanyLogo name="Agoda" domain="agoda.com" logoUrl="/api/companies/co-1/logo?v=123" />,
    );
    expect(html).toContain('src="/api/companies/co-1/logo?v=123"');
  });

  it("renders external favicon with no-referrer when only domain is present", () => {
    const html = renderToStaticMarkup(
      <CompanyLogo name="Agoda" domain="agoda.com" logoUrl={null} />,
    );
    expect(html).toContain(`src="${domainFaviconUrl("agoda.com").replace(/&/g, "&amp;")}"`);
    expect(html).toContain('referrerPolicy="no-referrer"');
  });

  it("renders monogram initials when neither logoUrl nor domain is present", () => {
    const html = renderToStaticMarkup(
      <CompanyLogo name="Acme Corp" domain={null} logoUrl={null} />,
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("AC");
  });
});
