import { NextRequest, NextResponse } from "next/server";
import { handleBotWebhook } from "../_handler";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return handleBotWebhook(req, 1);
}

export async function GET() {
  return NextResponse.json({ ok: true, bot: 1, service: "Telegram Bot 1 Webhook" });
}
