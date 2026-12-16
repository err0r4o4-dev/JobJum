import { describe, expect, it } from "vitest";
import { en } from "./en";
import { th } from "./th";

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "string" ? [`${prefix}${k}`] : keys(v as object, `${prefix}${k}.`),
  );
}

describe("translations", () => {
  it("have the same keys in Thai and English", () => {
    expect(keys(en).sort()).toEqual(keys(th).sort());
  });
  it("have no empty strings", () => {
    for (const [name, msgs] of [["th", th], ["en", en]] as const) {
      for (const k of keys(msgs)) {
        const value = k.split(".").reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], msgs);
        expect(value, `${name}:${k}`).not.toBe("");
      }
    }
  });
});
