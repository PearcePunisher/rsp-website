import { pool } from "@/lib/db";
import {
  DEFAULT_PRESET_PAGES,
  sanitizeFolderName,
  sanitizeStringList,
  sanitizeTag,
  slugify,
  type BlobAccessMode,
  type PortalAsset,
  type PortalAssetRecord,
  type PortalClient,
  type PortalClientSummary,
  type SocialLinks,
} from "./types";

function getPool() {
  if (!pool) {
    throw new Error("Database not configured (missing DATABASE_URL / POSTGRES_URL)");
  }
  return pool;
}

const schemaState = globalThis as typeof globalThis & {
  __rspPortalSchemaPromise?: Promise<void>;
};

export async function ensurePortalSchema(): Promise<void> {
  if (!schemaState.__rspPortalSchemaPromise) {
    schemaState.__rspPortalSchemaPromise = (async () => {
      const db = getPool();
      await db.query(`
        CREATE TABLE IF NOT EXISTS portal_clients (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          slug text UNIQUE NOT NULL,
          email text UNIQUE NOT NULL,
          password_hash text,
          invite_token_hash text,
          invite_expires_at timestamptz,
          is_active boolean NOT NULL DEFAULT true,
          business_name text NOT NULL,
          contact_name text NOT NULL DEFAULT '',
          phone text NOT NULL DEFAULT '',
          website_url text NOT NULL DEFAULT '',
          tagline text NOT NULL DEFAULT '',
          about text NOT NULL DEFAULT '',
          address text NOT NULL DEFAULT '',
          hours text NOT NULL DEFAULT '',
          social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
          brand_notes text NOT NULL DEFAULT '',
          general_notes text NOT NULL DEFAULT '',
          preset_projects jsonb NOT NULL DEFAULT '[]'::jsonb,
          preset_pages jsonb NOT NULL DEFAULT '[]'::jsonb,
          last_login_at timestamptz,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS portal_folders (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          client_id uuid NOT NULL REFERENCES portal_clients(id) ON DELETE CASCADE,
          name text NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          UNIQUE (client_id, name)
        );

        CREATE TABLE IF NOT EXISTS portal_assets (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          client_id uuid NOT NULL REFERENCES portal_clients(id) ON DELETE CASCADE,
          blob_url text NOT NULL,
          blob_pathname text NOT NULL,
          blob_access text NOT NULL DEFAULT 'private',
          original_filename text NOT NULL,
          content_type text NOT NULL,
          size_bytes bigint NOT NULL,
          width integer,
          height integer,
          folder text NOT NULL DEFAULT 'General',
          project_tag text,
          page_tag text,
          notes text,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );

        CREATE INDEX IF NOT EXISTS idx_portal_assets_client_created
          ON portal_assets (client_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_portal_assets_client_folder
          ON portal_assets (client_id, folder);
        CREATE INDEX IF NOT EXISTS idx_portal_assets_client_project
          ON portal_assets (client_id, project_tag);
        CREATE INDEX IF NOT EXISTS idx_portal_assets_client_page
          ON portal_assets (client_id, page_tag);
        CREATE INDEX IF NOT EXISTS idx_portal_clients_invite
          ON portal_clients (invite_token_hash)
          WHERE invite_token_hash IS NOT NULL;
      `);
    })().catch((err) => {
      schemaState.__rspPortalSchemaPromise = undefined;
      throw err;
    });
  }
  await schemaState.__rspPortalSchemaPromise;
}

