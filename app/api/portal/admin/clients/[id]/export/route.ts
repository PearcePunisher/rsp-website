import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { getPortalSession } from "@/lib/portal/auth";
import { fetchBlobBuffer } from "@/lib/portal/blob";
import { getClientById, listClientAssets } from "@/lib/portal/db";
import { buildExportFilename, convertImageBuffer } from "@/lib/portal/images";
import type { ExportFormat, ZipExportMode } from "@/lib/portal/types";

const MAX_ZIP_ASSETS = 40;

function parseZipMode(raw: unknown): ZipExportMode {
  if (raw === "avif" || raw === "webp" || raw === "both" || raw === "original") {
    return raw;
  }
  return "both";
}

function uniqueZipPath(used: Set<string>, folder: string, filename: string): string {
  const safeFolder = folder.replace(/^\/+|\/+$/g, "") || "General";
  const basePath = `${safeFolder}/${filename}`;
  if (!used.has(basePath)) {
    used.add(basePath);
    return basePath;
  }
  const dot = filename.lastIndexOf(".");
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const ext = dot > 0 ? filename.slice(dot) : "";
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${safeFolder}/${stem}-${i}${ext}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  const fallback = `${safeFolder}/${stem}-${Date.now()}${ext}`;
  used.add(fallback);
  return fallback;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getPortalSession();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const client = await getClientById(id);
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const mode = parseZipMode(body?.format);
    const maxWidth =
      typeof body?.maxWidth === "number" && Number.isFinite(body.maxWidth) && body.maxWidth > 0
        ? body.maxWidth
        : null;
    const quality =
      typeof body?.quality === "number" && Number.isFinite(body.quality)
        ? body.quality
        : null;
    const assetIds = Array.isArray(body?.assetIds)
      ? body.assetIds.filter((v: unknown): v is string => typeof v === "string" && v.length > 0)
      : null;

    const assets = await listClientAssets({
      clientId: client.id,
      ids: assetIds && assetIds.length > 0 ? assetIds : null,
      folder: typeof body?.folder === "string" ? body.folder : null,
      projectTag: typeof body?.projectTag === "string" ? body.projectTag : null,
      pageTag: typeof body?.pageTag === "string" ? body.pageTag : null,
    });

    if (assets.length === 0) {
      return NextResponse.json(
        { error: "No matching photos found to export." },
        { status: 400 }
      );
    }

    if (assets.length > MAX_ZIP_ASSETS) {
      return NextResponse.json(
        {
          error: `Please export up to ${MAX_ZIP_ASSETS} photos at a time (currently ${assets.length}). Filter by folder or select a subset.`,
        },
        { status: 400 }
      );
    }

    const zip = new JSZip();
    const usedPaths = new Set<string>();
    const targetFormats: ExportFormat[] =
      mode === "both" ? ["avif", "webp"] : [mode];

    // Process sequentially in small batches of 3 to keep memory bounded in serverless
    const CONCURRENCY = 3;
    for (let i = 0; i < assets.length; i += CONCURRENCY) {
      const batch = assets.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (asset) => {
          const { buffer, contentType } = await fetchBlobBuffer(
            asset.blobUrl,
            asset.blobAccess
          );
          const outputs: Array<{ folder: string; filename: string; data: Buffer }> = [];
          for (const fmt of targetFormats) {
            const converted = await convertImageBuffer(buffer, contentType, {
              format: fmt,
              maxWidth,
              quality,
            });
            outputs.push({
              folder: asset.folder || "General",
              filename: buildExportFilename(asset.originalFilename, fmt, contentType),
              data: converted.buffer,
            });
          }
          return outputs;
        })
      );

      for (const itemOutputs of results) {
        for (const out of itemOutputs) {
          const zipPath = uniqueZipPath(usedPaths, out.folder, out.filename);
          zip.file(zipPath, out.data, { compression: "STORE" });
        }
      }
    }

    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "STORE",
    });

    const zipName = `${client.slug}-${mode === "both" ? "avif-webp" : mode}.zip`;
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${zipName}"`,
        "Content-Length": String(zipBuffer.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("[portal/admin/clients/[id]/export POST] error:", err);
    return NextResponse.json(
      { error: "Failed to build ZIP export." },
      { status: 500 }
    );
  }
}

export const runtime = "nodejs";
export const maxDuration = 60;
