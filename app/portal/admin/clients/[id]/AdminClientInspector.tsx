"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileArchive,
  Folder,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Save,
  Search,
  Settings,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import BusinessDetailsForm from "@/app/portal/components/BusinessDetailsForm";
import PhotoUploaderModal from "@/app/portal/components/PhotoUploaderModal";
import TagComboInput from "@/app/portal/components/TagComboInput";
import {
  formatBytes,
  type BlobAccessMode,
  type ExportFormat,
  type PortalAsset,
  type PortalClient,
  type ZipExportMode,
} from "@/lib/portal/types";

interface AdminClientInspectorProps {
  initialClient: PortalClient;
  initialFolders: string[];
  initialAssets: PortalAsset[];
  blobAccess: BlobAccessMode;
  blobConfigured: boolean;
}

interface ProbeMetrics {
  format: ExportFormat;
  filename: string;
  originalBytes: number;
  convertedBytes: number;
  savingsPercent: number;
  width: number | null;
  height: number | null;
}

export default function AdminClientInspector({
  initialClient,
  initialFolders,
  initialAssets,
  blobAccess,
  blobConfigured,
}: AdminClientInspectorProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"photos" | "details" | "settings">("photos");
  const [client, setClient] = useState<PortalClient>(initialClient);
  const [folders, setFolders] = useState<string[]>(initialFolders);
  const [assets, setAssets] = useState<PortalAsset[]>(initialAssets);

  // Filters
  const [selectedFolder, setSelectedFolder] = useState<string>("ALL");
  const [projectFilter, setProjectFilter] = useState<string>("ALL");
  const [pageFilter, setPageFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Selection + Bulk ZIP export
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [zipMode, setZipMode] = useState<ZipExportMode>("both");
  const [zipMaxWidth, setZipMaxWidth] = useState<string>("");
  const [exportingZip, setExportingZip] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Uploader modal (admin can upload on behalf of client too)
  const [uploaderOpen, setUploaderOpen] = useState(false);

  // Photo inspector + on-demand converter modal
  const [activeAsset, setActiveAsset] = useState<PortalAsset | null>(null);
  const [editFolder, setEditFolder] = useState("");
  const [editProject, setEditProject] = useState("");
  const [editPage, setEditPage] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingAsset, setSavingAsset] = useState(false);
  const [deletingAsset, setDeletingAsset] = useState(false);

  // Single-image converter controls
  const [convFormat, setConvFormat] = useState<ExportFormat>("avif");
  const [convMaxWidth, setConvMaxWidth] = useState<string>("");
  const [convQuality, setConvQuality] = useState<number>(65);
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<ProbeMetrics | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  // Settings & Presets tab state
  const [settingsEmail, setSettingsEmail] = useState(client.email);
  const [settingsActive, setSettingsActive] = useState(client.isActive);
  const [projectsCsv, setProjectsCsv] = useState(client.presetProjects.join(", "));
  const [pagesCsv, setPagesCsv] = useState(client.presetPages.join(", "));
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Invite / password reset controls
  const [inviteSending, setInviteSending] = useState(false);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [newTempPassword, setNewTempPassword] = useState("");
  const [deletingClient, setDeletingClient] = useState(false);

  const allProjects = useMemo(() => {
    const set = new Set<string>(client.presetProjects);
    for (const a of assets) if (a.projectTag) set.add(a.projectTag);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [client.presetProjects, assets]);

  const allPages = useMemo(() => {
    const set = new Set<string>(client.presetPages);
    for (const a of assets) if (a.pageTag) set.add(a.pageTag);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [client.presetPages, assets]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((a) => {
      if (selectedFolder !== "ALL" && a.folder !== selectedFolder) return false;
      if (projectFilter !== "ALL" && (a.projectTag || "") !== projectFilter) return false;
      if (pageFilter !== "ALL" && (a.pageTag || "") !== pageFilter) return false;
      if (q) {
        const hay = `${a.originalFilename} ${a.folder} ${a.projectTag || ""} ${a.pageTag || ""} ${a.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, selectedFolder, projectFilter, pageFilter, searchQuery]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelectedIds(new Set(filteredAssets.map((a) => a.id)));
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function openInspector(asset: PortalAsset) {
    setActiveAsset(asset);
    setEditFolder(asset.folder);
    setEditProject(asset.projectTag || "");
    setEditPage(asset.pageTag || "");
    setEditNotes(asset.notes || "");
    setConvFormat("avif");
    setConvMaxWidth("");
    setConvQuality(65);
    setProbeResult(null);
    setProbeError(null);
  }

  function buildDownloadUrl(
    assetId: string,
    format: ExportFormat,
    maxWidth?: string,
    quality?: number,
    probe = false
  ) {
    const params = new URLSearchParams({ format });
    if (maxWidth && parseInt(maxWidth, 10) > 0) params.set("maxWidth", maxWidth);
    if (quality && format !== "original") params.set("quality", String(quality));
    if (probe) params.set("probe", "1");
    return `/api/portal/admin/assets/${assetId}/download?${params.toString()}`;
  }

  async function handleProbeConversion() {
    if (!activeAsset) return;
    setProbing(true);
    setProbeError(null);
    setProbeResult(null);
    try {
      const url = buildDownloadUrl(
        activeAsset.id,
        convFormat,
        convMaxWidth,
        convQuality,
        true
      );
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setProbeError(data.error || "Conversion preview failed.");
        return;
      }
      setProbeResult(data);
    } catch {
      setProbeError("Network error during conversion.");
    } finally {
      setProbing(false);
    }
  }

  async function handleBulkZipExport() {
    setExportError(null);
    const targetIds =
      selectedIds.size > 0
        ? Array.from(selectedIds)
        : filteredAssets.map((a) => a.id);

    if (targetIds.length === 0) {
      setExportError("No photos match the current selection.");
      return;
    }

    setExportingZip(true);
    try {
      const res = await fetch(`/api/portal/admin/clients/${client.id}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: zipMode,
          maxWidth: zipMaxWidth ? parseInt(zipMaxWidth, 10) : null,
          assetIds: targetIds,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setExportError(data.error || "Failed to generate ZIP export.");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${client.slug}-${zipMode === "both" ? "avif-webp" : zipMode}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Network error while exporting ZIP.");
    } finally {
      setExportingZip(false);
    }
  }

  async function handleSaveAsset() {
    if (!activeAsset) return;
    setSavingAsset(true);
    try {
      const res = await fetch(`/api/portal/assets/${activeAsset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folder: editFolder || "General",
          projectTag: editProject || null,
          pageTag: editPage || null,
          notes: editNotes || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAssets((prev) =>
          prev.map((a) => (a.id === activeAsset.id ? data.asset : a))
        );
        setActiveAsset(data.asset);
        if (!folders.includes(data.asset.folder)) {
          setFolders((prev) => [...prev, data.asset.folder].sort());
        }
      }
    } finally {
      setSavingAsset(false);
    }
  }

  async function handleDeleteAsset() {
    if (!activeAsset) return;
    if (!confirm(`Permanently delete "${activeAsset.originalFilename}"?`)) return;
    setDeletingAsset(true);
    try {
      const res = await fetch(`/api/portal/assets/${activeAsset.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setAssets((prev) => prev.filter((a) => a.id !== activeAsset.id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(activeAsset.id);
          return next;
        });
        setActiveAsset(null);
      }
    } finally {
      setDeletingAsset(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsError(null);
    setSettingsNotice(null);
    setSavingSettings(true);
    try {
      const presetProjects = projectsCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const presetPages = pagesCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch(`/api/portal/admin/clients/${client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: settingsEmail,
          isActive: settingsActive,
          presetProjects,
          presetPages,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSettingsError(data.error || "Failed to save settings.");
        return;
      }
      setClient(data.client);
      setSettingsNotice("Presets and account settings saved.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleGenerateInvite(sendEmail: boolean) {
    setInviteSending(true);
    setInviteFeedback(null);
    try {
      const res = await fetch(`/api/portal/admin/clients/${client.id}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "invite", sendEmail }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setInviteFeedback(data.error || "Failed to generate invite link.");
        return;
      }
      setGeneratedInviteUrl(data.inviteUrl);
      if (sendEmail) {
        setInviteFeedback(
          data.emailStatus?.sent
            ? `Fresh invite link emailed to ${client.email}.`
            : `Invite link generated (email not sent: ${data.emailStatus?.error || "SMTP unconfigured"}).`
        );
      } else {
        setInviteFeedback("Fresh 7-day invite link generated below.");
      }
    } finally {
      setInviteSending(false);
    }
  }

  async function handleSetTempPassword(e: React.FormEvent) {
    e.preventDefault();
    if (newTempPassword.length < 8) {
      setInviteFeedback("Password must be at least 8 characters.");
      return;
    }
    setInviteSending(true);
    setInviteFeedback(null);
    try {
      const res = await fetch(`/api/portal/admin/clients/${client.id}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "password",
          tempPassword: newTempPassword,
          sendEmail: false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setInviteFeedback(data.error || "Failed to set password.");
        return;
      }
      setNewTempPassword("");
      setGeneratedInviteUrl(null);
      setInviteFeedback("Client password updated.");
    } finally {
      setInviteSending(false);
    }
  }

  async function handleDeleteClient() {
    if (
      !confirm(
        `Permanently delete "${client.businessName}" and all ${assets.length} uploaded photos? This cannot be undone.`
      )
    ) {
      return;
    }
    setDeletingClient(true);
    try {
      const res = await fetch(`/api/portal/admin/clients/${client.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/portal/admin");
        router.refresh();
      }
    } finally {
      setDeletingClient(false);
    }
  }

  const totalBytes = assets.reduce((sum, a) => sum + a.sizeBytes, 0);
  const exportTargetCount =
    selectedIds.size > 0 ? selectedIds.size : filteredAssets.length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="panel brackets rounded-md p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/portal/admin"
            className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-cyan-300 hover:text-cyan-200"
          >
            <ArrowLeft size={14} />
            <span>All Clients</span>
          </Link>
          <span
            className={`tag text-[11px] py-0.5 px-2.5 ${
              client.isActive
                ? "border-emerald-500/40 text-emerald-300"
                : "border-red-500/40 text-red-300"
            }`}
          >
            {client.isActive ? "Active" : "Paused"}
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl text-slate-100">{client.businessName}</h1>
            <p className="text-xs text-slate-400">
              {client.contactName ? `${client.contactName} · ` : ""}
              {client.email} · {assets.length} photo{assets.length === 1 ? "" : "s"} ({formatBytes(totalBytes)})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("photos")}
              className={`rounded-full px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                tab === "photos"
                  ? "bg-cyan-400 text-[#042830] border-cyan-400"
                  : "bg-[#0b1419] text-slate-200 border-cyan-500/30 hover:border-cyan-400"
              }`}
            >
              <ImageIcon size={14} />
              <span>Photos &amp; Converter</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("details")}
              className={`rounded-full px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                tab === "details"
                  ? "bg-cyan-400 text-[#042830] border-cyan-400"
                  : "bg-[#0b1419] text-slate-200 border-cyan-500/30 hover:border-cyan-400"
              }`}
            >
              <Building2 size={14} />
              <span>Business Details</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("settings")}
              className={`rounded-full px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                tab === "settings"
                  ? "bg-cyan-400 text-[#042830] border-cyan-400"
                  : "bg-[#0b1419] text-slate-200 border-cyan-500/30 hover:border-cyan-400"
              }`}
            >
              <Settings size={14} />
              <span>Presets &amp; Access</span>
            </button>
          </div>
        </div>
      </header>

      {/* TAB 1: PHOTOS & ON-DEMAND CONVERTER */}
      {tab === "photos" && (
        <div className="space-y-5">
          {/* Bulk On-Demand AVIF / WebP Export Bar */}
          <div className="panel rounded-md p-4 md:p-5 border border-cyan-500/35 space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-cyan-300">
                  <Sparkles size={14} />
                  <span>On-Demand Web Export (AVIF &amp; WebP)</span>
                </div>
                <p className="text-xs text-slate-400">
                  Converts originals on the fly without storing duplicates in Vercel Blob. Folders are preserved inside the ZIP.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="ZIP export format"
                  value={zipMode}
                  onChange={(e) => setZipMode(e.target.value as ZipExportMode)}
                  className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                >
                  <option value="both">AVIF + WebP (Both)</option>
                  <option value="avif">AVIF only</option>
                  <option value="webp">WebP only</option>
                  <option value="original">Originals only</option>
                </select>

                <select
                  aria-label="ZIP max width"
                  value={zipMaxWidth}
                  onChange={(e) => setZipMaxWidth(e.target.value)}
                  className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                >
                  <option value="">Original resolution</option>
                  <option value="2400">Max 2400px wide</option>
                  <option value="1920">Max 1920px wide</option>
                  <option value="1200">Max 1200px wide</option>
                </select>

                <button
                  type="button"
                  onClick={handleBulkZipExport}
                  disabled={exportingZip || exportTargetCount === 0}
                  className="btn btn-primary text-xs py-2 px-4 disabled:opacity-50 cursor-pointer"
                >
                  {exportingZip ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Converting...</span>
                    </>
                  ) : (
                    <>
                      <FileArchive size={14} />
                      <span>
                        Download ZIP ({exportTargetCount})
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {exportError && (
              <p role="alert" className="text-xs text-red-300">
                {exportError}
              </p>
            )}
          </div>

          {/* Filter & Selection Toolbar */}
          <div className="panel rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedFolder("ALL")}
                className={`rounded-full px-3 py-1 text-xs border transition-colors cursor-pointer ${
                  selectedFolder === "ALL"
                    ? "bg-cyan-400/20 border-cyan-400 text-cyan-200"
                    : "bg-[#091015] border-slate-700 text-slate-300 hover:border-cyan-500/50"
                }`}
              >
                All Folders ({assets.length})
              </button>
              {folders.map((folder) => {
                const count = assets.filter((a) => a.folder === folder).length;
                return (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setSelectedFolder(folder)}
                    className={`rounded-full px-3 py-1 text-xs border transition-colors cursor-pointer ${
                      selectedFolder === folder
                        ? "bg-cyan-400/20 border-cyan-400 text-cyan-200"
                        : "bg-[#091015] border-slate-700 text-slate-300 hover:border-cyan-500/50"
                    }`}
                  >
                    {folder} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center justify-between">
              <div className="grid gap-2.5 sm:grid-cols-3 flex-1">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search filename, tag, or notes..."
                    className="w-full bg-[#0b1419] border border-cyan-500/30 rounded-md pl-8 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  />
                </div>
                <select
                  aria-label="Filter by project"
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                >
                  <option value="ALL">All Projects</option>
                  {allProjects.map((p) => (
                    <option key={p} value={p}>
                      Project: {p}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by page"
                  value={pageFilter}
                  onChange={(e) => setPageFilter(e.target.value)}
                  className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                >
                  <option value="ALL">All Pages</option>
                  {allPages.map((p) => (
                    <option key={p} value={p}>
                      Page: {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {filteredAssets.length > 0 && (
                  <button
                    type="button"
                    onClick={
                      selectedIds.size === filteredAssets.length
                        ? clearSelection
                        : selectAllVisible
                    }
                    className="btn text-xs py-2 px-3.5 cursor-pointer"
                  >
                    {selectedIds.size === filteredAssets.length ? (
                      <>
                        <CheckSquare size={14} />
                        <span>Clear ({selectedIds.size})</span>
                      </>
                    ) : (
                      <>
                        <Square size={14} />
                        <span>Select Visible</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setUploaderOpen(true)}
                  className="btn text-xs py-2 px-3.5 cursor-pointer"
                >
                  <Upload size={14} />
                  <span>Upload</span>
                </button>
              </div>
            </div>
          </div>

          {/* Photo Cards */}
          {filteredAssets.length === 0 ? (
            <div className="panel rounded-md p-10 text-center space-y-3">
              <p className="text-slate-200 font-medium">
                {assets.length === 0
                  ? "This client hasn't uploaded any photos yet."
                  : "No photos match your filters."}
              </p>
              <p className="text-xs text-slate-400">
                {assets.length === 0
                  ? "Share their invite link from Presets & Access, or upload photos on their behalf."
                  : "Adjust folder, project, or page filters above."}
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredAssets.map((asset) => {
                const isSelected = selectedIds.has(asset.id);
                return (
                  <div
                    key={asset.id}
                    className={`panel rounded-md p-3 flex flex-col gap-3 border transition-colors ${
                      isSelected ? "border-cyan-400" : "border-[#162128]"
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full rounded-sm overflow-hidden bg-[#060b0f] border border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => openInspector(asset)}
                        className="block h-full w-full cursor-pointer"
                        aria-label={`Inspect ${asset.originalFilename}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/portal/assets/${asset.id}/file?w=640`}
                          alt={asset.originalFilename}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleSelect(asset.id)}
                        aria-label={isSelected ? "Deselect photo" : "Select photo"}
                        className={`absolute top-2 left-2 h-7 w-7 rounded-md inline-flex items-center justify-center border backdrop-blur-sm cursor-pointer ${
                          isSelected
                            ? "bg-cyan-400 text-[#042830] border-cyan-300"
                            : "bg-black/60 text-slate-200 border-white/20 hover:border-cyan-400"
                        }`}
                      >
                        {isSelected ? <Check size={15} /> : <Square size={14} />}
                      </button>
                    </div>

                    <div className="space-y-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => openInspector(asset)}
                        className="text-left text-sm font-medium text-slate-100 hover:text-cyan-300 truncate block w-full cursor-pointer"
                      >
                        {asset.originalFilename}
                      </button>

                      <div className="flex flex-wrap gap-1">
                        <span className="tag text-[10px] py-0.5 px-2">
                          <Folder size={10} className="mr-1 text-cyan-300" />
                          {asset.folder}
                        </span>
                        {asset.projectTag && (
                          <span className="tag text-[10px] py-0.5 px-2 text-cyan-200">
                            <Tag size={9} className="mr-1" />
                            {asset.projectTag}
                          </span>
                        )}
                        {asset.pageTag && (
                          <span className="tag text-[10px] py-0.5 px-2 border-slate-600">
                            Page: {asset.pageTag}
                          </span>
                        )}
                      </div>

                      {asset.notes && (
                        <p className="text-xs text-slate-400 line-clamp-2">{asset.notes}</p>
                      )}

                      <p className="text-[11px] text-slate-500">
                        {formatBytes(asset.sizeBytes)}
                        {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
                      </p>
                    </div>

                    {/* One-click On-Demand Downloads */}
                    <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-800/80">
                      <a
                        href={buildDownloadUrl(asset.id, "avif")}
                        className="rounded-full border border-cyan-500/40 bg-[#0b1419] py-1 text-center text-[11px] font-medium text-cyan-300 hover:bg-cyan-400 hover:text-[#042830] hover:no-underline transition-colors"
                      >
                        .avif
                      </a>
                      <a
                        href={buildDownloadUrl(asset.id, "webp")}
                        className="rounded-full border border-cyan-500/40 bg-[#0b1419] py-1 text-center text-[11px] font-medium text-cyan-300 hover:bg-cyan-400 hover:text-[#042830] hover:no-underline transition-colors"
                      >
                        .webp
                      </a>
                      <a
                        href={buildDownloadUrl(asset.id, "original")}
                        className="rounded-full border border-slate-700 bg-[#0b1419] py-1 text-center text-[11px] font-medium text-slate-300 hover:border-cyan-400 hover:text-cyan-200 hover:no-underline transition-colors"
                      >
                        Orig
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BUSINESS DETAILS */}
      {tab === "details" && (
        <BusinessDetailsForm
          client={client}
          saveEndpoint={`/api/portal/admin/clients/${client.id}`}
          onSaved={(updated) => setClient(updated)}
          showCopyMarkdown
        />
      )}

      {/* TAB 3: PRESETS & ACCESS */}
      {tab === "settings" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Presets & Account */}
          <form onSubmit={handleSaveSettings} className="panel rounded-md p-6 space-y-5">
            <div>
              <h2 className="text-lg text-slate-100">Tag Presets &amp; Account</h2>
              <p className="text-xs text-slate-400">
                Pre-configure project and page choices shown to the client when they upload photos.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="st-email" className="text-xs uppercase tracking-wider text-cyan-300">
                Client Login Email
              </label>
              <input
                id="st-email"
                type="email"
                required
                value={settingsEmail}
                onChange={(e) => setSettingsEmail(e.target.value)}
                className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="st-projects" className="text-xs uppercase tracking-wider text-cyan-300">
                Preset Projects (comma-separated)
              </label>
              <input
                id="st-projects"
                value={projectsCsv}
                onChange={(e) => setProjectsCsv(e.target.value)}
                placeholder="Website Redesign, Spring Promo"
                className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="st-pages" className="text-xs uppercase tracking-wider text-cyan-300">
                Preset Target Pages (comma-separated)
              </label>
              <input
                id="st-pages"
                value={pagesCsv}
                onChange={(e) => setPagesCsv(e.target.value)}
                placeholder="Home, About, Services, Contact"
                className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsActive}
                onChange={(e) => setSettingsActive(e.target.checked)}
                className="accent-cyan-400 h-4 w-4"
              />
              <span>Account active (uncheck to pause client login)</span>
            </label>

            {settingsError && <p className="text-sm text-red-300">{settingsError}</p>}
            {settingsNotice && (
              <p className="text-sm text-emerald-300 flex items-center gap-1.5">
                <Check size={15} />
                <span>{settingsNotice}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="btn btn-primary text-xs py-2.5 px-5 disabled:opacity-60 cursor-pointer"
            >
              <Save size={14} />
              <span>{savingSettings ? "Saving..." : "Save Settings"}</span>
            </button>
          </form>

          {/* Login Access & Danger Zone */}
          <div className="space-y-6">
            <div className="panel rounded-md p-6 space-y-5">
              <div>
                <h2 className="text-lg text-slate-100">Invite &amp; Password Reset</h2>
                <p className="text-xs text-slate-400">
                  Generate a fresh 7-day setup link (works for onboarding or password resets) or assign a temporary password.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => handleGenerateInvite(false)}
                  disabled={inviteSending}
                  className="btn text-xs py-2 px-4 cursor-pointer"
                >
                  <KeyRound size={14} />
                  <span>Generate Invite Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerateInvite(true)}
                  disabled={inviteSending}
                  className="btn btn-primary text-xs py-2 px-4 cursor-pointer"
                >
                  <span>Generate &amp; Email Link</span>
                </button>
              </div>

              {generatedInviteUrl && (
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider text-cyan-300 block">
                    Shareable Invite Link
                  </label>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={generatedInviteUrl}
                      className="flex-1 bg-[#070c10] border border-slate-700 rounded-md px-3 py-2 text-xs text-cyan-200 font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(generatedInviteUrl);
                        setCopiedInvite(true);
                        setTimeout(() => setCopiedInvite(false), 2000);
                      }}
                      className="btn text-xs py-2 px-3 shrink-0 cursor-pointer"
                    >
                      {copiedInvite ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedInvite ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>
              )}

              <form
                onSubmit={handleSetTempPassword}
                className="pt-4 border-t border-slate-800 space-y-3"
              >
                <label
                  htmlFor="admin-temp-pw"
                  className="text-xs uppercase tracking-wider text-cyan-300 block"
                >
                  Or Set a Direct Password
                </label>
                <div className="flex gap-2">
                  <input
                    id="admin-temp-pw"
                    type="text"
                    minLength={8}
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    placeholder="New password (8+ chars)"
                    className="flex-1 bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={inviteSending || newTempPassword.length < 8}
                    className="btn text-xs py-2 px-4 disabled:opacity-40 cursor-pointer"
                  >
                    Set Password
                  </button>
                </div>
              </form>

              {inviteFeedback && (
                <p className="text-xs text-cyan-200">{inviteFeedback}</p>
              )}
            </div>

            <div className="panel rounded-md p-6 border border-red-500/30 space-y-3">
              <h3 className="text-base text-red-300">Danger Zone</h3>
              <p className="text-xs text-slate-400">
                Permanently deletes this client&apos;s account, business details, and all uploaded blobs from Vercel Blob.
              </p>
              <button
                type="button"
                onClick={handleDeleteClient}
                disabled={deletingClient}
                className="rounded-full px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 border border-red-500/50 text-red-300 hover:bg-red-500/15 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 size={14} />
                <span>{deletingClient ? "Deleting..." : "Delete Client & All Photos"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Uploader Modal (Admin upload on behalf of client) */}
      <PhotoUploaderModal
        open={uploaderOpen}
        onClose={() => setUploaderOpen(false)}
        clientId={client.id}
        isAdminUpload
        blobAccess={blobAccess}
        blobConfigured={blobConfigured}
        folders={folders}
        defaultFolder={selectedFolder === "ALL" ? "General" : selectedFolder}
        presetProjects={allProjects}
        presetPages={allPages}
        onUploaded={(newAssets, usedFolders) => {
          setAssets((prev) => [...newAssets, ...prev]);
          setFolders((prev) => {
            const merged = new Set([...prev, ...usedFolders]);
            return Array.from(merged).sort((a, b) => a.localeCompare(b));
          });
        }}
      />

      {/* Asset Inspector + On-Demand Converter Modal */}
      {activeAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Inspect and convert photo"
        >
          <div className="panel rounded-md w-full max-w-5xl max-h-[92dvh] overflow-y-auto border border-cyan-500/30">
            <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
              <div className="min-w-0">
                <h2 className="text-base text-slate-100 truncate">
                  {activeAsset.originalFilename}
                </h2>
                <p className="text-xs text-slate-400">
                  Original: {formatBytes(activeAsset.sizeBytes)}
                  {activeAsset.width && activeAsset.height
                    ? ` · ${activeAsset.width}×${activeAsset.height}`
                    : ""}{" "}
                  · {activeAsset.contentType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveAsset(null)}
                aria-label="Close inspector"
                className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-slate-700 text-slate-300 hover:border-cyan-400 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid gap-6 p-5 lg:grid-cols-2">
              <div className="space-y-4">
                <div className="rounded-sm overflow-hidden bg-[#060b0f] border border-slate-800 flex items-center justify-center min-h-[260px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/portal/assets/${activeAsset.id}/file?preview=1`}
                    alt={activeAsset.originalFilename}
                    className="max-h-[420px] w-full object-contain"
                  />
                </div>

                {/* On-Demand Converter Box */}
                <div className="rounded-md border border-cyan-500/35 bg-[#070d12] p-4 space-y-4">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-cyan-300">
                    <Sparkles size={14} />
                    <span>On-Demand Converter</span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="conv-fmt" className="text-[11px] uppercase text-slate-400">
                        Format
                      </label>
                      <select
                        id="conv-fmt"
                        value={convFormat}
                        onChange={(e) => {
                          const next = e.target.value as ExportFormat;
                          setConvFormat(next);
                          setConvQuality(next === "avif" ? 65 : 82);
                          setProbeResult(null);
                        }}
                        className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-2.5 py-2 text-xs text-slate-100"
                      >
                        <option value="avif">AVIF (.avif)</option>
                        <option value="webp">WebP (.webp)</option>
                        <option value="original">Original</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="conv-width" className="text-[11px] uppercase text-slate-400">
                        Max Width
                      </label>
                      <select
                        id="conv-width"
                        value={convMaxWidth}
                        onChange={(e) => {
                          setConvMaxWidth(e.target.value);
                          setProbeResult(null);
                        }}
                        className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-2.5 py-2 text-xs text-slate-100"
                      >
                        <option value="">Original</option>
                        <option value="2400">2400px</option>
                        <option value="1920">1920px</option>
                        <option value="1200">1200px</option>
                        <option value="800">800px</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="conv-q" className="text-[11px] uppercase text-slate-400">
                        Quality ({convQuality})
                      </label>
                      <input
                        id="conv-q"
                        type="range"
                        min={30}
                        max={95}
                        disabled={convFormat === "original"}
                        value={convQuality}
                        onChange={(e) => {
                          setConvQuality(Number(e.target.value));
                          setProbeResult(null);
                        }}
                        className="accent-cyan-400 mt-2"
                      />
                    </div>
                  </div>

                  {probeResult && (
                    <div className="rounded-md border border-emerald-500/30 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {formatBytes(probeResult.originalBytes)} →{" "}
                        <strong>{formatBytes(probeResult.convertedBytes)}</strong>
                        {probeResult.savingsPercent > 0
                          ? ` (-${probeResult.savingsPercent}%)`
                          : ""}
                      </span>
                      {probeResult.width && probeResult.height && (
                        <span className="text-slate-300">
                          {probeResult.width}×{probeResult.height}
                        </span>
                      )}
                    </div>
                  )}

                  {probeError && <p className="text-xs text-red-300">{probeError}</p>}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleProbeConversion}
                      disabled={probing}
                      className="btn text-xs py-2 px-3.5 cursor-pointer"
                    >
                      {probing ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Checking...</span>
                        </>
                      ) : (
                        <span>Check Size</span>
                      )}
                    </button>

                    <a
                      href={buildDownloadUrl(
                        activeAsset.id,
                        convFormat,
                        convMaxWidth,
                        convQuality
                      )}
                      className="btn btn-primary text-xs py-2 px-4 hover:no-underline"
                    >
                      <Download size={14} />
                      <span>
                        Download{" "}
                        {convFormat === "original"
                          ? "Original"
                          : `.${convFormat}`}
                      </span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Editable Metadata */}
              <div className="space-y-4">
                <TagComboInput
                  label="Folder"
                  optional={false}
                  value={editFolder}
                  onChange={setEditFolder}
                  presets={folders}
                />
                <TagComboInput
                  label="Project"
                  value={editProject}
                  onChange={setEditProject}
                  presets={allProjects}
                />
                <TagComboInput
                  label="Target Page"
                  value={editPage}
                  onChange={setEditPage}
                  presets={allPages}
                />
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="admin-asset-notes"
                    className="text-xs uppercase tracking-wider text-cyan-300"
                  >
                    Client Notes / Caption
                  </label>
                  <textarea
                    id="admin-asset-notes"
                    rows={4}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleDeleteAsset}
                    disabled={deletingAsset}
                    className="rounded-full px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 border border-red-500/40 text-red-300 hover:bg-red-500/15 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>{deletingAsset ? "Deleting..." : "Delete Photo"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAsset}
                    disabled={savingAsset}
                    className="btn btn-primary text-xs py-2 px-5 disabled:opacity-50 cursor-pointer"
                  >
                    <Save size={14} />
                    <span>{savingAsset ? "Saving..." : "Save Metadata"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
