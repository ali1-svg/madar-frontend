import { notifyStore } from "@/app/lib/storeUpdates";
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getBackend, forwardCookies } from "../_lib";
import { COMPANY_TAG } from "../../../lib/companyCache";

export async function GET(req: NextRequest) {
  const res = await fetch(`${getBackend()}/api/admin/company?readAt=${Date.now()}`, forwardCookies(req, { cache: "no-store" }));
  if (!res.ok) return NextResponse.json({ error: "Backend unavailable" }, { status: res.status });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status, headers: { "Cache-Control": "private, no-store" } });
}

const footerFields = new Set([
  "footerItems", "qrLink", "qrLinkType", "qrFile", "qrImage", "img1", "img2",
  "link1", "link1Type", "linkType1", "file1", "link2", "link2Type", "linkType2", "file2",
]);

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const res = await fetch(`${getBackend()}/api/admin/company`, forwardCookies(req, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  if (!res.ok) return NextResponse.json({ error: "Backend unavailable" }, { status: res.status });
  const data = await res.json();
  revalidateTag(COMPANY_TAG);
  const fields = Object.keys(body ?? {});
  notifyStore("company", fields.length && fields.every(key => footerFields.has(key)) ? "footer" : undefined);
  return NextResponse.json(data, { status: res.status });
}
