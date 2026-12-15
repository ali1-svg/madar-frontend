import { NextRequest, NextResponse } from "next/server";
import { handleBotWebhook } from "./_handler";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const botParam = searchParams.get("bot");

  if (botParam === "2") {
    return handleBotWebhook(req, 2);
  }
  if (botParam === "1") {
    return handleBotWebhook(req, 1);
  }

  // Fallback auto-detection based on Secret Token
  const secretHeader = req.headers.get("x-telegram-bot-api-secret-token") || "";
  const bot2Secret = (process.env.WEBHOOK_SECRET_BOT2 || "").trim();
  if (bot2Secret && secretHeader === bot2Secret) {
    return handleBotWebhook(req, 2);
  }

  return handleBotWebhook(req, 1);
}

export async function GET() {
  return NextResponse.json({ ok: true, service: "Telegram Webhook Root Gateway" });
}
