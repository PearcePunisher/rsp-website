"use client";
import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics";

// Place at the end of an article. Fires content_read_complete once when the
// reader reaches it, with seconds since the page mounted.
export default function ReadComplete({ type, slug }: { type: "blog" | "case_study"; slug: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = Date.now();
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      track("content_read_complete", { type, slug, seconds: Math.round((Date.now() - start) / 1000) });
    });
    io.observe(el);
    return () => io.disconnect();
  }, [type, slug]);

  return <div ref={ref} aria-hidden className="h-px" />;
}
