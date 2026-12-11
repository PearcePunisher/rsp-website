"use client";

import { useState, useRef, useEffect } from "react";
import { upload } from "@vercel/blob/client";
import {
  AlertCircle,
  CheckCircle2,
  FolderOpen,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import TagComboInput from "./TagComboInput";
import {
  MAX_UPLOAD_BYTES,
  formatBytes,
  sanitizeFilename,
  sanitizeFolderName,
  type BlobAccessMode,
  type PortalAsset,
} from "@/lib/portal/types";

interface QueuedFile {
  localId: string;
  file: File;
  previewUrl: string | null;
  width: number | null;
  height: number | null;
  folder: string;
  projectTag: string;
  pageTag: string;
  notes: string;
  customOverrides: boolean;
  status: "queued" | "uploading" | "saving" | "done" | "error";
  progress: number;
  error?: string;
}

interface PhotoUploaderModalProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
  isAdminUpload?: boolean;
  blobAccess: BlobAccessMode;
  blobConfigured: boolean;
  folders: string[];
  defaultFolder: string;
  presetProjects: string[];
  presetPages: string[];
  onUploaded: (newAssets: PortalAsset[], usedFolders: string[]) => void;
}

async function readImageDimensions(
  file: File
): Promise<{ width: number | null; height: number | null }> {
  try {
    if (typeof createImageBitmap === "function") {
      const bmp = await createImageBitmap(file);
      const dims = { width: bmp.width, height: bmp.height };
      bmp.close();
      return dims;
    }
  } catch {
    // HEIC or unsupported in browser — server/sharp will still handle it
  }
  return { width: null, height: null };
}

