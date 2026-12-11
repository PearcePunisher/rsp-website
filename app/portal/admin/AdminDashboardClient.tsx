"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Image as ImageIcon,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import {
  DEFAULT_PRESET_PAGES,
  formatBytes,
  type PortalClientSummary,
} from "@/lib/portal/types";

interface AdminDashboardClientProps {
  adminEmail: string;
  initialClients: PortalClientSummary[];
  blobConfigured: boolean;
  blobAccess: "private" | "public";
}

export default function AdminDashboardClient({
  adminEmail,
  initialClients,
  blobConfigured,
  blobAccess,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [clients, setClients] = useState<PortalClientSummary[]>(initialClients);
  const [search, setSearch] = useState("");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [contactName, setContactName] = useState("");
  const [projectsCsv, setProjectsCsv] = useState("");
  const [pagesCsv, setPagesCsv] = useState(DEFAULT_PRESET_PAGES.join(", "));
  const [authMode, setAuthMode] = useState<"invite" | "password">("invite");
  const [tempPassword, setTempPassword] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Result modal after creation
  const [createdResult, setCreatedResult] = useState<{
    businessName: string;
    email: string;
    inviteUrl: string | null;
    loginUrl: string;
    tempPassword?: string;
    emailStatus: { sent: boolean; error?: string } | null;
  } | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const stats = useMemo(() => {
    const totalAssets = clients.reduce((sum, c) => sum + c.assetCount, 0);
    const totalBytes = clients.reduce((sum, c) => sum + c.totalBytes, 0);
    return { totalClients: clients.length, totalAssets, totalBytes };
  }, [clients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => {
      const hay = `${c.businessName} ${c.email} ${c.contactName}`.toLowerCase();
      return hay.includes(q);
    });
  }, [clients, search]);

  async function handleSignOut() {
    await fetch("/api/portal/auth/logout", { method: "POST" });
    router.push("/portal/login");
    router.refresh();
  }

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const presetProjects = projectsCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const presetPages = pagesCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/portal/admin/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          email,
          contactName,
          presetProjects,
          presetPages,
          authMode,
          tempPassword: authMode === "password" ? tempPassword : undefined,
          sendEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCreateError(data.error || "Failed to create client.");
        return;
      }

      const summary: PortalClientSummary = {
        ...data.client,
        assetCount: 0,
        totalBytes: 0,
        lastUploadAt: null,
      };
      setClients((prev) => [summary, ...prev]);
      setCreateOpen(false);
      setCreatedResult({
        businessName: data.client.businessName,
        email: data.client.email,
        inviteUrl: data.inviteUrl,
        loginUrl: data.loginUrl,
        tempPassword: authMode === "password" ? tempPassword : undefined,
        emailStatus: data.emailStatus,
      });

      // Reset form
      setBusinessName("");
      setEmail("");
      setContactName("");
      setProjectsCsv("");
      setPagesCsv(DEFAULT_PRESET_PAGES.join(", "));
      setTempPassword("");
    } catch {
      setCreateError("Network error while creating client.");
    } finally {
      setCreating(false);
    }
  }

  async function copyToClipboard(text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2500);
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="panel brackets rounded-md p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-cyan-300">
            <ShieldCheck size={14} />
            <span>Portal Admin</span>
          </div>
          <h1 className="text-2xl md:text-3xl text-slate-100">Client Workspaces</h1>
          <p className="text-xs text-slate-400">
            Signed in as {adminEmail} · Blob access mode:{" "}
            <span className="text-cyan-300 font-medium">{blobAccess}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="btn btn-primary text-xs py-2.5 px-5 cursor-pointer"
          >
            <Plus size={15} />
            <span>New Client</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-full px-3.5 py-2.5 text-xs font-medium inline-flex items-center gap-1.5 border border-slate-700 text-slate-300 hover:border-red-400/60 hover:text-red-300 transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {!blobConfigured && (
        <div className="rounded-md border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-sm text-amber-200 flex items-start gap-2.5">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div>
            <strong>Vercel Blob token missing.</strong> Create a Vercel Blob store (Private recommended) and add{" "}
            <code className="text-xs bg-black/40 px-1.5 py-0.5 rounded">
              BLOB_READ_WRITE_TOKEN
            </code>{" "}
            to your environment variables before clients upload photos.
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="panel rounded-md p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400">Clients</p>
          <p className="text-2xl font-semibold text-slate-100 mt-1">{stats.totalClients}</p>
        </div>
        <div className="panel rounded-md p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400">Submitted Photos</p>
          <p className="text-2xl font-semibold text-slate-100 mt-1">{stats.totalAssets}</p>
        </div>
        <div className="panel rounded-md p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400">Original Blob Storage</p>
          <p className="text-2xl font-semibold text-cyan-300 mt-1">
            {formatBytes(stats.totalBytes)}
          </p>
        </div>
      </div>

      {/* Search & Client List */}
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter clients by name or email..."
            className="w-full bg-[#0b1419] border border-cyan-500/30 rounded-md pl-10 pr-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="panel rounded-md p-10 text-center space-y-4">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
              <Users size={22} />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg text-slate-100">
                {clients.length === 0 ? "No clients added yet" : "No matching clients"}
              </h2>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                {clients.length === 0
                  ? "Add your first client to generate an invite link so they can update their business details and upload photos."
                  : "Try a different search term."}
              </p>
            </div>
            {clients.length === 0 && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="btn btn-primary text-xs py-2.5 px-5 cursor-pointer"
              >
                <Plus size={14} />
                <span>Add First Client</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((c) => {
              const statusBadge = !c.isActive
                ? { label: "Paused", cls: "border-red-500/40 text-red-300 bg-red-950/30" }
                : c.hasPassword
                  ? { label: "Active", cls: "border-emerald-500/40 text-emerald-300 bg-emerald-950/30" }
                  : c.hasPendingInvite
                    ? { label: "Invite Sent", cls: "border-amber-500/40 text-amber-200 bg-amber-950/30" }
                    : { label: "Needs Invite", cls: "border-slate-600 text-slate-300" };

              return (
                <Link
                  key={c.id}
                  href={`/portal/admin/clients/${c.id}`}
                  className="panel lift rounded-md p-5 flex flex-col justify-between gap-4 no-underline hover:no-underline"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-lg text-slate-100 leading-snug">{c.businessName}</h2>
                      <span className={`tag text-[11px] py-0.5 px-2.5 shrink-0 ${statusBadge.cls}`}>
                        {statusBadge.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {c.contactName ? `${c.contactName} · ` : ""}
                      {c.email}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                      <ImageIcon size={13} className="text-cyan-300" />
                      {c.assetCount} photo{c.assetCount === 1 ? "" : "s"} ({formatBytes(c.totalBytes)})
                    </span>
                    <span className="inline-flex items-center gap-1 text-cyan-300 font-medium">
                      Open <ArrowRight size={13} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Client Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Client"
        >
          <div className="panel rounded-md w-full max-w-xl max-h-[90dvh] overflow-y-auto border border-cyan-500/30">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <h2 className="text-lg text-slate-100">Add New Client</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-slate-700 text-slate-300 hover:border-cyan-400 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateClient} className="p-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="nc-biz" className="text-xs uppercase tracking-wider text-cyan-300">
                    Business Name<span className="text-red-400">*</span>
                  </label>
                  <input
                    id="nc-biz"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Acme Coffee Co."
                    className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="nc-contact" className="text-xs uppercase tracking-wider text-cyan-300">
                    Contact Name
                  </label>
                  <input
                    id="nc-contact"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="nc-email" className="text-xs uppercase tracking-wider text-cyan-300">
                  Client Login Email<span className="text-red-400">*</span>
                </label>
                <input
                  id="nc-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@acmecoffee.com"
                  className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="nc-projects" className="text-xs uppercase tracking-wider text-cyan-300">
                  Preset Projects (comma-separated, optional)
                </label>
                <input
                  id="nc-projects"
                  value={projectsCsv}
                  onChange={(e) => setProjectsCsv(e.target.value)}
                  placeholder="Website Redesign, Fall Menu Launch"
                  className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="nc-pages" className="text-xs uppercase tracking-wider text-cyan-300">
                  Preset Target Pages (comma-separated)
                </label>
                <input
                  id="nc-pages"
                  value={pagesCsv}
                  onChange={(e) => setPagesCsv(e.target.value)}
                  className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              </div>

              <div className="space-y-2 pt-1">
                <span className="text-xs uppercase tracking-wider text-cyan-300 block">
                  Login Setup
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAuthMode("invite")}
                    className={`rounded-md border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                      authMode === "invite"
                        ? "border-cyan-400 bg-cyan-500/15 text-cyan-200"
                        : "border-slate-700 bg-[#080f14] text-slate-300"
                    }`}
                  >
                    <div className="font-semibold">Invite Link</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Client sets their own password
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode("password")}
                    className={`rounded-md border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                      authMode === "password"
                        ? "border-cyan-400 bg-cyan-500/15 text-cyan-200"
                        : "border-slate-700 bg-[#080f14] text-slate-300"
                    }`}
                  >
                    <div className="font-semibold">Temp Password</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Set an immediate password
                    </div>
                  </button>
                </div>
              </div>

              {authMode === "password" && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="nc-pw" className="text-xs uppercase tracking-wider text-cyan-300">
                    Temporary Password<span className="text-red-400">*</span>
                  </label>
                  <input
                    id="nc-pw"
                    type="text"
                    required
                    minLength={8}
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                </div>
              )}

              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="accent-cyan-400 h-4 w-4"
                />
                <span>Email portal access to client automatically (via SMTP)</span>
              </label>

              {createError && (
                <p role="alert" className="text-sm text-red-300">
                  {createError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="btn text-xs py-2 px-4 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn btn-primary text-xs py-2 px-5 disabled:opacity-60 cursor-pointer"
                >
                  {creating ? "Creating..." : "Create Client"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite / Credentials Result Modal */}
      {createdResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Client Created"
        >
          <div className="panel rounded-md w-full max-w-lg p-6 space-y-4 border border-cyan-500/30">
            <h2 className="text-lg text-slate-100">
              {createdResult.businessName} Created
            </h2>

            {createdResult.emailStatus && (
              <div
                className={`rounded-md px-3.5 py-2.5 text-xs border ${
                  createdResult.emailStatus.sent
                    ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
                    : "border-amber-500/40 bg-amber-950/30 text-amber-200"
                }`}
              >
                {createdResult.emailStatus.sent
                  ? `Invite email sent to ${createdResult.email}.`
                  : `Client created, but email was not sent (${createdResult.emailStatus.error}). Copy the link below to share manually.`}
              </div>
            )}

            {createdResult.inviteUrl ? (
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-wider text-cyan-300 block">
                  One-Time Invite Link (valid 7 days)
                </label>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={createdResult.inviteUrl}
                    className="flex-1 bg-[#070c10] border border-slate-700 rounded-md px-3 py-2 text-xs text-cyan-200 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(createdResult.inviteUrl!)}
                    className="btn text-xs py-2 px-3.5 shrink-0 cursor-pointer"
                  >
                    {copiedText ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedText ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-slate-800 bg-[#070c10] p-3.5 text-xs space-y-1.5">
                <p>
                  <span className="text-slate-400">Portal URL:</span>{" "}
                  <span className="text-cyan-300">{createdResult.loginUrl}</span>
                </p>
                <p>
                  <span className="text-slate-400">Email:</span> {createdResult.email}
                </p>
                {createdResult.tempPassword && (
                  <p>
                    <span className="text-slate-400">Password:</span>{" "}
                    <code className="text-cyan-200">{createdResult.tempPassword}</code>
                  </p>
                )}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setCreatedResult(null)}
                className="btn btn-primary text-xs py-2 px-5 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
