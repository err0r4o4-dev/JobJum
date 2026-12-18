import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, readThemeTokens } from "./contrast";

// อ่าน token จากไฟล์ CSS จริง เพื่อให้ test ตรวจค่าที่ใช้งานอยู่ ไม่ใช่สำเนา
const css = readFileSync(path.resolve(__dirname, "../../index.css"), "utf8");
const themes = readThemeTokens(css);

// [foreground, background, minimum ratio] ตาม WCAG 2.2 AA
// ข้อความปกติ 4.5:1, ขอบของช่องกรอกและ focus ring 3:1 (1.4.11)
const pairs: Array<[string, string, number]> = [
  ["text", "bg", 4.5],
  ["text", "surface", 4.5],
  ["text", "surface-raised", 4.5],
  ["text-muted", "bg", 4.5],
  ["text-muted", "surface", 4.5],
  ["text-muted", "surface-raised", 4.5],
  ["primary", "bg", 4.5],
  ["primary", "surface", 4.5],
  ["primary", "surface-raised", 4.5],
  ["primary-foreground", "primary", 4.5],
  ["cta-foreground", "cta-from", 4.5],
  ["cta-foreground", "cta-to", 4.5],
  ["text", "input-bg", 4.5],
  ["text-muted", "input-bg", 4.5],
  ["input-border", "input-bg", 3],
  ["danger", "surface", 4.5],
  ["danger-foreground", "danger", 4.5],
  ["input-border", "surface", 3],
  ["input-border", "bg", 3],
  ["ring", "bg", 3],
  ["ring", "surface", 3],
  ...(["interested", "waiting", "interview", "offer", "closed"] as const).flatMap(
    (s): Array<[string, string, number]> => [
      [`status-${s}-fg`, `status-${s}-bg`, 4.5],
      [`status-${s}-fg`, "surface", 4.5],
    ],
  ),
  ...(["deadline", "follow-up", "interview"] as const).map(
    (k): [string, string, number] => [`event-${k}`, "surface", 4.5],
  ),
  ...([0, 1, 2, 3, 4, 5] as const).map(
    (i): [string, string, number] => [`avatar-${i}-fg`, `avatar-${i}-bg`, 4.5],
  ),
];

describe("contrastRatio", () => {
  it("matches known WCAG values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });
});

describe.each(["light", "dark"] as const)("%s theme tokens", (theme) => {
  it("defines every token used in the checked pairs", () => {
    const tokens = themes[theme];
    for (const [fg, bg] of pairs) {
      expect(tokens[fg], `--color-${fg}`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tokens[bg], `--color-${bg}`).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it.each(pairs)("%s on %s passes AA (>= %s:1)", (fg, bg, min) => {
    const tokens = themes[theme];
    expect(contrastRatio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(min);
  });
});
