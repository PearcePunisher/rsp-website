// Event helpers. Umami and GA4 (gtag, which also feeds GTM's dataLayer) are
// loaded in app/layout.tsx; track() sends to both.
//
// Two ways to record an event:
//   1. Declarative (links/buttons, works in server components):
//        <Link {...ev("cta_click", { location: "hero", label: "estimate" })} />
//   2. Imperative (stateful logic in client components):
//        track("quote_started", { platform: "custom" });
// ev() clicks are sent to Umami by its own attribute listener and forwarded to
// GA4 by app/components/ClickTracker.tsx, which also auto-tracks untagged links.
//
// Event names: snake_case, <= 50 chars. Property values: string | number | boolean.

export type EventData = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    umami?: {
      track: (event: string, data?: Record<string, string | number | boolean>) => void;
    };
    gtag?: (command: "event", event: string, params?: Record<string, string | number | boolean>) => void;
  }
}

function clean(data?: EventData): Record<string, string | number | boolean> | undefined {
  if (!data) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(data)) if (v !== undefined) out[k] = v;
  return out;
}

/** Send an event to GA4 only. Used for clicks Umami already records via data attributes. */
export function trackGA(event: string, data?: EventData) {
  if (typeof window === "undefined") return;
  try {
    window.gtag?.("event", event, clean(data));
  } catch {}
}

/** Fire an event. Safe on the server, before the scripts load, and when blocked. */
export function track(event: string, data?: EventData) {
  if (typeof window === "undefined") return;
  try {
    window.umami?.track(event, clean(data));
  } catch {}
  trackGA(event, data);
}

/** Spread onto an element to fire `event` on click via Umami's data attributes. */
export function ev(event: string, data?: EventData): Record<string, string | number | boolean> {
  const props: Record<string, string | number | boolean> = { "data-umami-event": event };
  for (const [k, v] of Object.entries(clean(data) ?? {})) props[`data-umami-event-${k}`] = v;
  return props;
}
