/**
 * Bounded body reader — reads request body with early abort on size limit.
 *
 * Unlike `req.text()` which buffers the entire body before checking,
 * this reads chunk-by-chunk and cancels the stream as soon as the
 * limit is exceeded. Safe for chunked transfer-encoding.
 */

export interface BoundedBodyResult {
  ok: true;
  body: string;
}

export interface BoundedBodyExceeded {
  ok: false;
}

export async function readBoundedBody(
  req: Request,
  maxBytes: number,
): Promise<BoundedBodyResult | BoundedBodyExceeded> {
  if (!req.body) return { ok: true, body: "" };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false };
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, body: new TextDecoder().decode(merged) };
}
