import { getAllProducts } from "../../lib/productsCache";
import { getBulkBanners, getHomeSettings, getHomeLimit } from "../../lib/categoriesCache";

export const dynamic = "force-static";
export const revalidate = 604800;

export async function GET() {
  const [products, settings, max] = await Promise.all([
    getAllProducts(),
    getHomeSettings(),
    getHomeLimit(),
  ]);
  const names = Array.from(new Set<string>(products.map(p => p.category).filter((name): name is string => !!name)));
  const banners = await getBulkBanners(names);
  return Response.json({ products, settings, max, banners });
}
