"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Save,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import BusinessDetailsForm from "./BusinessDetailsForm";
import PhotoUploaderModal from "./PhotoUploaderModal";
import TagComboInput from "./TagComboInput";
import {
  formatBytes,
  type BlobAccessMode,
  type PortalAsset,
  type PortalClient,
} from "@/lib/portal/types";

interface ClientPortalWorkspaceProps {
  initialClient: PortalClient;
  initialFolders: string[];
  initialAssets: PortalAsset[];
  blobAccess: BlobAccessMode;
  blobConfigured: boolean;
}

export default function ClientPortalWorkspace({
  initialClient,
  initialFolders,
  initialAssets,
  blobAccess,
  blobConfigured,
}: ClientPortalWorkspaceProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"photos" | "details" | "account">("photos");
  const [client, setClient] = useState<PortalClient>(initialClient);
  const [folders, setFolders] = useState<string[]>(initialFolders);
  const [assets, setAssets] = useState<PortalAsset[]>(initialAssets);

  // Filters
  const [selectedFolder, setSelectedFolder] = useState<string>("ALL");
  const [projectFilter, setProjectFilter] = useState<string>("ALL");
  const [pageFilter, setPageFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Folder creation
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);

  // Upload modal
  const [uploaderOpen, setUploaderOpen] = useState(false);

  // Asset edit modal
  const [editingAsset, setEditingAsset] = useState<PortalAsset | null>(null);
  const [editFolder, setEditFolder] = useState("");
  const [editProject, setEditProject] = useState("");
  const [editPage, setEditPage] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingAsset, setSavingAsset] = useState(false);
  const [deletingAsset, setDeletingAsset] = useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of folders) map.set(f, 0);
    for (const a of assets) {
      map.set(a.folder, (map.get(a.folder) ?? 0) + 1);
    }
    return map;
  }, [folders, assets]);

  const allProjects = useMemo(() => {
    const set = new Set<string>(client.presetProjects);
    for (const a of assets) {
      if (a.projectTag) set.add(a.projectTag);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [client.presetProjects, assets]);

  const allPages = useMemo(() => {
    const set = new Set<string>(client.presetPages);
    for (const a of assets) {
      if (a.pageTag) set.add(a.pageTag);
    }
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

  async function handleSignOut() {
    await fetch("/api/portal/auth/logout", { method: "POST" });
    router.push("/portal/login");
    router.refresh();
  }

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreatingFolder(true);
    try {
      const res = await fetch("/api/portal/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newFolderName.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setFolders(data.folders);
        setSelectedFolder(data.folder);
        setNewFolderName("");
      }
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleDeleteFolder(name: string) {
    if (name === "General") return;
    if (!confirm(`Delete folder "${name}"? Any photos inside will be moved to General.`)) {
      return;
    }
    const res = await fetch("/api/portal/folders", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setFolders(data.folders);
      setAssets((prev) =>
        prev.map((a) => (a.folder === name ? { ...a, folder: "General" } : a))
      );
      if (selectedFolder === name) setSelectedFolder("ALL");
    }
  }

  function openAssetModal(asset: PortalAsset) {
    setEditingAsset(asset);
    setEditFolder(asset.folder);
    setEditProject(asset.projectTag || "");
    setEditPage(asset.pageTag || "");
    setEditNotes(asset.notes || "");
  }

  async function handleSaveAsset() {
    if (!editingAsset) return;
    setSavingAsset(true);
    try {
      const res = await fetch(`/api/portal/assets/${editingAsset.id}`, {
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
          prev.map((a) => (a.id === editingAsset.id ? data.asset : a))
        );
        if (!folders.includes(data.asset.folder)) {
          setFolders((prev) => [...prev, data.asset.folder].sort());
        }
        setEditingAsset(null);
      }
    } finally {
      setSavingAsset(false);
    }
  }

  async function handleDeleteAsset() {
    if (!editingAsset) return;
    if (!confirm(`Permanently delete "${editingAsset.originalFilename}"?`)) return;
    setDeletingAsset(true);
    try {
      const res = await fetch(`/api/portal/assets/${editingAsset.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setAssets((prev) => prev.filter((a) => a.id !== editingAsset.id));
        setEditingAsset(null);
      }
    } finally {
      setDeletingAsset(false);
    }
  }

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(false);
    if (newPassword.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New passwords do not match.");
      return;
    }
    setPwLoading(true);
    try {
      const res = await fetch("/api/portal/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPwError(data.error || "Failed to update password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSuccess(true);
    } finally {
      setPwLoading(false);
    }
  }

  const totalBytes = assets.reduce((sum, a) => sum + a.sizeBytes, 0);

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <header className="panel brackets rounded-md p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="tag text-cyan-300 border-cyan-400/50">Client Portal</span>
            <span className="text-xs text-slate-400">{client.email}</span>
          </div>
          <h1 className="text-2xl md:text-3xl text-slate-100">{client.businessName}</h1>
          <p className="text-xs text-slate-400">
            {assets.length} photo{assets.length === 1 ? "" : "s"} uploaded · {formatBytes(totalBytes)} total
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <nav className="flex flex-wrap items-center gap-1.5" aria-label="Portal sections">
            <button
              type="button"
              onClick={() => setTab("photos")}
              className={`rounded-full px-4 py-2 text-xs font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                tab === "photos"
                  ? "bg-cyan-400 text-[#042830] border-cyan-400"
                  : "bg-[#0b1419] text-slate-200 border-cyan-500/30 hover:border-cyan-400"
              }`}
            >
              <ImageIcon size={14} />
              <span>Photos</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("details")}
              className={`rounded-full px-4 py-2 text-xs font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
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
              onClick={() => setTab("account")}
              className={`rounded-full px-4 py-2 text-xs font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                tab === "account"
                  ? "bg-cyan-400 text-[#042830] border-cyan-400"
                  : "bg-[#0b1419] text-slate-200 border-cyan-500/30 hover:border-cyan-400"
              }`}
            >
              <KeyRound size={14} />
              <span>Account</span>
            </button>
          </nav>

          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-full px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 border border-slate-700 text-slate-300 hover:border-red-400/60 hover:text-red-300 transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* TAB 1: PHOTOS */}
      {tab === "photos" && (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr] items-start">
          {/* Folders Sidebar */}
          <aside className="panel rounded-md p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm uppercase tracking-wider text-cyan-300">Folders</h2>
              <span className="text-xs text-slate-500">{folders.length}</span>
            </div>

            <ul className="space-y-1">
              <li>
                <button
                  type="button"
                  onClick={() => setSelectedFolder("ALL")}
                  className={`w-full flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors cursor-pointer ${
                    selectedFolder === "ALL"
                      ? "bg-cyan-500/15 text-cyan-200 border border-cyan-500/40"
                      : "text-slate-300 hover:bg-slate-800/50 border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Folder size={15} />
                    <span>All Photos</span>
                  </span>
                  <span className="text-xs text-slate-400">{assets.length}</span>
                </button>
              </li>

              {folders.map((folder) => (
                <li key={folder} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedFolder(folder)}
                    className={`flex-1 min-w-0 flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors cursor-pointer ${
                      selectedFolder === folder
                        ? "bg-cyan-500/15 text-cyan-200 border border-cyan-500/40"
                        : "text-slate-300 hover:bg-slate-800/50 border border-transparent"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Folder size={15} className="shrink-0" />
                      <span className="truncate">{folder}</span>
                    </span>
                    <span className="text-xs text-slate-400 ml-2">
                      {folderCounts.get(folder) ?? 0}
                    </span>
                  </button>
                  {folder !== "General" && (
                    <button
                      type="button"
                      onClick={() => handleDeleteFolder(folder)}
                      aria-label={`Delete folder ${folder}`}
                      className="p-1.5 text-slate-500 hover:text-red-300 opacity-70 group-hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </li>
              ))}
            </ul>

            <form onSubmit={handleCreateFolder} className="pt-2 border-t border-slate-800 space-y-2">
              <label htmlFor="new-folder-input" className="text-[11px] uppercase tracking-wider text-slate-400">
                New Folder
              </label>
              <div className="flex gap-1.5">
                <input
                  id="new-folder-input"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="e.g. Team Headshots"
                  className="flex-1 min-w-0 bg-[#0b1419] border border-cyan-500/30 rounded-md px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                />
                <button
                  type="submit"
                  disabled={creatingFolder || !newFolderName.trim()}
                  aria-label="Create folder"
                  className="inline-flex items-center justify-center rounded-md border border-cyan-500/40 bg-[#0b1419] px-2.5 text-cyan-300 hover:bg-cyan-400 hover:text-[#042830] disabled:opacity-40 cursor-pointer"
                >
                  <FolderPlus size={15} />
                </button>
              </div>
            </form>
          </aside>

          {/* Main Gallery Area */}
          <div className="space-y-5 min-w-0">
            {/* Toolbar */}
            <div className="panel rounded-md p-4 flex flex-col xl:flex-row gap-3 xl:items-center justify-between">
              <div className="grid gap-2.5 sm:grid-cols-3 flex-1">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search filename or notes..."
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
                  aria-label="Filter by target page"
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

              <button
                type="button"
                onClick={() => setUploaderOpen(true)}
                className="btn btn-primary text-xs py-2.5 px-5 shrink-0 justify-center cursor-pointer"
              >
                <Upload size={15} />
                <span>Upload Photos</span>
              </button>
            </div>

            {/* Grid or Empty State */}
            {filteredAssets.length === 0 ? (
              <div className="panel rounded-md p-10 text-center space-y-4">
                <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
                  <ImageIcon size={22} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg text-slate-100">
                    {assets.length === 0 ? "No photos uploaded yet" : "No matching photos"}
                  </h3>
                  <p className="text-sm text-slate-400 max-w-md mx-auto">
                    {assets.length === 0
                      ? "Upload photos for your website or project. Organize them into folders and tag which project or page they belong on."
                      : "Try clearing your search or switching folders."}
                  </p>
                </div>
                <div className="flex justify-center gap-2.5 pt-1">
                  {assets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFolder("ALL");
                        setProjectFilter("ALL");
                        setPageFilter("ALL");
                        setSearchQuery("");
                      }}
                      className="btn text-xs py-2 px-4 cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setUploaderOpen(true)}
                    className="btn btn-primary text-xs py-2 px-5 cursor-pointer"
                  >
                    <Upload size={14} />
                    <span>Upload Photos</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredAssets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => openAssetModal(asset)}
                    className="panel lift rounded-md p-3 text-left flex flex-col gap-3 cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full rounded-sm overflow-hidden bg-[#060b0f] border border-slate-800/80 relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/portal/assets/${asset.id}/file?w=640`}
                        alt={asset.originalFilename}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="space-y-2 min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">
                        {asset.originalFilename}
                      </p>

                      <div className="flex flex-wrap gap-1.5">
                        <span className="tag text-[11px] py-0.5 px-2.5">
                          <Folder size={11} className="mr-1 text-cyan-300" />
                          {asset.folder}
                        </span>
                        {asset.projectTag && (
                          <span className="tag text-[11px] py-0.5 px-2.5 border-cyan-500/30 text-cyan-200">
                            <Tag size={10} className="mr-1" />
                            {asset.projectTag}
                          </span>
                        )}
                        {asset.pageTag && (
                          <span className="tag text-[11px] py-0.5 px-2.5 border-slate-600 text-slate-300">
                            Page: {asset.pageTag}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500">
                        {formatBytes(asset.sizeBytes)}
                        {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BUSINESS DETAILS */}
      {tab === "details" && (
        <BusinessDetailsForm
          client={client}
          saveEndpoint="/api/portal/profile"
          onSaved={(updated) => setClient(updated)}
        />
      )}

      {/* TAB 3: ACCOUNT */}
      {tab === "account" && (
        <div className="max-w-lg panel rounded-md p-6 space-y-5">
          <div>
            <h2 className="text-lg text-slate-100">Change Password</h2>
            <p className="text-sm text-slate-400">
              Update the password you use to sign in as {client.email}.
            </p>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="pw-current" className="text-xs uppercase tracking-wider text-cyan-300">
                Current Password
              </label>
              <input
                id="pw-current"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="pw-new" className="text-xs uppercase tracking-wider text-cyan-300">
                New Password
              </label>
              <input
                id="pw-new"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="pw-confirm" className="text-xs uppercase tracking-wider text-cyan-300">
                Confirm New Password
              </label>
              <input
                id="pw-confirm"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>

            {pwError && (
              <p role="alert" className="text-sm text-red-300">
                {pwError}
              </p>
            )}
            {pwSuccess && (
              <p role="status" className="text-sm text-emerald-300 flex items-center gap-1.5">
                <Check size={15} />
                <span>Password updated.</span>
              </p>
            )}

            <button
              type="submit"
              disabled={pwLoading}
              className="btn btn-primary text-xs py-2.5 px-5 disabled:opacity-60 cursor-pointer"
            >
              <Save size={14} />
              <span>{pwLoading ? "Updating..." : "Update Password"}</span>
            </button>
          </form>
        </div>
      )}

      {/* Uploader Modal */}
      <PhotoUploaderModal
        open={uploaderOpen}
        onClose={() => setUploaderOpen(false)}
        clientId={client.id}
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

      {/* Asset Edit Modal */}
      {editingAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit photo details"
        >
          <div className="panel rounded-md w-full max-w-4xl max-h-[90dvh] overflow-y-auto border border-cyan-500/30">
            <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
              <div className="min-w-0">
                <h2 className="text-base text-slate-100 truncate">
                  {editingAsset.originalFilename}
                </h2>
                <p className="text-xs text-slate-400">
                  {formatBytes(editingAsset.sizeBytes)}
                  {editingAsset.width && editingAsset.height
                    ? ` · ${editingAsset.width}×${editingAsset.height}`
                    : ""}{" "}
                  · Uploaded {new Date(editingAsset.createdAt).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                aria-label="Close photo details"
                className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-slate-700 text-slate-300 hover:border-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid gap-6 p-5 md:grid-cols-2">
              <div className="rounded-sm overflow-hidden bg-[#060b0f] border border-slate-800 flex items-center justify-center min-h-[240px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/portal/assets/${editingAsset.id}/file?preview=1`}
                  alt={editingAsset.originalFilename}
                  className="max-h-[460px] w-full object-contain"
                />
              </div>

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
                  placeholder="Optional project name"
                />
                <TagComboInput
                  label="Target Page"
                  value={editPage}
                  onChange={setEditPage}
                  presets={allPages}
                  placeholder="Optional target page"
                />
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="edit-asset-notes"
                    className="text-xs uppercase tracking-wider text-cyan-300"
                  >
                    Notes / Caption
                  </label>
                  <textarea
                    id="edit-asset-notes"
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Placement notes, caption, or alt text..."
                    className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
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
                    <span>{deletingAsset ? "Deleting..." : "Delete"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAsset}
                    disabled={savingAsset}
                    className="btn btn-primary text-xs py-2 px-5 disabled:opacity-50 cursor-pointer"
                  >
                    <Save size={14} />
                    <span>{savingAsset ? "Saving..." : "Save Changes"}</span>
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
