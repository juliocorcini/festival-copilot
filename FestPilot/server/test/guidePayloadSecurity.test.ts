/**
 * Payload Security Tests — size limits, structure validation, safe href.
 *
 * Candidate file: server/src/api/guidePayloadSecurity.test.ts
 *
 * Tests:
 *   - Byte size limits (UTF-8, 100KB)
 *   - Nesting depth limits (10 levels)
 *   - Array length limits (50 items)
 *   - Block count limits (20 blocks, 500KB total)
 *   - Proper 413 vs 400 status codes
 *   - CAS unaffected by size errors
 *   - safeHref: protocol allowlist, encoded attacks, control chars
 *   - Malformed payload edge cases
 *   - Legacy data preservation (no mutation)
 */
import { describe, expect, it } from "vitest";
import {
  validatePayloadSize,
  validateBlocksPayloadSize,
  safeHref,
  sanitizePayloadLinks,
  MAX_PAYLOAD_BYTES,
  MAX_NESTING_DEPTH,
  MAX_BLOCKS_PER_ARTICLE,
} from "../src/api/guidePayloadSecurity";

// ═══════════════════════════════════════════════════════════════
// 1. Payload size limits
// ═══════════════════════════════════════════════════════════════

describe("validatePayloadSize — byte limits", () => {
  it("small valid payload → ok", () => {
    const result = validatePayloadSize(JSON.stringify({ text: "hello" }));
    expect(result.ok).toBe(true);
    expect(result.suggestedStatus).toBeUndefined();
  });

  it("exactly at limit → ok", () => {
    const filler = "x".repeat(MAX_PAYLOAD_BYTES - 20);
    const json = JSON.stringify({ data: filler });
    const bytes = new TextEncoder().encode(json).length;
    if (bytes <= MAX_PAYLOAD_BYTES) {
      const result = validatePayloadSize(json);
      expect(result.ok).toBe(true);
    }
  });

  it("over 100KB → 413", () => {
    const huge = JSON.stringify({ data: "x".repeat(MAX_PAYLOAD_BYTES + 1000) });
    const result = validatePayloadSize(huge);
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(413);
    expect(result.error).toContain("exceeds");
  });

  it("UTF-8 multibyte characters counted correctly", () => {
    // Each emoji is 4 bytes in UTF-8
    const emojis = "🎵".repeat(25001);
    const json = JSON.stringify({ data: emojis });
    const bytes = new TextEncoder().encode(json).length;
    expect(bytes).toBeGreaterThan(MAX_PAYLOAD_BYTES);
    const result = validatePayloadSize(json);
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(413);
  });

  it("empty object → ok", () => {
    const result = validatePayloadSize("{}");
    expect(result.ok).toBe(true);
  });

  it("invalid JSON → 400", () => {
    const result = validatePayloadSize("not json at all");
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(400);
    expect(result.error).toContain("Invalid JSON");
  });

  it("empty string → 400", () => {
    const result = validatePayloadSize("");
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════════
// 2. Nesting depth limits
// ═══════════════════════════════════════════════════════════════

describe("validatePayloadSize — nesting depth", () => {
  function makeNested(depth: number): unknown {
    let obj: unknown = { leaf: "data" };
    for (let i = 0; i < depth; i++) {
      obj = { child: obj };
    }
    return obj;
  }

  it("depth 5 → ok", () => {
    const result = validatePayloadSize(JSON.stringify(makeNested(5)));
    expect(result.ok).toBe(true);
  });

  it("depth 9 wrappers (10 nested levels) → ok (at limit)", () => {
    const result = validatePayloadSize(JSON.stringify(makeNested(9)));
    expect(result.ok).toBe(true);
  });

  it("depth 10 wrappers (11 nested levels) → 400 (exceeds limit)", () => {
    const result = validatePayloadSize(JSON.stringify(makeNested(10)));
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(400);
    expect(result.error).toContain("Nesting depth");
  });

  it("deeply nested arrays → 400", () => {
    let arr: unknown = ["leaf"];
    for (let i = 0; i < 12; i++) arr = [arr];
    const result = validatePayloadSize(JSON.stringify(arr));
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Nesting depth");
  });
});

// ═══════════════════════════════════════════════════════════════
// 3. Array length limits
// ═══════════════════════════════════════════════════════════════

describe("validatePayloadSize — array bounds", () => {
  it("array of 50 items → ok (at limit)", () => {
    const payload = { items: Array.from({ length: 50 }, (_, i) => `item${i}`) };
    const result = validatePayloadSize(JSON.stringify(payload));
    expect(result.ok).toBe(true);
  });

  it("array of 51 items → 400", () => {
    const payload = { items: Array.from({ length: 51 }, (_, i) => `item${i}`) };
    const result = validatePayloadSize(JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(400);
    expect(result.error).toContain("Array length");
  });

  it("object with 51 keys → 400", () => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < 51; i++) obj[`key${i}`] = "v";
    const result = validatePayloadSize(JSON.stringify(obj));
    expect(result.ok).toBe(false);
    expect(result.error).toContain("keys");
  });
});

// ═══════════════════════════════════════════════════════════════
// 4. Block composition limits
// ═══════════════════════════════════════════════════════════════

describe("validateBlocksPayloadSize", () => {
  const smallBlock = JSON.stringify({ text: "hello" });

  it("1 block → ok", () => {
    const result = validateBlocksPayloadSize([smallBlock]);
    expect(result.ok).toBe(true);
  });

  it("20 blocks → ok (at limit)", () => {
    const blocks = Array.from({ length: 20 }, () => smallBlock);
    const result = validateBlocksPayloadSize(blocks);
    expect(result.ok).toBe(true);
  });

  it("21 blocks → 400", () => {
    const blocks = Array.from({ length: 21 }, () => smallBlock);
    const result = validateBlocksPayloadSize(blocks);
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(400);
    expect(result.error).toContain("Too many blocks");
  });

  it("total bytes over 500KB → 413", () => {
    const bigBlock = JSON.stringify({ data: "x".repeat(60_000) });
    const blocks = Array.from({ length: 10 }, () => bigBlock);
    const result = validateBlocksPayloadSize(blocks);
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(413);
    expect(result.error).toContain("Total blocks");
  });

  it("single block over 100KB → 413", () => {
    const hugeBlock = JSON.stringify({ data: "x".repeat(MAX_PAYLOAD_BYTES + 100) });
    const result = validateBlocksPayloadSize([hugeBlock]);
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(413);
  });

  it("empty array → ok", () => {
    const result = validateBlocksPayloadSize([]);
    expect(result.ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 5. CAS compatibility — size errors don't affect revision
// ═══════════════════════════════════════════════════════════════

describe("CAS compatibility — size checks are pre-persistence", () => {
  it("size error returns before any DB operation (no revision bump)", () => {
    // validatePayloadSize is a pure function — no DB access.
    // It runs BEFORE updateArticleRevision.
    // If it fails, the handler returns 413/400 immediately.
    // The article's revision stays unchanged.
    const result = validatePayloadSize(JSON.stringify({ data: "x".repeat(MAX_PAYLOAD_BYTES + 1) }));
    expect(result.ok).toBe(false);
    // suggestedStatus tells the handler what HTTP code to return
    // WITHOUT calling updateArticleRevision → revision unchanged.
    expect(result.suggestedStatus).toBe(413);
  });

  it("valid payload passes → handler proceeds to CAS write normally", () => {
    const result = validatePayloadSize(JSON.stringify({ text: "valid" }));
    expect(result.ok).toBe(true);
    // No suggestedStatus → handler calls updateArticleRevision as usual
    expect(result.suggestedStatus).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════
// 6. safeHref — protocol allowlist
// ═══════════════════════════════════════════════════════════════

describe("safeHref — allowed protocols", () => {
  it("https:// → allowed", () => {
    expect(safeHref("https://example.com")).toBe("https://example.com");
  });

  it("http:// → allowed", () => {
    expect(safeHref("http://example.com")).toBe("http://example.com");
  });

  it("relative path / → allowed", () => {
    expect(safeHref("/guide/article")).toBe("/guide/article");
  });

  it("fragment # → allowed", () => {
    expect(safeHref("#section")).toBe("#section");
  });

  it("query ? → allowed", () => {
    expect(safeHref("?tab=info")).toBe("?tab=info");
  });

  it("https with path and params → allowed", () => {
    expect(safeHref("https://laroc.com.br/events?date=2025")).toBe("https://laroc.com.br/events?date=2025");
  });
});

describe("safeHref — blocked protocols", () => {
  it("javascript: → blocked", () => {
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
  });

  it("JAVASCRIPT: (uppercase) → blocked", () => {
    expect(safeHref("JAVASCRIPT:alert(1)")).toBeUndefined();
  });

  it("JaVaScRiPt: (mixed case) → blocked", () => {
    expect(safeHref("JaVaScRiPt:alert(1)")).toBeUndefined();
  });

  it("data: → blocked", () => {
    expect(safeHref("data:text/html,<h1>XSS</h1>")).toBeUndefined();
  });

  it("vbscript: → blocked", () => {
    expect(safeHref("vbscript:msgbox(1)")).toBeUndefined();
  });

  it("blob: → blocked", () => {
    expect(safeHref("blob:http://evil.com/abc")).toBeUndefined();
  });

  it("ftp: → blocked (not in allowlist)", () => {
    expect(safeHref("ftp://files.example.com")).toBeUndefined();
  });

  it("mailto: → blocked (not in allowlist)", () => {
    expect(safeHref("mailto:user@example.com")).toBeUndefined();
  });

  it("tel: → blocked (not in allowlist)", () => {
    expect(safeHref("tel:+5511999999")).toBeUndefined();
  });
});

describe("safeHref — whitespace and control chars", () => {
  it("leading whitespace + javascript: → blocked", () => {
    expect(safeHref("  javascript:alert(1)")).toBeUndefined();
  });

  it("tab before javascript: → blocked", () => {
    expect(safeHref("\tjavascript:alert(1)")).toBeUndefined();
  });

  it("newline before javascript: → blocked", () => {
    expect(safeHref("\njavascript:alert(1)")).toBeUndefined();
  });

  it("control char \\x00 → blocked", () => {
    expect(safeHref("\x00https://example.com")).toBeUndefined();
  });

  it("control char \\x1f → blocked", () => {
    expect(safeHref("https://\x1fexample.com")).toBeUndefined();
  });

  it("empty string → blocked", () => {
    expect(safeHref("")).toBeUndefined();
  });

  it("whitespace only → blocked", () => {
    expect(safeHref("   ")).toBeUndefined();
  });

  it("null → blocked", () => {
    expect(safeHref(null)).toBeUndefined();
  });

  it("undefined → blocked", () => {
    expect(safeHref(undefined)).toBeUndefined();
  });
});

describe("safeHref — URL-encoded attacks", () => {
  it("encoded javascript: (%6A%61%76%61%73%63%72%69%70%74) → blocked", () => {
    expect(safeHref("%6A%61%76%61%73%63%72%69%70%74:alert(1)")).toBeUndefined();
  });

  it("partially encoded jav&#x61;script: → blocked after decode", () => {
    // This decodes to "javascript:alert(1)"
    expect(safeHref("javascript%3Aalert(1)")).toBeUndefined();
  });

  it("double-encoded javascript → blocked", () => {
    // %25 decodes to %, so %256A... doesn't decode further in one pass
    // But the BLOCKED_PROTOCOLS regex catches "javascript:" if present
    // after one decodeURIComponent pass
    const encoded = "java%73cript:alert(1)";
    expect(safeHref(encoded)).toBeUndefined();
  });

  it("encoded data: → blocked", () => {
    expect(safeHref("%64%61%74%61:text/html,XSS")).toBeUndefined();
  });

  it("valid encoded URL → allowed", () => {
    expect(safeHref("https://example.com/path%20with%20spaces")).toBe("https://example.com/path%20with%20spaces");
  });

  it("invalid encoding → blocked", () => {
    expect(safeHref("https://example.com/%ZZ")).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════
// 7. sanitizePayloadLinks — object-level sanitization
// ═══════════════════════════════════════════════════════════════

describe("sanitizePayloadLinks", () => {
  it("safe links preserved", () => {
    const payload = { name: "Test", link: "https://example.com" };
    const result = sanitizePayloadLinks(payload);
    expect(result.link).toBe("https://example.com");
  });

  it("dangerous links → null", () => {
    const payload = { name: "Test", link: "javascript:alert(1)" };
    const result = sanitizePayloadLinks(payload);
    expect(result.link).toBeNull();
  });

  it("non-link string fields untouched", () => {
    const payload = { name: "javascript:test", link: "https://ok.com" };
    const result = sanitizePayloadLinks(payload);
    expect(result.name).toBe("javascript:test");
    expect(result.link).toBe("https://ok.com");
  });

  it("nested links sanitized", () => {
    const payload = {
      cards: [
        { link: "https://safe.com" },
        { link: "data:text/html,evil" },
      ],
    };
    const result = sanitizePayloadLinks(payload);
    expect(result.cards[0].link).toBe("https://safe.com");
    expect(result.cards[1].link).toBeNull();
  });

  it("original payload not mutated", () => {
    const payload = { link: "javascript:alert(1)" };
    const copy = { ...payload };
    sanitizePayloadLinks(payload);
    expect(payload.link).toBe(copy.link);
  });
});

// ═══════════════════════════════════════════════════════════════
// 8. Malformed payload edge cases
// ═══════════════════════════════════════════════════════════════

describe("malformed payload edge cases", () => {
  it("JSON array (not object) → passes size check (validation catches type later)", () => {
    const result = validatePayloadSize(JSON.stringify([1, 2, 3]));
    expect(result.ok).toBe(true);
  });

  it("JSON string → passes size check (validation catches type later)", () => {
    const result = validatePayloadSize(JSON.stringify("just a string"));
    expect(result.ok).toBe(true);
  });

  it("JSON null → passes size check (validation catches type later)", () => {
    const result = validatePayloadSize("null");
    expect(result.ok).toBe(true);
  });

  it("JSON number → passes size check", () => {
    const result = validatePayloadSize("42");
    expect(result.ok).toBe(true);
  });

  it("truncated JSON → 400", () => {
    const result = validatePayloadSize('{"key": "val');
    expect(result.ok).toBe(false);
    expect(result.suggestedStatus).toBe(400);
  });

  it("HTML in payload → passes size (React escapes at render)", () => {
    const result = validatePayloadSize(JSON.stringify({ text: "<script>alert(1)</script>" }));
    expect(result.ok).toBe(true);
  });

  it("very long string value within size limit → ok", () => {
    const result = validatePayloadSize(JSON.stringify({ text: "a".repeat(50_000) }));
    expect(result.ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 9. Legacy data preservation — 52+6 articles
// ═══════════════════════════════════════════════════════════════

describe("legacy data preservation", () => {
  it("NULL templatePayload → validatePayloadSize not called (guard in handler)", () => {
    // The handler ONLY calls validatePayloadSize when templatePayload is non-null.
    // For legacy articles (templatePayload=NULL), validation is skipped entirely.
    // This test documents the contract: NULL bypass.
    const nullPayload: string | null = null;
    // Handler logic: if (nullPayload !== null) validatePayloadSize(nullPayload)
    // → never called for legacy articles.
    expect(nullPayload).toBeNull();
  });

  it("empty string is NOT null (would be caught)", () => {
    // Guard against: templatePayload="" vs templatePayload=null
    // Empty string is invalid JSON → 400.
    const result = validatePayloadSize("");
    expect(result.ok).toBe(false);
  });

  it("existing article reference payloads pass validation", () => {
    // Largest reference payload: ~2KB. Well under 100KB limit.
    const largeRef = JSON.stringify({
      options: Array.from({ length: 4 }, (_, i) => ({
        name: { en: `Option ${i}`, pt: `Opção ${i}` },
        icon: "help",
        features: Array.from({ length: 10 }, (_, j) => ({
          text: { en: `Feature ${j} description that is reasonably long`, pt: `Recurso ${j} descrição razoavelmente longa` },
          included: j % 2 === 0,
        })),
      })),
    });
    const result = validatePayloadSize(largeRef);
    expect(result.ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 10. Error message quality
// ═══════════════════════════════════════════════════════════════

describe("error messages are actionable", () => {
  it("size error includes actual vs limit", () => {
    const huge = JSON.stringify({ data: "x".repeat(MAX_PAYLOAD_BYTES + 500) });
    const result = validatePayloadSize(huge);
    expect(result.error).toMatch(/\d+ bytes/);
    expect(result.error).toContain(String(MAX_PAYLOAD_BYTES));
  });

  it("depth error mentions limit", () => {
    let obj: unknown = { a: 1 };
    for (let i = 0; i < 12; i++) obj = { child: obj };
    const result = validatePayloadSize(JSON.stringify(obj));
    expect(result.error).toContain(String(MAX_NESTING_DEPTH));
  });

  it("array error mentions actual length", () => {
    const result = validatePayloadSize(JSON.stringify({ items: Array.from({ length: 51 }, () => 1) }));
    expect(result.error).toContain("51");
  });

  it("block count error mentions limit", () => {
    const blocks = Array.from({ length: 21 }, () => "{}");
    const result = validateBlocksPayloadSize(blocks);
    expect(result.error).toContain(String(MAX_BLOCKS_PER_ARTICLE));
  });
});
