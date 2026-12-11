export type BlobAccessMode = "private" | "public";

export type ExportFormat = "original" | "webp" | "avif";

export type ZipExportMode = "original" | "webp" | "avif" | "both";

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  tiktok?: string;
  x?: string;
  youtube?: string;
  google_business?: string;
}

export interface PortalClient {
  id: string;
  slug: string;
  email: string;
  hasPassword: boolean;
  hasPendingInvite: boolean;
  inviteExpiresAt: string | null;
  isActive: boolean;
  businessName: string;
  contactName: string;
  phone: string;
  websiteUrl: string;
  tagline: string;
  about: string;
  address: string;
  hours: string;
  socialLinks: SocialLinks;
  brandNotes: string;
  generalNotes: string;
  presetProjects: string[];
  presetPages: string[];
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalClientSummary extends PortalClient {
  assetCount: number;
  totalBytes: number;
  lastUploadAt: string | null;
}

export interface PortalAsset {
  id: string;
  clientId: string;
  blobPathname: string;
  blobAccess: BlobAccessMode;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  folder: string;
  projectTag: string | null;
  pageTag: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalAssetRecord extends PortalAsset {
  blobUrl: string;
}

export interface PortalSession {
  role: "admin" | "client";
  email: string;
  clientId?: string;
  exp: number;
}

export const DEFAULT_PRESET_PAGES = [
  "Home",
  "About",
  "Services",
  "Contact",
  "Gallery",
  "Team",
];

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/tiff",
  "image/heic",
  "image/heif",
] as const;

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB per file

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || "client";
}

export function sanitizeFolderName(input: string | null | undefined): string {
  if (!input) return "General";
  const segments = input
    .split("/")
    .map((segment) =>
      segment
        .trim()
        .replace(/[^a-zA-Z0-9 _.-]/g, "")
        .replace(/\.{2,}/g, ".")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 48)
    )
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..")
    .slice(0, 3);

  return segments.length > 0 ? segments.join("/") : "General";
}

export function sanitizeFilename(input: string): string {
  const trimmed = input.trim().replace(/^.*[\\/]/, "");
  const cleaned = trimmed
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 120);
  return cleaned || "photo.jpg";
}

export function sanitizeTag(input: string | null | undefined): string | null {
  if (!input) return null;
  const cleaned = input.trim().replace(/\s+/g, " ").slice(0, 80);
  return cleaned.length > 0 ? cleaned : null;
}

export function sanitizeStringList(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim().replace(/\s+/g, " ").slice(0, 80);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= 40) break;
  }
  return out;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
