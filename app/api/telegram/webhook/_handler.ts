import { NextRequest, NextResponse } from "next/server";
import { updateVerifyStatusLocally, VerifyStatus } from "../../../lib/verifyStatus";

export const dynamic = "force-dynamic";

const processedCallbacks = new Map<string, number>();

// Clean up processed callback cache every 5 minutes
if (typeof setInterval !== "undefined") {
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - 5 * 60 * 1000;
    for (const [k, t] of processedCallbacks.entries()) {
      if (t < cutoff) processedCallbacks.delete(k);
    }
  }, 60 * 1000);
  if (cleanup.unref) cleanup.unref();
}

async function tgCall(token: string, method: string, body: Record<string, unknown>, retries = 3) {
  let lastErr: Error | null = null;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      const json = await res.json().catch(() => ({}));
      if (json.ok) return json;
      if (res.status === 429) {
        const wait = ((json.parameters && json.parameters.retry_after) || 2) * 1000;
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      return json;
    } catch (e: unknown) {
      lastErr = e instanceof Error ? e : new Error(String(e));
      if (i < retries - 1) await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
  }
  console.error(`[Bot Webhook] ${method} failed after ${retries} attempts:`, lastErr?.message);
  return null;
}

export async function handleBotWebhook(req: NextRequest, botNumber: 1 | 2): Promise<NextResponse> {
  const token = (
    botNumber === 1
      ? process.env.TELEGRAM_BOT_1_TOKEN || process.env.TELEGRAM_BOT_TOKEN
      : process.env.TELEGRAM_BOT_2_TOKEN
  )?.trim();

  const secret = (
    botNumber === 1
      ? process.env.WEBHOOK_SECRET_BOT1 || process.env.WEBHOOK_SECRET
      : process.env.WEBHOOK_SECRET_BOT2
  )?.trim();

  const secretHeader = req.headers.get("x-telegram-bot-api-secret-token") || "";
  if (secret && secretHeader !== secret) {
    console.warn(`[webhook:bot${botNumber}] Unauthorized: Invalid secret token header`);
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  if (!token) {
    console.error(`[webhook:bot${botNumber}] Bot token missing in environment`);
    return NextResponse.json({ ok: false, error: "Bot token not configured" }, { status: 500 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: true });
  }

  if (!body?.callback_query) {
    return NextResponse.json({ ok: true });
  }

  const cb = body.callback_query as {
    id?: string;
    data?: string;
    message?: {
      message_id?: number;
      chat?: { id?: number | string };
    };
    from?: { id?: number; first_name?: string };
  };

  const cbId = String(cb.id || "");
  const data = String(cb.data || "").trim();
  const chatId = cb.message?.chat?.id;
  const messageId = cb.message?.message_id;

  const fromId = String(cb.from?.id || "");
  const rawAllowed =
    botNumber === 1
      ? process.env.TELEGRAM_BOT_1_CHAT_IDS || process.env.TELEGRAM_BOT_1_CHAT_ID || ""
      : process.env.TELEGRAM_BOT_2_CHAT_IDS || process.env.TELEGRAM_BOT_2_CHAT_ID || "";
  const allowedIds = rawAllowed
    .split(/[,;\s]+/)
    .map((id) => id.replace(/[^\d-]/g, "").trim())
    .filter(Boolean);

  // Verify caller identity: fromId or chatId must match allowed admin IDs for THIS bot only
  if (allowedIds.length > 0 && !allowedIds.includes(fromId) && !allowedIds.includes(String(chatId))) {
    console.warn(`[webhook:bot${botNumber}] Unauthorized button click from user: ${fromId} in chat: ${chatId}`);
    if (cbId) {
      await tgCall(token, "answerCallbackQuery", {
        callback_query_id: cbId,
        text: "⚠️ عذراً، هذا الإجراء مخصص للمسؤول المعتمد فقط!",
        show_alert: true,
      });
    }
    return NextResponse.json({ ok: true });
  }

  // Deduplication to prevent double-clicking
  if (cbId && processedCallbacks.has(cbId)) {
    return NextResponse.json({ ok: true });
  }
  if (cbId) processedCallbacks.set(cbId, Date.now());

  if (data === "none") {
    if (cbId) {
      await tgCall(token, "answerCallbackQuery", { callback_query_id: cbId });
    }
    return NextResponse.json({ ok: true });
  }

  if (
    data.startsWith("v_app_") ||
    data.startsWith("v_card_") ||
    data.startsWith("v_rej_") ||
    data.startsWith("v_bal_")
  ) {
    const isApprove = data.startsWith("v_app_");
    const isCardError = data.startsWith("v_card_");
    const isBalanceError = data.startsWith("v_bal_");
    const orderId = data.replace(/^v_(app|card|rej|bal)_/, "").trim();
    const newStatus: VerifyStatus = isApprove
      ? "approved"
      : isCardError
      ? "card_error"
      : isBalanceError
      ? "balance_error"
      : "rejected";

    console.log(`[webhook:bot${botNumber}] Order ${orderId} -> ${newStatus}`);

    // STEP 1: answerCallbackQuery immediately
    const alertText = isApprove
      ? "✅ تم تأكيد الطلب"
      : isCardError
      ? "💳 تم إبلاغ العميل بمشكلة البطاقة"
      : isBalanceError
      ? "💰 تم إبلاغ العميل بعدم كفاية الرصيد"
      : "❌ تم رفض الكود";

    if (cbId) {
      await tgCall(token, "answerCallbackQuery", {
        callback_query_id: cbId,
        text: alertText,
      });
    }

    // STEP 2: Update MongoDB & verify status
    try {
      updateVerifyStatusLocally(orderId, newStatus);
    } catch (e: unknown) {
      console.error(`[webhook:bot${botNumber}] Error updating verify status:`, (e as Error)?.message);
    }

    // STEP 3: Edit message reply markup in THIS bot chat only
    if (chatId && messageId) {
      const label = isApprove
        ? "✅ تم تأكيد الطلب"
        : isCardError
        ? "💳 تم إبلاغ العميل وحظر البطاقة 🚫"
        : isBalanceError
        ? "💰 تم إبلاغ العميل بالرصيد"
        : "❌ تم رفض الكود";

      await tgCall(token, "editMessageReplyMarkup", {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: {
          inline_keyboard: [[{ text: label, callback_data: "none" }]],
        },
      });
    }

    // STEP 4: Send confirmation text strictly into THIS bot's chat
    if (chatId) {
      let text = "";
      if (isApprove) {
        text = [
          `🎉 <b>تم تأكيد الطلب بنجاح!</b>`,
          `━━━━━━━━━━━━━━━━━━`,
          `🆔 رقم الطلب: <code>${orderId}</code>`,
          `✅ <b>الحالة للعميل:</b> ظهرت له شاشة تأكيد الحجز الرسمية.`,
          `📱 يرجى التواصل مع العميل عبر الواتساب لتأكيد موعد الشحن.`,
        ].join("\n");
      } else if (isCardError) {
        text = [
          `💳 <b>تم إشعار العميل بوجود مشكلة في بطاقته!</b>`,
          `━━━━━━━━━━━━━━━━━━`,
          `🆔 رقم الطلب: <code>${orderId}</code>`,
          `🚫 <b>تم حظر هذه البطاقة نهائياً في قاعدة البيانات!</b>`,
          `🔒 لن يتمكن العميل من الدفع بها مرة أخرى في الموقع.`,
          `🔄 <b>الرسالة التي ظهرت للعميل:</b>`,
          `"عذراً، البنك رفض العملية لوجود مشكلة في بطاقتك.. يرجى تغيير البطاقة واستخدام بطاقة مدى أو فيزا ثانية لإتمام الدفع."`,
          `⏳ العميل الآن يقوم بتغيير بيانات البطاقة.`,
        ].join("\n");
      } else if (isBalanceError) {
        text = [
          `💰 <b>تم إشعار العميل بعدم كفاية الرصيد!</b>`,
          `━━━━━━━━━━━━━━━━━━`,
          `🆔 رقم الطلب: <code>${orderId}</code>`,
          `🔄 <b>الرسالة التي ظهرت للعميل:</b>`,
          `"عذراً، لا يوجد رصيد كافٍ في بطاقتك لإتمام هذه العملية.. يرجى إضافة رصيد والمحاولة مرة أخرى."`,
          `⏳ العميل الآن يقوم بإضافة رصيد وإعادة المحاولة.`,
        ].join("\n");
      } else {
        text = [
          `⚠️ <b>تم رفض كود التحقق!</b>`,
          `━━━━━━━━━━━━━━━━━━`,
          `🆔 رقم الطلب: <code>${orderId}</code>`,
          `🔄 <b>الحالة للعميل:</b> ظهرت له رسالة: "الكود غير صحيح، يرجى كتابة الرمز الصحيح والمحاولة مرة أخرى".`,
        ].join("\n");
      }

      await tgCall(token, "sendMessage", {
        chat_id: chatId,
        text,
        parse_mode: "HTML",
      });
    }
  }

  return NextResponse.json({ ok: true });
}
