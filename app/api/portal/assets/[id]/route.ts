import { NextRequest, NextResponse } from "next/server";
import { getPortalSession } from "@/lib/portal/auth";
import { deleteBlobsSafely } from "@/lib/portal/blob";
import {
  deleteAssetById,
  stripAssetBlobUrl,
  updateAssetMetadata,
} from "@/lib/portal/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getPortalSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const body = await req.json();

    const scopeClientId = session.role === "client" ? session.clientId ?? "" : null;
    const updated = await updateAssetMetadata(id, scopeClientId, {
      folder: typeof body?.folder === "string" ? body.folder : undefined,
      projectTag:
        body?.projectTag === null || typeof body?.projectTag === "string"
          ? body.projectTag
          : undefined,
      pageTag:
        body?.pageTag === null || typeof body?.pageTag === "string"
          ? body.pageTag
          : undefined,
      notes:
        body?.notes === null || typeof body?.notes === "string"
          ? body.notes
          : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, asset: stripAssetBlobUrl(updated) });
  } catch (err) {
    console.error("[portal/assets/[id] PATCH] error:", err);
    return NextResponse.json({ error: "Failed to update asset" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getPortalSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;

    const scopeClientId = session.role === "client" ? session.clientId ?? "" : null;
    const deleted = await deleteAssetById(id, scopeClientId);
    if (!deleted) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    await deleteBlobsSafely([deleted.blobUrl]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[portal/assets/[id] DELETE] error:", err);
    return NextResponse.json({ error: "Failed to delete asset" }, { status: 500 });
  }
}

export const runtime = "nodejs";
