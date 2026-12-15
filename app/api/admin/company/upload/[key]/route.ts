import { notifyStore } from "@/app/lib/storeUpdates";
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getBackend, forwardCookies } from "@/app/api/admin/_lib";
import { COMPANY_TAG } from "@/app/lib/companyCache";

export async function POST(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  try {
    const { key } = await params;
    const formData = await req.formData();
    const res = await fetch(
      `${getBackend()}/api/admin/company/upload/${key}`,
      forwardCookies(req, {
        method: "POST",
        body: formData,
      })
    );
    const data = await res.json();
    if (res.ok) {
      revalidateTag(COMPANY_TAG);
      notifyStore("company");
    }
    return NextResponse.json(data, { status: res.status });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "فشل رفع الصورة";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
