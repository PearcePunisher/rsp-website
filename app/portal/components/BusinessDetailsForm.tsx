"use client";

import { useState, useEffect } from "react";
import { Check, Copy, Save } from "lucide-react";
import type { PortalClient, SocialLinks } from "@/lib/portal/types";

interface BusinessDetailsFormProps {
  client: PortalClient;
  saveEndpoint: string;
  onSaved: (updated: PortalClient) => void;
  showCopyMarkdown?: boolean;
}

const SOCIAL_FIELDS: Array<{
  key: keyof SocialLinks;
  label: string;
  placeholder: string;
}> = [
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/yourhandle" },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/yourpage" },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/company/..." },
  { key: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@yourhandle" },
  { key: "x", label: "X / Twitter", placeholder: "https://x.com/yourhandle" },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@yourchannel" },
  {
    key: "google_business",
    label: "Google Business Profile",
    placeholder: "https://g.page/... or Maps URL",
  },
];

function buildFormState(client: PortalClient) {
  return {
    businessName: client.businessName || "",
    contactName: client.contactName || "",
    phone: client.phone || "",
    websiteUrl: client.websiteUrl || "",
    tagline: client.tagline || "",
    about: client.about || "",
    address: client.address || "",
    hours: client.hours || "",
    socialLinks: {
      instagram: client.socialLinks?.instagram || "",
      facebook: client.socialLinks?.facebook || "",
      linkedin: client.socialLinks?.linkedin || "",
      tiktok: client.socialLinks?.tiktok || "",
      x: client.socialLinks?.x || "",
      youtube: client.socialLinks?.youtube || "",
      google_business: client.socialLinks?.google_business || "",
    },
    brandNotes: client.brandNotes || "",
    generalNotes: client.generalNotes || "",
  };
}

