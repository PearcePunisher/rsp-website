import { NextRequest, NextResponse } from "next/server";
import {
  getPortalSession,
  hashPassword,
  verifyPassword,
} from "@/lib/portal/auth";
import {
  getClientAuthRecordById,
  setClientPassword,
} from "@/lib/portal/db";

export async function POST(req: NextRequest) {
  try {
    const session = await getPortalSession();
    if (!session || session.role !== "client" || !session.clientId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const currentPassword =
      typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";

    if (newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json(
        { error: "New password must be between 8 and 128 characters." },
        { status: 400 }
      );
    }

    const client = await getClientAuthRecordById(session.clientId);
    if (!client || !client.isActive) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if (!verifyPassword(currentPassword, client.passwordHash)) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    await setClientPassword(client.id, hashPassword(newPassword), false);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[portal/password] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export const runtime = "nodejs";
