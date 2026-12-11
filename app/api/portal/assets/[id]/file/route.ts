import { NextRequest, NextResponse } from "next/server";
import { getPortalSession } from "@/lib/portal/auth";
import { fetchBlobBuffer } from "@/lib/portal/blob";
import { getAssetById } from "@/lib/portal/db";
import { convertImageBuffer } from "@/lib/portal/images";

const BROWSER_UNFRIENDLY_TYPES = new Set([
  "image/heic",
  "image/heif",
  "image/tiff",
]);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getPortalSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const asset = await getAssetById(id);
    if (!asset) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Strict tenant isolation: clients can ONLY read their own assets
    if (session.role === "client" && asset.clientId !== session.clientId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { buffer, contentType } = await fetchBlobBuffer(
      asset.blobUrl,
      asset.blobAccess
    );

    const wParam = req.nextUrl.searchParams.get("w");
    const previewParam = req.nextUrl.searchParams.get("preview") === "1";
    const requestedWidth = wParam ? parseInt(wParam, 10) : null;
    const needsBrowserConversion =
      previewParam && BROWSER_UNFRIENDLY_TYPES.has(contentType.toLowerCase());

    if (
      (requestedWidth && Number.isFinite(requestedWidth) && requestedWidth > 0) ||
      needsBrowserConversion
    ) {
      const converted = await convertImageBuffer(buffer, contentType, {
        format: "webp",
        maxWidth: requestedWidth && requestedWidth > 0 ? Math.min(requestedWidth, 2400) : 2000,
        quality: requestedWidth && requestedWidth <= 800 ? 78 : 84,
      });

      return new NextResponse(new Uint8Array(converted.buffer), {
        status: 200,
        headers: {
          "Content-Type": converted.contentType,
          "Cache-Control": "private, max-age=3600",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType || asset.contentType || "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[portal/assets/[id]/file] error:", err);
    return NextResponse.json({ error: "Failed to load image" }, { status: 500 });
  }
}

export const runtime = "nodejs";
