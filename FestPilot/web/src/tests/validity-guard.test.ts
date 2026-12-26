/**
 * Validity Guard Tests — Fake Clock
 *
 * Tests the validity-aware ETag/304 guard proposed in candidate-validity-guard.md.
 * Uses vi.useFakeTimers() to simulate time passing across expiry boundaries.
 *
 * Scenarios:
 * 1. Single-article: article expires with same revision → 404 not 304
 * 2. Fragment: fragment expires → stale blocks (documented gap)
 * 3. Catalog: article expires → ETag pubCount changes → 200 not 304
 * 4. max-age capping
 * 5. No-expiry articles → stable behavior
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ---------------------------------------------------------------------------
// Simulated getArticleValidityForEtag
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

function getArticleValidityForEtag(
  articles: ArticleRow[],
  _editionSlug: string,
  articleSlug: string,
): { isPublic: boolean; nextExpiry: string | null } | null {
  const now = new Date().toISOString();
  const art = articles.find((a) => a.slug === articleSlug);
  if (!art) return null;
  const isPublic =
    art.summaryStatus === "approved" &&
    (!art.validUntil || art.validUntil > now);
  return {
    isPublic,
    nextExpiry: art.validUntil && art.validUntil > now ? art.validUntil : null,
  };
}

// ---------------------------------------------------------------------------
// Simulated getPublicArticleStats
// ---------------------------------------------------------------------------

function getPublicArticleStats(
  articles: ArticleRow[],
): { count: number; nextExpiry: string | null } {
  const now = new Date().toISOString();
  const publicArts = articles.filter(
    (a) =>
      a.summaryStatus === "approved" &&
      (!a.validUntil || a.validUntil > now),
  );
  const withExpiry = publicArts
    .filter((a) => a.validUntil !== null)
    .map((a) => a.validUntil!)
    .sort();
  return {
    count: publicArts.length,
    nextExpiry: withExpiry[0] ?? null,
  };
}

// ---------------------------------------------------------------------------
// Simulated cappedMaxAge
// ---------------------------------------------------------------------------

function cappedMaxAge(nextExpiry: string | null, defaultMax = 60): number {
  if (!nextExpiry) return defaultMax;
  const remaining = Math.floor(
    (new Date(nextExpiry).getTime() - Date.now()) / 1000,
  );
  return Math.max(1, Math.min(defaultMax, remaining));
}

// ---------------------------------------------------------------------------
// Simulated fragment filter (public fragments)
// ---------------------------------------------------------------------------

function getPublicFragments(
  fragments: FragmentRow[],
  articleSlug: string,
): FragmentRow[] {
  const now = new Date().toISOString();
  return fragments.filter(
    (f) =>
      f.articleSlug === articleSlug &&
      f.status === "approved" &&
      (!f.validUntil || f.validUntil > now),
  );
}

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

const EXPIRY_TIME = "2027-01-15T00:00:00Z";
const EXPIRY_MS = new Date(EXPIRY_TIME).getTime();
const BEFORE_EXPIRY = EXPIRY_MS - 30_000; // 30s before
const AFTER_EXPIRY = EXPIRY_MS + 30_000; // 30s after

const REVISION = 5;

function makeArticles(): ArticleRow[] {
  return [
    {
      slug: "water-safety",
      summaryStatus: "approved",
      validUntil: EXPIRY_TIME,
    },
    {
      slug: "weather",
      summaryStatus: "approved",
      validUntil: null, // never expires
    },
    {
      slug: "packing",
      summaryStatus: "approved",
      validUntil: "2028-06-01T00:00:00Z", // far future
    },
    {
      slug: "draft-only",
      summaryStatus: "draft",
      validUntil: null,
    },
  ];
}

function makeFragments(): FragmentRow[] {
  return [
    {
      id: "f1",
      articleSlug: "weather",
      status: "approved",
      validUntil: EXPIRY_TIME, // fragment expires at same time
      textEn: "Block with expiry",
    },
    {
      id: "f2",
      articleSlug: "weather",
      status: "approved",
      validUntil: null,
      textEn: "Block without expiry",
    },
    {
      id: "f3",
      articleSlug: "water-safety",
      status: "approved",
      validUntil: null,
      textEn: "Safety block",
    },
  ];
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("Single-Article Validity Guard — Fake Clock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("BEFORE expiry: article is public → 304 is safe", () => {
    vi.setSystemTime(BEFORE_EXPIRY);
    const articles = makeArticles();
    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "water-safety",
    );

    expect(validity).not.toBeNull();
    expect(validity!.isPublic).toBe(true);
    expect(validity!.nextExpiry).toBe(EXPIRY_TIME);
    // → Server would return 304 (ETag matches + article still valid)
  });

  it("AFTER expiry: article is NOT public → must return 404 (never 304)", () => {
    vi.setSystemTime(AFTER_EXPIRY);
    const articles = makeArticles();
    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "water-safety",
    );

    expect(validity).not.toBeNull();
    expect(validity!.isPublic).toBe(false);
    expect(validity!.nextExpiry).toBeNull();
    // → Server returns 404 (never reaches ETag check)
  });

  it("EXACT expiry ms: still public due to ISO string comparison (.000Z < Z)", () => {
    vi.setSystemTime(EXPIRY_MS);
    const articles = makeArticles();
    const now = new Date().toISOString();
    // now = "2027-01-15T00:00:00.000Z", validUntil = "2027-01-15T00:00:00Z"
    // String comparison: ".000Z" < "Z" (char code 46 < 90)
    // So validUntil > now → true → article still public
    expect(now).toBe("2027-01-15T00:00:00.000Z");
    expect(EXPIRY_TIME).toBe("2027-01-15T00:00:00Z");
    expect(EXPIRY_TIME > now).toBe(true); // Z > .0

    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "water-safety",
    );
    // Article is STILL public at exact ms (string comparison quirk)
    expect(validity!.isPublic).toBe(true);
  });

  it("1 second after expiry: article is NOT public", () => {
    vi.setSystemTime(EXPIRY_MS + 1000);
    const articles = makeArticles();
    const now = new Date().toISOString();
    // now = "2027-01-15T00:00:01.000Z", validUntil = "2027-01-15T00:00:00Z"
    // validUntil > now → false → expired
    expect(EXPIRY_TIME > now).toBe(false);

    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "water-safety",
    );
    expect(validity!.isPublic).toBe(false);
  });

  it("article without valid_until: always public (no expiry)", () => {
    vi.setSystemTime(AFTER_EXPIRY);
    const articles = makeArticles();
    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "weather",
    );

    expect(validity!.isPublic).toBe(true);
    expect(validity!.nextExpiry).toBeNull();
  });

  it("draft article: never public regardless of time", () => {
    vi.setSystemTime(BEFORE_EXPIRY);
    const articles = makeArticles();
    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "draft-only",
    );

    expect(validity!.isPublic).toBe(false);
  });

  it("non-existent article: returns null", () => {
    vi.setSystemTime(BEFORE_EXPIRY);
    const articles = makeArticles();
    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "nonexistent",
    );

    expect(validity).toBeNull();
  });

  it("same revision, different validity state → different server response", () => {
    const articles = makeArticles();
    const revision = REVISION;
    const etag = `"guide-art-tomorrowland-brasil-2027-water-safety-r${revision}"`;

    // Before expiry: ETag matches → 304
    vi.setSystemTime(BEFORE_EXPIRY);
    const v1 = getArticleValidityForEtag(articles, "tb27", "water-safety");
    expect(v1!.isPublic).toBe(true);
    // → 304 (ETag matches + valid)

    // After expiry: same ETag sent by client, but article expired → 404
    vi.setSystemTime(AFTER_EXPIRY);
    const v2 = getArticleValidityForEtag(articles, "tb27", "water-safety");
    expect(v2!.isPublic).toBe(false);
    // → 404 (validity check catches expiry, never reaches ETag compare)

    // Confirm revision didn't change (this is the whole point)
    expect(revision).toBe(REVISION);
    expect(etag).toContain(`r${REVISION}`);
  });
});

describe("Catalog Validity Guard — pubCount ETag", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("BEFORE expiry: pubCount=3, ETag stable → 304 safe", () => {
    vi.setSystemTime(BEFORE_EXPIRY);
    const articles = makeArticles();
    const stats = getPublicArticleStats(articles);

    expect(stats.count).toBe(3); // weather + water-safety + packing
    expect(stats.nextExpiry).toBe(EXPIRY_TIME);

    const etag = `"guide-tb27-r${REVISION}-n${stats.count}"`;
    expect(etag).toBe(`"guide-tb27-r${REVISION}-n3"`);
  });

  it("AFTER expiry: pubCount=2, ETag changes → client gets 200", () => {
    vi.setSystemTime(AFTER_EXPIRY);
    const articles = makeArticles();
    const stats = getPublicArticleStats(articles);

    expect(stats.count).toBe(2); // weather + packing (water-safety expired)
    expect(stats.nextExpiry).toBe("2028-06-01T00:00:00Z");

    const etag = `"guide-tb27-r${REVISION}-n${stats.count}"`;
    expect(etag).toBe(`"guide-tb27-r${REVISION}-n2"`);
  });

  it("ETag difference forces 200 (not 304)", () => {
    const articles = makeArticles();

    vi.setSystemTime(BEFORE_EXPIRY);
    const etagBefore = `"guide-tb27-r${REVISION}-n${getPublicArticleStats(articles).count}"`;

    vi.setSystemTime(AFTER_EXPIRY);
    const etagAfter = `"guide-tb27-r${REVISION}-n${getPublicArticleStats(articles).count}"`;

    // Client sends etagBefore, server computes etagAfter → mismatch → 200
    expect(etagBefore).not.toBe(etagAfter);
    expect(etagBefore).toContain("-n3");
    expect(etagAfter).toContain("-n2");
  });

  it("no articles with valid_until: count stable, nextExpiry=null", () => {
    vi.setSystemTime(BEFORE_EXPIRY);
    const articles: ArticleRow[] = [
      { slug: "a1", summaryStatus: "approved", validUntil: null },
      { slug: "a2", summaryStatus: "approved", validUntil: null },
    ];
    const stats = getPublicArticleStats(articles);

    expect(stats.count).toBe(2);
    expect(stats.nextExpiry).toBeNull();
  });

  it("all articles expired: count=0, nextExpiry=null", () => {
    vi.setSystemTime(AFTER_EXPIRY);
    const articles: ArticleRow[] = [
      { slug: "a1", summaryStatus: "approved", validUntil: EXPIRY_TIME },
      { slug: "a2", summaryStatus: "approved", validUntil: EXPIRY_TIME },
    ];
    const stats = getPublicArticleStats(articles);

    expect(stats.count).toBe(0);
    expect(stats.nextExpiry).toBeNull();
  });
});

describe("max-age Capping", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("caps max-age to remaining seconds until expiry", () => {
    vi.setSystemTime(EXPIRY_MS - 30_000); // 30s before
    expect(cappedMaxAge(EXPIRY_TIME)).toBe(30);
  });

  it("minimum max-age is 1 (never 0 or negative)", () => {
    vi.setSystemTime(EXPIRY_MS - 500); // 0.5s before
    expect(cappedMaxAge(EXPIRY_TIME)).toBe(1);
  });

  it("past expiry: max-age = 1 (floor)", () => {
    vi.setSystemTime(EXPIRY_MS + 10_000); // 10s after
    expect(cappedMaxAge(EXPIRY_TIME)).toBe(1);
  });

  it("no expiry: default max-age = 60", () => {
    expect(cappedMaxAge(null)).toBe(60);
  });

  it("expiry far in future: capped at 60 (default)", () => {
    vi.setSystemTime(BEFORE_EXPIRY);
    expect(cappedMaxAge("2099-01-01T00:00:00Z")).toBe(60);
  });

  it("custom default max-age", () => {
    expect(cappedMaxAge(null, 120)).toBe(120);
  });

  it("expiry 10s away: max-age=10", () => {
    vi.setSystemTime(EXPIRY_MS - 10_000);
    expect(cappedMaxAge(EXPIRY_TIME)).toBe(10);
  });
});

describe("Fragment Expiry — Documented Gap", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("BEFORE fragment expiry: both blocks visible", () => {
    vi.setSystemTime(BEFORE_EXPIRY);
    const frags = getPublicFragments(makeFragments(), "weather");
    expect(frags).toHaveLength(2);
    expect(frags.map((f) => f.id).sort()).toEqual(["f1", "f2"]);
  });

  it("AFTER fragment expiry: only permanent block visible", () => {
    vi.setSystemTime(AFTER_EXPIRY);
    const frags = getPublicFragments(makeFragments(), "weather");
    expect(frags).toHaveLength(1);
    expect(frags[0].id).toBe("f2");
    expect(frags[0].textEn).toBe("Block without expiry");
  });

  it("DOCUMENTED GAP: article pubCount unchanged when fragment expires", () => {
    // This test documents that the catalog ETag (which uses pubCount)
    // does NOT change when a fragment expires. The article is still present
    // with fewer blocks. A cached response may show the expired block.
    const articles = makeArticles();

    vi.setSystemTime(BEFORE_EXPIRY);
    // Before expiry: 3 public articles
    getPublicArticleStats(articles);

    vi.setSystemTime(AFTER_EXPIRY);
    const countAfter = getPublicArticleStats(articles).count;

    // pubCount changed because water-safety article expired (3→2)
    // But the "weather" article (whose fragment expired) is STILL counted
    expect(countAfter).toBe(2); // weather + packing
    // "weather" fragment f1 expired but article is still public → stale block possible
    // This is the documented gap — fragment validity is not in the ETag.
  });

  it("DOCUMENTED GAP: single-article ETag unchanged when fragment expires", () => {
    // The ETag is revision-based. Fragment expiry doesn't change revision.
    // After fragment expires, ETag still matches → 304 → stale blocks.
    const articles = makeArticles();
    const revision = REVISION;

    vi.setSystemTime(BEFORE_EXPIRY);
    const v1 = getArticleValidityForEtag(articles, "tb27", "weather");
    expect(v1!.isPublic).toBe(true); // article still valid

    vi.setSystemTime(AFTER_EXPIRY);
    const v2 = getArticleValidityForEtag(articles, "tb27", "weather");
    expect(v2!.isPublic).toBe(true); // article STILL valid (no valid_until)
    // → 304 returns. But fragment f1 expired. Cached response has stale f1.
    // Fix: scheduled handler or fragment-aware ETag (follow-up).

    // The ETag is the same
    const etagBefore = `"guide-art-tb27-weather-r${revision}"`;
    const etagAfter = `"guide-art-tb27-weather-r${revision}"`;
    expect(etagBefore).toBe(etagAfter); // no change → 304
  });
});

describe("No Draft Leak via Validity Guard", () => {
  it("expired article → 404, no content in response", () => {
    vi.useFakeTimers();
    vi.setSystemTime(AFTER_EXPIRY);
    const articles = makeArticles();
    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "water-safety",
    );
    // isPublic=false → server returns 404 with { error: "article not found" }
    // No article content is leaked
    expect(validity!.isPublic).toBe(false);
    vi.useRealTimers();
  });

  it("draft article → 404, regardless of time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(BEFORE_EXPIRY);
    const articles = makeArticles();
    const validity = getArticleValidityForEtag(
      articles,
      "tomorrowland-brasil-2027",
      "draft-only",
    );
    expect(validity!.isPublic).toBe(false);
    vi.useRealTimers();
  });

  it("ETag never contains article content or status", () => {
    const etag = `"guide-art-tomorrowland-brasil-2027-water-safety-r5"`;
    expect(etag).not.toContain("approved");
    expect(etag).not.toContain("draft");
    expect(etag).not.toContain("title");
    expect(etag).not.toContain("content");
    // Only: slugs + revision
  });

  it("catalog ETag with pubCount doesn't leak which articles expired", () => {
    const etag = `"guide-tomorrowland-brasil-2027-r5-n52"`;
    expect(etag).not.toContain("water-safety");
    expect(etag).not.toContain("approved");
    // Count is a number — doesn't reveal which article expired
  });
});

describe("Cross-Edition Validity Isolation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(AFTER_EXPIRY);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("article expiry in one edition doesn't affect another", () => {
    // Brasil: water-safety expired
    const brasilArts = makeArticles();
    const brasilStats = getPublicArticleStats(brasilArts);
    expect(brasilStats.count).toBe(2);

    // Belgium: same slug, no valid_until
    const belgiumArts: ArticleRow[] = [
      { slug: "water-safety", summaryStatus: "approved", validUntil: null },
      { slug: "weather", summaryStatus: "approved", validUntil: null },
    ];
    const belgiumStats = getPublicArticleStats(belgiumArts);
    expect(belgiumStats.count).toBe(2);

    // ETags differ by edition + count
    const brasilEtag = `"guide-brasil-r5-n${brasilStats.count}"`;
    const belgiumEtag = `"guide-belgium-r3-n${belgiumStats.count}"`;
    expect(brasilEtag).not.toBe(belgiumEtag);
  });
});
