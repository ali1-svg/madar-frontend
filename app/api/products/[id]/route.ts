import { NextRequest, NextResponse } from "next/server";
import { getProductById } from "../../../lib/productsCache";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await getProductById(id);
  const headers = { "Cache-Control": "no-cache, no-store, must-revalidate" };
  if (product === undefined) {
    return NextResponse.json({ message: "Product lookup temporarily unavailable" }, { status: 503, headers });
  }
  if (product === null) {
    return NextResponse.json({ message: "Product not found" }, { status: 404, headers });
  }
  return NextResponse.json(product, { headers });
}
