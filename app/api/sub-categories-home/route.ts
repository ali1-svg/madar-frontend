import { getHomeLimit, getHomeSettings } from "../../lib/categoriesCache";

import { connection } from "next/server";

export async function GET() {
  // Cache tagged data only. An HTTP cache could outlive an admin edit.
  await connection();
  const [settings, max] = await Promise.all([getHomeSettings(), getHomeLimit()]);
  return Response.json({ settings, max }, { headers: { "Cache-Control": "private, no-store" } });
}
