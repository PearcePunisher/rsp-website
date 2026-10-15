import type { Metadata } from "next";
import Link from "next/link";
import { ev } from "@/lib/analytics";
import NotFoundBeacon from "./components/NotFoundBeacon";

export const metadata: Metadata = {
  title: "Page Not Found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <div className="container-max py-16 space-y-10 max-w-2xl">
      <NotFoundBeacon />
      <header className="space-y-3">
        <p className="text-xs tracking-widest text-cyan-300">ERROR 404</p>
        <h1 className="font-display tracking-wide">Signal Lost</h1>
        <p className="text-slate-300 text-sm">
          That page doesn&apos;t exist or has moved. Here are a few places to pick the trail back up.
        </p>
      </header>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary" {...ev("section_link_click", { label: "home", location: "not_found" })}>
          Home
        </Link>
        <Link href="/work" className="btn" {...ev("section_link_click", { label: "case_studies", location: "not_found" })}>
          Case Studies
        </Link>
        <Link href="/contact" className="btn" {...ev("cta_click", { label: "lets_talk", location: "not_found", destination: "contact" })}>
          Let&apos;s Talk
        </Link>
      </div>
    </div>
  );
}
