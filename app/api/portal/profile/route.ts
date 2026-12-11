import { NextRequest, NextResponse } from "next/server";
import { getPortalSession } from "@/lib/portal/auth";
import { updateClientProfile } from "@/lib/portal/db";

export async function PATCH(req: NextRequest) {
  try {
    const session = await getPortalSession();
    if (!session || session.role !== "client" || !session.clientId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const updated = await updateClientProfile(session.clientId, {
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

    if (!updated) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, client: updated });
  } catch (err) {
    console.error("[portal/profile PATCH] error:", err);
    return NextResponse.json({ error: "Failed to save profile" }, { status: 500 });
  }
}

export const runtime = "nodejs";
