import { NextResponse } from "next/server";
import { getPortalSession } from "@/lib/portal/auth";
import { getBlobAccessMode, isBlobConfigured } from "@/lib/portal/blob";
import { getClientById, listClientFolders } from "@/lib/portal/db";

export async function GET() {
  try {
    const session = await getPortalSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const blobAccess = getBlobAccessMode();
    const blobConfigured = isBlobConfigured();

    if (session.role === "admin") {
      return NextResponse.json({
        role: "admin",
        email: session.email,
        blobAccess,
        blobConfigured,
      });
    }

    const client = await getClientById(session.clientId!);
    if (!client || !client.isActive) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const folders = await listClientFolders(client.id);
    return NextResponse.json({
      role: "client",
      email: session.email,
      client,
      folders,
      blobAccess,
      blobConfigured,
    });
  } catch (err) {
    console.error("[portal/me] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export const runtime = "nodejs";
