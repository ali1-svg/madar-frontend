import { cache } from "react";
import { unstable_cache, unstable_noStore } from "next/cache";

const BACKEND = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export const CATEGORIES_TAG = "categories";
export const SETTINGS_TAG = "home-settings";
export const CATEGORY_BANNERS_TAG = "category-banners";

export type PublicCategory = { name: string; count: number; image: string };
export type HomeSetting = { category: string; subCategory: string; showInHome: boolean; order: number };

// Cache each successful response once. Never store an outage as an empty list.
async function readPublicData(path: string) {
  const url = new URL("/api/admin/" + path, BACKEND);
  url.searchParams.set("fresh", "1");
  const response = await fetch(url.toString(), { cache: "no-store", signal:AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("Public catalog data unavailable");
  return response.json();
}

async function readList<T>(path: string): Promise<T[]> {
  const data = await readPublicData(path);
  if (!Array.isArray(data)) throw new Error("Invalid catalog list");
  return data;
}

const loadCategories = unstable_cache(
  () => readList<PublicCategory>("sub-categories/public"),
  ["public-categories-v4"], { tags: [CATEGORIES_TAG], revalidate: 604800 }
);
const loadSettings = unstable_cache(
  () => readList<HomeSetting>("sub-categories/home-settings"),
  ["home-category-settings-v3"], { tags: [SETTINGS_TAG], revalidate: 604800 }
);
const loadLimit = unstable_cache(async () => {
  const data = await readPublicData("sub-categories/max");
  if (data?.max == null) throw new Error("Missing category limit");
  return data.max;
}, ["home-limit-v2"], { tags: [SETTINGS_TAG], revalidate: 604800 });

type Banners = Record<string, string[]>;
const loadBanners = unstable_cache(async (names: string): Promise<Banners> => {
  const data = await readPublicData("category-banners-bulk?categories=" + encodeURIComponent(names));
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid banners");
  return data;
}, ["bulk-category-banners-v4"], { tags: [CATEGORY_BANNERS_TAG], revalidate: 604800 });

export const getPublicCategories = cache(async (): Promise<PublicCategory[]> => loadCategories().catch(() => { unstable_noStore(); return []; }));
export const getHomeSettings = cache(async (): Promise<HomeSetting[]> => loadSettings().catch(() => { unstable_noStore(); return []; }));
export const getHomeLimit = cache(async () => loadLimit().catch(() => { unstable_noStore(); return 4; }));
export const getBulkBanners = cache(async (names: string[]): Promise<Banners> => {
  if (!names.length) return {};
  return loadBanners([...new Set(names)].sort().join(",")).catch(() => { unstable_noStore(); return {}; });
});

// Both homepage sections must use the same selection, order and limit.
export const getHomeCategories = cache(async () => {
  const [categories, settings, limit] = await Promise.all([
    getPublicCategories(), getHomeSettings(), getHomeLimit(),
  ]);
  const byName = new Map(categories.map(c => [c.name.trim(), c]));
  if (!settings.length) return categories.slice(0, limit);
  const selected = new Set(settings.filter(s => s.showInHome)
    .sort((a, b) => a.order - b.order).map(s => s.category.trim()));
  return Array.from(selected).flatMap(name => {
    const category = byName.get(name);
    return category ? [category] : [];
  }).slice(0, limit);
});
