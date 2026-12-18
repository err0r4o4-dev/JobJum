export type AllowedChatImageMime = "image/jpeg" | "image/png" | "image/webp";

export const ALLOWED_IMAGE_MIMES: readonly AllowedChatImageMime[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];
export const MAX_CHAT_IMAGES = 3;
export const MAX_IMAGE_DIMENSION = 1600;
export const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PREPARED_IMAGE_BYTES = 2 * 1024 * 1024;

export type ImageValidationError = "unsupported_type" | "too_large" | "read_failed";

export interface PreparedChatImage {
  id: string;
  mimeType: AllowedChatImageMime;
  dataBase64: string;
  previewUrl: string;
  name: string;
}

export function isAllowedImageMime(type: string): type is AllowedChatImageMime {
  return (ALLOWED_IMAGE_MIMES as readonly string[]).includes(type.toLowerCase());
}

export function validateImageFile(file: { type: string; size: number }): ImageValidationError | null {
  if (!isAllowedImageMime(file.type)) {
    return "unsupported_type";
  }
  if (file.size <= 0 || file.size > MAX_RAW_FILE_BYTES) {
    return "too_large";
  }
  return null;
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension = MAX_IMAGE_DIMENSION,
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

export function stripDataUrlPrefix(
  dataUrl: string,
): { mimeType: AllowedChatImageMime; dataBase64: string } | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1].toLowerCase();
  if (!isAllowedImageMime(mime)) return null;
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

export async function prepareChatImage(file: File, id: string): Promise<PreparedChatImage> {
  const err = validateImageFile(file);
  if (err) {
    throw new Error(err);
  }
  const originalDataUrl = await readFileAsDataUrl(file);
  const originalParsed = stripDataUrlPrefix(originalDataUrl);
  if (!originalParsed) {
    throw new Error("unsupported_type");
  }

  let dataUrl = originalDataUrl;
  try {
    const img = await loadImage(originalDataUrl);
    const { width, height } = computeScaledDimensions(img.naturalWidth, img.naturalHeight);
    const needsResize =
      width < img.naturalWidth ||
      height < img.naturalHeight ||
      estimateBase64Bytes(originalParsed.dataBase64) > MAX_PREPARED_IMAGE_BYTES;

    if (needsResize) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        const outMime: AllowedChatImageMime =
          originalParsed.mimeType === "image/png" && file.size <= MAX_PREPARED_IMAGE_BYTES
            ? "image/png"
            : "image/jpeg";
        dataUrl = outMime === "image/jpeg" ? canvas.toDataURL("image/jpeg", 0.85) : canvas.toDataURL("image/png");
      }
    }
  } catch {
    // Fall back to original bytes when image decoding in non-canvas environments fails
  }

  const parsed = stripDataUrlPrefix(dataUrl);
  if (!parsed) {
    throw new Error("read_failed");
  }
  if (estimateBase64Bytes(parsed.dataBase64) > MAX_PREPARED_IMAGE_BYTES) {
    throw new Error("too_large");
  }
  return {
    id,
    mimeType: parsed.mimeType,
    dataBase64: parsed.dataBase64,
    previewUrl: dataUrl,
    name: file.name || "image",
  };
}