export default function BusinessDetailsForm({
  client,
  saveEndpoint,
  onSaved,
  showCopyMarkdown = false,
}: BusinessDetailsFormProps) {
  const [form, setForm] = useState(() => buildFormState(client));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    setForm(buildFormState(client));
  }, [client]);

  const inputClass =
    "bg-[#0b1419] border border-cyan-500/30 rounded-md px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    if (!form.businessName.trim()) {
      setError("Business name is required.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(saveEndpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to save changes.");
        return;
      }
      onSaved(data.client);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyMarkdown() {
    const socials = SOCIAL_FIELDS.filter((f) => form.socialLinks[f.key]?.trim())
      .map((f) => `- **${f.label}:** ${form.socialLinks[f.key]}`)
      .join("\n");

    const md = [
      `# ${form.businessName}`,
      form.tagline ? `> ${form.tagline}` : "",
      "",
      "## Contact & Location",
      `- **Primary Contact:** ${form.contactName || "—"}`,
      `- **Email:** ${client.email}`,
      `- **Phone:** ${form.phone || "—"}`,
      `- **Website:** ${form.websiteUrl || "—"}`,
      `- **Address:** ${form.address || "—"}`,
      `- **Hours:** ${form.hours || "—"}`,
      "",
      "## About",
      form.about || "—",
      "",
      "## Social Profiles",
      socials || "—",
      "",
      "## Brand Notes",
      form.brandNotes || "—",
      "",
      "## General Notes",
      form.generalNotes || "—",
    ]
      .filter((line) => line !== undefined)
      .join("\n");

    await navigator.clipboard.writeText(md);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 2500);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl text-slate-100">Business Details</h2>
          <p className="text-sm text-slate-400">
            Keep your business information current so everything on your site stays accurate.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {showCopyMarkdown && (
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="btn text-xs py-2 px-4 cursor-pointer"
            >
              {copiedMd ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedMd ? "Copied Markdown" : "Copy as Markdown"}</span>
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="btn btn-primary text-xs py-2 px-5 disabled:opacity-60 cursor-pointer"
          >
            <Save size={14} />
            <span>{saving ? "Saving..." : "Save Details"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="rounded-md border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2"
        >
          <Check size={16} />
          <span>Business details saved.</span>
        </div>
      )}

      {/* Section 1: Core Identity */}
      <section className="panel rounded-md p-5 md:p-6 space-y-5">
        <h3 className="text-base text-slate-100 border-b border-slate-800/80 pb-3">
          Core Identity
        </h3>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="bd-name" className="text-xs tracking-wider uppercase text-cyan-300">
              Business Name<span className="text-red-400">*</span>
            </label>
            <input
              id="bd-name"
              required
              value={form.businessName}
              onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="bd-website" className="text-xs tracking-wider uppercase text-cyan-300">
              Website URL
            </label>
            <input
              id="bd-website"
              type="url"
              placeholder="https://yourbusiness.com"
              value={form.websiteUrl}
              onChange={(e) => setForm((f) => ({ ...f, websiteUrl: e.target.value }))}
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="bd-tagline" className="text-xs tracking-wider uppercase text-cyan-300">
            Tagline / Short Pitch
          </label>
          <input
            id="bd-tagline"
            placeholder="One concise sentence describing what you do"
            value={form.tagline}
            onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="bd-about" className="text-xs tracking-wider uppercase text-cyan-300">
            About / Business Description
          </label>
          <textarea
            id="bd-about"
            rows={4}
            placeholder="Story, services offered, key differentiators, or bio copy for your website..."
            value={form.about}
            onChange={(e) => setForm((f) => ({ ...f, about: e.target.value }))}
            className={inputClass}
          />
        </div>
      </section>

      {/* Section 2: Contact & Location */}
      <section className="panel rounded-md p-5 md:p-6 space-y-5">
        <h3 className="text-base text-slate-100 border-b border-slate-800/80 pb-3">
          Contact &amp; Location
        </h3>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="bd-contact" className="text-xs tracking-wider uppercase text-cyan-300">
              Primary Contact Name
            </label>
            <input
              id="bd-contact"
              placeholder="Jane Doe"
              value={form.contactName}
              onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="bd-phone" className="text-xs tracking-wider uppercase text-cyan-300">
              Business Phone
            </label>
            <input
              id="bd-phone"
              type="tel"
              placeholder="(555) 123-4567"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="bd-address" className="text-xs tracking-wider uppercase text-cyan-300">
              Address / Service Area
            </label>
            <textarea
              id="bd-address"
              rows={3}
              placeholder={"123 Main St, Suite 200\nCity, State 12345"}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="bd-hours" className="text-xs tracking-wider uppercase text-cyan-300">
              Hours of Operation
            </label>
            <textarea
              id="bd-hours"
              rows={3}
              placeholder={"Mon–Fri: 9am – 5pm\nSat: 10am – 2pm\nSun: Closed"}
              value={form.hours}
              onChange={(e) => setForm((f) => ({ ...f, hours: e.target.value }))}
              className={inputClass}
            />
          </div>
        </div>
      </section>

      {/* Section 3: Social Profiles */}
      <section className="panel rounded-md p-5 md:p-6 space-y-5">
        <h3 className="text-base text-slate-100 border-b border-slate-800/80 pb-3">
          Social Profiles
        </h3>
        <div className="grid gap-5 md:grid-cols-2">
          {SOCIAL_FIELDS.map((field) => (
            <div key={field.key} className="flex flex-col gap-2">
              <label
                htmlFor={`bd-social-${field.key}`}
                className="text-xs tracking-wider uppercase text-cyan-300"
              >
                {field.label}
              </label>
              <input
                id={`bd-social-${field.key}`}
                placeholder={field.placeholder}
                value={form.socialLinks[field.key] || ""}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    socialLinks: { ...f.socialLinks, [field.key]: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Brand & Project Notes */}
      <section className="panel rounded-md p-5 md:p-6 space-y-5">
        <h3 className="text-base text-slate-100 border-b border-slate-800/80 pb-3">
          Brand &amp; Project Notes
        </h3>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="bd-brand" className="text-xs tracking-wider uppercase text-cyan-300">
              Brand Guidelines (Colors, Fonts, Voice)
            </label>
            <textarea
              id="bd-brand"
              rows={4}
              placeholder="Hex colors, font preferences, style references, or things to avoid..."
              value={form.brandNotes}
              onChange={(e) => setForm((f) => ({ ...f, brandNotes: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="bd-notes" className="text-xs tracking-wider uppercase text-cyan-300">
              General Notes &amp; Updates
            </label>
            <textarea
              id="bd-notes"
              rows={4}
              placeholder="Upcoming promos, copy updates, or anything else Riley should know..."
              value={form.generalNotes}
              onChange={(e) => setForm((f) => ({ ...f, generalNotes: e.target.value }))}
              className={inputClass}
            />
          </div>
        </div>
      </section>

      <div className="flex items-center justify-between pt-1">
        <p className="text-xs text-slate-500">
          Last updated: {new Date(client.updatedAt).toLocaleString()}
        </p>
        <button
          type="submit"
          disabled={saving}
          className="btn btn-primary text-xs py-2.5 px-6 disabled:opacity-60 cursor-pointer"
        >
          <Save size={14} />
          <span>{saving ? "Saving..." : "Save Details"}</span>
        </button>
      </div>
    </form>
  );
}
