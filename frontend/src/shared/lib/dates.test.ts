import { describe, expect, it } from "vitest";
import { diffDays, formatDate, formatTime, formatTimestamp, todayBangkok } from "./dates";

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

describe("diffDays", () => {
  it("returns exact signed calendar-day difference between YYYY-MM-DD dates", () => {
    expect(diffDays("2026-12-19", "2026-12-19")).toBe(0);
    expect(diffDays("2026-12-19", "2026-12-20")).toBe(1);
    expect(diffDays("2026-12-19", "2026-12-22")).toBe(3);
    expect(diffDays("2026-12-10", "2026-12-19")).toBe(9);
    expect(diffDays("2026-12-20", "2026-12-19")).toBe(-1);
    expect(diffDays("2026-12-31", "2027-01-02")).toBe(2);
  });

  it("returns null for invalid dates", () => {
    expect(diffDays("bad", "2026-12-19")).toBeNull();
    expect(diffDays("2026-12-19", "bad")).toBeNull();
    expect(diffDays(null, "2026-12-19")).toBeNull();
  });
});

describe("formatTime", () => {
  it("formats UTC timestamp as HH:mm in Asia/Bangkok", () => {
    expect(formatTime("2026-12-19T07:30:00Z")).toBe("14:30");
    expect(formatTime("2026-12-19T17:05:00Z")).toBe("00:05");
  });

  it("returns empty string for null or invalid input", () => {
    expect(formatTime(null)).toBe("");
    expect(formatTime(undefined)).toBe("");
    expect(formatTime("invalid")).toBe("");
  });
});
