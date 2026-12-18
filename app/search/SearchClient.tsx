"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import ProductCard from "../components/products/ProductCard";
import type { Product } from "../components/products/types";

export default function SearchClient() {
  const searchParams = useSearchParams();
  const q = (searchParams.get("q") || "").trim();
  return <Results key={q} q={q} />;
}

function Results({q}: {q: string}) {
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const query = new URLSearchParams({ q, page: String(page), limit: "24" });
    fetch("/api/products?" + query, { signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw new Error();
        const data: Product[] = await r.json();
        if (!Array.isArray(data)) throw new Error();
        if (controller.signal.aborted) return;
        setMore(data.length === 24);
        setProducts(previous => Array.from(new Map([...previous, ...data].map(row => [row._id, row])).values()));
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [q, page, attempt]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8" dir="rtl">
      <h1 className="text-xl font-bold text-gray-800 mb-6">
        نتائج البحث عن: <span className="text-purple-700">{q}</span>
      </h1>

      {loading && (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-purple-700 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && !failed && products.length === 0 && q && (
        <p className="text-center text-gray-500 py-20">لا توجد منتجات تطابق بحثك</p>
      )}

      {products.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {products.map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      )}
      {!loading && (failed || more) && (
        <button className="block mx-auto mt-6 rounded-xl px-5 py-3 text-white bg-purple-700"
          onClick={() => failed ? retry(n => n + 1) : setPage(n => n + 1)}>
          {failed ? "إعادة المحاولة" : "عرض المزيد"}
        </button>
      )}
    </div>
  );
}
