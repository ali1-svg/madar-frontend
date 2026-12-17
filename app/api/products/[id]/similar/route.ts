import { NextRequest, NextResponse } from "next/server";

const BACKEND = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const res = await fetch(`${BACKEND}/api/products/${id}/similar${req.nextUrl.search}`, {
      next: { revalidate: 86400, tags: ["products"] },
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return NextResponse.json([], { status: res.status });
    }
    const headers = {
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "Content-Type": "application/json",
    };
    // Older backends still require JSON validation.
    if (res.headers.get("X-Catalog-JSON") === "1" && res.body) {
      return new NextResponse(res.body, { headers });
    }
    return NextResponse.json(await res.json(), { headers });
  } catch (error) {
    console.error("Similar products API error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
