import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  hashPassword,
  hashToken,
} from "@/lib/portal/auth";
import {
  getClientByInviteTokenHash,
  setClientPassword,
  touchClientLogin,
} from "@/lib/portal/db";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (!token || token.length < 16) {
      return NextResponse.json({ error: "Invalid invite link." }, { status: 404 });
    }
    const client = await getClientByInviteTokenHash(hashToken(token));
    if (!client) {
      return NextResponse.json(
        { error: "This invite link is invalid or has expired." },
        { status: 404 }
      );
    }
    return NextResponse.json({
      ok: true,
      businessName: client.businessName,
      contactName: client.contactName,
      email: client.email,
    });
  } catch (err) {
    console.error("[portal/invite GET] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (!token || token.length < 16) {
      return NextResponse.json({ error: "Invalid invite link." }, { status: 404 });
    }

    const body = await req.json();
    const password = typeof body?.password === "string" ? body.password : "";
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }
    if (password.length > 128) {
      return NextResponse.json(
        { error: "Password is too long." },
        { status: 400 }
      );
    }

    const client = await getClientByInviteTokenHash(hashToken(token));
    if (!client) {
      return NextResponse.json(
        { error: "This invite link is invalid or has expired." },
        { status: 404 }
      );
    }

    const passwordHash = hashPassword(password);
    await setClientPassword(client.id, passwordHash, true);
    await touchClientLogin(client.id);

    const res = NextResponse.json({ ok: true, redirectTo: "/portal" });
    attachSessionCookie(res, {
      role: "client",
      email: client.email,
      clientId: client.id,
    });
    return res;
  } catch (err) {
    console.error("[portal/invite POST] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export const runtime = "nodejs";
