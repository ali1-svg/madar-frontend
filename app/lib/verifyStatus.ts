// verifyStatus.ts
// المصدر الوحيد للحقيقة: MongoDB عبر البيكند
// لا filesystem - لا ذاكرة مشتركة بين instances

export type VerifyStatus = "pending" | "approved" | "rejected" | "card_error" | "balance_error";

// Cache في الذاكرة فقط للتسريع داخل نفس الـ instance
// لا يُعتمد عليه كمصدر وحيد - دائماً نتحقق من Backend
interface VerifyEntry {
  status: VerifyStatus;
  updatedAt: number;
}
const verifyStatusMap = new Map<string, VerifyEntry>();

function getBackendUrl(): string {
  return (process.env.BACKEND_URL || "").trim().replace(/\/$/, "");
}

export function updateVerifyStatusLocally(orderId: string, status: VerifyStatus): void {
  const cleanId = String(orderId).trim();
  verifyStatusMap.set(cleanId, { status, updatedAt: Date.now() });

  // Sync to backend MongoDB - المصدر الوحيد للحقيقة
  const backendUrl = getBackendUrl();
  if (!backendUrl) return;

  fetch(`${backendUrl}/api/checkout/verify-status`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.ADMIN_INTERNAL_TOKEN
        ? { Authorization: `Bearer ${process.env.ADMIN_INTERNAL_TOKEN}` }
        : {}),
    },
    body: JSON.stringify({ orderId: cleanId, status }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {});
}

export async function fetchVerifyStatus(orderId: string): Promise<VerifyStatus> {
  const cleanId = String(orderId).trim();

  // 1. ذاكرة محلية (أسرع) - فقط لو الحالة مؤكدة (غير pending)
  const inMem = verifyStatusMap.get(cleanId);
  if (inMem && inMem.status && inMem.status !== "pending") {
    // تحقق من أن الـ cache حديث (أقل من 10 دقائق)
    if (Date.now() - inMem.updatedAt < 10 * 60 * 1000) {
      return inMem.status;
    }
  }

  // 2. MongoDB عبر البيكند - مع Fallback سحابي لو السيرفر المحلي غير متصل بـ Atlas
  const backendUrl = getBackendUrl();
  const urls = [
    backendUrl,
    "https://madr-backend-production.up.railway.app",
  ].filter(Boolean);

  for (const bUrl of urls) {
    try {
      const res = await fetch(
        `${bUrl}/api/checkout/verify-status/${encodeURIComponent(cleanId)}`,
        {
          signal: AbortSignal.timeout(600),
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data && data.status && data.status !== "pending") {
          const s = data.status as VerifyStatus;
          verifyStatusMap.set(cleanId, { status: s, updatedAt: Date.now() });
          return s;
        }
      }
    } catch {
      // جرب الـ Fallback
    }
  }

  // 3. Fallback للذاكرة المحلية (أي قيمة، حتى pending)
  if (inMem && inMem.status) {
    return inMem.status;
  }

  return "pending";
}