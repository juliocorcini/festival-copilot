/**
 * RFC 7232 compliant ETag matching utility.
 * Handles: W/ prefix stripping, comma-separated lists, wildcard (*).
 */
export function etagMatches(ifNoneMatch: string | undefined, targetEtag: string): boolean {
  if (!ifNoneMatch) return false;
  if (ifNoneMatch.trim() === "*") return true;
  const targetOpaque = targetEtag.replace(/^W\//, "");
  for (const raw of ifNoneMatch.split(",")) {
    const candidate = raw.trim().replace(/^W\//, "");
    if (candidate === targetOpaque) return true;
  }
  return false;
}
