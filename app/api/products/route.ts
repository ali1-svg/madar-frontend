import { NextRequest, NextResponse } from "next/server";

const BACKEND = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export async function GET(req: NextRequest) {
  try {
    const params = new URLSearchParams(req.nextUrl.searchParams);
    const batch = params.get("view") === "cards";
    if (batch && !/^[a-f0-9]{24}(,[a-f0-9]{24}){0,11}$/.test(params.get("ids") ?? "")) {
      return NextResponse.json([], {status:400});
    }
    const publicSearch = params.has("q") && params.get("limit") === "8" &&
      (params.get("q")?.length ?? 0) <= 80 && Array.from(params).length === 2;
    const known = batch ? ["view","ids"] : ["brand","category","mainCategory","subCategory","limit","page","excludeId"];
    const cacheable = params.toString().length <= 400 && [...params.keys()].every(key => known.includes(key));
    params.set("fresh","1");
    const fetchOptions: RequestInit = cacheable || publicSearch
      ? { next: { revalidate: publicSearch ? 30 : 604800, tags: ["products"] } }
      : { cache: "no-store", signal: req.signal };

    const res = await fetch(`${BACKEND}/api/products?${params}`, fetchOptions);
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

