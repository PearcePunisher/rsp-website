"use client";
import { useEffect } from "react";
import { track, trackGA } from "@/lib/analytics";

const PREFIX = "data-umami-event-";

// One document-level listener:
//  - elements tagged with ev(): Umami records them itself; forward to GA4.
//  - untagged links: auto-track mailto/tel, outbound, and internal clicks
//    (covers CMS body copy and any link added later without a tag).
export default function ClickTracker() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const target = e.target as Element | null;
      const tagged = target?.closest("[data-umami-event]");
      if (tagged) {
        const data: Record<string, string> = {};
        for (const attr of Array.from(tagged.attributes)) {
          if (attr.name.startsWith(PREFIX)) data[attr.name.slice(PREFIX.length)] = attr.value;
        }
        trackGA(tagged.getAttribute("data-umami-event")!, data);
        return;
      }

      const link = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      const path = window.location.pathname;
      const text = (link.textContent || link.getAttribute("aria-label") || "").trim().slice(0, 80);
      const href = link.getAttribute("href")!;

      if (href.startsWith("mailto:")) return track("mailto_click", { location: "auto", path });
      if (href.startsWith("tel:")) return track("tel_click", { location: "auto", path });

      let url: URL;
      try {
        url = new URL(link.href);
      } catch {
        return;
      }
      if (!url.protocol.startsWith("http")) return;
      if (url.host !== window.location.host) {
        track("outbound_click", { label: "auto", destination: url.host, url: url.host + url.pathname, text, path });
      } else if (url.pathname !== path) {
        track("internal_link_click", { destination: url.pathname, text, path });
      }
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
