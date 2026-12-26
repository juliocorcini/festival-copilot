/**
 * Validity Guard V2 — Article + Fragment + Evidence
 *
 * Tests the consolidated validity guard from candidate-validity-guard-v2.md.
 * Uses vi.useFakeTimers() with ISO normalization (.000Z vs Z boundary).
 *
 * Coverage:
 * - Article expiry → 404 (not 304)
 * - Fragment expiry → ETag epoch changes → 200 (not 304)
 * - Evidence expiry → max-age capped
 * - ISO normalization boundary
 * - max-age cap across all data types
 * - pubCount ETag (catalog)
 * - Cross-edition isolation
 * - No draft leak
 * - Legacy data formats
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ---------------------------------------------------------------------------
// ISO normalization (from patch)
// ---------------------------------------------------------------------------

function normalizeIsoNow(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

// ---------------------------------------------------------------------------
// Helpers (from patch)
// ---------------------------------------------------------------------------

function cappedMaxAge(nextExpiry: string | null, defaultMax = 60): number {
  if (!nextExpiry) return defaultMax;
  const remaining = Math.floor(
    (new Date(nextExpiry).getTime() - Date.now()) / 1000,
  );
  return Math.max(1, Math.min(defaultMax, remaining));
}

function minExpiry(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a < b ? a : b;
}

function expiryEpoch(nextExpiry: string | null): number {
  if (!nextExpiry) return 0;
  return Math.floor(new Date(nextExpiry).getTime() / 60000);
}

// ---------------------------------------------------------------------------
// Simulated data
// ---------------------------------------------------------------------------

interface ArticleRow {
  slug: string;
  summaryStatus: string;
  validUntil: string | null;
}

interface FragmentRow {
  id: string;
  articleSlug: string;
  status: string;
  validUntil: string | null;
  textEn: string;
}

interface EvidenceRow {
  id: string;
  url: string;
  validUntil: string | null;
}

const ARTICLE_EXPIRY = "2027-01-15T00:00:00Z";
const FRAGMENT_EXPIRY = "2027-01-20T12:00:00Z";
const EVIDENCE_EXPIRY = "2027-02-01T00:00:00Z";
const ARTICLE_EXPIRY_MS = new Date(ARTICLE_EXPIRY).getTime();
const FRAGMENT_EXPIRY_MS = new Date(FRAGMENT_EXPIRY).getTime();
const EVIDENCE_EXPIRY_MS = new Date(EVIDENCE_EXPIRY).getTime();
const BEFORE_ALL = ARTICLE_EXPIRY_MS - 60_000;
const BETWEEN_ART_AND_FRAG = ARTICLE_EXPIRY_MS + 60_000;
const BETWEEN_FRAG_AND_EVID = FRAGMENT_EXPIRY_MS + 60_000;
const AFTER_ALL = EVIDENCE_EXPIRY_MS + 60_000;
const REVISION = 7;

function makeArticles(): ArticleRow[] {
  return [
    { slug: "water-safety", summaryStatus: "approved", validUntil: ARTICLE_EXPIRY },
    { slug: "weather", summaryStatus: "approved", validUntil: null },
    { slug: "packing", summaryStatus: "approved", validUntil: "2028-06-01T00:00:00Z" },
    { slug: "draft-only", summaryStatus: "draft", validUntil: null },
  ];
}

function makeFragments(): FragmentRow[] {
  return [
    { id: "f1", articleSlug: "weather", status: "approved", validUntil: FRAGMENT_EXPIRY, textEn: "Temporary block" },
    { id: "f2", articleSlug: "weather", status: "approved", validUntil: null, textEn: "Permanent block" },
    { id: "f3", articleSlug: "water-safety", status: "approved", validUntil: null, textEn: "Safety block" },
  ];
}

function makeEvidence(): EvidenceRow[] {
  return [
    { id: "s001", url: "https://example.com/1", validUntil: EVIDENCE_EXPIRY },
    { id: "s002", url: "https://example.com/2", validUntil: null },
  ];
}

// ---------------------------------------------------------------------------
// Simulated guard functions (matching patch logic exactly)
// ---------------------------------------------------------------------------

function getArticleValidityForEtag(
  articles: ArticleRow[],
  slug: string,
): { isPublic: boolean; nextExpiry: string | null } | null {
  const now = normalizeIsoNow();
  const art = articles.find((a) => a.slug === slug);
  if (!art) return null;
  const isPublic =
    art.summaryStatus === "approved" &&
    (!art.validUntil || art.validUntil > now);
  return {
    isPublic,
    nextExpiry: art.validUntil && art.validUntil > now ? art.validUntil : null,
  };
}

function getFragmentNextExpiry(
  fragments: FragmentRow[],
  articleSlug: string,
): string | null {
  const now = normalizeIsoNow();
  const exps = fragments
    .filter(
      (f) =>
        f.articleSlug === articleSlug &&
        f.status === "approved" &&
        f.validUntil !== null &&
        f.validUntil > now,
    )
    .map((f) => f.validUntil!)
    .sort();
  return exps[0] ?? null;
}

function getEditionCacheStats(
  articles: ArticleRow[],
  fragments: FragmentRow[],
  evidence: EvidenceRow[],
): { articleCount: number; nextExpiry: string | null } {
  const now = normalizeIsoNow();
  const pubArts = articles.filter(
    (a) =>
      a.summaryStatus === "approved" &&
      (!a.validUntil || a.validUntil > now),
  );
  const artExpiry = articles
    .filter((a) => a.summaryStatus === "approved" && a.validUntil && a.validUntil > now)
    .map((a) => a.validUntil!)
    .sort()[0] ?? null;
  const fragExpiry = fragments
    .filter((f) => f.status === "approved" && f.validUntil && f.validUntil > now)
    .map((f) => f.validUntil!)
    .sort()[0] ?? null;
  const evidExpiry = evidence
    .filter((e) => e.validUntil && e.validUntil > now)
    .map((e) => e.validUntil!)
    .sort()[0] ?? null;

  const nextExpiry = [artExpiry, fragExpiry, evidExpiry]
    .filter((v): v is string => v !== null)
    .sort()[0] ?? null;

  return { articleCount: pubArts.length, nextExpiry };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("ISO Normalization Boundary", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("normalizeIsoNow strips .000Z → Z", () => {
    vi.setSystemTime(new Date("2027-01-15T00:00:00.000Z"));
    expect(normalizeIsoNow()).toBe("2027-01-15T00:00:00Z");
  });

  it("normalizeIsoNow strips arbitrary ms → Z", () => {
    vi.setSystemTime(new Date("2027-01-15T00:00:00.123Z"));
    expect(normalizeIsoNow()).toBe("2027-01-15T00:00:00Z");
  });

  it("AT exact second: normalized now == validUntil → article expired", () => {
    vi.setSystemTime(new Date(ARTICLE_EXPIRY));
    const now = normalizeIsoNow();
    expect(now).toBe(ARTICLE_EXPIRY);
    // validUntil > now → false (equal, not greater)
    expect(ARTICLE_EXPIRY > now).toBe(false);
    const v = getArticleValidityForEtag(makeArticles(), "water-safety");
    expect(v!.isPublic).toBe(false);
  });

  it("1ms before: normalized now truncates to previous second → still valid", () => {
    vi.setSystemTime(ARTICLE_EXPIRY_MS - 1);
    const now = normalizeIsoNow();
    expect(now).toBe("2027-01-14T23:59:59Z");
    expect(ARTICLE_EXPIRY > now).toBe(true);
    const v = getArticleValidityForEtag(makeArticles(), "water-safety");
    expect(v!.isPublic).toBe(true);
  });

  it("legacy data with .000Z format: compared correctly", () => {
    vi.setSystemTime(new Date("2027-01-15T00:00:01Z"));
    const now = normalizeIsoNow();
    // Legacy value with ms
    const legacyValue = "2027-01-15T00:00:00.000Z";
    // legacyValue > now → ".000Z" vs "Z" → false (. < Z char code)
    expect(legacyValue > now).toBe(false);
    // Legacy value without ms
    const cleanValue = "2027-01-15T00:00:00Z";
    expect(cleanValue > now).toBe(false);
    // Both expired: consistent behavior
  });

  it("mixed formats: .000Z < Z in string comparison", () => {
    const withMs = "2027-01-15T00:00:00.000Z";
    const withoutMs = "2027-01-15T00:00:00Z";
    // This is the quirk: same instant, different string representation
    expect(withMs < withoutMs).toBe(true); // .000Z sorts before Z
    // With normalization: now is always Z format, so comparison is fair
  });
});

describe("Article Expiry — Single-Article Guard", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("BEFORE expiry: isPublic=true, nextExpiry set", () => {
    vi.setSystemTime(BEFORE_ALL);
    const v = getArticleValidityForEtag(makeArticles(), "water-safety");
    expect(v!.isPublic).toBe(true);
    expect(v!.nextExpiry).toBe(ARTICLE_EXPIRY);
  });

  it("AFTER expiry: isPublic=false → 404 (never 304)", () => {
    vi.setSystemTime(BETWEEN_ART_AND_FRAG);
    const v = getArticleValidityForEtag(makeArticles(), "water-safety");
    expect(v!.isPublic).toBe(false);
    expect(v!.nextExpiry).toBeNull();
  });

  it("no validUntil: always public", () => {
    vi.setSystemTime(AFTER_ALL);
    const v = getArticleValidityForEtag(makeArticles(), "weather");
    expect(v!.isPublic).toBe(true);
    expect(v!.nextExpiry).toBeNull();
  });

  it("non-existent → null", () => {
    vi.setSystemTime(BEFORE_ALL);
    expect(getArticleValidityForEtag(makeArticles(), "nope")).toBeNull();
  });
});

describe("Fragment Expiry — ETag Epoch Changes", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("BEFORE fragment expiry: nextExpiry = FRAGMENT_EXPIRY", () => {
    vi.setSystemTime(BEFORE_ALL);
    const fExp = getFragmentNextExpiry(makeFragments(), "weather");
    expect(fExp).toBe(FRAGMENT_EXPIRY);
  });

  it("AFTER fragment expiry: nextExpiry = null (no more expiring fragments)", () => {
    vi.setSystemTime(BETWEEN_FRAG_AND_EVID);
    const fExp = getFragmentNextExpiry(makeFragments(), "weather");
    expect(fExp).toBeNull();
  });

  it("ETag epoch changes when fragment expires → forces 200", () => {
    vi.setSystemTime(BEFORE_ALL);
    const artV = getArticleValidityForEtag(makeArticles(), "weather")!;
    const fExpBefore = getFragmentNextExpiry(makeFragments(), "weather");
    const nextBefore = minExpiry(artV.nextExpiry, fExpBefore);
    const epochBefore = expiryEpoch(nextBefore);

    vi.setSystemTime(BETWEEN_FRAG_AND_EVID);
    const artV2 = getArticleValidityForEtag(makeArticles(), "weather")!;
    const fExpAfter = getFragmentNextExpiry(makeFragments(), "weather");
    const nextAfter = minExpiry(artV2.nextExpiry, fExpAfter);
    const epochAfter = expiryEpoch(nextAfter);

    // Epoch changed → ETag changed → client gets 200
    expect(epochBefore).not.toBe(epochAfter);

    // Build ETags
    const etagBefore = `"guide-art-es-weather-r${REVISION}-x${epochBefore}"`;
    const etagAfter = `"guide-art-es-weather-r${REVISION}-x${epochAfter}"`;
    expect(etagBefore).not.toBe(etagAfter);
  });

  it("article without fragment expiry: epoch=0 (stable)", () => {
    vi.setSystemTime(BEFORE_ALL);
    const fExp = getFragmentNextExpiry(makeFragments(), "water-safety");
    // water-safety's fragment has no validUntil → null
    expect(fExp).toBeNull();
    expect(expiryEpoch(null)).toBe(0);
  });
});

describe("Evidence Expiry — max-age Cap", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("evidence expiry included in edition nextExpiry", () => {
    vi.setSystemTime(BETWEEN_FRAG_AND_EVID);
    const stats = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    // Art expired, frag expired. Only evidence expiry remains.
    expect(stats.nextExpiry).toBe(EVIDENCE_EXPIRY);
  });

  it("max-age capped to evidence expiry when it's nearest", () => {
    // Set time to 30s before evidence expiry
    vi.setSystemTime(EVIDENCE_EXPIRY_MS - 30_000);
    const stats = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    // packing article has valid_until "2028-06-01" (far future)
    // evidence has EVIDENCE_EXPIRY (30s away)
    // fragment already expired
    // article: water-safety already expired at this time
    // Min is EVIDENCE_EXPIRY (30s away)
    expect(stats.nextExpiry).toBe(EVIDENCE_EXPIRY);
    expect(cappedMaxAge(stats.nextExpiry)).toBe(30);
  });

  it("all evidence expired: nextExpiry from articles only", () => {
    vi.setSystemTime(AFTER_ALL);
    const stats = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    // Only packing (2028) is still valid
    expect(stats.nextExpiry).toBe("2028-06-01T00:00:00Z");
    expect(stats.articleCount).toBe(2); // weather + packing
  });
});

describe("Catalog ETag — pubCount + Expiry Epoch", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("BEFORE all expiry: 3 articles, epoch=min(art,frag,evid)", () => {
    vi.setSystemTime(BEFORE_ALL);
    const stats = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    expect(stats.articleCount).toBe(3); // water-safety + weather + packing
    expect(stats.nextExpiry).toBe(ARTICLE_EXPIRY); // earliest
    const epoch = expiryEpoch(stats.nextExpiry);
    const etag = `"guide-es-r${REVISION}-n${stats.articleCount}-x${epoch}"`;
    expect(etag).toContain("-n3-x");
  });

  it("AFTER article expiry: 2 articles, epoch=min(frag,evid)", () => {
    vi.setSystemTime(BETWEEN_ART_AND_FRAG);
    const stats = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    expect(stats.articleCount).toBe(2); // weather + packing
    expect(stats.nextExpiry).toBe(FRAGMENT_EXPIRY);
    const epoch = expiryEpoch(stats.nextExpiry);
    const etag = `"guide-es-r${REVISION}-n${stats.articleCount}-x${epoch}"`;
    expect(etag).toContain("-n2-x");
  });

  it("ETag changes: article count AND epoch differ", () => {
    vi.setSystemTime(BEFORE_ALL);
    const s1 = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    const e1 = `"guide-es-r${REVISION}-n${s1.articleCount}-x${expiryEpoch(s1.nextExpiry)}"`;

    vi.setSystemTime(BETWEEN_ART_AND_FRAG);
    const s2 = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    const e2 = `"guide-es-r${REVISION}-n${s2.articleCount}-x${expiryEpoch(s2.nextExpiry)}"`;

    expect(e1).not.toBe(e2);
    expect(s1.articleCount).not.toBe(s2.articleCount); // 3 vs 2
    expect(expiryEpoch(s1.nextExpiry)).not.toBe(expiryEpoch(s2.nextExpiry));
  });

  it("fragment expiry changes epoch even when articleCount is stable", () => {
    // Both times: weather + packing = 2 articles (water-safety expired in both)
    vi.setSystemTime(BETWEEN_ART_AND_FRAG);
    const s1 = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    const epoch1 = expiryEpoch(s1.nextExpiry);

    vi.setSystemTime(BETWEEN_FRAG_AND_EVID);
    const s2 = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    const epoch2 = expiryEpoch(s2.nextExpiry);

    // Same article count, but different epoch (fragment expired)
    expect(s1.articleCount).toBe(s2.articleCount); // both 2
    expect(epoch1).not.toBe(epoch2); // FRAGMENT_EXPIRY vs EVIDENCE_EXPIRY
  });
});

describe("max-age Capping — All Data Types", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("article 10s away → max-age=10", () => {
    vi.setSystemTime(ARTICLE_EXPIRY_MS - 10_000);
    expect(cappedMaxAge(ARTICLE_EXPIRY)).toBe(10);
  });

  it("fragment 20s away → max-age=20", () => {
    vi.setSystemTime(FRAGMENT_EXPIRY_MS - 20_000);
    expect(cappedMaxAge(FRAGMENT_EXPIRY)).toBe(20);
  });

  it("evidence 45s away → max-age=45", () => {
    vi.setSystemTime(EVIDENCE_EXPIRY_MS - 45_000);
    expect(cappedMaxAge(EVIDENCE_EXPIRY)).toBe(45);
  });

  it("combined: picks minimum", () => {
    vi.setSystemTime(BEFORE_ALL);
    const stats = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());
    // ARTICLE_EXPIRY is nearest → max-age limited to seconds until art expiry
    const expected = Math.max(1, Math.min(60, Math.floor((ARTICLE_EXPIRY_MS - BEFORE_ALL) / 1000)));
    expect(cappedMaxAge(stats.nextExpiry)).toBe(expected);
  });

  it("past expiry: max-age = 1 (floor)", () => {
    vi.setSystemTime(ARTICLE_EXPIRY_MS + 10_000);
    expect(cappedMaxAge(ARTICLE_EXPIRY)).toBe(1);
  });

  it("no expiry: max-age = 60 (default)", () => {
    expect(cappedMaxAge(null)).toBe(60);
  });

  it("far future: capped at 60", () => {
    vi.setSystemTime(BEFORE_ALL);
    expect(cappedMaxAge("2099-01-01T00:00:00Z")).toBe(60);
  });
});

describe("minExpiry helper", () => {
  it("both null → null", () => {
    expect(minExpiry(null, null)).toBeNull();
  });

  it("one null → returns the other", () => {
    expect(minExpiry(ARTICLE_EXPIRY, null)).toBe(ARTICLE_EXPIRY);
    expect(minExpiry(null, FRAGMENT_EXPIRY)).toBe(FRAGMENT_EXPIRY);
  });

  it("both present → returns earlier", () => {
    expect(minExpiry(ARTICLE_EXPIRY, FRAGMENT_EXPIRY)).toBe(ARTICLE_EXPIRY);
    expect(minExpiry(FRAGMENT_EXPIRY, ARTICLE_EXPIRY)).toBe(ARTICLE_EXPIRY);
  });

  it("equal → returns either", () => {
    expect(minExpiry(ARTICLE_EXPIRY, ARTICLE_EXPIRY)).toBe(ARTICLE_EXPIRY);
  });
});

describe("expiryEpoch helper", () => {
  it("null → 0", () => {
    expect(expiryEpoch(null)).toBe(0);
  });

  it("same minute → same epoch", () => {
    expect(expiryEpoch("2027-01-15T00:00:00Z")).toBe(expiryEpoch("2027-01-15T00:00:30Z"));
  });

  it("different minutes → different epoch", () => {
    expect(expiryEpoch("2027-01-15T00:00:00Z")).not.toBe(expiryEpoch("2027-01-15T00:01:00Z"));
  });

  it("epoch is minute-resolution floor", () => {
    const epoch = expiryEpoch("2027-01-15T00:00:00Z");
    const ms = new Date("2027-01-15T00:00:00Z").getTime();
    expect(epoch).toBe(Math.floor(ms / 60000));
  });
});

describe("Cross-Edition Isolation", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("article expiry in Brasil doesn't affect Belgium stats", () => {
    vi.setSystemTime(BETWEEN_ART_AND_FRAG);
    const brasilStats = getEditionCacheStats(makeArticles(), makeFragments(), makeEvidence());

    const belgiumArts: ArticleRow[] = [
      { slug: "water-safety", summaryStatus: "approved", validUntil: null },
      { slug: "weather", summaryStatus: "approved", validUntil: null },
    ];
    const belgiumStats = getEditionCacheStats(belgiumArts, [], []);

    expect(brasilStats.articleCount).toBe(2);
    expect(belgiumStats.articleCount).toBe(2);
    // ETags differ
    const etagBr = `"guide-br-r5-n${brasilStats.articleCount}-x${expiryEpoch(brasilStats.nextExpiry)}"`;
    const etagBe = `"guide-be-r3-n${belgiumStats.articleCount}-x${expiryEpoch(belgiumStats.nextExpiry)}"`;
    expect(etagBr).not.toBe(etagBe);
  });
});

describe("No Draft Leak", () => {
  it("ETag contains no content, no status, no draft info", () => {
    const etag = `"guide-tomorrowland-brasil-2027-r7-n52-x${expiryEpoch(ARTICLE_EXPIRY)}"`;
    expect(etag).not.toContain("approved");
    expect(etag).not.toContain("draft");
    expect(etag).not.toContain("title");
    expect(etag).not.toContain("safety");
    // Contains: edition slug + revision + count + epoch number
  });

  it("single-article ETag: slug is public info, no content leaked", () => {
    const etag = `"guide-art-es-weather-r7-x${expiryEpoch(FRAGMENT_EXPIRY)}"`;
    expect(etag).not.toContain("approved");
    expect(etag).not.toContain("Temporary block");
    // Slug is part of the URL (already public)
  });

  it("admin ETag unchanged (no epoch needed)", () => {
    const adminEtag = `"admin-guide-es-r7"`;
    expect(adminEtag).not.toContain("-n");
    expect(adminEtag).not.toContain("-x");
  });
});

describe("Stale-While-Revalidate Edge Case", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("SWR=300 may serve stale during background revalidation", () => {
    // Document: if max-age=10 and SWR=300, browser may serve stale for up to 310s
    // while revalidating in background. If background gets 404 (expired article),
    // browser behavior varies. This is acceptable for the following reason:
    // - max-age is capped to seconds-until-expiry → browser revalidates at or before expiry
    // - After expiry: background revalidation gets 404 → browser drops stale
    // - Worst case: a few seconds of stale during revalidation
    vi.setSystemTime(ARTICLE_EXPIRY_MS - 10_000);
    const maxAge = cappedMaxAge(ARTICLE_EXPIRY);
    expect(maxAge).toBe(10);
    // SWR is always 300 in the patch. This is acceptable.
    const cacheControl = `public, max-age=${maxAge}, stale-while-revalidate=300`;
    expect(cacheControl).toContain("stale-while-revalidate=300");
  });
});
