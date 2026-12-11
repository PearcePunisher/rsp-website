import { NextRequest, NextResponse } from "next/server";
import {
  generateInviteToken,
  getPortalSession,
  hashPassword,
} from "@/lib/portal/auth";
import { createClient, listClientsWithStats } from "@/lib/portal/db";
import { sendPortalInviteEmail } from "@/lib/portal/email";
import { sanitizeStringList } from "@/lib/portal/types";

function getSiteOrigin(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return req.nextUrl.origin;
}

export async function GET() {
  try {
    const session = await getPortalSession();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const clients = await listClientsWithStats();
    return NextResponse.json({ clients });
  } catch (err) {
    console.error("[portal/admin/clients GET] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getPortalSession();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const businessName =
      typeof body?.businessName === "string" ? body.businessName.trim() : "";
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const contactName =
      typeof body?.contactName === "string" ? body.contactName.trim() : "";
    const authMode = body?.authMode === "password" ? "password" : "invite";
    const tempPassword =
      typeof body?.tempPassword === "string" ? body.tempPassword : "";
    const sendEmail = Boolean(body?.sendEmail);
    const presetProjects = sanitizeStringList(body?.presetProjects);
    const presetPages =
      body?.presetPages !== undefined ? sanitizeStringList(body.presetPages) : undefined;

    if (!businessName) {
      return NextResponse.json(
        { error: "Business name is required." },
        { status: 400 }
      );
    }
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json(
        { error: "A valid email address is required." },
        { status: 400 }
      );
    }
    if (authMode === "password" && tempPassword.length < 8) {
      return NextResponse.json(
        { error: "Temporary password must be at least 8 characters." },
        { status: 400 }
      );
    }

    let passwordHash: string | null = null;
    let inviteTokenHash: string | null = null;
    let inviteExpiresAt: Date | null = null;
    let inviteUrl: string | null = null;
    const origin = getSiteOrigin(req);

    if (authMode === "password") {
      passwordHash = hashPassword(tempPassword);
    } else {
      const { token, tokenHash } = generateInviteToken();
      inviteTokenHash = tokenHash;
      inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      inviteUrl = `${origin}/portal/invite/${token}`;
    }

    let client;
    try {
      client = await createClient({
        email,
        businessName,
        contactName,
        passwordHash,
        inviteTokenHash,
        inviteExpiresAt,
        presetProjects,
        presetPages,
      });
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? (err as { code?: string }).code
          : undefined;
      if (code === "23505") {
        return NextResponse.json(
          { error: "A client with that email already exists." },
          { status: 409 }
        );
      }
      throw err;
    }

    let emailStatus: { sent: boolean; error?: string } | null = null;
    if (sendEmail) {
      emailStatus = await sendPortalInviteEmail({
        to: client.email,
        businessName: client.businessName,
        contactName: client.contactName,
        inviteUrl: inviteUrl ?? undefined,
        loginUrl: `${origin}/portal/login`,
        tempPassword: authMode === "password" ? tempPassword : undefined,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        client,
        inviteUrl,
        loginUrl: `${origin}/portal/login`,
        emailStatus,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[portal/admin/clients POST] error:", err);
    return NextResponse.json(
      { error: "Failed to create client." },
      { status: 500 }
    );
  }
}

export const runtime = "nodejs";
