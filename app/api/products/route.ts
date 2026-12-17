import { NextRequest, NextResponse } from "next/server";

const BACKEND = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export async function GET(req: NextRequest) {
  try {
    const isSearch = req.nextUrl.searchParams.has("q");
    const params = req.nextUrl.searchParams;
    const publicSearch = isSearch && params.get("limit") === "8" &&
      (params.get("q")?.length ?? 0) <= 80 && Array.from(params).length === 2;
    const fetchOptions: RequestInit = isSearch && !publicSearch
      ? { cache: "no-store", signal: req.signal }
      : { next: { revalidate: isSearch ? 30 : 300, tags: ["products"] } };

    const res = await fetch(`${BACKEND}/api/products${req.nextUrl.search}`, fetchOptions);
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return NextResponse.json([], { status: res.status });
    }
    const headers = {
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Content-Type": "application/json",
    };
    // Older backends still require JSON validation.
    if (res.headers.get("X-Catalog-JSON") === "1" && res.body) {
      return new NextResponse(res.body, { headers });
    }
    return NextResponse.json(await res.json(), { headers });
  } catch (error) {
    console.error("Products API error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

