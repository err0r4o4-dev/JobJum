import { describe, expect, it } from "vitest";
import {
  computeLogoDimensions,
  MAX_LOGO_DIMENSION,
  MAX_LOGO_RAW_BYTES,
  stripLogoDataUrl,
  validateLogoFile,
} from "./logoImage";

describe("validateLogoFile", () => {
  it("accepts PNG, JPEG, and WebP within raw size limit", () => {
    expect(validateLogoFile({ type: "image/png", size: 1024 })).toBeNull();
    expect(validateLogoFile({ type: "image/jpeg", size: 2048 })).toBeNull();
    expect(validateLogoFile({ type: "image/webp", size: 512 })).toBeNull();
  });

  it("rejects SVG and other unsupported MIME types", () => {
    expect(validateLogoFile({ type: "image/svg+xml", size: 100 })).toBe("unsupported_type");
    expect(validateLogoFile({ type: "application/pdf", size: 100 })).toBe("unsupported_type");
  });

  it("rejects empty or oversized raw files", () => {
    expect(validateLogoFile({ type: "image/png", size: 0 })).toBe("too_large");
    expect(validateLogoFile({ type: "image/png", size: MAX_LOGO_RAW_BYTES + 1 })).toBe("too_large");
  });
});

describe("computeLogoDimensions", () => {
  it("keeps smaller images untouched", () => {
    expect(computeLogoDimensions(128, 96)).toEqual({ width: 128, height: 96 });
  });

  it("scales larger images down proportionally to MAX_LOGO_DIMENSION", () => {
    expect(computeLogoDimensions(1024, 512)).toEqual({
      width: MAX_LOGO_DIMENSION,
      height: MAX_LOGO_DIMENSION / 2,
    });
    expect(computeLogoDimensions(400, 800)).toEqual({
      width: MAX_LOGO_DIMENSION / 2,
      height: MAX_LOGO_DIMENSION,
    });
  });
});

describe("stripLogoDataUrl", () => {
  it("extracts mimeType and base64 for allowed image types", () => {
    expect(stripLogoDataUrl("data:image/png;base64,iVBORw0KGgo=")).toEqual({
      mimeType: "image/png",
      dataBase64: "iVBORw0KGgo=",
    });
  });

  it("rejects SVG data URLs", () => {
    expect(stripLogoDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
  });
});
