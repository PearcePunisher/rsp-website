import { NextRequest, NextResponse } from "next/server";
import { head } from "@vercel/blob";
import { getPortalSession } from "@/lib/portal/auth";
import { getBlobAccessMode } from "@/lib/portal/blob";
import {
  createAsset,
  getClientById,
  listClientAssets,
  stripAssetBlobUrl,
} from "@/lib/portal/db";

export async function GET(req: NextRequest) {
  try {
    const session = await getPortalSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const params = req.nextUrl.searchParams;
    let clientId: string;
    if (session.role === "client") {
      if (!session.clientId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      clientId = session.clientId;
    } else {
      const requested = params.get("clientId")?.trim();
      if (!requested) {
        return NextResponse.json(
          { error: "clientId is required for admin listing" },
          { status: 400 }
        );
      }
      clientId = requested;
    }

    const records = await listClientAssets({
      clientId,
      folder: params.get("folder"),
      projectTag: params.get("project"),
      pageTag: params.get("page"),
      search: params.get("q"),
    });

    return NextResponse.json({
      assets: records.map(stripAssetBlobUrl),
    });
  } catch (err) {
    console.error("[portal/assets GET] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getPortalSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    let targetClientId: string;
    if (session.role === "client") {
      if (!session.clientId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const client = await getClientById(session.clientId);
      if (!client || !client.isActive) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      targetClientId = client.id;
    } else {
      const requested = typeof body?.clientId === "string" ? body.clientId.trim() : "";
      if (!requested) {
        return NextResponse.json({ error: "clientId is required" }, { status: 400 });
      }
      const client = await getClientById(requested);
      if (!client) {
        return NextResponse.json({ error: "Client not found" }, { status: 404 });
      }
      targetClientId = client.id;
    }

    const blobUrl = typeof body?.blobUrl === "string" ? body.blobUrl.trim() : "";
    const originalFilename =
      typeof body?.originalFilename === "string" ? body.originalFilename.trim() : "";

    if (!blobUrl || !blobUrl.startsWith("https://")) {
      return NextResponse.json({ error: "Invalid blob URL." }, { status: 400 });
    }

    // Verify blob exists in our configured Vercel Blob store and enforce client prefix isolation
    const verified = await head(blobUrl);
    const expectedPrefix = `portal/${targetClientId}/`;
    if (!verified.pathname.startsWith(expectedPrefix)) {
      return NextResponse.json(
        { error: "Blob path does not belong to this client." },
        { status: 403 }
      );
    }

    const width =
      typeof body?.width === "number" && Number.isFinite(body.width) && body.width > 0
        ? Math.round(body.width)
        : null;
    const height =
      typeof body?.height === "number" && Number.isFinite(body.height) && body.height > 0
        ? Math.round(body.height)
        : null;

    const created = await createAsset({
      clientId: targetClientId,
      blobUrl: verified.url,
      blobPathname: verified.pathname,
      blobAccess: getBlobAccessMode(),
      originalFilename: originalFilename || verified.pathname.split("/").pop() || "photo",
      contentType:
        verified.contentType ||
        (typeof body?.contentType === "string" ? body.contentType : "image/jpeg"),
      sizeBytes: verified.size,
      width,
      height,
      folder: typeof body?.folder === "string" ? body.folder : "General",
      projectTag: typeof body?.projectTag === "string" ? body.projectTag : null,
      pageTag: typeof body?.pageTag === "string" ? body.pageTag : null,
      notes: typeof body?.notes === "string" ? body.notes : null,
    });

    return NextResponse.json({ ok: true, asset: stripAssetBlobUrl(created) });
  } catch (err) {
    console.error("[portal/assets POST] error:", err);
    return NextResponse.json(
      { error: "Failed to save uploaded photo metadata." },
      { status: 500 }
    );
  }
}

export const runtime = "nodejs";
