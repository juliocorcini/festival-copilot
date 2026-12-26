/**
 * Payload Security — server-side size limits, depth checks, and safe href.
 *
 * Candidate file: server/src/api/guidePayloadSecurity.ts
 *
 * Two independent concerns:
 *   1. validatePayloadSize() — enforces byte limit, array bounds, nesting depth
 *   2. safeHref()           — sanitizes URLs in template payloads for rendering
 *
 * Both are pure functions with zero dependencies (no DB, no framework).
 */

// ═══════════════════════════════════════════════════════════════
// Constants
// ═══════════════════════════════════════════════════════════════

/** Max payload size in bytes (UTF-8). 100KB is generous — largest reference payload is ~2KB. */
export const MAX_PAYLOAD_BYTES = 100_000;

/** Max nesting depth for JSON objects/arrays. Prevents stack overflow on parse/validate. */
export const MAX_NESTING_DEPTH = 10;

/** Max number of items in any single array within the payload. */
export const MAX_ARRAY_LENGTH = 50;

/** Max number of blocks in a composed article. */
export const MAX_BLOCKS_PER_ARTICLE = 20;

/** Total max payload size for all blocks combined. */
export const MAX_TOTAL_BLOCKS_BYTES = 500_000;

// ═══════════════════════════════════════════════════════════════
// Payload Size & Structure Validation
// ═══════════════════════════════════════════════════════════════

export interface PayloadSizeResult {
  ok: boolean;
  error?: string;
  /** HTTP status code suggestion: 400 for structural, 413 for size */
  suggestedStatus?: 400 | 413;
}

/**
 * Validate a single template payload for size, depth, and array bounds.
 * Call BEFORE JSON.parse validation and DB persistence.
 *
 * @param payloadJson - Raw JSON string from the client
 * @returns PayloadSizeResult with suggested HTTP status
 */
export function validatePayloadSize(payloadJson: string): PayloadSizeResult {
  // 1. Byte size check (UTF-8)
  const byteLength = new TextEncoder().encode(payloadJson).length;
  if (byteLength > MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      error: `Payload exceeds ${MAX_PAYLOAD_BYTES} bytes (got ${byteLength})`,
      suggestedStatus: 413,
    };
  }

  // 2. Parse check
  let parsed: unknown;
  try {
    parsed = JSON.parse(payloadJson);
  } catch {
    return { ok: false, error: "Invalid JSON", suggestedStatus: 400 };
  }

  // 3. Structural checks (depth, array length)
  const structError = checkStructure(parsed, 0);
  if (structError) {
    return { ok: false, error: structError, suggestedStatus: 400 };
  }

  return { ok: true };
}

/**
 * Validate total block payloads for a composed article.
 * Call when saving block composition (not single-template articles).
 *
 * @param blockPayloads - Array of raw JSON strings, one per block
 * @returns PayloadSizeResult
 */
export function validateBlocksPayloadSize(blockPayloads: string[]): PayloadSizeResult {
  // Block count limit
  if (blockPayloads.length > MAX_BLOCKS_PER_ARTICLE) {
    return {
      ok: false,
      error: `Too many blocks: ${blockPayloads.length} (max ${MAX_BLOCKS_PER_ARTICLE})`,
      suggestedStatus: 400,
    };
  }

  // Total bytes
  let totalBytes = 0;
  for (let i = 0; i < blockPayloads.length; i++) {
    const blockBytes = new TextEncoder().encode(blockPayloads[i]).length;
    totalBytes += blockBytes;

    // Individual block size
    if (blockBytes > MAX_PAYLOAD_BYTES) {
      return {
        ok: false,
        error: `Block ${i} exceeds ${MAX_PAYLOAD_BYTES} bytes (got ${blockBytes})`,
        suggestedStatus: 413,
      };
    }
  }

  if (totalBytes > MAX_TOTAL_BLOCKS_BYTES) {
    return {
      ok: false,
      error: `Total blocks payload exceeds ${MAX_TOTAL_BLOCKS_BYTES} bytes (got ${totalBytes})`,
      suggestedStatus: 413,
    };
  }

  // Validate each block structure
  for (let i = 0; i < blockPayloads.length; i++) {
    const result = validatePayloadSize(blockPayloads[i]);
    if (!result.ok) {
      return {
        ok: false,
        error: `Block ${i}: ${result.error}`,
        suggestedStatus: result.suggestedStatus,
      };
    }
  }

  return { ok: true };
}

