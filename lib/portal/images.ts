import sharp from "sharp";
import { sanitizeFilename, type ExportFormat } from "./types";

export interface ConvertOptions {
  format: ExportFormat;
  maxWidth?: number | null;
  quality?: number | null;
}

export interface ConvertResult {
  buffer: Buffer;
  contentType: string;
  extension: string;
  width: number | null;
  height: number | null;
}

function clampQuality(q: number | null | undefined, fallback: number): number {
  if (typeof q !== "number" || !Number.isFinite(q)) return fallback;
  return Math.min(100, Math.max(20, Math.round(q)));
}

function clampWidth(w: number | null | undefined): number | null {
  if (typeof w !== "number" || !Number.isFinite(w) || w <= 0) return null;
  return Math.min(6000, Math.max(64, Math.round(w)));
}

export async function convertImageBuffer(
  input: Buffer,
  originalContentType: string,
  options: ConvertOptions
): Promise<ConvertResult> {
  const maxWidth = clampWidth(options.maxWidth);

  if (options.format === "original" && !maxWidth) {
    let width: number | null = null;
    let height: number | null = null;
    try {
      const meta = await sharp(input).metadata();
      width = meta.width ?? null;
      height = meta.height ?? null;
    } catch {
      // Non-fatal if sharp cannot read metadata for an exotic image
    }
    const ext = extensionFromContentType(originalContentType);
    return {
      buffer: input,
      contentType: originalContentType || "application/octet-stream",
      extension: ext,
      width,
      height,
    };
  }

  // Auto-orient from EXIF before resizing or encoding
  let pipeline = sharp(input, { failOn: "none" }).rotate();

  if (maxWidth) {
    pipeline = pipeline.resize({
      width: maxWidth,
      withoutEnlargement: true,
      fit: "inside",
    });
  }

  if (options.format === "avif") {
    const quality = clampQuality(options.quality, 62);
    const { data, info } = await pipeline
      .avif({ quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: data,
      contentType: "image/avif",
      extension: "avif",
      width: info.width,
      height: info.height,
    };
  }

  if (options.format === "webp") {
    const quality = clampQuality(options.quality, 82);
    const { data, info } = await pipeline
      .webp({ quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: data,
      contentType: "image/webp",
      extension: "webp",
      width: info.width,
      height: info.height,
    };
  }

  // Resized original fallback (defaults to webp for thumbnails)
  const { data, info } = await pipeline
    .webp({ quality: clampQuality(options.quality, 80), effort: 3 })
    .toBuffer({ resolveWithObject: true });
  return {
    buffer: data,
    contentType: "image/webp",
    extension: "webp",
    width: info.width,
    height: info.height,
  };
}

export function extensionFromContentType(contentType: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes("jpeg") || ct.includes("jpg")) return "jpg";
  if (ct.includes("png")) return "png";
  if (ct.includes("webp")) return "webp";
  if (ct.includes("avif")) return "avif";
  if (ct.includes("gif")) return "gif";
  if (ct.includes("tiff")) return "tiff";
  if (ct.includes("heic")) return "heic";
  if (ct.includes("heif")) return "heif";
  return "bin";
}

export function buildExportFilename(
  originalFilename: string,
  format: ExportFormat,
  originalContentType?: string
): string {
  const safe = sanitizeFilename(originalFilename);
  if (format === "original") {
    return safe;
  }
  const stem = safe.replace(/\.[^.]+$/, "") || "image";
  const ext = format === "avif" ? "avif" : format === "webp" ? "webp" : extensionFromContentType(originalContentType || "");
  return `${stem}.${ext}`;
}
