import { NextRequest, NextResponse } from "next/server";
import { getPortalSession } from "@/lib/portal/auth";
import { fetchBlobBuffer } from "@/lib/portal/blob";
import { getAssetById } from "@/lib/portal/db";
import { buildExportFilename, convertImageBuffer } from "@/lib/portal/images";
import type { ExportFormat } from "@/lib/portal/types";

function parseFormat(raw: string | null): ExportFormat {
  if (raw === "avif") return "avif";
  if (raw === "webp") return "webp";
  if (raw === "original") return "original";
  return "webp";
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getPortalSession();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const asset = await getAssetById(id);
    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    const params = req.nextUrl.searchParams;
    const format = parseFormat(params.get("format"));
    const maxWidthParam = params.get("maxWidth");
    const qualityParam = params.get("quality");
    const isProbe = params.get("probe") === "1";

    const maxWidth = maxWidthParam ? parseInt(maxWidthParam, 10) : null;
    const quality = qualityParam ? parseInt(qualityParam, 10) : null;

    const { buffer: originalBuffer, contentType } = await fetchBlobBuffer(
      asset.blobUrl,
      asset.blobAccess
    );

    const converted = await convertImageBuffer(originalBuffer, contentType, {
      format,
      maxWidth: maxWidth && Number.isFinite(maxWidth) ? maxWidth : null,
      quality: quality && Number.isFinite(quality) ? quality : null,
    });

    const filename = buildExportFilename(
      asset.originalFilename,
      format,
      contentType
    );

    if (isProbe) {
      const originalBytes = originalBuffer.length;
      const convertedBytes = converted.buffer.length;
      const savingsPercent =
        originalBytes > 0
          ? Math.round(((originalBytes - convertedBytes) / originalBytes) * 100)
          : 0;
      return NextResponse.json({
        ok: true,
        format,
        filename,
        originalBytes,
        convertedBytes,
        savingsPercent,
        width: converted.width,
        height: converted.height,
        contentType: converted.contentType,
      });
    }

    return new NextResponse(new Uint8Array(converted.buffer), {
      status: 200,
      headers: {
        "Content-Type": converted.contentType,
        "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
        "Content-Length": String(converted.buffer.length),
        "X-Original-Bytes": String(originalBuffer.length),
        "X-Converted-Bytes": String(converted.buffer.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("[portal/admin/assets/[id]/download] error:", err);
    return NextResponse.json(
      { error: "Failed to convert and download image." },
      { status: 500 }
    );
  }
}

export const runtime = "nodejs";
export const maxDuration = 60;
