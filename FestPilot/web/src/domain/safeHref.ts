/**
 * Client-side URL sanitizer for template link fields.
 * Blocks javascript:, data:, vbscript:, blob: protocols.
 */
const BLOCKED = /^\s*(javascript|data|vbscript|blob)\s*:/i;
const CTRL = /[\x00-\x1f\x7f]/;

export function safeHref(url: string | undefined | null): string | undefined {
  if (url == null || typeof url !== "string") return undefined;
  const t = url.trim();
  if (!t || CTRL.test(t)) return undefined;
  let decoded: string;
  try { decoded = decodeURIComponent(t); } catch { return undefined; }
  if (BLOCKED.test(decoded) || BLOCKED.test(t)) return undefined;
  if (t.startsWith("https://") || t.startsWith("http://") || t.startsWith("/") || t.startsWith("#") || t.startsWith("?")) return t;
  return undefined;
}
