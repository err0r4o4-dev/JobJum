import { describe, expect, it } from "vitest";
import {
  ALLOWED_IMAGE_MIMES,
  computeScaledDimensions,
  MAX_CHAT_IMAGES,
  MAX_IMAGE_DIMENSION,
  stripDataUrlPrefix,
  validateImageFile,
} from "./imageUpload";

describe("chat imageUpload helpers", () => {
  it("accepts JPEG, PNG, and WebP files and rejects SVG or oversized files", () => {
    expect(MAX_CHAT_IMAGES).toBe(3);
    expect(ALLOWED_IMAGE_MIMES).toEqual(["image/jpeg", "image/png", "image/webp"]);

    expect(validateImageFile({ type: "image/png", size: 500_000 })).toBeNull();
    expect(validateImageFile({ type: "image/jpeg", size: 1_500_000 })).toBeNull();
    expect(validateImageFile({ type: "image/webp", size: 200_000 })).toBeNull();

    expect(validateImageFile({ type: "image/svg+xml", size: 1000 })).toBe("unsupported_type");
    expect(validateImageFile({ type: "application/pdf", size: 1000 })).toBe("unsupported_type");
    expect(validateImageFile({ type: "image/png", size: 15 * 1024 * 1024 })).toBe("too_large");
  });

  it("scales dimensions down to MAX_IMAGE_DIMENSION while keeping aspect ratio", () => {
    expect(computeScaledDimensions(800, 600)).toEqual({ width: 800, height: 600 });
    expect(computeScaledDimensions(3200, 1600)).toEqual({
      width: MAX_IMAGE_DIMENSION,
      height: MAX_IMAGE_DIMENSION / 2,
    });
    expect(computeScaledDimensions(1000, 2000)).toEqual({
      width: MAX_IMAGE_DIMENSION / 2,
      height: MAX_IMAGE_DIMENSION,
    });
  });

  it("extracts mimeType and raw base64 from data URLs", () => {
    expect(stripDataUrlPrefix("data:image/jpeg;base64,ABC123==")).toEqual({
      mimeType: "image/jpeg",
      dataBase64: "ABC123==",
    });
    expect(stripDataUrlPrefix("data:image/png;base64,iVBORw0KGgo=")).toEqual({
      mimeType: "image/png",
      dataBase64: "iVBORw0KGgo=",
    });
    expect(stripDataUrlPrefix("invalid")).toBeNull();
  });
});
