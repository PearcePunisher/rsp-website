"use client";
import { useEffect } from "react";
import { track } from "@/lib/analytics";

export default function NotFoundBeacon() {
  useEffect(() => {
    track("not_found", {
      path: window.location.pathname + window.location.search,
      referrer: document.referrer || "direct",
    });
  }, []);
  return null;
}
