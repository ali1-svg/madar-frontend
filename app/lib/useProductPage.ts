"use client";
import { useEffect, useState } from "react";
import type { Product } from "../components/products/types";

export function useProductPage(initial: Product[], ids: string[], page: number) {
  const key = ids.slice((page - 1) * 12, page * 12).join(",");
  const first = initial.map(row => row._id).join(",");
  const [remote, setRemote] = useState<{key: string; source: Product[]; rows?: Product[]}>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key || key === first) return;
    const controller = new AbortController();
    fetch("/api/products?view=cards&ids=" + key, {signal: controller.signal})
      .then(async res => {
        if (!res.ok) throw new Error();
        const rows = await res.json();
        if (!Array.isArray(rows) || rows.map(row=>row._id).join(",") !== key) throw new Error();
        if (!controller.signal.aborted) setRemote({key, source: initial, rows});
      })
      .catch(() => {
        if (!controller.signal.aborted) setRemote({key, source: initial});
      });
    return () => controller.abort();
  }, [initial, first, key, attempt]);
  const result = remote?.key === key && remote.source === initial ? remote : undefined;
  const rows = !key ? [] : key === first ? initial : result?.rows;
  return {
    rows: rows ?? [], loading: !rows && !result, failed: !rows && !!result,
    retry: () => { setRemote(undefined); setAttempt(n => n + 1); },
  };
}
