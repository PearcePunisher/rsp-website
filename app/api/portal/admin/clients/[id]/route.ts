import { NextRequest, NextResponse } from "next/server";
import { getPortalSession } from "@/lib/portal/auth";
import { deleteBlobsSafely } from "@/lib/portal/blob";
import {
  deleteClientById,
  getClientById,
  listClientAssets,
  listClientFolders,
  stripAssetBlobUrl,
  updateClientAdminSettings,
  updateClientProfile,
} from "@/lib/portal/db";

export async function GET(
  _req: NextRequest,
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

    const [folders, assetRecords] = await Promise.all([
      listClientFolders(client.id),
      listClientAssets({ clientId: client.id }),
    ]);

    return NextResponse.json({
      client,
      folders,
      assets: assetRecords.map(stripAssetBlobUrl),
    });
  } catch (err) {
    console.error("[portal/admin/clients/[id] GET] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getPortalSession();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const body = await req.json();

    let updated = await getClientById(id);
    if (!updated) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    const hasProfileUpdates = [
      "businessName",
      "contactName",
      "phone",
      "websiteUrl",
      "tagline",
      "about",
      "address",
      "hours",
      "socialLinks",
      "brandNotes",
      "generalNotes",
    ].some((key) => body?.[key] !== undefined);

    if (hasProfileUpdates) {
      updated = await updateClientProfile(id, {
        businessName: typeof body?.businessName === "string" ? body.businessName : undefined,
        contactName: typeof body?.contactName === "string" ? body.contactName : undefined,
        phone: typeof body?.phone === "string" ? body.phone : undefined,
        websiteUrl: typeof body?.websiteUrl === "string" ? body.websiteUrl : undefined,
        tagline: typeof body?.tagline === "string" ? body.tagline : undefined,
        about: typeof body?.about === "string" ? body.about : undefined,
        address: typeof body?.address === "string" ? body.address : undefined,
        hours: typeof body?.hours === "string" ? body.hours : undefined,
        socialLinks:
          body?.socialLinks && typeof body.socialLinks === "object"
            ? body.socialLinks
            : undefined,
        brandNotes: typeof body?.brandNotes === "string" ? body.brandNotes : undefined,
        generalNotes: typeof body?.generalNotes === "string" ? body.generalNotes : undefined,
      });
    }

    const hasAdminUpdates = [
      "email",
      "isActive",
      "presetProjects",
      "presetPages",
    ].some((key) => body?.[key] !== undefined);

    if (hasAdminUpdates) {
      try {
        updated = await updateClientAdminSettings(id, {
          email: typeof body?.email === "string" ? body.email : undefined,
          isActive: typeof body?.isActive === "boolean" ? body.isActive : undefined,
          presetProjects: Array.isArray(body?.presetProjects)
            ? body.presetProjects
            : undefined,
          presetPages: Array.isArray(body?.presetPages) ? body.presetPages : undefined,
        });
      } catch (err) {
        const code =
          err && typeof err === "object" && "code" in err
            ? (err as { code?: string }).code
            : undefined;
        if (code === "23505") {
          return NextResponse.json(
            { error: "Another client already uses that email." },
            { status: 409 }
          );
        }
        throw err;
      }
    }

    return NextResponse.json({ ok: true, client: updated });
  } catch (err) {
    console.error("[portal/admin/clients/[id] PATCH] error:", err);
    return NextResponse.json({ error: "Failed to update client" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getPortalSession();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const assets = await deleteClientById(id);
    await deleteBlobsSafely(assets.map((a) => a.blobUrl));
    return NextResponse.json({ ok: true, deletedAssets: assets.length });
  } catch (err) {
    console.error("[portal/admin/clients/[id] DELETE] error:", err);
    return NextResponse.json({ error: "Failed to delete client" }, { status: 500 });
  }
}

export const runtime = "nodejs";
