import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api/client";
import { mapDomainErrorKey, mapLogoUploadErrorKey } from "./logoHelpers";

describe("CompanyLogoDialog error mappers", () => {
  it("maps domain API errors to user-facing i18n keys", () => {
    expect(mapDomainErrorKey(new ApiError(409, "conflict", "duplicate"))).toBe("companyLogo.errorDomainConflict");
    expect(mapDomainErrorKey(new ApiError(400, "invalid_request", "bad"))).toBe("companyLogo.errorDomainInvalid");
    expect(mapDomainErrorKey(new Error("network"))).toBe("common.saveFailed");
  });

  it("maps client and API upload errors to user-facing i18n keys", () => {
    expect(mapLogoUploadErrorKey(new Error("unsupported_type"))).toBe("companyLogo.errorUnsupportedType");
    expect(mapLogoUploadErrorKey(new Error("too_large"))).toBe("companyLogo.errorTooLarge");
    expect(mapLogoUploadErrorKey(new Error("read_failed"))).toBe("companyLogo.errorReadFailed");
    expect(mapLogoUploadErrorKey(new ApiError(415, "unsupported_media_type", ""))).toBe(
      "companyLogo.errorUnsupportedType",
    );
    expect(mapLogoUploadErrorKey(new ApiError(413, "too_large", ""))).toBe("companyLogo.errorTooLarge");
    expect(mapLogoUploadErrorKey(new Error("other"))).toBe("common.saveFailed");
  });
});
