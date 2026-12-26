/**
 * Bounded body reader tests — verifies early abort on oversized payloads.
 */
import { describe, expect, it } from "vitest";
import { readBoundedBody } from "../src/api/boundedBody";

function makeRequest(body: string): Request {
  return new Request("https://test.local/", {
    method: "POST",
    body,
    headers: { "content-type": "application/json" },
  });
}

function makeChunkedRequest(chunks: string[]): Request {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Request("https://test.local/", {
    method: "POST",
    // @ts-expect-error duplex required for streaming body
    duplex: "half",
    body: stream,
    headers: { "content-type": "application/json" },
  });
}

describe("readBoundedBody", () => {
  it("reads body under limit", async () => {
    const result = await readBoundedBody(makeRequest('{"ok":true}'), 1000);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body).toBe('{"ok":true}');
  });

  it("reads body exactly at limit", async () => {
    const body = "x".repeat(100);
    const result = await readBoundedBody(makeRequest(body), 100);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body).toBe(body);
  });

  it("rejects body exceeding limit", async () => {
    const body = "x".repeat(201);
    const result = await readBoundedBody(makeRequest(body), 200);
    expect(result.ok).toBe(false);
  });

  it("handles empty body", async () => {
    const result = await readBoundedBody(makeRequest(""), 1000);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body).toBe("");
  });

  it("handles no body (GET-like)", async () => {
    const req = new Request("https://test.local/");
    const result = await readBoundedBody(req, 1000);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body).toBe("");
  });

  it("aborts early on chunked transfer exceeding limit", async () => {
    const chunk = "x".repeat(100);
    const result = await readBoundedBody(
      makeChunkedRequest([chunk, chunk, chunk]),
      200,
    );
    expect(result.ok).toBe(false);
  });

  it("reads multi-chunk body under limit", async () => {
    const result = await readBoundedBody(
      makeChunkedRequest(["hello", " ", "world"]),
      1000,
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body).toBe("hello world");
  });

  it("handles UTF-8 multi-byte characters correctly", async () => {
    const body = "🎪🎪🎪";
    const byteLen = new TextEncoder().encode(body).length;
    const result = await readBoundedBody(makeRequest(body), byteLen);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body).toBe(body);
  });

  it("rejects UTF-8 body when byte length exceeds limit", async () => {
    const body = "🎪🎪🎪";
    const result = await readBoundedBody(makeRequest(body), 4);
    expect(result.ok).toBe(false);
  });

  it("handles realistic JSON payload", async () => {
    const payload = JSON.stringify({
      expectedRevision: 1,
      titleEn: "Test article",
      titlePt: "Artigo teste",
      templateType: "compare",
      templatePayload: JSON.stringify({
        options: [
          { name: { en: "A", pt: "A" }, icon: "star", features: [] },
          { name: { en: "B", pt: "B" }, icon: "star", features: [] },
        ],
      }),
    });
    const result = await readBoundedBody(makeRequest(payload), 200_000);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const parsed = JSON.parse(result.body);
      expect(parsed.expectedRevision).toBe(1);
      expect(parsed.templateType).toBe("compare");
    }
  });
});
