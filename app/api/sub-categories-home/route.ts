import { getHomeLimit, getHomeSettings } from "../../lib/categoriesCache";

export const dynamic = "force-static";
export const revalidate = 300;

export async function GET() {
  const [settings, max] = await Promise.all([getHomeSettings(), getHomeLimit()]);
  return Response.json({ settings, max });
}
