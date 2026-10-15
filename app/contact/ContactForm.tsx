"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ESTIMATE_HANDOFF_PARAM, readEstimateHandoff } from "@/lib/quote/handoff";
import { track } from "@/lib/analytics";
import { useOnLeave } from "@/lib/useOnLeave";

export default function ContactForm() {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [formStartedAt, setFormStartedAt] = useState<number>(Date.now());
  const router = useRouter();
  const [attribution, setAttribution] = useState<{ utm_source?: string; utm_medium?: string; utm_campaign?: string; referrer?: string; landing_path?: string; raw_query?: string }>({});
  const captured = useRef(false);
  const started = useRef(false);
  const fromEstimate = useRef(false);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const budgetRef = useRef<HTMLSelectElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const startedAt = useRef(0);
  const lastField = useRef<string>("");
  const submitted = useRef(false);
  useOnLeave(() => {
    if (!started.current || submitted.current || !formRef.current) return;
    const fields = ["name", "email", "phone", "company", "message"];
    const data = new FormData(formRef.current);
    track("contact_form_abandoned", {
      last_field: lastField.current,
      fields_filled: fields.filter((f) => String(data.get(f) ?? "").trim()).length,
      from_estimate: fromEstimate.current,
      seconds: Math.round((Date.now() - startedAt.current) / 1000),
    });
  });
  useEffect(() => {
    if (captured.current) return; // only run once on mount
    captured.current = true;
    setFormStartedAt(Date.now());
    try {
      const url = new URL(window.location.href);
      const params = url.searchParams;
      const utm_source = params.get('utm_source') || undefined;
      const utm_medium = params.get('utm_medium') || undefined;
      const utm_campaign = params.get('utm_campaign') || undefined;
      const raw_query = url.search || undefined;
      const landing_path = url.pathname;
      const referrer = document.referrer || undefined;
      setAttribution({ utm_source, utm_medium, utm_campaign, raw_query, landing_path, referrer });
      if (params.get('from') === ESTIMATE_HANDOFF_PARAM) {
        const estimate = readEstimateHandoff();
        fromEstimate.current = !!estimate;
        if (estimate) track('contact_form_prefilled', { budget: estimate.budget });
        if (estimate && messageRef.current && !messageRef.current.value) {
          messageRef.current.value = estimate.message;
          if (budgetRef.current) budgetRef.current.value = estimate.budget;
        }
      }
    } catch {}
  }, []);
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    function firstName(full?: string) {
      if (!full) return undefined;
      const cleaned = String(full).trim();
      if (!cleaned) return undefined;
      return cleaned.split(/\s+/)[0].replace(/[^\p{L}\p{N}'-]/gu, '');
    }
    e.preventDefault();
    setError(undefined);
    setLoading(true);
    const form = e.currentTarget;
    const formData = new FormData(form);
    const eventProps = {
      budget: String(formData.get("budget") ?? ""),
      has_phone: !!formData.get("phone"),
      has_company: !!formData.get("company"),
      from_estimate: fromEstimate.current,
    };
    track("contact_form_submit", eventProps);
  type Payload = Record<string, FormDataEntryValue | string | undefined>;
  const payload: Payload = { ...Object.fromEntries(formData.entries()), ...attribution };
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Failed");
      submitted.current = true;
      track("contact_form_success", eventProps);
      setSent(true);
      form.reset();
  const fname = firstName(payload.name as string | undefined) || 'there';
  router.push(`/contact/thank-you?name=${encodeURIComponent(fname)}`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Error";
      track("contact_form_error", { ...eventProps, reason });
      setError(reason);
    } finally {
      setLoading(false);
    }
  }
  if (sent)
  return null; // momentary during redirect
  return (
    <form
      className="space-y-6"
      onSubmit={handleSubmit}
      ref={formRef}
      onFocus={(e) => {
        const name = (e.target as Element).getAttribute("name") ?? "";
        if (name) lastField.current = name;
        if (started.current) return;
        started.current = true;
        startedAt.current = Date.now();
        track("contact_form_started", { from_estimate: fromEstimate.current, first_field: name });
      }}
      aria-describedby="privacy-note"
      noValidate>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label
            htmlFor="name"
            className="text-xs tracking-wider text-cyan-300">
            NAME<span className="text-red-400">*</span>
          </label>
          <input
            id="name"
            name="name"
            required
            className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />
        </div>
        <div className="flex flex-col gap-2">
          <label
            htmlFor="email"
            className="text-xs tracking-wider text-cyan-300">
            EMAIL<span className="text-red-400">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />
        </div>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label
            htmlFor="phone"
            className="text-xs tracking-wider text-cyan-300">
            PHONE
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />
        </div>
        <div className="flex flex-col gap-2">
          <label
            htmlFor="company"
            className="text-xs tracking-wider text-cyan-300">
            COMPANY
          </label>
          <input
            id="company"
            name="company"
            className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label
          htmlFor="budget"
          className="text-xs tracking-wider text-cyan-300">
          BUDGET
        </label>
        <select
          id="budget"
          name="budget"
          ref={budgetRef}
          className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400">
          <option value="<2k">Under 2k</option>
          <option value="<2-5k">2-5k</option>
          <option value="<5-10k">5-10k</option>
          <option value="10-25k">10-25k</option>
          <option value="25-50k">25-50k</option>
          <option value=">50k">50k+</option>
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <label
          htmlFor="message"
          className="text-xs tracking-wider text-cyan-300">
          MESSAGE
        </label>
        <textarea
          id="message"
          name="message"
          ref={messageRef}
          required
          rows={6}
          className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
        />
      </div>
      <input type="hidden" name="form_started_at" value={String(formStartedAt)} />
      <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Leave this field empty</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {error && (
        <p className="text-red-400 text-sm" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        className="btn disabled:opacity-50 cursor-pointer"
        disabled={loading}>
        {loading ? "Transmitting…" : "Transmit"}
      </button>
      <p id="privacy-note" className="text-[11px] text-slate-400">
        We store your submission solely for direct correspondence.
      </p>
    </form>
  );
}
