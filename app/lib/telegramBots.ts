import crypto from "crypto";

// Secret salt for stateless check
const ROUTING_SECRET =
  process.env.ADMIN_INTERNAL_TOKEN ||
  process.env.JWT_SECRET ||
  (process.env.NODE_ENV !== "production" ? "dev_routing_salt" : "");

// In-memory cache for fast lookup (TTL 30 minutes)
interface CacheEntry {
  bot: 1 | 2;
  expires: number;
}
const routingCache = new Map<string, CacheEntry>();

// Clean expired cache entries periodically
if (typeof setInterval !== "undefined") {
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of routingCache.entries()) {
      if (now > entry.expires) {
        routingCache.delete(key);
      }
    }
  }, 5 * 60 * 1000);
  if (cleanupTimer.unref) {
    cleanupTimer.unref();
  }
}

/**
 * Computes a 3-digit HMAC checksum for stateless Bot 2 order identification
 */
function computeChecksum(base: string): string {
  const hash = crypto.createHmac("sha256", ROUTING_SECRET).update(base).digest("hex");
  const num = (parseInt(hash.slice(0, 4), 16) % 900) + 100;
  return String(num);
}

/**
 * Generates an order ID for Bot 2 orders that contains a cryptographic checksum
 * but looks completely standard and numeric (17-18 digits).
 */
export function generateBot2OrderId(): string {
  const base = `${Date.now()}${Math.floor(Math.random() * 90 + 10)}`;
  const checksum = computeChecksum(base);
  return `${base}${checksum}`;
}

/**
 * Checks whether an order ID matches the Bot 2 cryptographic checksum
 */
export function isBot2OrderId(orderId: string): boolean {
  if (!orderId || typeof orderId !== "string" || orderId.length < 10) return false;
  const checksum = orderId.slice(-3);
  const base = orderId.slice(0, -3);
  return computeChecksum(base) === checksum;
}

/**
 * Registers an order in the in-memory cache for fast, reliable routing
 */
export function registerOrderBot(orderId: string, bot: 1 | 2): void {
  if (!orderId) return;
  routingCache.set(orderId, {
    bot,
    expires: Date.now() + 30 * 60 * 1000, // 30 minutes TTL
  });
}

/**
 * Determines which bot an order belongs to:
 * 1. Checks in-memory cache first
 * 2. If missing (e.g. server restart/serverless cold start), checks stateless checksum
 * 3. Defaults to Bot 1 (Primary)
 */
export function getOrderBot(orderId: string): 1 | 2 {
  if (!orderId) return 1;
  const cached = routingCache.get(orderId);
  if (cached) return cached.bot;
  return isBot2OrderId(orderId) ? 2 : 1;
}

/**
 * Parses the configured distribution weights directly from environment variables.
 * Can be defined via:
 * - BOT_RATIO="70:30" or "70/30" or "100:0" or "0:100"
 * - BOT_1_WEIGHT=70 / BOT_2_WEIGHT=30
 * - BOT_1_RATIO=70 / BOT_2_RATIO=30
 */
export function getBotWeights(): { weight1: number; weight2: number } {
  let w1 = 70;
  let w2 = 30;

  const rawRatio = (process.env.BOT_RATIO || process.env.TELEGRAM_BOT_RATIO || "").trim();
  if (rawRatio) {
    const parts = rawRatio.split(/[/:\-,_]/).map((p) => parseInt(p.trim(), 10)).filter((n) => !isNaN(n));
    // Case A: Two numbers (e.g. "70:30" or "100:0")
    if (parts.length >= 2) {
      w1 = Math.max(0, parts[0]);
      w2 = Math.max(0, parts[1]);
      return { weight1: w1, weight2: w2 };
    }
    // Case B: Single number representing Bot 1 percentage (e.g. "70" or "100" or "0")
    if (parts.length === 1) {
      w1 = Math.max(0, Math.min(100, parts[0]));
      w2 = 100 - w1;
      return { weight1: w1, weight2: w2 };
    }
  }

  const rawW1 = process.env.BOT_1_WEIGHT ?? process.env.BOT_1_RATIO ?? process.env.PRIMARY_BOT_WEIGHT;
  if (rawW1 !== undefined) {
    const parsed1 = parseInt(String(rawW1), 10);
    if (!isNaN(parsed1)) w1 = Math.max(0, parsed1);
  }

  const rawW2 = process.env.BOT_2_WEIGHT ?? process.env.BOT_2_RATIO ?? process.env.SECONDARY_BOT_WEIGHT;
  if (rawW2 !== undefined) {
    const parsed2 = parseInt(String(rawW2), 10);
    if (!isNaN(parsed2)) w2 = Math.max(0, parsed2);
  }

  return { weight1: w1, weight2: w2 };
}

