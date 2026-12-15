import { NextRequest, NextResponse } from "next/server";
import { handleBotWebhook } from "../_handler";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return handleBotWebhook(req, 2);
}

export async function GET() {
  return NextResponse.json({ ok: true, bot: 2, service: "Telegram Bot 2 Webhook" });
}
