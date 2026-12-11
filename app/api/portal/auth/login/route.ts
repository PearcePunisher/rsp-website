import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  isAdminConfigured,
  verifyAdminCredentials,
  verifyPassword,
} from "@/lib/portal/auth";
import { getClientAuthRecordByEmail, touchClientLogin } from "@/lib/portal/db";

const MAX_ATTEMPTS = 15;
const WINDOW_MS = 15 * 60 * 1000;

type AttemptEntry = { count: number; resetAt: number };
const globalRate = globalThis as typeof globalThis & {
  __portalLoginRate?: Map<string, AttemptEntry>;
};
if (!globalRate.__portalLoginRate) {
  globalRate.__portalLoginRate = new Map();
}

function getIp(req: NextRequest): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || "unknown";
}

function checkRateLimit(ip: string): boolean {
  const store = globalRate.__portalLoginRate!;
  const now = Date.now();
  for (const [k, v] of store.entries()) {
    if (now >= v.resetAt) store.delete(k);
  }
  const entry = store.get(ip);
  if (!entry || now >= entry.resetAt) {
    store.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  if (entry.count >= MAX_ATTEMPTS) return true;
  entry.count += 1;
  return false;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getIp(req);
    if (checkRateLimit(ip)) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a few minutes and try again." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Please enter your email and password." },
        { status: 400 }
      );
    }

    // 1. Check Admin credentials first
    if (verifyAdminCredentials(email, password)) {
      const res = NextResponse.json({
        ok: true,
        role: "admin",
        redirectTo: "/portal/admin",
      });
      attachSessionCookie(res, { role: "admin", email });
      return res;
    }

    // 2. Check Client credentials
    const client = await getClientAuthRecordByEmail(email);
    if (!client) {
      if (!isAdminConfigured()) {
        return NextResponse.json(
          {
            error:
              "Invalid credentials. (Note: PORTAL_ADMIN_EMAIL / PORTAL_ADMIN_PASSWORD are not configured yet.)",
          },
          { status: 401 }
        );
      }
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!client.isActive) {
      return NextResponse.json(
        { error: "This portal account is currently paused. Contact Riley for access." },
        { status: 403 }
      );
    }

    if (!client.passwordHash) {
      return NextResponse.json(
        {
          error:
            "Your account does not have a password yet. Use the invite link sent to you, or ask Riley for a fresh link.",
        },
        { status: 401 }
      );
    }

    if (!verifyPassword(password, client.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await touchClientLogin(client.id);

    const res = NextResponse.json({
      ok: true,
      role: "client",
      redirectTo: "/portal",
    });
    attachSessionCookie(res, {
      role: "client",
      email: client.email,
      clientId: client.id,
    });
    return res;
  } catch (err) {
    console.error("[portal/login] error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 }
    );
  }
}

export const runtime = "nodejs";
