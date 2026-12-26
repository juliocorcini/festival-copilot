/**
 * Public guide API routes (Step 04/05 — LEIA).
 * V2: 3-level validity guard (article + fragment + evidence expiry).
 *
 * Mounted at /api/guides by the Worker entry. No auth required.
 * Returns only "approved" articles (never draft/review) with approved fragments.
 */

import { Hono } from "hono";
import type { Env } from "../env";
import {
  buildPublicCatalog,
  getGuideEdition,
  getPublicArticleDetail,
  getArticleValidityForEtag,
  getFragmentNextExpiry,
  getEditionCacheStats,
} from "./guideRepo";
import { etagMatches } from "./etagUtil";

export const guides = new Hono<{ Bindings: Env }>();

// ---------------------------------------------------------------------------
// ETag + max-age helpers
// ---------------------------------------------------------------------------

/** Cap max-age to remaining seconds until next expiry, minimum 1s. */
function cappedMaxAge(nextExpiry: string | null, defaultMax = 60): number {
  if (!nextExpiry) return defaultMax;
  const remaining = Math.floor(
    (new Date(nextExpiry).getTime() - Date.now()) / 1000,
  );
  return Math.max(1, Math.min(defaultMax, remaining));
}

/** Earliest of two ISO dates (both may be null). */
function minExpiry(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a < b ? a : b;
}

/** Minute-resolution epoch for ETag. Changes when the minute containing the date passes. */
function expiryEpoch(nextExpiry: string | null): number {
  if (!nextExpiry) return 0;
  return Math.floor(new Date(nextExpiry).getTime() / 60_000);
}

// ---------------------------------------------------------------------------
// Catalog endpoint
// ---------------------------------------------------------------------------

/**
 * GET /api/guides/:editionSlug
 *
 * Full public catalog for a guide edition. Composite ETag includes:
 * - revision (admin edits)
 * - public article count (changes when article expires)
 * - expiry epoch across articles/fragments/evidence (minute-resolution)
 *
 * max-age is capped to seconds until the next expiry.
 */
guides.get("/:editionSlug", async (c) => {
  const editionSlug = c.req.param("editionSlug");

  // Parallel: edition + cache stats (2 D1 calls, 1 round trip).
  const [edition, stats] = await Promise.all([
    getGuideEdition(c.env.DB, editionSlug),
    getEditionCacheStats(c.env.DB, editionSlug),
  ]);

  if (!edition) return c.json({ error: "guide edition not found" }, 404);

  // Composite ETag: revision + public article count + expiry epoch.
  const epoch = expiryEpoch(stats.nextExpiry);
  const etag = `"guide-${editionSlug}-r${edition.revision}-n${stats.articleCount}-x${epoch}"`;
  if (etagMatches(c.req.header("if-none-match"), etag)) {
    return new Response(null, { status: 304 });
  }

  const catalog = await buildPublicCatalog(c.env.DB, editionSlug, { edition });
  if (!catalog) return c.json({ error: "guide edition not found" }, 404);

  return c.json(catalog, 200, {
    ETag: etag,
    "Cache-Control": `public, max-age=${cappedMaxAge(stats.nextExpiry)}, stale-while-revalidate=300`,
    "Access-Control-Expose-Headers": "ETag",
  });
});

// ---------------------------------------------------------------------------
// Single-article endpoint
// ---------------------------------------------------------------------------

/**
 * GET /api/guides/:editionSlug/articles/:slug
 *
 * Single article detail. 3-level validity guard:
 * 1. Article must be public (approved + not expired) — else 404 (NEVER 304).
 * 2. Fragment expiry → included in ETag epoch.
 * 3. max-age capped to nearest expiry (article or fragment).
 */
guides.get("/:editionSlug/articles/:slug", async (c) => {
  const editionSlug = c.req.param("editionSlug");
  const slug = c.req.param("slug");

  // Parallel: edition + article validity + fragment expiry (3 D1 calls, 1 round trip).
  const [edition, artValidity, fragExpiry] = await Promise.all([
    getGuideEdition(c.env.DB, editionSlug),
    getArticleValidityForEtag(c.env.DB, editionSlug, slug),
    getFragmentNextExpiry(c.env.DB, editionSlug, slug),
  ]);

  if (!edition) return c.json({ error: "guide edition not found" }, 404);

  // Article expired/draft/deleted → 404 immediately (NEVER 304 for expired content).
  if (!artValidity?.isPublic) return c.json({ error: "article not found" }, 404);

  // Composite ETag: revision + combined expiry epoch (article + fragment).
  const nextExpiry = minExpiry(artValidity.nextExpiry, fragExpiry);
  const epoch = expiryEpoch(nextExpiry);
  const etag = `"guide-art-${editionSlug}-${slug}-r${edition.revision}-x${epoch}"`;
  if (etagMatches(c.req.header("if-none-match"), etag)) {
    return new Response(null, { status: 304 });
  }

  // Dedicated query: 2-3 D1 calls instead of rebuilding the full catalog.
  const detail = await getPublicArticleDetail(c.env.DB, editionSlug, slug);
  if (!detail) return c.json({ error: "article not found" }, 404);

  return c.json({ article: detail.article, sources: detail.sources }, 200, {
    ETag: etag,
    "Cache-Control": `public, max-age=${cappedMaxAge(nextExpiry)}, stale-while-revalidate=300`,
    "Access-Control-Expose-Headers": "ETag",
  });
});
