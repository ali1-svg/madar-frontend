import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { Product } from "../components/products/types";

const BACKEND = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export const PRODUCTS_TAG = "products";
export const REVIEWS_TAG = "reviews";

const loadProducts = unstable_cache(async () => {
  const res = await fetch(BACKEND + "/api/products", { cache: "no-store" });
  if (!res.ok) throw new Error("Products unavailable");
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("Invalid products response");
  return data;
}, ["all-products-v2"], { tags: [PRODUCTS_TAG], revalidate: 300 });

export const getAllProducts = cache(async () => loadProducts().catch(() => []));

class ProductNotFoundError extends Error {}

// Translate lookup failures outside unstable_cache so only valid products are stored.
export const getProductById = cache(async (id: string): Promise<Product | null | undefined> => {
  try {
    return await unstable_cache(
      async () => {
        const res = await fetch(`${BACKEND}/api/products/${id}`, { cache: "no-store" });
        if (res.status === 404) throw new ProductNotFoundError();
        if (!res.ok) throw new Error(`Product API returned ${res.status}`);

        const product: Product = await res.json();
        if (typeof product?._id !== "string" || product._id.toLowerCase() !== id.toLowerCase() || typeof product.name !== "string") {
          throw new Error("Product API returned invalid product data");
        }
        return product;
      },
      [`product-detail-v2-${id}`],
      { tags: [PRODUCTS_TAG, `product-${id}`], revalidate: 86400 }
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
        const res = await fetch(`${BACKEND}/api/products?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) throw new Error("Category products unavailable");
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("Invalid category products");
        return data;
      },
      [`category-products-v2-${category}-${limit}`],
      { tags: [PRODUCTS_TAG, `category-${category}`], revalidate: 86400 }
    )().catch(() => [])
);

// The public list is newest first, just like the category query. Take the
// same first 50 candidates before the existing storefront sort picks four.
export async function getHomeProductLists(
  names: string[],
  categories: { count: number }[],
): Promise<Product[][]> {
  const limit = 50;
  const total = categories.reduce((sum, c) => sum + c.count, 0);
  if (names.length > 1 && Number.isSafeInteger(total) && total > 0 &&
      total <= Math.min(500, names.length * limit)) {
    const catalog: Product[] = await getAllProducts();
    if (catalog.length) {
      const buckets = new Map(names.map(name => [name.trim().toLowerCase(), [] as Product[]]));
      for (const product of catalog) {
        const bucket = buckets.get(product.category?.toLowerCase() ?? "");
        if (bucket && bucket.length < limit) bucket.push(product);
      }
      return names.map(name => buckets.get(name.trim().toLowerCase()) ?? []);
    }
  }
  return Promise.all(names.map(name => getProductsByCategory(name, limit)));
}

export const getSimilarProducts = cache(
  (id: string, category?: string, subCategory?: string, limit: number = 8) =>
    unstable_cache(
      async () => {
        const params = new URLSearchParams();
        if (category) params.set("category", category);
        if (subCategory) params.set("subCategory", subCategory);
        params.set("limit", String(limit));
        const res = await fetch(`${BACKEND}/api/products/${id}/similar?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) throw new Error("Similar products unavailable");
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("Invalid similar products");
        return data;
      },
      [`similar-products-v2-${id}-${category || ""}-${subCategory || ""}-${limit}`],
      { tags: [PRODUCTS_TAG], revalidate: 86400 }
    )().catch(() => undefined)
);

const loadReviews = unstable_cache(async () => {
  const res = await fetch(`${BACKEND}/api/admin/reviews`, { cache: "no-store" });
  if (!res.ok) throw new Error("Reviews unavailable");
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("Invalid reviews response");
  return data;
}, ["public-reviews-v2"], { tags: [REVIEWS_TAG], revalidate: 86400 });

export const getPublicReviews = cache(async () => loadReviews().catch(() => undefined));