export default function PhotoUploaderModal({
  open,
  onClose,
  clientId,
  isAdminUpload = false,
  blobAccess,
  blobConfigured,
  folders,
  defaultFolder,
  presetProjects,
  presetPages,
  onUploaded,
}: PhotoUploaderModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [batchFolder, setBatchFolder] = useState(defaultFolder || "General");
  const [batchProject, setBatchProject] = useState("");
  const [batchPage, setBatchPage] = useState("");
  const [batchNotes, setBatchNotes] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setBatchFolder(defaultFolder && defaultFolder !== "ALL" ? defaultFolder : "General");
      setGlobalError(null);
    }
  }, [open, defaultFolder]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      queue.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!open) return null;

  function applyBatchToNonOverridden(
    nextFolder: string,
    nextProject: string,
    nextPage: string,
    nextNotes: string
  ) {
    setQueue((prev) =>
      prev.map((item) =>
        item.status === "queued" && !item.customOverrides
          ? {
              ...item,
              folder: nextFolder,
              projectTag: nextProject,
              pageTag: nextPage,
              notes: nextNotes,
            }
          : item
      )
    );
  }

  async function addFiles(fileList: FileList | File[]) {
    setGlobalError(null);
    const incoming = Array.from(fileList);
    const additions: QueuedFile[] = [];

    for (const file of incoming) {
      const isImage =
        file.type.startsWith("image/") ||
        /\.(jpe?g|png|webp|avif|gif|tiff?|heic|heif)$/i.test(file.name);
      if (!isImage) {
        setGlobalError(`Skipped "${file.name}" — only image files are supported.`);
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setGlobalError(
          `Skipped "${file.name}" — exceeds ${formatBytes(MAX_UPLOAD_BYTES)} limit.`
        );
        continue;
      }
      const previewUrl =
        file.type && !/heic|heif|tiff/i.test(file.type)
          ? URL.createObjectURL(file)
          : null;
      const dims = await readImageDimensions(file);
      additions.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl,
        width: dims.width,
        height: dims.height,
        folder: batchFolder || "General",
        projectTag: batchProject,
        pageTag: batchPage,
        notes: batchNotes,
        customOverrides: false,
        status: "queued",
        progress: 0,
      });
    }

    if (additions.length > 0) {
      setQueue((prev) => [...prev, ...additions]);
    }
  }

  function removeItem(localId: string) {
    setQueue((prev) => {
      const target = prev.find((i) => i.localId === localId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.localId !== localId);
    });
  }

  function updateItem(
    localId: string,
    patch: Partial<Pick<QueuedFile, "folder" | "projectTag" | "pageTag" | "notes">>
  ) {
    setQueue((prev) =>
      prev.map((item) =>
        item.localId === localId
          ? { ...item, ...patch, customOverrides: true }
          : item
      )
    );
  }

  async function startUpload() {
    const pending = queue.filter((i) => i.status === "queued" || i.status === "error");
    if (pending.length === 0) return;

    setUploading(true);
    setGlobalError(null);
    const createdAssets: PortalAsset[] = [];
    const usedFolders = new Set<string>();

    for (const item of pending) {
      const safeFolder = sanitizeFolderName(item.folder);
      const safeFile = sanitizeFilename(item.file.name);
      const pathname = `portal/${clientId}/${safeFolder}/${safeFile}`;

      setQueue((prev) =>
        prev.map((q) =>
          q.localId === item.localId
            ? { ...q, status: "uploading", progress: 5, error: undefined }
            : q
        )
      );

      try {
        const blob = await upload(pathname, item.file, {
          access: blobAccess,
          handleUploadUrl: "/api/portal/upload",
          clientPayload: isAdminUpload ? JSON.stringify({ clientId }) : undefined,
          onUploadProgress: ({ percentage }) => {
            setQueue((prev) =>
              prev.map((q) =>
                q.localId === item.localId
                  ? { ...q, progress: Math.min(95, Math.round(percentage)) }
                  : q
              )
            );
          },
        });

        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId ? { ...q, status: "saving", progress: 98 } : q
          )
        );

        const res = await fetch("/api/portal/assets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId: isAdminUpload ? clientId : undefined,
            blobUrl: blob.url,
            originalFilename: item.file.name,
            contentType: item.file.type || blob.contentType || "image/jpeg",
            width: item.width,
            height: item.height,
            folder: safeFolder,
            projectTag: item.projectTag || null,
            pageTag: item.pageTag || null,
            notes: item.notes || null,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Failed to save photo record.");
        }

        createdAssets.push(data.asset);
        usedFolders.add(safeFolder);
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId ? { ...q, status: "done", progress: 100 } : q
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed";
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? { ...q, status: "error", error: msg }
              : q
          )
        );
      }
    }

    setUploading(false);
    if (createdAssets.length > 0) {
      onUploaded(createdAssets, Array.from(usedFolders));
    }
  }

  function handleClose() {
    if (uploading) return;
    queue.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setQueue([]);
    onClose();
  }

  const readyCount = queue.filter((i) => i.status === "queued" || i.status === "error").length;
  const doneCount = queue.filter((i) => i.status === "done").length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload Photos"
    >
      <div className="panel rounded-md w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden border border-cyan-500/30">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg text-slate-100">Upload Photos</h2>
            <p className="text-xs text-slate-400">
              Choose a folder and optionally tag your photos with a project and target page.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={uploading}
            aria-label="Close uploader"
            className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-slate-700 text-slate-300 hover:border-cyan-400 hover:text-cyan-300 disabled:opacity-40 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-6 flex-1">
          {!blobConfigured && (
            <div className="rounded-md border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-sm text-amber-200 flex items-start gap-2.5">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <div>
                <strong>Vercel Blob is not configured yet.</strong> Add{" "}
                <code className="text-xs bg-black/40 px-1.5 py-0.5 rounded">
                  BLOB_READ_WRITE_TOKEN
                </code>{" "}
                to your environment variables to enable photo uploads.
              </div>
            </div>
          )}

          {/* Batch metadata controls */}
          <div className="rounded-md border border-slate-800 bg-[#070c10] p-4 space-y-4">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-300">
              <FolderOpen size={14} className="text-cyan-300" />
              <span>Folder &amp; Tags for this Batch</span>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <TagComboInput
                label="Folder"
                optional={false}
                value={batchFolder}
                onChange={(val) => {
                  setBatchFolder(val);
                  applyBatchToNonOverridden(val, batchProject, batchPage, batchNotes);
                }}
                presets={folders}
                placeholder="e.g. Headshots or Storefront"
                helperText="Pick an existing folder or type a new one."
              />

              <TagComboInput
                label="Project"
                value={batchProject}
                onChange={(val) => {
                  setBatchProject(val);
                  applyBatchToNonOverridden(batchFolder, val, batchPage, batchNotes);
                }}
                presets={presetProjects}
                placeholder="e.g. Fall Menu Shoot"
              />

              <TagComboInput
                label="Target Page"
                value={batchPage}
                onChange={(val) => {
                  setBatchPage(val);
                  applyBatchToNonOverridden(batchFolder, batchProject, val, batchNotes);
                }}
                presets={presetPages}
                placeholder="e.g. Home, About, Services"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="batch-notes"
                className="text-xs tracking-wider uppercase text-cyan-300"
              >
                Batch Notes / Placement Hint <span className="text-slate-500 normal-case">(Optional)</span>
              </label>
              <input
                id="batch-notes"
                value={batchNotes}
                onChange={(e) => {
                  const val = e.target.value;
                  setBatchNotes(val);
                  applyBatchToNonOverridden(batchFolder, batchProject, batchPage, val);
                }}
                placeholder="e.g. Use the wide shots for the hero banner"
                className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files?.length) {
                void addFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-md border-2 border-dashed p-7 text-center transition-colors cursor-pointer ${
              dragging
                ? "border-cyan-400 bg-cyan-500/10"
                : "border-cyan-500/30 bg-[#080f14] hover:border-cyan-400/70"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.heic,.heif"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void addFiles(e.target.files);
                  e.target.value = "";
                }
              }}
            />
            <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full border border-cyan-500/40 bg-cyan-500/10 text-cyan-300">
              <ImagePlus size={20} />
            </div>
            <p className="text-sm font-medium text-slate-100">
              Drop photos here, or click to browse
            </p>
            <p className="text-xs text-slate-400 mt-1">
              JPG, PNG, WebP, AVIF, HEIC, TIFF up to {formatBytes(MAX_UPLOAD_BYTES)} each
            </p>
          </div>

          {globalError && (
            <div
              role="alert"
              className="rounded-md border border-red-500/40 bg-red-950/40 px-3.5 py-2.5 text-sm text-red-200"
            >
              {globalError}
            </div>
          )}

          {/* File queue */}
          {queue.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {queue.length} photo{queue.length === 1 ? "" : "s"} queued
                  {doneCount > 0 ? ` (${doneCount} uploaded)` : ""}
                </span>
                {!uploading && (
                  <button
                    type="button"
                    onClick={() => {
                      queue.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl));
                      setQueue([]);
                    }}
                    className="text-slate-400 hover:text-red-300 cursor-pointer"
                  >
                    Clear list
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {queue.map((item) => (
                  <div
                    key={item.localId}
                    className="rounded-md border border-slate-800 bg-[#070d12] p-3 flex flex-col sm:flex-row gap-3 items-start sm:items-center"
                  >
                    <div className="h-14 w-14 shrink-0 rounded-sm bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center text-[10px] text-slate-400">
                      {item.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span>IMG</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 w-full space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-slate-100 truncate font-medium">
                          {item.file.name}
                        </p>
                        <span className="text-xs text-slate-400 shrink-0">
                          {formatBytes(item.file.size)}
                          {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                        </span>
                      </div>

                      {item.status === "queued" || item.status === "error" ? (
                        <div className="grid gap-2 sm:grid-cols-3">
                          <input
                            aria-label="Folder"
                            value={item.folder}
                            onChange={(e) => updateItem(item.localId, { folder: e.target.value })}
                            placeholder="Folder"
                            className="bg-[#0b1419] border border-slate-700/80 rounded-md px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                          />
                          <input
                            aria-label="Project tag"
                            value={item.projectTag}
                            onChange={(e) =>
                              updateItem(item.localId, { projectTag: e.target.value })
                            }
                            placeholder="Project (optional)"
                            className="bg-[#0b1419] border border-slate-700/80 rounded-md px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                          />
                          <input
                            aria-label="Target page tag"
                            value={item.pageTag}
                            onChange={(e) =>
                              updateItem(item.localId, { pageTag: e.target.value })
                            }
                            placeholder="Page (optional)"
                            className="bg-[#0b1419] border border-slate-700/80 rounded-md px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                          />
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                item.status === "done" ? "bg-emerald-400" : "bg-cyan-400"
                              }`}
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                          <p className="text-xs text-slate-400 flex items-center gap-1.5">
                            {item.status === "done" ? (
                              <>
                                <CheckCircle2 size={13} className="text-emerald-400" />
                                <span className="text-emerald-300">Uploaded</span>
                              </>
                            ) : (
                              <>
                                <Loader2 size={13} className="animate-spin text-cyan-300" />
                                <span>
                                  {item.status === "saving"
                                    ? "Saving details..."
                                    : `Uploading ${item.progress}%`}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      )}

                      {item.error && (
                        <p className="text-xs text-red-300">{item.error}</p>
                      )}
                    </div>

                    {(item.status === "queued" || item.status === "error") && !uploading && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.localId)}
                        aria-label={`Remove ${item.file.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-300 cursor-pointer shrink-0"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-slate-800 bg-[#070b0f]">
          <p className="text-xs text-slate-400">
            Originals are stored securely in your private folder.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={uploading}
              className="btn text-xs py-2 px-4 disabled:opacity-50 cursor-pointer"
            >
              {doneCount > 0 && readyCount === 0 ? "Done" : "Cancel"}
            </button>
            {readyCount > 0 && (
              <button
                type="button"
                onClick={startUpload}
                disabled={uploading || !blobConfigured}
                className="btn btn-primary text-xs py-2 px-5 disabled:opacity-50 cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <Upload size={14} />
                    <span>
                      Upload {readyCount} Photo{readyCount === 1 ? "" : "s"}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
