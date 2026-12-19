import { NextRequest, NextResponse } from "next/server";

async function isValidAdminToken(token: string | undefined): Promise<boolean> {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  try {
    const [headerB64, payloadB64, signatureB64] = parts;
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf-8"));

    // Check expiration
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      return false;
    }

    const secret = process.env.JWT_SECRET;
    if (secret) {
      const encoder = new TextEncoder();
      const key = await crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"]
      );

      const sigBuffer = Buffer.from(signatureB64, "base64url");
      const data = encoder.encode(`${headerB64}.${payloadB64}`);

      const valid = await crypto.subtle.verify("HMAC", key, sigBuffer, data);
      if (!valid) return false;
    }

    return Boolean(payload.id);
  } catch {
    return false;
  }
}

function adminRedirect(req: NextRequest, path: "/admin/login" | "/admin/dashboard") {
  // Behind nginx, req.url can point to the internal Next.js listener.
  const origin = process.env.NODE_ENV === "production"
    ? process.env.ADMIN_SITE_URL || "https://madaar-tech.com"
    : req.url;
  return NextResponse.redirect(new URL(path, origin));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get("admin_token")?.value;
  const isValid = await isValidAdminToken(token);

  if (pathname.startsWith("/admin") && pathname !== "/admin/login" && !isValid) {
    const response = adminRedirect(req, "/admin/login");
    if (token) {
      response.cookies.delete("admin_token");
    }
    return response;
  }

  if (pathname === "/admin/login" && isValid) {
    return adminRedirect(req, "/admin/dashboard");
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
