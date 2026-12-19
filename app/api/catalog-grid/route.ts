import { getAllProducts } from "../../lib/productsCache";
import { getBulkBanners, getHomeSettings, getHomeLimit } from "../../lib/categoriesCache";

import { connection } from "next/server";

export async function GET() {
  // Cache tagged data only. An HTTP cache could outlive an admin edit.
  await connection();
  const [products, settings, max] = await Promise.all([
    getAllProducts(),
    getHomeSettings(),
    getHomeLimit(),
  ]);
  const names = Array.from(new Set<string>(products.map(p => p.category).filter((name): name is string => !!name)));
  const banners = await getBulkBanners(names);
  return Response.json({ products, settings, max, banners }, { headers: { "Cache-Control": "private, no-store" } });
}
