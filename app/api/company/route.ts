import { NextRequest, NextResponse } from "next/server";
import { getCompanyData } from "../../lib/companyCache";
import { isBot2Visitor, applyBotContactOverride } from "../../lib/botContact";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const data = await getCompanyData();
  const token =
    req.cookies.get("bot_target")?.value === "2"
      ? "2"
      : req.cookies.get("_sec_session")?.value ||
        req.cookies.get("_b_token")?.value ||
        req.headers.get("x-session-token") ||
        req.headers.get("x-bot-token");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "";
  const phone = req.nextUrl.searchParams.get("phone");

  const isBot2 = isBot2Visitor({ token, ip, phone });
  const result = applyBotContactOverride(data, isBot2);

  const res = NextResponse.json({ ...result, isBot2 });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
