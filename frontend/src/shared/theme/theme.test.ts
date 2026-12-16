import { describe, expect, it } from "vitest";
import { resolveTheme } from "./theme";
import { resolveLocale } from "../i18n/locale";

describe("resolveTheme", () => {
  it("uses the stored choice when valid", () => {
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });
  it("falls back to the device preference", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme("purple", false)).toBe("light");
  });
});

describe("resolveLocale", () => {
  it("prefers the stored language", () => {
    expect(resolveLocale("en", "th-TH")).toBe("en");
  });
  it("uses the browser language when nothing is stored", () => {
    expect(resolveLocale(null, "en-US")).toBe("en");
  });
  it("defaults to Thai", () => {
    expect(resolveLocale(null, "fr-FR")).toBe("th");
    expect(resolveLocale("de", undefined)).toBe("th");
  });
});
