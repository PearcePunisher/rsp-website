import { NextRequest, NextResponse } from "next/server";
import {
  generateInviteToken,
  getPortalSession,
  hashPassword,
} from "@/lib/portal/auth";
import {
  getClientById,
  setClientInviteToken,
  setClientPassword,
} from "@/lib/portal/db";
import { sendPortalInviteEmail } from "@/lib/portal/email";

function getSiteOrigin(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return req.nextUrl.origin;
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
    const mode = body?.mode === "password" ? "password" : "invite";
    const sendEmail = Boolean(body?.sendEmail);
    const origin = getSiteOrigin(req);

    let inviteUrl: string | null = null;
    let tempPassword: string | undefined;

    if (mode === "password") {
      const pw = typeof body?.tempPassword === "string" ? body.tempPassword : "";
      if (pw.length < 8) {
        return NextResponse.json(
          { error: "Password must be at least 8 characters." },
          { status: 400 }
        );
      }
      await setClientPassword(client.id, hashPassword(pw), true);
      tempPassword = pw;
    } else {
      const { token, tokenHash } = generateInviteToken();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await setClientInviteToken(client.id, tokenHash, expiresAt);
      inviteUrl = `${origin}/portal/invite/${token}`;
    }

    let emailStatus: { sent: boolean; error?: string } | null = null;
    if (sendEmail) {
      emailStatus = await sendPortalInviteEmail({
        to: client.email,
        businessName: client.businessName,
        contactName: client.contactName,
        inviteUrl: inviteUrl ?? undefined,
        loginUrl: `${origin}/portal/login`,
        tempPassword,
      });
    }

    return NextResponse.json({
      ok: true,
      inviteUrl,
      emailStatus,
    });
  } catch (err) {
    console.error("[portal/admin/clients/[id]/invite POST] error:", err);
    return NextResponse.json(
      { error: "Failed to generate credentials" },
      { status: 500 }
    );
  }
}

export const runtime = "nodejs";
