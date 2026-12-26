/**
 * Public guide API routes (Step 04/05 — LEIA).
 *
 * Mounted at /api/guides by the Worker entry. No auth required.
 * Returns only "approved" articles (never draft/review) with approved fragments.
 */

import { Hono } from "hono";
import type { Env } from "../env";
import {
  buildGuideEtag,
  buildPublicCatalog,
  getGuideEdition,
  getNextArticleExpiry,
  getPublicArticleDetail,
} from "./guideRepo";

export const guides = new Hono<{ Bindings: Env }>();

/**
 * GET /api/guides/:editionSlug
 *
 * Returns the full public catalog for a guide edition: categories, articles
 * (with blocks, callouts, page content), and referenced sources. Only articles
 * with summary_status = "approved" are included; fragments must also be approved.
 *
 * Returns 404 if the edition does not exist.
 * ETag is time-aware: includes a bucketed expiry countdown so that when an
 * article's valid_until passes, the ETag changes (even without a revision bump).
 */
guides.get("/:editionSlug", async (c) => {
  const editionSlug = c.req.param("editionSlug");
  const nowIso = new Date().toISOString();

  const [edition, nextExpiry] = await Promise.all([
    getGuideEdition(c.env.DB, editionSlug),
    getNextArticleExpiry(c.env.DB, editionSlug, nowIso),
  ]);
  if (!edition) return c.json({ error: "guide edition not found" }, 404);

  const etag = buildGuideEtag("guide", editionSlug, edition.revision, nextExpiry, nowIso);
  if (c.req.header("if-none-match") === etag) {
    return new Response(null, { status: 304 });
  }

  const catalog = await buildPublicCatalog(c.env.DB, editionSlug, { edition });
  if (!catalog) return c.json({ error: "guide edition not found" }, 404);

  return c.json(catalog, 200, {
    ETag: etag,
    "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
  });
});

/**
 * GET /api/guides/:editionSlug/articles/:slug
 *
 * Returns a single article detail. Used for deep links where the client may
 * not have fetched the full catalog yet. Applies the same public filter.
 * ETag is time-aware (same bucketing as the full catalog).
 */
guides.get("/:editionSlug/articles/:slug", async (c) => {
  const editionSlug = c.req.param("editionSlug");
  const slug = c.req.param("slug");
  const nowIso = new Date().toISOString();

  const [edition, nextExpiry] = await Promise.all([
    getGuideEdition(c.env.DB, editionSlug),
    getNextArticleExpiry(c.env.DB, editionSlug, nowIso),
  ]);
  if (!edition) return c.json({ error: "guide edition not found" }, 404);

  const etag = buildGuideEtag("guide-art", editionSlug, edition.revision, nextExpiry, nowIso);
  if (c.req.header("if-none-match") === etag) {
    return new Response(null, { status: 304 });
  }

  const detail = await getPublicArticleDetail(c.env.DB, editionSlug, slug);
  if (!detail) return c.json({ error: "article not found" }, 404);

  return c.json({ article: detail.article, sources: detail.sources }, 200, {
    ETag: etag,
    "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
  });
});
