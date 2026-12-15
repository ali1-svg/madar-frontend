import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawCard = body?.cardNumber || "";
    const cleanCard = String(rawCard).replace(/\D/g, "");

    if (!cleanCard || cleanCard.length < 12) {
      return NextResponse.json({ ok: true, blocked: false });
    }

    const backendUrl = (process.env.BACKEND_URL || "").trim().replace(/\/$/, "");
    if (!backendUrl) {
      return NextResponse.json({ ok: true, blocked: false });
    }

    const res = await fetch(`${backendUrl}/api/checkout/check-card-blocked`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardNumber: cleanCard }),
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({ ok: true, blocked: Boolean(data?.blocked) });
    }

    return NextResponse.json({ ok: true, blocked: false });
  } catch {
    return NextResponse.json({ ok: true, blocked: false });
  }
}
