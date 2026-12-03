// Shared hardening for the Comics / Komiku image proxies.
// Previously both routes streamed any upstream body with the upstream
// Content-Type, so a proxied SVG/HTML response could execute in our
// origin and an unbounded upstream body could be used for bandwidth abuse.

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

export function imageContentType(contentType) {
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  return ALLOWED_IMAGE_TYPES.has(type) ? type : null;
}

export function imageProxyHeaders(contentType, cacheControl) {
  return {
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    // Defence in depth: even if a future type slips through, it must not
    // run as a document in our origin.
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
}

// Wrap a fetch body so streaming aborts once more than maxBytes arrive,
// even when the upstream sends no Content-Length.
export function limitStream(body, maxBytes = MAX_IMAGE_BYTES) {
  if (!body) return body;
  const reader = body.getReader();
  let total = 0;
  return new ReadableStream({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      total += value.byteLength;
      if (total > maxBytes) {
        controller.error(new Error("Gambar terlalu besar."));
        await reader.cancel().catch(() => {});
        return;
      }
      controller.enqueue(value);
    },
    async cancel(reason) {
      await reader.cancel(reason).catch(() => {});
    },
  });
}

// Returns a Response for a rejected upstream image, or null if the
// headers are acceptable. Callers still need to stream the body.
export function rejectOversized(upstream) {
  const length = Number(upstream.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > MAX_IMAGE_BYTES) {
    return new Response("Image too large", { status: 413 });
  }
  return null;
}
