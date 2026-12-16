import { describe, expect, it } from "vitest";
import { formatDate, formatTimestamp, todayBangkok } from "./dates";

describe("formatDate", () => {
  it("formats YYYY-MM-DD in Christian Era for Thai and English", () => {
    expect(formatDate("2025-04-24", "th")).toBe("24 เม.ย. 2025");
    expect(formatDate("2025-04-24", "en")).toBe("24 Apr 2025");
    expect(formatDate("2026-12-01", "th")).toBe("1 ธ.ค. 2026");
    expect(formatDate("2026-01-05", "en")).toBe("5 Jan 2026");
  });

  it("returns empty string for null or invalid input", () => {
    expect(formatDate(null, "th")).toBe("");
    expect(formatDate(undefined, "en")).toBe("");
    expect(formatDate("bad", "th")).toBe("");
  });
});

describe("formatTimestamp", () => {
  it("converts UTC timestamp to Asia/Bangkok date in Christian Era", () => {
    // 2026-12-17T17:30:00Z = 2026-12-18 00:30 ที่กรุงเทพ
    expect(formatTimestamp("2026-12-17T17:30:00Z", "th")).toBe("18 ธ.ค. 2026");
    expect(formatTimestamp("2026-12-17T17:30:00Z", "en")).toBe("18 Dec 2026");
    expect(formatTimestamp("2026-12-17T16:59:00Z", "th")).toBe("17 ธ.ค. 2026");
  });
});

describe("todayBangkok", () => {
  it("computes YYYY-MM-DD in Asia/Bangkok", () => {
    expect(todayBangkok(new Date("2026-12-17T16:59:59Z"))).toBe("2026-12-17");
    expect(todayBangkok(new Date("2026-12-17T17:00:00Z"))).toBe("2026-12-18");
  });
});
