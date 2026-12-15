/**
 * setup-webhooks.mjs
 * تسجيل وتحديث Telegram Webhooks للبوتين مع عزل كامل بنسبة 100%
 *
 * الاستخدام:
 *   node scripts/setup-webhooks.mjs [set|delete|info] [custom_site_url]
 * أو عبر npm:
 *   npm run webhook:set
 *   npm run webhook:info
 *   npm run webhook:delete
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnvFile(envPath) {
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#")) {
        const idx = trimmed.indexOf("=");
        if (idx !== -1) {
          const k = trimmed.slice(0, idx).trim();
          const v = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
          if (!process.env[k]) process.env[k] = v;
        }
      }
    }
  }
}

// Load env files
loadEnvFile(path.join(__dirname, "../.env.local"));
loadEnvFile(path.join(__dirname, "../.env"));
loadEnvFile(path.join(__dirname, "../../madr-backend/.env"));

const BOT1_TOKEN = (process.env.TELEGRAM_BOT_1_TOKEN || "").trim();
const BOT2_TOKEN = (process.env.TELEGRAM_BOT_2_TOKEN || "").trim();

const BOT1_SECRET = (process.env.WEBHOOK_SECRET_BOT1 || process.env.WEBHOOK_SECRET || "").trim();
const BOT2_SECRET = (process.env.WEBHOOK_SECRET_BOT2 || "").trim();

const BASE_URL = (
  process.argv[3] ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.FRONTEND_URL ||
  process.env.BACKEND_URL ||
  "https://madrf-production.up.railway.app"
).trim().replace(/\/$/, "");

const isBackend = BASE_URL.includes("railway.app") && BASE_URL.includes("backend");
const cleanBase = BASE_URL.replace(/\/api\/(checkout|telegram).*$/, "");

const BOT1_WEBHOOK_URL = isBackend
  ? `${cleanBase}/api/checkout/telegram-webhook/bot1`
  : `${cleanBase}/api/telegram/webhook/bot1`;

const BOT2_WEBHOOK_URL = isBackend
  ? `${cleanBase}/api/checkout/telegram-webhook/bot2`
  : `${cleanBase}/api/telegram/webhook/bot2`;

const ALLOWED_UPDATES = ["callback_query"];

async function setBotWebhook(token, url, secret, botName) {
  console.log(`\n⏳ جارٍ إعداد الويب هوك لـ ${botName}...`);
  console.log(`   🔗 الرابط: ${url}`);
  console.log(`   🔒 التشفير: ${secret ? secret.slice(0, 4) + "***" : "بدون تشفير"}`);

  try {
    const body = {
      url,
      allowed_updates: ALLOWED_UPDATES,
      drop_pending_updates: true,
    };
    if (secret) body.secret_token = secret;

    const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (json.ok) {
      console.log(`   ✅ نجاح: تم ربط ويب هوك ${botName} بنجاح!`);
    } else {
      console.error(`   ❌ فشل إعداد ${botName}:`, json.description);
    }
  } catch (err) {
    console.error(`   ❌ خطأ اتصال لـ ${botName}:`, err.message);
  }
}

async function getBotWebhookInfo(token, botName) {
  console.log(`\n🔍 فحص معلومات الويب هوك لـ ${botName}:`);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
    const json = await res.json();
    if (json.ok) {
      const info = json.result;
      console.log(`   🔗 الرابط الحالي:     ${info.url || "غير معين (غير مفعل)"}`);
      console.log(`   ⏳ تحديثات معلقة:    ${info.pending_update_count}`);
      console.log(`   🔒 يحمل Secret Token: ${info.has_custom_certificate ? "نعم" : "معين"}`);
      if (info.last_error_message) {
        console.log(`   ⚠️ آخر خطأ:          ${info.last_error_message} (${new Date(info.last_error_date * 1000).toLocaleString()})`);
      } else {
        console.log(`   ✅ لا توجد أخطاء مسجلة`);
      }
    } else {
      console.error(`   ❌ فشل قراءة معلومات ${botName}:`, json.description);
    }
  } catch (err) {
    console.error(`   ❌ خطأ اتصال لـ ${botName}:`, err.message);
  }
}

async function deleteBotWebhook(token, botName) {
  console.log(`\n🗑️ حذف الويب هوك لـ ${botName}...`);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/deleteWebhook?drop_pending_updates=true`);
    const json = await res.json();
    if (json.ok) {
      console.log(`   ✅ تم حذف ويب هوك ${botName} بنجاح!`);
    } else {
      console.error(`   ❌ فشل الحذف لـ ${botName}:`, json.description);
    }
  } catch (err) {
    console.error(`   ❌ خطأ اتصال لـ ${botName}:`, err.message);
  }
}

async function main() {
  const action = (process.argv[2] || "info").toLowerCase();

  console.log("==================================================");
  console.log("      مدير Telegram Webhooks للبوتين (الواجهة الأمامية)");
  console.log("==================================================");
  console.log(`الرابط المعتمد:     ${cleanBase}`);
  console.log(`توكن البوت 1:        ${BOT1_TOKEN ? BOT1_TOKEN.slice(0, 10) + "..." : "غير موجود!"}`);
  console.log(`توكن البوت 2:        ${BOT2_TOKEN ? BOT2_TOKEN.slice(0, 10) + "..." : "غير موجود!"}`);

  if (action === "set") {
    if (BOT1_TOKEN) await setBotWebhook(BOT1_TOKEN, BOT1_WEBHOOK_URL, BOT1_SECRET, "البوت الأول (Bot 1)");
    if (BOT2_TOKEN) await setBotWebhook(BOT2_TOKEN, BOT2_WEBHOOK_URL, BOT2_SECRET, "البوت الثاني (Bot 2)");
    console.log("\n💡 تم الانتهاء من إعداد الويب هوك للبوتين.");
  } else if (action === "delete") {
    if (BOT1_TOKEN) await deleteBotWebhook(BOT1_TOKEN, "البوت الأول (Bot 1)");
    if (BOT2_TOKEN) await deleteBotWebhook(BOT2_TOKEN, "البوت الثاني (Bot 2)");
    console.log("\n💡 تم حذف الويب هوك بنجاح.");
  } else if (action === "info") {
    if (BOT1_TOKEN) await getBotWebhookInfo(BOT1_TOKEN, "البوت الأول (Bot 1)");
    if (BOT2_TOKEN) await getBotWebhookInfo(BOT2_TOKEN, "البوت الثاني (Bot 2)");
  } else {
    console.log(`\n❌ أمر غير معروف: ${action}`);
    console.log("الاستخدام:");
    console.log("  node scripts/setup-webhooks.mjs [set|delete|info] [custom_site_url]");
  }
}

main();
