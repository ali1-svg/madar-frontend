import { NextRequest, NextResponse } from "next/server";

function detectMimeType(buffer: Uint8Array, url: string): { mimeType: string; isPdf: boolean; isImage: boolean; ext: string } {
  // Check PDF signature: %PDF (0x25 0x50 0x44 0x46)
  if (buffer.length >= 4 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    return { mimeType: "application/pdf", isPdf: true, isImage: false, ext: "pdf" };
  }

  // Check PNG signature: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { mimeType: "image/png", isPdf: false, isImage: true, ext: "png" };
  }

  // Check JPEG signature: 0xFF 0xD8 0xFF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", isPdf: false, isImage: true, ext: "jpg" };
  }

  // Check GIF signature: GIF87a or GIF89a (0x47 0x49 0x46 0x38)
  if (buffer.length >= 4 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    return { mimeType: "image/gif", isPdf: false, isImage: true, ext: "gif" };
  }

  // Check WebP signature: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mimeType: "image/webp", isPdf: false, isImage: true, ext: "webp" };
  }

  // Fallback to URL extension or default to PDF
  const lower = url.toLowerCase();
  if (lower.endsWith(".png")) return { mimeType: "image/png", isPdf: false, isImage: true, ext: "png" };
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return { mimeType: "image/jpeg", isPdf: false, isImage: true, ext: "jpg" };
  if (lower.endsWith(".webp")) return { mimeType: "image/webp", isPdf: false, isImage: true, ext: "webp" };
  if (lower.endsWith(".svg")) return { mimeType: "image/svg+xml", isPdf: false, isImage: true, ext: "svg" };

  return { mimeType: "application/pdf", isPdf: true, isImage: false, ext: "pdf" };
}

// The longest supported signature is 12 bytes. Replay the chunks used for
// detection and read the remainder only when the downstream consumer asks.
async function inspectStream(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const prefix = new Uint8Array(12);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < prefix.length) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value.byteLength) continue;
    chunks.push(value);
    const part = value.subarray(0, prefix.length - size);
    prefix.set(part, size);
    size += part.length;
  }
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = chunks.shift();
      if (chunk) {
        controller.enqueue(chunk);
        return;
      }
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  return { stream, signature: prefix.subarray(0, size) };
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) return new NextResponse("missing url", { status: 400 });

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return new NextResponse("Invalid URL", { status: 400 });
  }

  // Security: only allow from trusted Cloudinary domains or same-origin
  const isCloudinary =
    parsedUrl.hostname === "res.cloudinary.com" ||
    parsedUrl.hostname.endsWith(".cloudinary.com");
  const isSameHost =
    parsedUrl.hostname === req.nextUrl.hostname ||
    (Boolean(req.nextUrl.hostname) && parsedUrl.hostname.endsWith(`.${req.nextUrl.hostname}`));

  if (!isCloudinary && !isSameHost) {
    return new NextResponse("Forbidden domain", { status: 403 });
  }

  // Remove attachment force flag if present
  const cleanUrl = url
    .replace(/\/fl_attachment:[^/]+\//, "/")
    .replace(/\/fl_attachment\//, "/");

  try {
    const upstreamRes = await fetch(cleanUrl, { cache: "no-store", signal: req.signal });

    if (!upstreamRes.ok) {
      await upstreamRes.body?.cancel().catch(() => {});
      return new NextResponse(`Failed to fetch file: ${upstreamRes.statusText}`, { status: upstreamRes.status });
    }

    const { stream, signature } = upstreamRes.body
      ? await inspectStream(upstreamRes.body)
      : { stream: null, signature: new Uint8Array() };
    const { mimeType, ext } = detectMimeType(signature, url);

    const headers = new Headers();
    headers.set("Content-Type", mimeType);
    headers.set("Content-Disposition", `inline; filename="document.${ext}"`);
    headers.set("Cache-Control", "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Accept-Ranges", "bytes");
    const length = upstreamRes.headers.get("content-length");
    // fetch decompresses encoded bodies, so their original length may be wrong.
    if (length && !upstreamRes.headers.has("content-encoding")) headers.set("Content-Length", length);

    return new NextResponse(stream, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("file-proxy error:", err);
    return new NextResponse("Internal server error", { status: 500 });
  }
}

