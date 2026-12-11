import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { PortalSession } from "./types";

export const SESSION_COOKIE_NAME = "rsp_portal_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days
const SCRYPT_KEYLEN = 64;

function getSessionSecret(): string {
  const configured = process.env.PORTAL_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "PORTAL_SESSION_SECRET must be set to at least 16 characters in production."
    );
  }
  // Stable dev-only fallback so local sessions survive hot reloads
  return "dev-only-rsp-portal-secret-change-me";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !password) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = crypto.scryptSync(password, salt, expectedBuf.length);
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function generateInviteToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function encodeSession(session: Omit<PortalSession, "exp">): string {
  const full: PortalSession = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function decodeSession(cookieValue: string | undefined): PortalSession | null {
  if (!cookieValue) return null;
  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0) return null;
  const payloadB64 = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  if (!payloadB64 || !sig) return null;

  let expectedSig: string;
  try {
    expectedSig = signPayload(payloadB64);
  } catch {
    return null;
  }

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as PortalSession;
    if (!parsed || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (parsed.role !== "admin" && parsed.role !== "client") return null;
    if (parsed.role === "client" && !parsed.clientId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function attachSessionCookie(
  res: NextResponse,
  session: Omit<PortalSession, "exp">
): void {
  const token = encodeSession(session);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getPortalSession(): Promise<PortalSession | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE_NAME)?.value;
  return decodeSession(raw);
}

export function verifyAdminCredentials(email: string, password: string): boolean {
  const adminEmail = process.env.PORTAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail || email.trim().toLowerCase() !== adminEmail) {
    return false;
  }

  const adminPasswordHash = process.env.PORTAL_ADMIN_PASSWORD_HASH?.trim();
  if (adminPasswordHash) {
    return verifyPassword(password, adminPasswordHash);
  }

  const adminPassword = process.env.PORTAL_ADMIN_PASSWORD;
  if (!adminPassword) return false;

  const actualBuf = Buffer.from(password, "utf8");
  const expectedBuf = Buffer.from(adminPassword, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    // Compare against dummy to avoid trivial length short-circuit timing
    crypto.timingSafeEqual(expectedBuf, expectedBuf);
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function isAdminConfigured(): boolean {
  return Boolean(
    process.env.PORTAL_ADMIN_EMAIL?.trim() &&
      (process.env.PORTAL_ADMIN_PASSWORD || process.env.PORTAL_ADMIN_PASSWORD_HASH)
  );
}
