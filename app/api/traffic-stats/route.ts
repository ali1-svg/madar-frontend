import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const BACKEND = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export async function GET(req: NextRequest) {
  try {
    const range = req.nextUrl.searchParams.get("range") || "2d";
    const internalToken = process.env.ADMIN_INTERNAL_TOKEN || "";

    const res = await fetch(`${BACKEND}/api/analytics/stats?range=${encodeURIComponent(range)}`, {
      method: "GET",
      headers: {
        "x-internal-token": internalToken,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `Backend responded with ${res.status}` },
        { status: res.status }
      );
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Error fetching stats";
    return NextResponse.json(
      { ok: false, error: errorMessage },
      { status: 500 }
    );
  }
}
