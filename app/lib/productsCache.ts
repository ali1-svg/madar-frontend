import { sortProducts } from "./sortProducts";
import { cache } from "react";
import { unstable_cache, unstable_noStore } from "next/cache";
import type { Product } from "../components/products/types";

const BACKEND = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export const PRODUCTS_TAG = "products";
export const REVIEWS_TAG = "reviews";

type IndexRow = Product & { createdAt?: string; updatedAt?: string };

async function loadRows<T>(path: string, tag = PRODUCTS_TAG): Promise<T[]> {
  const res = await fetch(BACKEND + path, {
    next: { tags: [tag], revalidate: 604800 },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error("Store data unavailable: " + res.status);
  const rows = await res.json();
  if (!Array.isArray(rows)) throw new Error("Invalid list response");
  return rows;
}

// Fetch only fields used for ordering and matching, newest first.
export const getCatalogIndex = cache(async () => {
  const rows: IndexRow[] = [];
  const seen = new Set<string>();
  for (let page = 1; ; page++) {
    const batch = await loadRows<IndexRow>("/api/products?view=index&fresh=1&limit=500&page=" + page);
    for (const row of batch) {
      if (!row._id || seen.has(row._id)) throw new Error("Inconsistent catalog pages");
      rows.push(row);
      seen.add(row._id);
    }
    if (batch.length < 500) return rows;
  }
});

export async function getCards(rows: Pick<Product, "_id">[]) {
  const result: Product[] = [];
  for (let start = 0; start < rows.length; start += 48) {
    const ids = rows.slice(start, start + 48).map(row => row._id).join(",");
    const batch = await loadRows<Product>("/api/products?view=cards&fresh=1&ids=" + ids);
    if (batch.map(row=>row._id).join(",") !== ids) throw new Error("Inconsistent product batch");
    result.push(...batch);
  }
  return result;
}

export const getAllProducts = cache(async () => getCards(await getCatalogIndex()));

class ProductNotFoundError extends Error {}

// Translate lookup failures outside unstable_cache so only valid products are stored.
export const getProductById = cache(async (id: string): Promise<Product | null | undefined> => {
  try {
    return await unstable_cache(
      async () => {
        const res = await fetch(`${BACKEND}/api/products/${id}?fresh=1`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
        if (res.status === 404) throw new ProductNotFoundError();
        if (!res.ok) throw new Error(`Product API returned ${res.status}`);

        const product: Product = await res.json();
        if (typeof product?._id !== "string" || product._id.toLowerCase() !== id.toLowerCase() || typeof product.name !== "string") {
          throw new Error("Product API returned invalid product data");
        }
        return product;
      },
      [`product-detail-v3-${id}`],
      { tags: [PRODUCTS_TAG, `product-${id}`], revalidate: 604800 }
    )();
  } catch (error) {
    if (error instanceof ProductNotFoundError) return null;
    console.warn("Product lookup failed:", id, error);
    return undefined;
  }
});

export const getProductsByCategory = cache(
  (category: string, limit: number = 4) =>
    unstable_cache(
      async () => {
        const params = new URLSearchParams({ category, limit: String(limit) });
        const res = await fetch(`${BACKEND}/api/products?${params.toString()}&fresh=1`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error("Category products unavailable");
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("Invalid category products");
        return data;
      },
      [`category-products-v3-${category}-${limit}`],
      { tags: [PRODUCTS_TAG, `category-${category}`], revalidate: 604800 }
    )().catch(() => { unstable_noStore(); return []; })
);

export const getHomeGroups = cache(async (categories: string[]) => {
  const byCategory = new Map<string, Product[]>();
  for (const row of await getCatalogIndex()) {
    const key = row.category?.toLowerCase();
    if (!key) continue;
    const group = byCategory.get(key) ?? [];
    if (group.length < 50) group.push(row);
    byCategory.set(key, group);
  }
  const selections = categories.map(name => sortProducts(byCategory.get(name.trim().toLowerCase()) ?? []).slice(0, 4));
  const cards = await getCards(selections.flat());
  const byId = new Map(cards.map(card => [card._id, card]));
  return selections.map(group => group.map(row => byId.get(row._id)).filter((row): row is Product => !!row));
});

export const getSimilarProducts = cache(
  (id: string, category?: string, subCategory?: string, limit: number = 8) =>
    unstable_cache(
      async () => {
        const params = new URLSearchParams();
        if (category) params.set("category", category);
        if (subCategory) params.set("subCategory", subCategory);
        params.set("limit", String(limit));
        const res = await fetch(`${BACKEND}/api/products/${id}/similar?${params.toString()}&fresh=1`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error("Similar products unavailable");
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("Invalid similar products");
        return data;
      },
      [`similar-products-v3-${id}-${category || ""}-${subCategory || ""}-${limit}`],
      { tags: [PRODUCTS_TAG], revalidate: 604800 }
    )().catch(() => { unstable_noStore(); return undefined; })
);

const loadReviews = unstable_cache(async () => {
  const res = await fetch(`${BACKEND}/api/admin/reviews?fresh=1`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error("Reviews unavailable");
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("Invalid reviews response");
  return data;
}, ["public-reviews-v3"], { tags: [REVIEWS_TAG], revalidate: 604800 });

export const getPublicReviews = cache(async () => loadReviews().catch(() => { unstable_noStore(); return undefined; }));
