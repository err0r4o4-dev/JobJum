export type AllowedLogoMime = "image/png" | "image/jpeg" | "image/webp";

export const ALLOWED_LOGO_MIMES: readonly AllowedLogoMime[] = [
  "image/png",
  "image/jpeg",
  "image/webp",
];
export const MAX_LOGO_DIMENSION = 256;
export const MAX_LOGO_RAW_BYTES = 5 * 1024 * 1024;
export const MAX_LOGO_UPLOAD_BYTES = 128 * 1024;

export type LogoValidationError = "unsupported_type" | "too_large" | "read_failed";

export interface PreparedLogoImage {
  mimeType: AllowedLogoMime;
  dataBase64: string;
  previewUrl: string;
}

export function isAllowedLogoMime(type: string): type is AllowedLogoMime {
  return (ALLOWED_LOGO_MIMES as readonly string[]).includes(type.toLowerCase());
}

export function validateLogoFile(file: { type: string; size: number }): LogoValidationError | null {
  if (!isAllowedLogoMime(file.type)) {
    return "unsupported_type";
  }
  if (file.size <= 0 || file.size > MAX_LOGO_RAW_BYTES) {
    return "too_large";
  }
  return null;
}

export function computeLogoDimensions(
  width: number,
  height: number,
  maxDimension = MAX_LOGO_DIMENSION,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width, height };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function stripLogoDataUrl(
  dataUrl: string,
): { mimeType: AllowedLogoMime; dataBase64: string } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1].toLowerCase();
  if (!isAllowedLogoMime(mime)) return null;
  return { mimeType: mime, dataBase64: match[2] };
}

function estimateBase64Bytes(b64: string): number {
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("read_failed"));
    };
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("read_failed"));
    img.src = src;
  });
}

function encodeCanvasUnderLimit(
  canvas: HTMLCanvasElement,
  preferPng: boolean,
): { mimeType: AllowedLogoMime; dataBase64: string; dataUrl: string } | null {
  const candidates: Array<() => string> = [];
  if (preferPng) {
    candidates.push(() => canvas.toDataURL("image/png"));
  }
  candidates.push(
    () => canvas.toDataURL("image/webp", 0.85),
    () => canvas.toDataURL("image/jpeg", 0.85),
    () => canvas.toDataURL("image/jpeg", 0.7),
  );
  for (const encode of candidates) {
    const url = encode();
    const parsed = stripLogoDataUrl(url);
    if (parsed && estimateBase64Bytes(parsed.dataBase64) <= MAX_LOGO_UPLOAD_BYTES) {
      return { ...parsed, dataUrl: url };
    }
  }
  return null;
}

export async function prepareLogoImage(file: File): Promise<PreparedLogoImage> {
  const err = validateLogoFile(file);
  if (err) {
    throw new Error(err);
  }
  const originalDataUrl = await readFileAsDataUrl(file);
  const originalParsed = stripLogoDataUrl(originalDataUrl);
  if (!originalParsed) {
    throw new Error("unsupported_type");
  }

  let dataUrl = originalDataUrl;
  try {
    const img = await loadImage(originalDataUrl);
    const { width, height } = computeLogoDimensions(img.naturalWidth, img.naturalHeight);
    const needsResize =
      width < img.naturalWidth ||
      height < img.naturalHeight ||
      estimateBase64Bytes(originalParsed.dataBase64) > MAX_LOGO_UPLOAD_BYTES;

    if (needsResize) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        const encoded = encodeCanvasUnderLimit(canvas, originalParsed.mimeType === "image/png");
        if (encoded) {
          dataUrl = encoded.dataUrl;
        }
      }
    }
  } catch {
    // Fall back to original bytes when image decoding is unavailable
  }

  const parsed = stripLogoDataUrl(dataUrl);
  if (!parsed) {
    throw new Error("read_failed");
  }
  if (estimateBase64Bytes(parsed.dataBase64) > MAX_LOGO_UPLOAD_BYTES) {
    throw new Error("too_large");
  }
  return {
    mimeType: parsed.mimeType,
    dataBase64: parsed.dataBase64,
    previewUrl: dataUrl,
  };
}
