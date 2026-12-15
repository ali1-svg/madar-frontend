"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { pendingUpdates, readUpdate, watchesStore } from "../lib/storeEvents";

export default function StoreUpdates({ slugs }: { slugs: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const currentPath = useRef(path);
  const enabled = watchesStore(path, slugs);
  useEffect(() => { currentPath.current = path; }, [path]);

  useEffect(() => {
    if (!enabled || !window.EventSource) return;
    const base = process.env.NEXT_PUBLIC_API_URL ||
      (process.env.NODE_ENV === "development" ? "http://localhost:5000" : "");
    if (!base) return;

    let previous: ReturnType<typeof readUpdate>;
    try {
      previous = readUpdate(sessionStorage.getItem("store-revisions"));
    } catch { /* Storage is optional. */ }
    const pending = pendingUpdates();
    let timer: number | undefined;
    const remember = () => {
      if (!previous) return;
      const { products, company } = previous;
      try {
        sessionStorage.setItem("store-revisions", JSON.stringify({ products, company }));
      } catch { /* Storage is optional. */ }
    };
    const flush = () => {
      if (document.hidden || timer === undefined) return;
      window.clearTimeout(timer);
      timer = undefined;
      const changes = pending.take(currentPath.current, id =>
        !!document.querySelector(`[data-related-product="${id}"]`));
      if (changes.products) window.dispatchEvent(new Event("catalog-updated"));
      if (changes.contacts) window.dispatchEvent(new Event("company-updated"));
      if (changes.refresh) router.refresh();
      remember();
    };
    const stream = new EventSource(base.replace(/\/$/, "") + "/api/products/updates/stream");
    stream.onmessage = ({ data }) => {
      const current = readUpdate(data);
      if (!current) return;
      const changed = previous && pending.add(previous, current);
      previous = current;
      if (changed) {
        window.clearTimeout(timer);
        timer = window.setTimeout(flush, 150);
      } else if (timer === undefined) {
        remember();
      }
    };
    document.addEventListener("visibilitychange", flush);
    return () => {
      stream.close();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [enabled, router]);
  return null;
}
