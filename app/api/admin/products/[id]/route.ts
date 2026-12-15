import { notifyStore } from "@/app/lib/storeUpdates";
import { NextRequest, NextResponse } from "next/server";
import { getBackend, forwardCookies } from "../../_lib";
import { revalidatePath, revalidateTag } from "next/cache";
import { PRODUCTS_TAG } from "../../../../lib/productsCache";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await fetch(`${getBackend()}/api/admin/products/${id}`, forwardCookies(req, { method: "GET" }));
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const res = await fetch(
    `${getBackend()}/api/admin/products/${id}`,
    forwardCookies(req, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
  const data = await res.json();
  if (res.ok) {
    try {
      revalidateTag(PRODUCTS_TAG);
      revalidateTag(`product-${id}`);

      revalidatePath("/");
      revalidatePath("/store");
      revalidatePath(`/product/${id}`);
      notifyStore("products", id);
    } catch (e) {
      console.error("Revalidation error:", e);
    }
  }
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await fetch(`${getBackend()}/api/admin/products/${id}`, forwardCookies(req, { method: "DELETE" }));
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (res.ok) {
    try {
      revalidateTag(PRODUCTS_TAG);
      revalidateTag(`product-${id}`);

      revalidatePath("/");
      revalidatePath("/store");
      revalidatePath(`/product/${id}`);
      notifyStore("products", id);
    } catch (e) {
      console.error("Revalidation error:", e);
    }
  }
  return NextResponse.json(data, { status: res.status });
}