interface RawClientRow {
  id: string;
  slug: string;
  email: string;
  password_hash: string | null;
  invite_token_hash: string | null;
  invite_expires_at: Date | string | null;
  is_active: boolean;
  business_name: string;
  contact_name: string | null;
  phone: string | null;
  website_url: string | null;
  tagline: string | null;
  about: string | null;
  address: string | null;
  hours: string | null;
  social_links: SocialLinks | null;
  brand_notes: string | null;
  general_notes: string | null;
  preset_projects: string[] | null;
  preset_pages: string[] | null;
  last_login_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface RawClientSummaryRow extends RawClientRow {
  asset_count: string | number;
  total_bytes: string | number;
  last_upload_at: Date | string | null;
}

interface RawAssetRow {
  id: string;
  client_id: string;
  blob_url: string;
  blob_pathname: string;
  blob_access: string;
  original_filename: string;
  content_type: string;
  size_bytes: string | number;
  width: number | null;
  height: number | null;
  folder: string;
  project_tag: string | null;
  page_tag: string | null;
  notes: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapClient(row: RawClientRow): PortalClient {
  const inviteExp = toIso(row.invite_expires_at);
  const hasPendingInvite = Boolean(
    row.invite_token_hash && inviteExp && new Date(inviteExp).getTime() > Date.now()
  );
  return {
    id: row.id,
    slug: row.slug,
    email: row.email,
    hasPassword: Boolean(row.password_hash),
    hasPendingInvite,
    inviteExpiresAt: inviteExp,
    isActive: row.is_active,
    businessName: row.business_name,
    contactName: row.contact_name ?? "",
    phone: row.phone ?? "",
    websiteUrl: row.website_url ?? "",
    tagline: row.tagline ?? "",
    about: row.about ?? "",
    address: row.address ?? "",
    hours: row.hours ?? "",
    socialLinks: (row.social_links && typeof row.social_links === "object"
      ? row.social_links
      : {}) as SocialLinks,
    brandNotes: row.brand_notes ?? "",
    generalNotes: row.general_notes ?? "",
    presetProjects: Array.isArray(row.preset_projects) ? row.preset_projects : [],
    presetPages: Array.isArray(row.preset_pages) ? row.preset_pages : [],
    lastLoginAt: toIso(row.last_login_at),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

function mapAssetRecord(row: RawAssetRow): PortalAssetRecord {
  return {
    id: row.id,
    clientId: row.client_id,
    blobUrl: row.blob_url,
    blobPathname: row.blob_pathname,
    blobAccess: row.blob_access === "public" ? "public" : "private",
    originalFilename: row.original_filename,
    contentType: row.content_type,
    sizeBytes: Number(row.size_bytes) || 0,
    width: row.width,
    height: row.height,
    folder: row.folder || "General",
    projectTag: row.project_tag,
    pageTag: row.page_tag,
    notes: row.notes,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

export function stripAssetBlobUrl(record: PortalAssetRecord): PortalAsset {
  const { blobUrl: _omitted, ...publicView } = record;
  void _omitted;
  return publicView;
}

export async function listClientsWithStats(): Promise<PortalClientSummary[]> {
  await ensurePortalSchema();
  const db = getPool();
  const { rows } = await db.query<RawClientSummaryRow>(`
    SELECT
      c.*,
      COALESCE(COUNT(a.id), 0) AS asset_count,
      COALESCE(SUM(a.size_bytes), 0) AS total_bytes,
      MAX(a.created_at) AS last_upload_at
    FROM portal_clients c
    LEFT JOIN portal_assets a ON a.client_id = c.id
    GROUP BY c.id
    ORDER BY c.created_at DESC
  `);
  return rows.map((row) => ({
    ...mapClient(row),
    assetCount: Number(row.asset_count) || 0,
    totalBytes: Number(row.total_bytes) || 0,
    lastUploadAt: toIso(row.last_upload_at),
  }));
}

export async function getClientById(id: string): Promise<PortalClient | null> {
  await ensurePortalSchema();
  const db = getPool();
  const { rows } = await db.query<RawClientRow>(
    `SELECT * FROM portal_clients WHERE id = $1 LIMIT 1`,
    [id]
  );
  return rows[0] ? mapClient(rows[0]) : null;
}

export async function getClientAuthRecordByEmail(
  email: string
): Promise<(PortalClient & { passwordHash: string | null }) | null> {
  await ensurePortalSchema();
  const db = getPool();
  const { rows } = await db.query<RawClientRow>(
    `SELECT * FROM portal_clients WHERE lower(email) = lower($1) LIMIT 1`,
    [email.trim()]
  );
  if (!rows[0]) return null;
  return {
    ...mapClient(rows[0]),
    passwordHash: rows[0].password_hash,
  };
}

export async function getClientAuthRecordById(
  id: string
): Promise<(PortalClient & { passwordHash: string | null }) | null> {
  await ensurePortalSchema();
  const db = getPool();
  const { rows } = await db.query<RawClientRow>(
    `SELECT * FROM portal_clients WHERE id = $1 LIMIT 1`,
    [id]
  );
  if (!rows[0]) return null;
  return {
    ...mapClient(rows[0]),
    passwordHash: rows[0].password_hash,
  };
}

export async function getClientByInviteTokenHash(
  tokenHash: string
): Promise<PortalClient | null> {
  await ensurePortalSchema();
  const db = getPool();
  const { rows } = await db.query<RawClientRow>(
    `SELECT * FROM portal_clients
     WHERE invite_token_hash = $1
       AND invite_expires_at > now()
       AND is_active = true
     LIMIT 1`,
    [tokenHash]
  );
  return rows[0] ? mapClient(rows[0]) : null;
}

async function generateUniqueSlug(baseName: string): Promise<string> {
  const db = getPool();
  const base = slugify(baseName);
  const { rows } = await db.query<{ slug: string }>(
    `SELECT slug FROM portal_clients WHERE slug = $1 OR slug LIKE $2`,
    [base, `${base}-%`]
  );
  const existing = new Set(rows.map((r) => r.slug));
  if (!existing.has(base)) return base;
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${base}-${i}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createClient(input: {
  email: string;
  businessName: string;
  contactName?: string;
  passwordHash?: string | null;
  inviteTokenHash?: string | null;
  inviteExpiresAt?: Date | null;
  presetProjects?: string[];
  presetPages?: string[];
}): Promise<PortalClient> {
  await ensurePortalSchema();
  const db = getPool();
  const slug = await generateUniqueSlug(input.businessName);
  const presetProjects = sanitizeStringList(input.presetProjects ?? []);
  const presetPages =
    input.presetPages !== undefined
      ? sanitizeStringList(input.presetPages)
      : DEFAULT_PRESET_PAGES;

  const { rows } = await db.query<RawClientRow>(
    `INSERT INTO portal_clients (
      slug, email, password_hash, invite_token_hash, invite_expires_at,
      business_name, contact_name, preset_projects, preset_pages
    ) VALUES ($1, lower($2), $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)
    RETURNING *`,
    [
      slug,
      input.email.trim(),
      input.passwordHash ?? null,
      input.inviteTokenHash ?? null,
      input.inviteExpiresAt ?? null,
      input.businessName.trim().slice(0, 160),
      (input.contactName ?? "").trim().slice(0, 120),
      JSON.stringify(presetProjects),
      JSON.stringify(presetPages),
    ]
  );
  return mapClient(rows[0]);
}

export interface ClientProfileUpdate {
  businessName?: string;
  contactName?: string;
  phone?: string;
  websiteUrl?: string;
  tagline?: string;
  about?: string;
  address?: string;
  hours?: string;
  socialLinks?: SocialLinks;
  brandNotes?: string;
  generalNotes?: string;
}

function cleanSocialLinks(input: SocialLinks | undefined): SocialLinks {
  if (!input || typeof input !== "object") return {};
  const keys: Array<keyof SocialLinks> = [
    "instagram",
    "facebook",
    "linkedin",
    "tiktok",
    "x",
    "youtube",
    "google_business",
  ];
  const out: SocialLinks = {};
  for (const key of keys) {
    const val = input[key];
    if (typeof val === "string") {
      const trimmed = val.trim().slice(0, 300);
      if (trimmed) out[key] = trimmed;
    }
  }
  return out;
}

export async function updateClientProfile(
  id: string,
  updates: ClientProfileUpdate
): Promise<PortalClient | null> {
  await ensurePortalSchema();
  const db = getPool();
  const current = await getClientById(id);
  if (!current) return null;

  const businessName =
    updates.businessName !== undefined
      ? updates.businessName.trim().slice(0, 160) || current.businessName
      : current.businessName;

  const { rows } = await db.query<RawClientRow>(
    `UPDATE portal_clients
     SET
       business_name = $2,
       contact_name = $3,
       phone = $4,
       website_url = $5,
       tagline = $6,
       about = $7,
       address = $8,
       hours = $9,
       social_links = $10::jsonb,
       brand_notes = $11,
       general_notes = $12,
       updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [
      id,
      businessName,
      (updates.contactName ?? current.contactName).trim().slice(0, 120),
      (updates.phone ?? current.phone).trim().slice(0, 60),
      (updates.websiteUrl ?? current.websiteUrl).trim().slice(0, 300),
      (updates.tagline ?? current.tagline).trim().slice(0, 240),
      (updates.about ?? current.about).trim().slice(0, 4000),
      (updates.address ?? current.address).trim().slice(0, 500),
      (updates.hours ?? current.hours).trim().slice(0, 1000),
      JSON.stringify(
        updates.socialLinks !== undefined
          ? cleanSocialLinks(updates.socialLinks)
          : current.socialLinks
      ),
      (updates.brandNotes ?? current.brandNotes).trim().slice(0, 4000),
      (updates.generalNotes ?? current.generalNotes).trim().slice(0, 4000),
    ]
  );
  return rows[0] ? mapClient(rows[0]) : null;
}

export async function updateClientAdminSettings(
  id: string,
  updates: {
    email?: string;
    isActive?: boolean;
    presetProjects?: string[];
    presetPages?: string[];
  }
): Promise<PortalClient | null> {
  await ensurePortalSchema();
  const db = getPool();
  const current = await getClientById(id);
  if (!current) return null;

  const { rows } = await db.query<RawClientRow>(
    `UPDATE portal_clients
     SET
       email = lower($2),
       is_active = $3,
       preset_projects = $4::jsonb,
       preset_pages = $5::jsonb,
       updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [
      id,
      (updates.email ?? current.email).trim(),
      updates.isActive ?? current.isActive,
      JSON.stringify(
        updates.presetProjects !== undefined
          ? sanitizeStringList(updates.presetProjects)
          : current.presetProjects
      ),
      JSON.stringify(
        updates.presetPages !== undefined
          ? sanitizeStringList(updates.presetPages)
          : current.presetPages
      ),
    ]
  );
  return rows[0] ? mapClient(rows[0]) : null;
}

export async function setClientPassword(
  id: string,
  passwordHash: string,
  clearInvite = true
): Promise<void> {
  await ensurePortalSchema();
  const db = getPool();
  if (clearInvite) {
    await db.query(
      `UPDATE portal_clients
       SET password_hash = $2,
           invite_token_hash = NULL,
           invite_expires_at = NULL,
           updated_at = now()
       WHERE id = $1`,
      [id, passwordHash]
    );
  } else {
    await db.query(
      `UPDATE portal_clients
       SET password_hash = $2,
           updated_at = now()
       WHERE id = $1`,
      [id, passwordHash]
    );
  }
}

export async function setClientInviteToken(
  id: string,
  tokenHash: string,
  expiresAt: Date
): Promise<void> {
  await ensurePortalSchema();
  const db = getPool();
  await db.query(
    `UPDATE portal_clients
     SET invite_token_hash = $2,
         invite_expires_at = $3,
         updated_at = now()
     WHERE id = $1`,
    [id, tokenHash, expiresAt]
  );
}

export async function touchClientLogin(id: string): Promise<void> {
  await ensurePortalSchema();
  const db = getPool();
  await db.query(`UPDATE portal_clients SET last_login_at = now() WHERE id = $1`, [id]);
}

export async function deleteClientById(id: string): Promise<PortalAssetRecord[]> {
  await ensurePortalSchema();
  const db = getPool();
  const { rows: assetRows } = await db.query<RawAssetRow>(
    `SELECT * FROM portal_assets WHERE client_id = $1`,
    [id]
  );
  await db.query(`DELETE FROM portal_clients WHERE id = $1`, [id]);
  return assetRows.map(mapAssetRecord);
}

// --- Folders ---

export async function listClientFolders(clientId: string): Promise<string[]> {
  await ensurePortalSchema();
  const db = getPool();
  const { rows } = await db.query<{ name: string }>(
    `SELECT name FROM portal_folders WHERE client_id = $1
     UNION
     SELECT DISTINCT folder AS name FROM portal_assets WHERE client_id = $1
     ORDER BY name ASC`,
    [clientId]
  );
  const names = rows.map((r) => r.name).filter(Boolean);
  if (!names.includes("General")) {
    names.unshift("General");
  }
  return names;
}

export async function createClientFolder(clientId: string, rawName: string): Promise<string> {
  await ensurePortalSchema();
  const db = getPool();
  const name = sanitizeFolderName(rawName);
  await db.query(
    `INSERT INTO portal_folders (client_id, name)
     VALUES ($1, $2)
     ON CONFLICT (client_id, name) DO NOTHING`,
    [clientId, name]
  );
  return name;
}

export async function deleteClientFolder(clientId: string, rawName: string): Promise<void> {
  await ensurePortalSchema();
  const db = getPool();
  const name = sanitizeFolderName(rawName);
  if (name === "General") return;
  await db.query(`DELETE FROM portal_folders WHERE client_id = $1 AND name = $2`, [
    clientId,
    name,
  ]);
  await db.query(
    `UPDATE portal_assets SET folder = 'General', updated_at = now()
     WHERE client_id = $1 AND folder = $2`,
    [clientId, name]
  );
}

// --- Assets ---

export async function listClientAssets(filters: {
  clientId: string;
  folder?: string | null;
  projectTag?: string | null;
  pageTag?: string | null;
  search?: string | null;
  ids?: string[] | null;
}): Promise<PortalAssetRecord[]> {
  await ensurePortalSchema();
  const db = getPool();

  const where: string[] = ["client_id = $1"];
  const params: unknown[] = [filters.clientId];

  if (filters.folder && filters.folder !== "ALL") {
    params.push(filters.folder);
    where.push(`folder = $${params.length}`);
  }
  if (filters.projectTag && filters.projectTag !== "ALL") {
    params.push(filters.projectTag);
    where.push(`project_tag = $${params.length}`);
  }
  if (filters.pageTag && filters.pageTag !== "ALL") {
    params.push(filters.pageTag);
    where.push(`page_tag = $${params.length}`);
  }
  if (filters.search && filters.search.trim()) {
    params.push(`%${filters.search.trim()}%`);
    where.push(
      `(original_filename ILIKE $${params.length} OR COALESCE(notes, '') ILIKE $${params.length} OR COALESCE(project_tag, '') ILIKE $${params.length} OR COALESCE(page_tag, '') ILIKE $${params.length})`
    );
  }
  if (filters.ids && filters.ids.length > 0) {
    params.push(filters.ids);
    where.push(`id = ANY($${params.length}::uuid[])`);
  }

  const { rows } = await db.query<RawAssetRow>(
    `SELECT * FROM portal_assets
     WHERE ${where.join(" AND ")}
     ORDER BY created_at DESC`,
    params
  );
  return rows.map(mapAssetRecord);
}

export async function getAssetById(id: string): Promise<PortalAssetRecord | null> {
  await ensurePortalSchema();
  const db = getPool();
  const { rows } = await db.query<RawAssetRow>(
    `SELECT * FROM portal_assets WHERE id = $1 LIMIT 1`,
    [id]
  );
  return rows[0] ? mapAssetRecord(rows[0]) : null;
}

export async function createAsset(input: {
  clientId: string;
  blobUrl: string;
  blobPathname: string;
  blobAccess: BlobAccessMode;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  folder?: string | null;
  projectTag?: string | null;
  pageTag?: string | null;
  notes?: string | null;
}): Promise<PortalAssetRecord> {
  await ensurePortalSchema();
  const db = getPool();
  const folder = sanitizeFolderName(input.folder);
  const projectTag = sanitizeTag(input.projectTag);
  const pageTag = sanitizeTag(input.pageTag);
  const notes = input.notes ? input.notes.trim().slice(0, 1000) || null : null;

  await db.query(
    `INSERT INTO portal_folders (client_id, name)
     VALUES ($1, $2)
     ON CONFLICT (client_id, name) DO NOTHING`,
    [input.clientId, folder]
  );

  const { rows } = await db.query<RawAssetRow>(
    `INSERT INTO portal_assets (
      client_id, blob_url, blob_pathname, blob_access,
      original_filename, content_type, size_bytes, width, height,
      folder, project_tag, page_tag, notes
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
    RETURNING *`,
    [
      input.clientId,
      input.blobUrl,
      input.blobPathname,
      input.blobAccess,
      input.originalFilename.slice(0, 240),
      input.contentType.slice(0, 120),
      Math.max(0, Math.round(input.sizeBytes)),
      input.width ?? null,
      input.height ?? null,
      folder,
      projectTag,
      pageTag,
      notes,
    ]
  );
  return mapAssetRecord(rows[0]);
}

export async function updateAssetMetadata(
  id: string,
  scopeClientId: string | null,
  updates: {
    folder?: string | null;
    projectTag?: string | null;
    pageTag?: string | null;
    notes?: string | null;
  }
): Promise<PortalAssetRecord | null> {
  await ensurePortalSchema();
  const db = getPool();
  const existing = await getAssetById(id);
  if (!existing) return null;
  if (scopeClientId && existing.clientId !== scopeClientId) return null;

  const folder =
    updates.folder !== undefined ? sanitizeFolderName(updates.folder) : existing.folder;
  const projectTag =
    updates.projectTag !== undefined ? sanitizeTag(updates.projectTag) : existing.projectTag;
  const pageTag =
    updates.pageTag !== undefined ? sanitizeTag(updates.pageTag) : existing.pageTag;
  const notes =
    updates.notes !== undefined
      ? updates.notes?.trim().slice(0, 1000) || null
      : existing.notes;

  await db.query(
    `INSERT INTO portal_folders (client_id, name)
     VALUES ($1, $2)
     ON CONFLICT (client_id, name) DO NOTHING`,
    [existing.clientId, folder]
  );

  const { rows } = await db.query<RawAssetRow>(
    `UPDATE portal_assets
     SET folder = $2,
         project_tag = $3,
         page_tag = $4,
         notes = $5,
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [id, folder, projectTag, pageTag, notes]
  );
  return rows[0] ? mapAssetRecord(rows[0]) : null;
}

export async function deleteAssetById(
  id: string,
  scopeClientId: string | null
): Promise<PortalAssetRecord | null> {
  await ensurePortalSchema();
  const db = getPool();
  const existing = await getAssetById(id);
  if (!existing) return null;
  if (scopeClientId && existing.clientId !== scopeClientId) return null;

  await db.query(`DELETE FROM portal_assets WHERE id = $1`, [id]);
  return existing;
}
