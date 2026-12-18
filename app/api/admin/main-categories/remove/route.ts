import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getBackend, forwardCookies } from "../../_lib";

export async function DELETE(req: NextRequest) {
  const body = await req.json();
  const res = await fetch(`${getBackend()}/api/admin/main-categories/remove`, forwardCookies(req, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  const data = await res.json();
  if (res.ok) {
    revalidateTag("products");
    revalidateTag("categories");
    revalidateTag("category-banners");
    revalidateTag("home-settings");
  }
  return NextResponse.json(data, { status: res.status });
}
