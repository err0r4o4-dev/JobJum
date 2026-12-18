import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_JOB_TYPE,
  isJobType,
  loadLastJobType,
  resolveDefaultJobType,
  saveLastJobType,
} from "./jobTypes";

function stubStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isJobType", () => {
  it("accepts all supported job types and rejects unknown values", () => {
    expect(isJobType("internship")).toBe(true);
    expect(isJobType("full_time")).toBe(true);
    expect(isJobType("part_time")).toBe(true);
    expect(isJobType("contract")).toBe(true);
    expect(isJobType("freelance")).toBe(false);
    expect(isJobType("")).toBe(false);
    expect(isJobType(null)).toBe(false);
  });
});

describe("lastJobType storage", () => {
  it("saves and loads the last used job type scoped by user id", () => {
    stubStorage();

    saveLastJobType("internship", "user-a");
    saveLastJobType("contract", "user-b");

    expect(loadLastJobType("user-a")).toBe("internship");
    expect(loadLastJobType("user-b")).toBe("contract");
    expect(loadLastJobType("user-c")).toBeNull();
  });

  it("ignores corrupted values stored in localStorage", () => {
    const store = stubStorage();
    store.set("jobjum.lastJobType.user-a", "invalid_type");

    expect(loadLastJobType("user-a")).toBeNull();
  });

  it("returns null and does not throw when localStorage is unavailable", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("storage blocked");
      },
      setItem: () => {
        throw new Error("storage blocked");
      },
    });

    expect(() => saveLastJobType("part_time", "user-a")).not.toThrow();
    expect(loadLastJobType("user-a")).toBeNull();
  });
});

describe("resolveDefaultJobType", () => {
  it("prefers stored job type over latest application and fallback", () => {
    expect(
      resolveDefaultJobType({
        stored: "part_time",
        latestApplicationJobType: "internship",
      }),
    ).toBe("part_time");
  });

  it("uses latest application job type when nothing is stored", () => {
    expect(
      resolveDefaultJobType({
        stored: null,
        latestApplicationJobType: "internship",
      }),
    ).toBe("internship");
  });

  it("falls back to full_time when neither stored nor latest application exists", () => {
    expect(resolveDefaultJobType({})).toBe(DEFAULT_JOB_TYPE);
    expect(DEFAULT_JOB_TYPE).toBe("full_time");
  });
});
