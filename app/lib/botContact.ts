// botContact.ts
// نظام فحص وتوجيه تواصل البوت الثاني (Bot 2 Contact Isolation)
// مصدر الحقيقة: الذاكرة العالمية (globalThis) + التوكن المشفر + فحص نسبة التوزيع (BOT_RATIO)

import crypto from "crypto";
import { getBotWeights } from "./telegramBots";

const BOT_TOKEN_SECRET =
  process.env.ADMIN_INTERNAL_TOKEN ||
  process.env.JWT_SECRET ||
  (process.env.NODE_ENV !== "production" ? "dev_local_secret" : "");

// Attach in-memory sets to globalThis so they survive Next.js module reloads
const globalForBot = globalThis as unknown as {
  _bot2Ips?: Set<string>;
  _bot2Phones?: Set<string>;
};
const bot2Ips = globalForBot._bot2Ips ?? (globalForBot._bot2Ips = new Set<string>());
const bot2Phones = globalForBot._bot2Phones ?? (globalForBot._bot2Phones = new Set<string>());

export function registerBot2Ip(rawIp?: string | null): void {
  if (!rawIp) return;
  const ip = String(rawIp).trim().split(",")[0].trim();
  if (!ip || ip === "unknown") return;
  bot2Ips.add(ip);
}

export function isBot2Ip(rawIp?: string | null): boolean {
  if (!rawIp) return false;
  const ip = String(rawIp).trim().split(",")[0].trim();
  if (!ip || ip === "unknown") return false;
  return bot2Ips.has(ip);
}

export function registerBot2Phone(rawPhone?: string | null): void {
  if (!rawPhone) return;
  const clean = String(rawPhone).replace(/\D/g, "").slice(-9);
  if (!clean || clean.length < 8) return;
  bot2Phones.add(clean);
}

export function isBot2Phone(rawPhone?: string | null): boolean {
  if (!rawPhone) return false;
  const clean = String(rawPhone).replace(/\D/g, "").slice(-9);
  if (!clean || clean.length < 8) return false;
  return bot2Phones.has(clean);
}

export function createBot2UserToken(): string {
  const payload = "usr_sec_2";
  const signature = crypto
    .createHmac("sha256", BOT_TOKEN_SECRET)
    .update(payload)
    .digest("hex")
    .slice(0, 16);
  return `${payload}.${signature}`;
}

export function isBot2UserToken(token?: string | null): boolean {
  if (!token || typeof token !== "string") return false;
  const cleanToken = token.trim();
  if (cleanToken === "2" || cleanToken === "bot2" || cleanToken === "usr_sec_2") return true;
  const [payload, signature] = cleanToken.split(".");
  if ((payload !== "usr_sec_2" && payload !== "bot_2_user") || !signature) return false;
  const expectedSignature = crypto
    .createHmac("sha256", BOT_TOKEN_SECRET)
    .update(payload)
    .digest("hex")
    .slice(0, 16);
  return signature === expectedSignature;
}

export function isBot2Visitor(params: {
  token?: string | null;
  ip?: string | null;
  phone?: string | null;
  botTarget?: string | null;
}): boolean {
  // 1. إذا كان المتجر مضبوطاً بنسبة 100% للبوت الثاني (مثل BOT_RATIO="0:100")، فجميع الزوار ينتمون للبوت الثاني فوراً
  try {
    const { weight1, weight2 } = getBotWeights();
    if (weight1 === 0 && weight2 > 0) return true;
  } catch {}

  // 2. التحقق من كوكيز التوجيه، التوكن، الآي بي، ورقم الهاتف
  if (params.botTarget === "2") return true;
  if (isBot2UserToken(params.token)) return true;
  if (isBot2Ip(params.ip)) return true;
  if (isBot2Phone(params.phone)) return true;
  return false;
}

export function getBot2ContactDetails() {
  return {
    whatsapp: (
      process.env.BOT_2_WHATSAPP ||
      process.env.NEXT_PUBLIC_BOT_2_WHATSAPP ||
      "+966599271457"
    ).trim(),
    phone: (
      process.env.BOT_2_PHONE ||
      process.env.NEXT_PUBLIC_BOT_2_PHONE ||
      "+966599271457"
    ).trim(),
    email: (
      process.env.BOT_2_EMAIL ||
      process.env.NEXT_PUBLIC_BOT_2_EMAIL ||
      "info@madar-electionics.com"
    ).trim(),
  };
}

export function applyBotContactOverride<T extends Record<string, unknown>>(
  companyData: T,
  isBot2: boolean
): T {
  if (!isBot2 || !companyData) return companyData;
  const bot2Contact = getBot2ContactDetails();
  return {
    ...companyData,
    whatsapp: bot2Contact.whatsapp || companyData.whatsapp,
    phone: bot2Contact.phone || companyData.phone,
    email: bot2Contact.email || companyData.email,
  };
}