function checkStructure(value: unknown, depth: number): string | null {
  if (depth > MAX_NESTING_DEPTH) {
    return `Nesting depth exceeds ${MAX_NESTING_DEPTH} levels`;
  }

  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_LENGTH) {
      return `Array length ${value.length} exceeds max ${MAX_ARRAY_LENGTH}`;
    }
    for (const item of value) {
      const err = checkStructure(item, depth + 1);
      if (err) return err;
    }
  } else if (typeof value === "object" && value !== null) {
    const keys = Object.keys(value);
    if (keys.length > MAX_ARRAY_LENGTH) {
      return `Object has ${keys.length} keys, exceeds max ${MAX_ARRAY_LENGTH}`;
    }
    for (const key of keys) {
      const err = checkStructure((value as Record<string, unknown>)[key], depth + 1);
      if (err) return err;
    }
  }

  return null;
}

// ═══════════════════════════════════════════════════════════════
// Safe Href — URL sanitization for template rendering
// ═══════════════════════════════════════════════════════════════

/**
 * Dangerous protocol patterns to block.
 * Covers plain text, whitespace-padded, and common URL-encoded variants.
 *
 * Patterns:
 *   javascript:  → XSS via link click
 *   data:        → data URI injection
 *   vbscript:    → IE legacy attack vector
 *   blob:        → local object URL abuse
 *
 * Also blocks:
 *   - Control characters (U+0000–U+001F, U+007F)
 *   - Whitespace before protocol (tab, newline)
 *   - URL-encoded variants (%6A%61%76%61... = "java")
 */

const BLOCKED_PROTOCOLS = /^\s*(javascript|data|vbscript|blob)\s*:/i;

/** Control characters that shouldn't appear in URLs */
const CONTROL_CHARS = /[\x00-\x1f\x7f]/;


/**
 * Sanitize a URL for safe use in <a href> and similar.
 * Returns the URL if safe, or undefined if dangerous.
 *
 * Allowed:
 *   - https:// and http:// (absolute external)
 *   - Relative paths starting with / (app-internal)
 *   - Fragment-only (#...) and query-only (?...) links
 *
 * Blocked:
 *   - javascript:, data:, vbscript:, blob: (plain and encoded)
 *   - Control characters
 *   - Empty/whitespace-only
 *   - Undefined/null input
 *
 * @param url - Raw URL string from payload
 * @returns Sanitized URL or undefined
 */
export function safeHref(url: string | undefined | null): string | undefined {
  if (url == null) return undefined;
  if (typeof url !== "string") return undefined;

  // Strip leading/trailing whitespace
  const trimmed = url.trim();
  if (trimmed.length === 0) return undefined;

  // Block control characters
  if (CONTROL_CHARS.test(trimmed)) return undefined;

  // Decode and re-check for encoded attacks
  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    // Invalid encoding → block it
    return undefined;
  }

  // Check decoded version for blocked protocols
  if (BLOCKED_PROTOCOLS.test(decoded)) return undefined;

  // Check original for blocked protocols (covers double-encoding)
  if (BLOCKED_PROTOCOLS.test(trimmed)) return undefined;

  // Allow: https://, http://, relative paths, fragments, queries
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("?")
  ) {
    return trimmed;
  }

  // Reject anything else (ftp:, mailto:, tel:, custom protocols)
  // These can be added to the allowlist if needed in the future.
  return undefined;
}

/**
 * Sanitize all link fields in a template payload.
 * Returns a new payload object with links sanitized (dangerous → removed).
 *
 * This is a convenience function for renderers to call once at render time.
 * It does NOT modify the stored payload — only the rendered output.
 *
 * @param payload - Parsed payload object
 * @returns New object with sanitized links
 */
export function sanitizePayloadLinks<T extends Record<string, unknown>>(payload: T): T {
  return JSON.parse(JSON.stringify(payload), (_key, value) => {
    // If the key is "link" and value is a string, sanitize it
    if (typeof value === "string" && _key === "link") {
      return safeHref(value) ?? null;
    }
    return value;
  });
}
