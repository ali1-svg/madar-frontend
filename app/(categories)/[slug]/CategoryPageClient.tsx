"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import type { Product } from "../../components/products/types";
import { slugConfigs } from "../../lib/categoryConfig";
import { useProductPage } from "../../lib/useProductPage";
import CategoryHero from "./components/CategoryHero";
import ProductsGrid from "./components/ProductsGrid";

export default function CategoryPageClient({
  slug,
  ids, initialProducts,
}: {
  slug: string;
  ids: string[];
  initialProducts: Product[];
}) {
  const config = slugConfigs[slug];
  if (!config) notFound();

  const [requested, setPage] = useState(1);
  const page = Math.min(requested, Math.ceil(ids.length / 12) || 1);
  const {rows, loading, failed, retry} = useProductPage(initialProducts, ids, page);

  const label       = config?.label       ?? slug;
  const parentLabel = config?.parentLabel ?? "";
  const parentHref  = config?.parentHref  ?? "/";
  // الصور المخصصة يدوياً من categoryConfig
  const heroImages  = (config?.heroImages ?? []).filter(Boolean);

  return (
    <main className="min-h-screen" style={{ background: "#FAFCFE" }} dir="rtl">
      <CategoryHero
        label={label}
        parentLabel={parentLabel}
        parentHref={parentHref}
        productCount={ids.length}
        loading={loading}
        heroImages={heroImages}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-6 sm:py-10 pb-16">
        {failed ? <button onClick={retry}>إعادة المحاولة</button> : <ProductsGrid
          total={ids.length} products={rows}
          loading={loading}
          page={page}
          onPageChange={setPage}
          emoji="📱"
          reserveMode={slug === "iphone-18"}
        />}
      </div>
    </main>
  );
}