/**
 * Selects destination bot according to environment variables:
 * - If Bot 2 token or chat ID is missing -> 100% to Bot 1.
 * - If weights are set to 100 / 0 -> 100% to Bot 1.
 * - If weights are set to 0 / 100 -> 100% to Bot 2.
 * - Otherwise randomly weighted (e.g. 70/30).
 */
export function selectBot(): 1 | 2 {
  const bot2Token = process.env.TELEGRAM_BOT_2_TOKEN;
  const bot2ChatId =
    process.env.TELEGRAM_BOT_2_CHAT_IDS || process.env.TELEGRAM_BOT_2_CHAT_ID;

  if (!bot2Token || !bot2ChatId) {
    return 1;
  }

  const { weight1, weight2 } = getBotWeights();

  if (weight1 > 0 && weight2 === 0) return 1;
  if (weight2 > 0 && weight1 === 0) return 2;

  const total = weight1 + weight2;
  if (total <= 0) return 1;

  const rand = Math.random() * total;
  return rand < weight1 ? 1 : 2;
}

/**
 * Returns the Telegram token and clean chat IDs for the requested bot
 */
export function getBotConfig(bot: 1 | 2): { token: string; chatIds: string[] } {
  if (bot === 2) {
    const token = (process.env.TELEGRAM_BOT_2_TOKEN || "").trim();
    const rawChatIds =
      process.env.TELEGRAM_BOT_2_CHAT_IDS || process.env.TELEGRAM_BOT_2_CHAT_ID || "";
    const chatIds = rawChatIds
      .split(/[,;\s]+/)
      .map((id) => id.replace(/[^\d-]/g, "").trim())
      .filter(Boolean);
    return { token, chatIds };
  }

  // Bot 1 (Primary) with backward-compatibility fallbacks
  const token = (
    process.env.TELEGRAM_BOT_1_TOKEN || process.env.TELEGRAM_BOT_TOKEN || ""
  ).trim();
  const rawChatIds =
    process.env.TELEGRAM_BOT_1_CHAT_IDS ||
    process.env.TELEGRAM_BOT_1_CHAT_ID ||
    process.env.TELEGRAM_CHAT_IDS ||
    process.env.TELEGRAM_CHAT_ID ||
    "";
  const chatIds = rawChatIds
    .split(/[,;\s]+/)
    .map((id) => id.replace(/[^\d-]/g, "").trim())
    .filter(Boolean);
  return { token, chatIds };
}

/**
 * Sends a message to the specified Telegram bot with retry logic and fallback
 */
export async function sendTelegramMessage(
  bot: 1 | 2,
  payload: { text: string; reply_markup?: Record<string, unknown> },
  maxAttempts = 3
): Promise<boolean> {
  const { token, chatIds } = getBotConfig(bot);
  if (!token || chatIds.length === 0) {
    console.error(`Telegram Bot ${bot} error: Missing token or chat IDs!`);
    return false;
  }

  let anySuccess = false;

  await Promise.all(
    chatIds.map(async (chatId) => {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, parse_mode: "HTML", ...payload }),
            signal: AbortSignal.timeout(8000),
          });

          if (res.ok) {
            anySuccess = true;
            return;
          }

          const errBody = await res.json().catch(() => ({}));

          // 400: Bad Request — can be caused by unescaped HTML entities (&, <, >) or invalid markup.
          // Try 1: Send with reply_markup as PLAIN TEXT (no parse_mode) to preserve buttons
          if (res.status === 400) {
            const plainTextRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: chatId, text: payload.text, reply_markup: payload.reply_markup }),
              signal: AbortSignal.timeout(8000),
            }).catch(() => null);

            if (plainTextRes && plainTextRes.ok) {
              anySuccess = true;
              return;
            }

            // Try 2: Plain text with NO reply_markup (last resort)
            const plainNoMarkupRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: chatId, text: payload.text }),
              signal: AbortSignal.timeout(8000),
            }).catch(() => null);

            if (plainNoMarkupRes && plainNoMarkupRes.ok) {
              anySuccess = true;
              return;
            }

            console.error(`[TG Bot${bot}] 400 for chat ${chatId}:`, errBody);
            return;
          }

          if (res.status === 429) {
            const retryAfter: number = ((errBody as { parameters?: { retry_after?: number } })?.parameters?.retry_after ?? 2) * 1000;
            await new Promise((r) => setTimeout(r, retryAfter));
            continue;
          }

          // 5xx or other: retryable
          console.warn(`[TG Bot${bot}] HTTP ${res.status} attempt ${attempt + 1}:`, errBody);
        } catch {
          // Network error or timeout
        }

        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        }
      }
    })
  );

  return anySuccess;
}
