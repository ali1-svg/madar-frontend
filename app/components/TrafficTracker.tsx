"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const cairoDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Cairo", dateStyle: "short" });

function getOrCreateVisitorId(): string {
  try {
    let id = localStorage.getItem("md_vid");
    if (!id) {
      id = "v_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now().toString(36);
      localStorage.setItem("md_vid", id);
    }
    return id;
  } catch {
    return "v_anon_" + Date.now();
  }
}

export default function TrafficTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const trackedDay = useRef<string>("");

  useEffect(() => {
    const today = cairoDate.format(new Date());
    if (trackedDay.current === today) return;

    // Do NOT track admin pages or the secret analytics page
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/live-metrics-84x1") || pathname.startsWith("/api")) {
      return;
    }

    try {
      if (localStorage.getItem("md_entry_logged") === today) {
        trackedDay.current = today;
        return;
      }

      const visitorId = getOrCreateVisitorId();

      // Extract UTM params
      const utmObj: Record<string, string> = {};
      if (searchParams) {
        searchParams.forEach((val, key) => {
          if (key.startsWith("utm_") || key === "ref" || key === "source") {
            utmObj[key] = val;
          }
        });
      }

      const payload = {
        visitorId,
        path: pathname || "/",
        referrer: document.referrer || "",
        searchParams: utmObj,
        screenWidth: window.screen?.width || 0,
        screenHeight: window.screen?.height || 0,
        language: navigator.language || "",
      };

      localStorage.setItem("md_entry_logged", today);
      trackedDay.current = today;

      // Send to internal tracking endpoint
      if (typeof navigator.sendBeacon === "function") {
        const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
        navigator.sendBeacon("/api/track", blob);
      } else {
        fetch("/api/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // Ignore client tracking failures silently
    }
  }, [pathname, searchParams]);

  return null;
}
