import { getContext } from "@netlify/functions";
import { NextRequest, NextResponse } from "next/server";

// Netlify already resolved the visitor location. Use only the fields the
// analytics service needs, and keep other hosting environments working.
function locationHeaders(headers: Headers) {
  try {
    const geo = getContext().geo;
    const country = geo?.country?.code?.toUpperCase();
    if (country && /^[A-Z]{2}$/.test(country) && country !== "XX") {
      const city = geo.city ?? "";
      return { country, city: /^[\x20-\x7e]{1,120}$/.test(city) ? city : "" };
    }
  } catch { /* No Netlify function context in local or standalone Next. */ }
  return {
    country: headers.get("cf-ipcountry") || headers.get("x-vercel-ip-country") || headers.get("x-country-code") || "",
    city: headers.get("cf-ipcity") || headers.get("x-vercel-ip-city") || "",
  };
}

export const dynamic = "force-dynamic";

const BACKEND = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "";
    const userAgent = req.headers.get("user-agent") || "";
    const { country: cfCountry, city: cfCity } = locationHeaders(req.headers);

    // Forward to backend analytics service
    await fetch(`${BACKEND}/api/analytics/track`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "user-agent": userAgent,
        "x-forwarded-for": clientIp,
        "cf-ipcountry": cfCountry,
        "cf-ipcity": cfCity,
      },
      body: JSON.stringify(body),
      // Short timeout to never block
      signal: AbortSignal.timeout(3500),
    }).catch(() => {});

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
