import { createHmac } from "node:crypto";
import { after } from "next/server";

// Notify browsers after the mutation response and Next cache invalidation.
export function notifyStore(topic: "company" | "products", scope?: string) {
  after(async () => {
    const key = process.env.ADMIN_INTERNAL_TOKEN;
    if (!key) return console.error("Missing store notification key");
    const timestamp = String(Date.now());
    const message = "store:" + topic + ":" + timestamp;
    const sign = (text: string) => createHmac("sha256", key).update(text).digest("hex");
    // Keep the original signature valid during a rolling upgrade of the backend.
    const headers: Record<string, string> = { topic, timestamp, signature: sign(message) };
    if (scope && (topic === "products" ? /^[a-f0-9]{24}$/i.test(scope) : scope === "footer")) {
      headers.scope = scope;
      headers["scope-signature"] = sign(message + ":" + scope);
    }
    try {
      const base = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
      const response = await fetch(base.replace(/\/$/, "") + "/api/products/updates/publish", {
        method: "POST", headers,
        redirect: "error", signal: AbortSignal.timeout(5000), cache: "no-store",
      });
      if (!response.ok) console.error("Store notification failed", response.status);
    } catch {
      console.error("Store notification unavailable");
    }
  });
}
