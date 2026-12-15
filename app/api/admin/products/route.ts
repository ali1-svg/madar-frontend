import { notifyStore } from "@/app/lib/storeUpdates";
import { NextRequest, NextResponse } from "next/server";
import { getBackend, forwardCookies } from "../_lib";
import { revalidatePath, revalidateTag } from "next/cache";
import { PRODUCTS_TAG } from "../../../lib/productsCache";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.search;
  const res = await fetch(`${getBackend()}/api/admin/products${query}`, forwardCookies(req, { method: "GET" }));
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const res = await fetch(
    `${getBackend()}/api/admin/products`,
    forwardCookies(req, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
  const data = await res.json();
  if (res.ok) {
    revalidateTag(PRODUCTS_TAG);
    if (data?._id) {
      revalidateTag(`product-${data._id}`);
      revalidatePath(`/product/${data._id}`);
    }
    notifyStore("products", data?._id);
  }
  return NextResponse.json(data, { status: res.status });
}
