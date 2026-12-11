import { del, get } from "@vercel/blob";
import type { BlobAccessMode } from "./types";

export function getBlobAccessMode(): BlobAccessMode {
  return process.env.PORTAL_BLOB_ACCESS?.trim().toLowerCase() === "public"
    ? "public"
    : "private";
}

export function isBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

export async function fetchBlobBuffer(
  blobUrl: string,
  access: BlobAccessMode
): Promise<{ buffer: Buffer; contentType: string }> {
  const result = await get(blobUrl, { access });
  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new Error("Blob not found");
  }
  const reader = result.stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return {
    buffer: Buffer.concat(chunks),
    contentType: result.blob.contentType || "application/octet-stream",
  };
}

export async function deleteBlobsSafely(urls: string[]): Promise<void> {
  const valid = urls.filter((u) => typeof u === "string" && u.length > 0);
  if (valid.length === 0) return;
  try {
    await del(valid);
  } catch (err) {
    console.error("[portal/blob] Failed to delete blobs:", err);
  }
}
