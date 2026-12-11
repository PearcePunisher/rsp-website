import { NextRequest, NextResponse } from "next/server";
import { getPortalSession } from "@/lib/portal/auth";
import {
  createClientFolder,
  deleteClientFolder,
  listClientFolders,
} from "@/lib/portal/db";

function resolveTargetClientId(
  session: Awaited<ReturnType<typeof getPortalSession>>,
  requestedClientId?: string | null
): string | null {
  if (!session) return null;
  if (session.role === "client") {
    return session.clientId ?? null;
  }
  return requestedClientId?.trim() || null;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getPortalSession();
    const clientId = resolveTargetClientId(
      session,
      req.nextUrl.searchParams.get("clientId")
    );
    if (!clientId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const folders = await listClientFolders(clientId);
    return NextResponse.json({ folders });
  } catch (err) {
    console.error("[portal/folders GET] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getPortalSession();
    const body = await req.json();
    const clientId = resolveTargetClientId(session, body?.clientId);
    if (!clientId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Folder name is required." }, { status: 400 });
    }
    const created = await createClientFolder(clientId, name);
    const folders = await listClientFolders(clientId);
    return NextResponse.json({ ok: true, folder: created, folders });
  } catch (err) {
    console.error("[portal/folders POST] error:", err);
    return NextResponse.json({ error: "Failed to create folder" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getPortalSession();
    const body = await req.json();
    const clientId = resolveTargetClientId(session, body?.clientId);
    if (!clientId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name || name === "General") {
      return NextResponse.json(
        { error: "Cannot delete the General folder." },
        { status: 400 }
      );
    }
    await deleteClientFolder(clientId, name);
    const folders = await listClientFolders(clientId);
    return NextResponse.json({ ok: true, folders });
  } catch (err) {
    console.error("[portal/folders DELETE] error:", err);
    return NextResponse.json({ error: "Failed to delete folder" }, { status: 500 });
  }
}

export const runtime = "nodejs";
