/**
 * Guide catalog data-access layer (Step 04 — LEIA).
 *
 * Thin wrappers over D1 for the guide schema. All writes go through batch()
 * for atomicity. Public reads filter by review status (only "review"+"approved"
 * are visible). Admin reads return everything.
 */

import { ulid } from "../db/ids";
import { validatePayloadSize } from "./guidePayloadSecurity";
import { isValidTemplateType } from "../../../shared/guideTemplateConstants";
import { validateTemplatePayload } from "../../../shared/guideTemplateValidation";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type FactKind = "official" | "julio" | "community" | "historical" | "practical";
export type ReviewStatus = "draft" | "review" | "approved" | "retired";

export interface GuideEdition {
  slug: string;
  origin: string;
  revision: number;
  sourceHash: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface GuideCategory {
  id: string;
  editionSlug: string;
  nameEn: string;
  namePt: string;
  sortOrder: number;
}

export interface GuideEvidence {
  id: string;
  editionSlug: string;
  url: string;
  titleEn: string | null;
  titlePt: string | null;
  publisher: string | null;
  checkedAtUtc: string | null;
  validUntil: string | null;
}

export interface GuideArticle {
  slug: string;
  editionSlug: string;
  revision: number;
  categoryId: string;
  titleEn: string;
  titlePt: string;
  summaryEn: string;
  summaryPt: string;
  summaryKind: FactKind;
  summaryStatus: ReviewStatus;
  keywords: string | null;
  relatedSlug: string | null;
  nextSlug: string | null;
  actionId: string;
  sourcePage: number;
  aliasesJson: string;
  sourceIdsJson: string;
  calloutKind: FactKind | null;
  calloutTitleEn: string | null;
  calloutTitlePt: string | null;
  calloutTextEn: string | null;
  calloutTextPt: string | null;
  pageContentEn: string | null;
  pageContentPt: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
  validUntil: string | null;
  templateType: string | null;
  templatePayload: string | null;
}

export interface GuideFragment {
  id: string;
  articleSlug: string;
  editionSlug: string;
  sortOrder: number;
  kind: FactKind;
  status: ReviewStatus;
  headingEn: string | null;
  headingPt: string | null;
  textEn: string;
  textPt: string;
  sourceIdsJson: string;
  verifiedAtUtc: string | null;
  validUntil: string | null;
}

export interface GuideImportRun {
  id: string;
  editionSlug: string;
  sourceHash: string;
  status: string;
  articlesCount: number;
  categoriesCount: number;
  evidenceCount: number;
  fragmentsCount: number;
  reportJson: string | null;
  startedAtUtc: string;
  finishedAtUtc: string | null;
}

// ---------------------------------------------------------------------------
// Public catalog DTO (returned by the API)
// ---------------------------------------------------------------------------

export interface PublicGuideCatalog {
  edition: string;
  revision: number;
  categories: { id: string; name: { en: string; pt: string } }[];
  articles: PublicArticle[];
  sources: Record<string, { url: string }>;
}

export interface PublicArticle {
  slug: string;
  categoryId: string;
  /** Alias for categoryId — used by admin screen */
  category?: string;
  title: { en: string; pt: string };
  summary: { en: string; pt: string };
  summaryKind?: string;
  status?: string;
  keywords: string;
  related: string | null;
  next: string | null;
  actionId: string;
  /** Alias for actionId — used by admin screen */
  action?: string;
  sourcePage: number;
  revision?: number;
  validUntil?: string | null;
  aliases: string[];
  blocks: {
    heading?: { en: string; pt: string };
    text: { en: string; pt: string };
    /** Admin-only stable identity and actual sort order. */
    id?: string;
    sortOrder?: number;
    /** Admin-only: fragment kind (official|julio|community|historical|practical). */
    kind?: string;
    /** Admin-only: fragment review status (draft|review|approved|retired). */
    status?: string;
    /** Admin-only: per-fragment evidence IDs. */
    sourceIds?: string[];
    /** Admin-only: per-fragment expiration (null = permanent). */
    validUntil?: string | null;
    /** Admin-only: last verification timestamp. */
    verifiedAt?: string | null;
  }[];
  callout: { kind?: string; title: { en: string; pt: string }; text: { en: string; pt: string } } | null;
  pageContent: { en: string[]; pt: string[] } | null;
  sourceIds: string[];
  templateType?: string | null;
  templatePayload?: string | null;
}

// ---------------------------------------------------------------------------
// Row ↔ Domain mappers
// ---------------------------------------------------------------------------

type ArticleRow = {
  slug: string; edition_slug: string; revision: number; category_id: string;
  title_en: string; title_pt: string; summary_en: string; summary_pt: string;
  summary_kind: string; summary_status: string; keywords: string | null;
  related_slug: string | null; next_slug: string | null; action_id: string;
  source_page: number; aliases_json: string; source_ids_json: string;
  callout_kind: string | null; callout_title_en: string | null; callout_title_pt: string | null;
  callout_text_en: string | null; callout_text_pt: string | null;
  page_content_en: string | null; page_content_pt: string | null;
  created_at_utc: string; updated_at_utc: string; valid_until: string | null;
  template_type: string | null; template_payload: string | null;
};

type FragmentRow = {
  id: string; article_slug: string; edition_slug: string; sort_order: number;
  kind: string; status: string; heading_en: string | null; heading_pt: string | null;
  text_en: string; text_pt: string; source_ids_json: string;
  verified_at_utc: string | null; valid_until: string | null;
};

type EvidenceRow = {
  id: string; edition_slug: string; url: string;
  title_en: string | null; title_pt: string | null;
  publisher: string | null; checked_at_utc: string | null; valid_until: string | null;
};

type CategoryRow = {
  id: string; edition_slug: string; name_en: string; name_pt: string; sort_order: number;
};

// Statuses visible to the public API — only approved, never draft/review.
const PUBLIC_STATUSES: ReviewStatus[] = ["approved"];

// ---------------------------------------------------------------------------
// Edition
// ---------------------------------------------------------------------------

/** List all guide-eligible editions (admin selector).
 *  Returns actual guide_edition rows PLUS festival slugs that don't have
 *  a guide edition yet (shown as empty placeholders so the admin can switch). */
export async function listGuideEditions(db: D1Database): Promise<GuideEdition[]> {
  const rows = await db
    .prepare(`
      SELECT ge.slug, ge.origin, ge.revision, ge.source_hash,
             ge.created_at_utc, ge.updated_at_utc
        FROM guide_edition ge
      UNION ALL
      SELECT f.slug, 'festival' AS origin, 0 AS revision, NULL AS source_hash,
             f.created_at_utc, f.created_at_utc AS updated_at_utc
        FROM festival f
       WHERE f.slug NOT IN (SELECT slug FROM guide_edition)
      ORDER BY updated_at_utc DESC`)
    .all<{ slug: string; origin: string; revision: number; source_hash: string | null; created_at_utc: string; updated_at_utc: string }>();
  return (rows.results ?? []).map((r) => ({
    slug: r.slug, origin: r.origin, revision: r.revision,
    sourceHash: r.source_hash, createdAtUtc: r.created_at_utc, updatedAtUtc: r.updated_at_utc,
  }));
}

export async function getGuideEdition(db: D1Database, slug: string): Promise<GuideEdition | null> {
  const row = await db
    .prepare("SELECT * FROM guide_edition WHERE slug = ?")
    .bind(slug)
    .first<{ slug: string; origin: string; revision: number; source_hash: string | null; created_at_utc: string; updated_at_utc: string }>();
  if (!row) return null;
  return { slug: row.slug, origin: row.origin, revision: row.revision, sourceHash: row.source_hash, createdAtUtc: row.created_at_utc, updatedAtUtc: row.updated_at_utc };
}

/**
 * Returns the nearest future valid_until from approved articles in this edition.
 * Used to make the ETag time-aware: when an article expires, the ETag changes
 * even though the edition revision hasn't bumped. Returns null if no articles have
 * a valid_until in the future.
 */
export async function getNextArticleExpiry(
  db: D1Database,
  editionSlug: string,
  nowIso: string,
): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT MIN(valid_until) AS next_expiry FROM guide_article
       WHERE edition_slug = ? AND summary_status IN ('approved')
         AND valid_until IS NOT NULL AND valid_until > ?`
    )
    .bind(editionSlug, nowIso)
    .first<{ next_expiry: string | null }>();
  return row?.next_expiry ?? null;
}

/**
 * Build a time-aware ETag for guide endpoints. Includes:
 * - Edition revision (changes on content edits)
 * - Next article expiry truncated to 5-min bucket of current time
 *
 * When nextExpiry is non-null, the ETag includes a time-bucket derived from nowIso
 * (truncated to 5-min intervals). When a bucket boundary is crossed and the article
 * has expired, the ETag changes — preventing stale 304 responses.
 *
 * The bucket is of `now`, not of the expiry. This ensures that two requests within
 * the same 5-min window get the same ETag (stable for caching), and that the ETag
 * changes at most every 5 minutes (which is well within the max-age=60 window).
 */
export function buildGuideEtag(
  prefix: string,
  editionSlug: string,
  revision: number,
  nextExpiry: string | null,
  nowIso: string,
): string {
  let tag = `"${prefix}-${editionSlug}-r${revision}`;

  if (nextExpiry) {
    // Bucket now to 5-min intervals so ETags are stable within a window.
    // When the article actually expires, getNextArticleExpiry returns a different
    // value (or null), which changes the ETag.
    const BUCKET_MS = 5 * 60_000;
    const nowBucket = Math.floor(new Date(nowIso).getTime() / BUCKET_MS);
    tag += `-e${nowBucket}`;
  }

  return tag + '"';
}

// ---------------------------------------------------------------------------
// ISO normalization (V2 validity guard)
// ---------------------------------------------------------------------------

/**
 * ISO timestamp without milliseconds for consistent string comparison.
 * "2027-01-15T00:00:00.000Z" → "2027-01-15T00:00:00Z"
 * Ensures `validUntil > now` is false when they represent the same second.
 */
function normalizeIsoNow(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

// ---------------------------------------------------------------------------
// Validity guards for ETag freshness (D1 optimization V2)
// ---------------------------------------------------------------------------

/**
 * Quick validity check for a single article (1 PK read).
 * Returns whether the article is currently public and its next expiry.
 * Used by the single-article endpoint to guard 304 responses.
 *
 * EXPLAIN: SEARCH guide_article USING autoindex (slug, edition_slug).
 */
export async function getArticleValidityForEtag(
  db: D1Database,
  editionSlug: string,
  articleSlug: string,
): Promise<{ isPublic: boolean; nextExpiry: string | null } | null> {
  const now = normalizeIsoNow();
  const row = await db
    .prepare(
      "SELECT summary_status, valid_until FROM guide_article WHERE slug = ? AND edition_slug = ?",
    )
    .bind(articleSlug, editionSlug)
    .first<{ summary_status: string; valid_until: string | null }>();
  if (!row) return null;
  const isPublic =
    PUBLIC_STATUSES.includes(row.summary_status as ReviewStatus) &&
    (!row.valid_until || row.valid_until > now);
  return {
    isPublic,
    nextExpiry: row.valid_until && row.valid_until > now ? row.valid_until : null,
  };
}

/**
 * Next fragment expiry for a single article (1 D1 call, ~8 rows).
 * Used to include fragment validity in the single-article ETag.
 *
 * EXPLAIN: SEARCH guide_fragment USING idx_guide_fragment_edition_order
 *          (edition_slug, article_slug).
 */
export async function getFragmentNextExpiry(
  db: D1Database,
  editionSlug: string,
  articleSlug: string,
): Promise<string | null> {
  const now = normalizeIsoNow();
  const row = await db
    .prepare(
      `SELECT MIN(valid_until) AS next_expiry FROM guide_fragment
       WHERE edition_slug = ? AND article_slug = ?
       AND status IN (${PUBLIC_STATUSES.map(() => "?").join(",")})
       AND valid_until IS NOT NULL AND valid_until > ?`,
    )
    .bind(editionSlug, articleSlug, ...PUBLIC_STATUSES, now)
    .first<{ next_expiry: string | null }>();
  return row?.next_expiry ?? null;
}

/**
 * Edition-level cache stats: public article count + earliest future expiry
 * across articles, fragments, and evidence. Single D1 call using indexed params.
 *
 * - articleCount: included in catalog ETag, changes when article expires.
 * - nextExpiry: MIN across 3 tables, used for max-age cap and ETag epoch.
 *
 * EXPLAIN: all subqueries use SEARCH (idx_guide_article_edition,
 *          idx_guide_fragment_edition_order, idx_guide_evidence_edition_id).
 */
export async function getEditionCacheStats(
  db: D1Database,
  editionSlug: string,
): Promise<{ articleCount: number; nextExpiry: string | null }> {
  const now = normalizeIsoNow();
  const row = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM guide_article
         WHERE edition_slug = ?1
         AND summary_status IN ('approved')
         AND (valid_until IS NULL OR valid_until > ?2)) AS article_count,
        (SELECT MIN(min_exp) FROM (
          SELECT MIN(valid_until) AS min_exp FROM guide_article
          WHERE edition_slug = ?1 AND summary_status IN ('approved')
          AND valid_until IS NOT NULL AND valid_until > ?2
          UNION ALL
          SELECT MIN(valid_until) FROM guide_fragment
          WHERE edition_slug = ?1 AND status IN ('approved')
          AND valid_until IS NOT NULL AND valid_until > ?2
          UNION ALL
          SELECT MIN(valid_until) FROM guide_evidence
          WHERE edition_slug = ?1
          AND valid_until IS NOT NULL AND valid_until > ?2
        )) AS next_expiry`,
    )
    .bind(editionSlug, now)
    .first<{ article_count: number; next_expiry: string | null }>();
  return {
    articleCount: row?.article_count ?? 0,
    nextExpiry: row?.next_expiry ?? null,
  };
}

export async function upsertGuideEdition(
  db: D1Database,
  edition: { slug: string; origin: string; sourceHash: string | null },
  nowIso: string,
): Promise<void> {
  const existing = await getGuideEdition(db, edition.slug);
  if (existing) {
    await db.prepare("UPDATE guide_edition SET revision = revision + 1, source_hash = ?, updated_at_utc = ? WHERE slug = ?")
      .bind(edition.sourceHash, nowIso, edition.slug).run();
  } else {
    await db.prepare("INSERT INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc) VALUES (?,?,1,?,?,?)")
      .bind(edition.slug, edition.origin, edition.sourceHash, nowIso, nowIso).run();
  }
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function replaceCategories(
  db: D1Database,
  editionSlug: string,
  categories: Omit<GuideCategory, "editionSlug">[],
): Promise<number> {
  const stmts: D1PreparedStatement[] = [
    db.prepare("DELETE FROM guide_category WHERE edition_slug = ?").bind(editionSlug),
  ];
  for (const cat of categories) {
    stmts.push(
      db.prepare("INSERT INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES (?,?,?,?,?)")
        .bind(cat.id, editionSlug, cat.nameEn, cat.namePt, cat.sortOrder),
    );
  }
  await db.batch(stmts);
  return categories.length;
}

export async function listCategories(db: D1Database, editionSlug: string): Promise<GuideCategory[]> {
  const { results } = await db
    .prepare("SELECT * FROM guide_category WHERE edition_slug = ? ORDER BY sort_order")
    .bind(editionSlug)
    .all<CategoryRow>();
  return results.map((r) => ({ id: r.id, editionSlug: r.edition_slug, nameEn: r.name_en, namePt: r.name_pt, sortOrder: r.sort_order }));
}

// ---------------------------------------------------------------------------
// Evidence
// ---------------------------------------------------------------------------

export async function replaceEvidence(
  db: D1Database,
  editionSlug: string,
  evidence: Omit<GuideEvidence, "editionSlug">[],
): Promise<number> {
  const stmts: D1PreparedStatement[] = [
    db.prepare("DELETE FROM guide_evidence WHERE edition_slug = ?").bind(editionSlug),
  ];
  for (const ev of evidence) {
    stmts.push(
      db.prepare("INSERT INTO guide_evidence (id, edition_slug, url, title_en, title_pt, publisher, checked_at_utc, valid_until) VALUES (?,?,?,?,?,?,?,?)")
        .bind(ev.id, editionSlug, ev.url, ev.titleEn ?? null, ev.titlePt ?? null, ev.publisher ?? null, ev.checkedAtUtc ?? null, ev.validUntil ?? null),
    );
  }
  await db.batch(stmts);
  return evidence.length;
}

/**
 * Insert a single evidence record into an edition. INSERT-only — never updates
 * or overwrites existing records.
 *
 * Idempotency: replaying the same id + identical canonical payload returns
 * { ok: true, replay: true } without modifying the database. If the id exists
 * but the payload differs, returns { ok: false, reason: "conflict" }.
 */
export async function insertEvidence(
  db: D1Database,
  editionSlug: string,
  evidence: Omit<GuideEvidence, "editionSlug">,
): Promise<
  | { ok: true; evidence: GuideEvidence; replay?: boolean }
  | { ok: false; reason: "edition_not_found" | "conflict" | "invalid_input" }
> {
  const ev = evidence;
  if (!ev.id || typeof ev.id !== "string" || !/^s\d{3,5}$/.test(ev.id)) {
    return { ok: false, reason: "invalid_input" };
  }
  if (!ev.url || typeof ev.url !== "string" || ev.url.length > 2048) {
    return { ok: false, reason: "invalid_input" };
  }
  try {
    const parsed = new URL(ev.url);
    if (parsed.protocol !== "https:") return { ok: false, reason: "invalid_input" };
    if (!parsed.hostname || parsed.hostname.length < 3) return { ok: false, reason: "invalid_input" };
    if (parsed.username || parsed.password) return { ok: false, reason: "invalid_input" };
  } catch {
    return { ok: false, reason: "invalid_input" };
  }
  if (ev.titleEn !== null && (typeof ev.titleEn !== "string" || ev.titleEn.length > 500)) {
    return { ok: false, reason: "invalid_input" };
  }
  if (ev.titlePt !== null && (typeof ev.titlePt !== "string" || ev.titlePt.length > 500)) {
    return { ok: false, reason: "invalid_input" };
  }
  if (ev.publisher !== null && (typeof ev.publisher !== "string" || ev.publisher.length > 200)) {
    return { ok: false, reason: "invalid_input" };
  }
  const validDate = (v: string | null) =>
    v === null || (typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v);
  if (!validDate(ev.checkedAtUtc) || !validDate(ev.validUntil)) {
    return { ok: false, reason: "invalid_input" };
  }
  // A single transactional batch: either the new evidence and edition cache
  // revision both commit, or neither does. The unique composite key serializes
  // concurrent attempts; DO NOTHING preserves existing records for exact replay
  // comparison. A no-op (missing edition or duplicate ID) never bumps revision.
  const [insert, bump] = await db.batch([
    db.prepare(
      `INSERT INTO guide_evidence (id, edition_slug, url, title_en, title_pt, publisher, checked_at_utc, valid_until)
       SELECT ?, slug, ?, ?, ?, ?, ?, ? FROM guide_edition WHERE slug=?
       ON CONFLICT(id, edition_slug) DO NOTHING`,
    ).bind(ev.id, ev.url, ev.titleEn ?? null, ev.titlePt ?? null, ev.publisher ?? null, ev.checkedAtUtc ?? null, ev.validUntil ?? null, editionSlug),
    db.prepare(
      "UPDATE guide_edition SET revision=revision+1, updated_at_utc=? WHERE slug=? AND changes()=1",
    ).bind(new Date().toISOString(), editionSlug),
  ]);
  if (insert.meta.changes === 1 && bump.meta.changes === 1) {
    return { ok: true, evidence: { ...ev, editionSlug } };
  }
  if (insert.meta.changes !== 0 || bump.meta.changes !== 0) {
    throw new Error("evidence insert/revision metadata mismatch; reload before retry");
  }
  const existing = await db.prepare(
    "SELECT * FROM guide_evidence WHERE id = ? AND edition_slug = ?",
  ).bind(ev.id, editionSlug).first<EvidenceRow>();
  if (existing && isCanonicalMatch(ev, existing)) {
    return {
      ok: true,
      replay: true,
      evidence: {
        id: existing.id,
        editionSlug: existing.edition_slug,
        url: existing.url,
        titleEn: existing.title_en,
        titlePt: existing.title_pt,
        publisher: existing.publisher,
        checkedAtUtc: existing.checked_at_utc,
        validUntil: existing.valid_until,
      },
    };
  }
  if (!existing && !(await getGuideEdition(db, editionSlug))) {
    return { ok: false, reason: "edition_not_found" };
  }
  return { ok: false, reason: "conflict" };
}

/** Compare incoming evidence payload against an existing DB row (canonical match). */
function isCanonicalMatch(
  incoming: Omit<GuideEvidence, "editionSlug">,
  row: EvidenceRow,
): boolean {
  const norm = (v: string | null | undefined): string | null => v ?? null;
  return (
    incoming.url === row.url &&
    norm(incoming.titleEn) === norm(row.title_en) &&
    norm(incoming.titlePt) === norm(row.title_pt) &&
    norm(incoming.publisher) === norm(row.publisher) &&
    norm(incoming.checkedAtUtc) === norm(row.checked_at_utc) &&
    norm(incoming.validUntil) === norm(row.valid_until)
  );
}

export async function listEvidence(db: D1Database, editionSlug: string): Promise<GuideEvidence[]> {
  const { results } = await db
    .prepare("SELECT * FROM guide_evidence WHERE edition_slug = ? ORDER BY id")
    .bind(editionSlug)
    .all<EvidenceRow>();
  return results.map((r) => ({
    id: r.id, editionSlug: r.edition_slug, url: r.url,
    titleEn: r.title_en, titlePt: r.title_pt, publisher: r.publisher,
    checkedAtUtc: r.checked_at_utc, validUntil: r.valid_until,
  }));
}

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------

export async function upsertArticle(
  db: D1Database,
  article: GuideArticle,
): Promise<void> {
  await db.prepare(`INSERT INTO guide_article
    (slug, edition_slug, revision, category_id, title_en, title_pt, summary_en, summary_pt,
     summary_kind, summary_status, keywords, related_slug, next_slug, action_id, source_page,
     aliases_json, source_ids_json, callout_kind, callout_title_en, callout_title_pt,
     callout_text_en, callout_text_pt, page_content_en, page_content_pt, created_at_utc, updated_at_utc,
     valid_until, template_type, template_payload)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(slug, edition_slug) DO UPDATE SET
      revision = excluded.revision,
      category_id = excluded.category_id,
      title_en = excluded.title_en, title_pt = excluded.title_pt,
      summary_en = excluded.summary_en, summary_pt = excluded.summary_pt,
      summary_kind = excluded.summary_kind, summary_status = excluded.summary_status,
      keywords = excluded.keywords, related_slug = excluded.related_slug, next_slug = excluded.next_slug,
      action_id = excluded.action_id, source_page = excluded.source_page,
      aliases_json = excluded.aliases_json, source_ids_json = excluded.source_ids_json,
      callout_kind = excluded.callout_kind, callout_title_en = excluded.callout_title_en,
      callout_title_pt = excluded.callout_title_pt, callout_text_en = excluded.callout_text_en,
      callout_text_pt = excluded.callout_text_pt, page_content_en = excluded.page_content_en,
      page_content_pt = excluded.page_content_pt, updated_at_utc = excluded.updated_at_utc,
      valid_until = excluded.valid_until,
      template_type = excluded.template_type, template_payload = excluded.template_payload`)
    .bind(
      article.slug, article.editionSlug, article.revision, article.categoryId,
      article.titleEn, article.titlePt, article.summaryEn, article.summaryPt,
      article.summaryKind, article.summaryStatus, article.keywords,
      article.relatedSlug, article.nextSlug, article.actionId, article.sourcePage,
      article.aliasesJson, article.sourceIdsJson,
      article.calloutKind, article.calloutTitleEn, article.calloutTitlePt,
      article.calloutTextEn, article.calloutTextPt,
      article.pageContentEn, article.pageContentPt,
      article.createdAtUtc, article.updatedAtUtc, article.validUntil,
      article.templateType ?? null, article.templatePayload ?? null,
    ).run();
}

/**
 * INSERT-only article creation — ON CONFLICT DO NOTHING.
 * Returns true if the row was inserted, false if a duplicate (slug, edition_slug) already existed.
 * Eliminates the TOCTOU race of getArticle() + upsertArticle().
 */
export async function insertArticleOnly(
  db: D1Database,
  article: GuideArticle,
): Promise<boolean> {
  const result = await db.prepare(`INSERT INTO guide_article
    (slug, edition_slug, revision, category_id, title_en, title_pt, summary_en, summary_pt,
     summary_kind, summary_status, keywords, related_slug, next_slug, action_id, source_page,
     aliases_json, source_ids_json, callout_kind, callout_title_en, callout_title_pt,
     callout_text_en, callout_text_pt, page_content_en, page_content_pt, created_at_utc, updated_at_utc,
     valid_until, template_type, template_payload)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(slug, edition_slug) DO NOTHING`)
    .bind(
      article.slug, article.editionSlug, article.revision, article.categoryId,
      article.titleEn, article.titlePt, article.summaryEn, article.summaryPt,
      article.summaryKind, article.summaryStatus, article.keywords,
      article.relatedSlug, article.nextSlug, article.actionId, article.sourcePage,
      article.aliasesJson, article.sourceIdsJson,
      article.calloutKind, article.calloutTitleEn, article.calloutTitlePt,
      article.calloutTextEn, article.calloutTextPt,
      article.pageContentEn, article.pageContentPt,
      article.createdAtUtc, article.updatedAtUtc, article.validUntil,
      article.templateType ?? null, article.templatePayload ?? null,
    ).run();
  return (result.meta?.changes ?? 0) > 0;
}

/**
 * Check if a category exists for a given edition.
 * Returns true if found, false otherwise.
 */
export async function categoryExistsForEdition(
  db: D1Database,
  editionSlug: string,
  categoryId: string,
): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 FROM guide_category WHERE id = ? AND edition_slug = ?")
    .bind(categoryId, editionSlug)
    .first();
  return row !== null;
}

/**
 * Ensure a "general" category exists for an edition (used for virgin editions).
 * INSERT ON CONFLICT DO NOTHING — safe for concurrent calls.
 */
export async function ensureDefaultCategory(
  db: D1Database,
  editionSlug: string,
): Promise<void> {
  await db.prepare(
    `INSERT INTO guide_category (id, edition_slug, name_en, name_pt, sort_order)
     VALUES ('general', ?, 'General', 'Geral', 0)
     ON CONFLICT(id, edition_slug) DO NOTHING`,
  ).bind(editionSlug).run();
}

/**
 * Ensure guide_edition row exists (INSERT ON CONFLICT DO NOTHING).
 * Does NOT bump revision — that's a separate step after article insert succeeds.
 */
export async function ensureGuideEdition(
  db: D1Database,
  slug: string,
  origin: string,
  nowIso: string,
): Promise<void> {
  await db.prepare(
    `INSERT INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc)
     VALUES (?, ?, 1, NULL, ?, ?)
     ON CONFLICT(slug) DO NOTHING`,
  ).bind(slug, origin, nowIso, nowIso).run();
}

/**
 * Bump edition revision only (UPDATE, no INSERT). Used after a successful article insert.
 * Preserves source_hash from ingest — admin edits don't overwrite it.
 */
export async function bumpEditionRevision(
  db: D1Database,
  slug: string,
  nowIso: string,
): Promise<void> {
  await db.prepare(
    "UPDATE guide_edition SET revision = revision + 1, updated_at_utc = ? WHERE slug = ?",
  ).bind(nowIso, slug).run();
}

export async function listArticles(
  db: D1Database,
  editionSlug: string,
  opts?: { publicOnly?: boolean; nowIso?: string },
): Promise<GuideArticle[]> {
  let sql = "SELECT * FROM guide_article WHERE edition_slug = ?";
  const binds: unknown[] = [editionSlug];
  if (opts?.publicOnly) {
    sql += ` AND summary_status IN (${PUBLIC_STATUSES.map(() => "?").join(",")})`;
    binds.push(...PUBLIC_STATUSES);
    sql += " AND (valid_until IS NULL OR valid_until > ?)";
    binds.push(opts.nowIso ?? new Date().toISOString());
  }
  sql += " ORDER BY source_page";
  const stmt = db.prepare(sql);
  const { results } = await stmt.bind(...binds).all<ArticleRow>();
  return results.map(mapArticleRow);
}

export async function getArticle(
  db: D1Database,
  editionSlug: string,
  slug: string,
): Promise<GuideArticle | null> {
  const row = await db
    .prepare("SELECT * FROM guide_article WHERE edition_slug = ? AND slug = ?")
    .bind(editionSlug, slug)
    .first<ArticleRow>();
  return row ? mapArticleRow(row) : null;
}

export type ArticleRevisionPatch = Partial<
  Pick<
    GuideArticle,
    | "categoryId"
    | "titleEn"
    | "titlePt"
    | "summaryEn"
    | "summaryPt"
    | "summaryKind"
    | "keywords"
    | "relatedSlug"
    | "nextSlug"
    | "actionId"
    | "aliasesJson"
    | "sourceIdsJson"
    | "calloutKind"
    | "calloutTitleEn"
    | "calloutTitlePt"
    | "calloutTextEn"
    | "calloutTextPt"
    | "pageContentEn"
    | "pageContentPt"
    | "validUntil"
    | "templateType"
    | "templatePayload"
  >
>;

export type ArticleWriteResult =
  | { ok: true; article: GuideArticle }
  | { ok: false; reason: "not_found" | "conflict" | "invalid_transition" };

// Content fields whose edit demotes an approved article back to "review".
// Includes templateType: changing the type invalidates the existing payload,
// requiring editorial re-approval even without a payload change.
const CONTENT_FIELDS: ReadonlySet<keyof ArticleRevisionPatch> = new Set([
  "titleEn", "titlePt", "summaryEn", "summaryPt",
  "calloutTitleEn", "calloutTitlePt", "calloutTextEn", "calloutTextPt",
  "pageContentEn", "pageContentPt",
  "templateType", "templatePayload",
]);

const VALID_FACT_KINDS: ReadonlySet<string> = new Set(["official", "julio", "community", "historical", "practical"]);

/**
 * Validate a sourceIdsJson string:
 * - Must parse as JSON array of strings
 * - No duplicates
 * - Every ID must exist in guide_evidence for the given edition
 * - Empty array is always valid (no sources required)
 */
async function validateSourceIdsJson(
  db: D1Database,
  editionSlug: string,
  json: string,
): Promise<{ ok: boolean }> {
  let parsed: unknown;
  try { parsed = JSON.parse(json); } catch { return { ok: false }; }
  if (!Array.isArray(parsed)) return { ok: false };
  if (parsed.length === 0) return { ok: true };
  if (!parsed.every((v): v is string => typeof v === "string")) return { ok: false };
  // Reject duplicates
  if (new Set(parsed).size !== parsed.length) return { ok: false };
  // Verify all IDs exist in guide_evidence for this edition
  const placeholders = parsed.map(() => "?").join(",");
  const result = await db.prepare(
    `SELECT COUNT(*) AS cnt FROM guide_evidence WHERE edition_slug = ? AND id IN (${placeholders})`,
  ).bind(editionSlug, ...parsed).first<{ cnt: number }>();
  return { ok: result !== null && result.cnt === parsed.length };
}

/** Atomic CAS write — single UPDATE WHERE revision = expectedRevision. */
export async function updateArticleRevision(
  db: D1Database,
  editionSlug: string,
  articleSlug: string,
  data: ArticleRevisionPatch,
  expectedRevision: number,
  nowIso: string,
): Promise<ArticleWriteResult> {
  // Validate enum fields before touching the DB.
  if (data.summaryKind !== undefined && !VALID_FACT_KINDS.has(data.summaryKind)) {
    return { ok: false, reason: "invalid_transition" };
  }
  if (data.calloutKind !== undefined && data.calloutKind !== null && !VALID_FACT_KINDS.has(data.calloutKind)) {
    return { ok: false, reason: "invalid_transition" };
  }
  if (data.sourceIdsJson !== undefined) {
    const sourceValidation = await validateSourceIdsJson(db, editionSlug, data.sourceIdsJson);
    if (!sourceValidation.ok) return { ok: false, reason: "invalid_transition" };
  }
  for(const field of ["pageContentEn","pageContentPt"] as const) {
    if(data[field]!==undefined && data[field]!==null) {
      try { const v=JSON.parse(data[field]!); if(!Array.isArray(v)||!v.every((x:unknown)=>typeof x==="string")) return {ok:false,reason:"invalid_transition"}; }
      catch { return {ok:false,reason:"invalid_transition"}; }
    }
  }
  if (data.aliasesJson !== undefined) {
    try { JSON.parse(data.aliasesJson); } catch { return { ok: false, reason: "invalid_transition" }; }
  }
  if (data.templateType !== undefined && data.templateType !== null) {
    if (!isValidTemplateType(data.templateType)) {
      return { ok: false, reason: "invalid_transition" };
    }
  }
  if (data.templatePayload !== undefined && data.templatePayload !== null) {
    const sizeCheck = validatePayloadSize(data.templatePayload);
    if (!sizeCheck.ok) return { ok: false, reason: "invalid_transition" };
  }

  // Merged type/payload validation: the FINAL state must be consistent.
  // If only one of type/payload is being changed, verify against the existing article.
  if (data.templateType !== undefined || data.templatePayload !== undefined) {
    const existing = await getArticle(db, editionSlug, articleSlug);
    if (!existing) return { ok: false, reason: "not_found" };
    const finalType = data.templateType !== undefined ? data.templateType : existing.templateType;
    const finalPayload = data.templatePayload !== undefined ? data.templatePayload : existing.templatePayload;
    // Reject orphaned states: type set but no payload, or payload set but no type.
    if (finalType && !finalPayload) return { ok: false, reason: "invalid_transition" };
    if (!finalType && finalPayload) return { ok: false, reason: "invalid_transition" };

    // Domain-level payload validation: check fields match the declared type.
    // Runs only when both type and payload are present (non-null, non-orphaned).
    if (finalType && finalPayload && finalType !== "custom") {
      const domainResult = validateTemplatePayload(finalType, finalPayload);
      if (!domainResult.ok) {
        return { ok: false, reason: "invalid_transition" };
      }
    }
  }

  // Build atomic UPDATE with SET clause from patch fields.
  const FIELD_MAP: Record<string, string> = {
    categoryId: "category_id", titleEn: "title_en", titlePt: "title_pt",
    summaryEn: "summary_en", summaryPt: "summary_pt", summaryKind: "summary_kind",
    keywords: "keywords", relatedSlug: "related_slug", nextSlug: "next_slug",
    actionId: "action_id", aliasesJson: "aliases_json", sourceIdsJson: "source_ids_json",
    calloutKind: "callout_kind", calloutTitleEn: "callout_title_en", calloutTitlePt: "callout_title_pt",
    calloutTextEn: "callout_text_en", calloutTextPt: "callout_text_pt",
    pageContentEn: "page_content_en", pageContentPt: "page_content_pt",
    validUntil: "valid_until",
    templateType: "template_type", templatePayload: "template_payload",
  };

  const sets = ["revision = revision + 1", "updated_at_utc = ?"];
  const binds: unknown[] = [nowIso];

  // If any CONTENT field is being edited (with a defined value), demote approved articles back to review.
  // Keys with undefined values (e.g. {titleEn: undefined, sourceIdsJson: "..."}) are metadata-only
  // and must NOT trigger demotion. See: touchesContent bug fix (SHA 9dc43a2).
  const touchesContent = Object.keys(data).some(
    (k) => CONTENT_FIELDS.has(k as keyof ArticleRevisionPatch) &&
           (data as Record<string, unknown>)[k] !== undefined,
  );
  if (touchesContent) {
    sets.push("summary_status = CASE WHEN summary_status = 'approved' THEN 'review' ELSE summary_status END");
  }

  for (const [tsKey, col] of Object.entries(FIELD_MAP)) {
    if (tsKey in data) {
      sets.push(`${col} = ?`);
      binds.push((data as Record<string, unknown>)[tsKey] ?? null);
    }
  }

  // WHERE clause enforces CAS: row must still be at expectedRevision.
  binds.push(editionSlug, articleSlug, expectedRevision);

  const [result] = await db.batch([db.prepare(
    `UPDATE guide_article SET ${sets.join(", ")} WHERE edition_slug = ? AND slug = ? AND revision = ?`,
  ).bind(...binds),
    db.prepare("UPDATE guide_edition SET revision=revision+1,updated_at_utc=? WHERE slug=? AND changes()=1")
      .bind(nowIso,editionSlug),
  ]);

  if (!result.meta.changes || result.meta.changes === 0) {
    const existing = await getArticle(db, editionSlug, articleSlug);
    if (!existing) return { ok: false, reason: "not_found" };
    return { ok: false, reason: "conflict" };
  }

  const updated = await getArticle(db, editionSlug, articleSlug);
  return { ok: true, article: updated! };
}

const STATUS_TRANSITIONS: Record<
  "approve" | "retire" | "restore",
  { from: ReviewStatus[]; to: ReviewStatus }
> = {
  approve: { from: ["draft", "review"], to: "approved" },
  retire: { from: ["approved"], to: "retired" },
  restore: { from: ["retired"], to: "draft" },
};

/** Atomic status transition — single UPDATE with WHERE revision + status guards. */
export async function setArticleStatus(
  db: D1Database,
  editionSlug: string,
  articleSlug: string,
  operation: "approve" | "retire" | "restore",
  expectedRevision: number,
  nowIso: string,
): Promise<ArticleWriteResult> {
  const rule = STATUS_TRANSITIONS[operation];
  const fromPlaceholders = rule.from.map(() => "?").join(",");

  // Atomic: WHERE checks revision AND current status in one statement.
  const [result] = await db.batch([db.prepare(
    `UPDATE guide_article
     SET summary_status = ?, revision = revision + 1, updated_at_utc = ?
     WHERE edition_slug = ? AND slug = ? AND revision = ?
       AND summary_status IN (${fromPlaceholders})`,
  ).bind(rule.to, nowIso, editionSlug, articleSlug, expectedRevision, ...rule.from),
    db.prepare("UPDATE guide_edition SET revision=revision+1,updated_at_utc=? WHERE slug=? AND changes()=1")
      .bind(nowIso,editionSlug),
  ]);

  if (!result.meta.changes || result.meta.changes === 0) {
    const existing = await getArticle(db, editionSlug, articleSlug);
    if (!existing) return { ok: false, reason: "not_found" };
    if (existing.revision !== expectedRevision) return { ok: false, reason: "conflict" };
    return { ok: false, reason: "invalid_transition" };
  }

  const updated = await getArticle(db, editionSlug, articleSlug);
  return { ok: true, article: updated! };
}

function mapArticleRow(r: ArticleRow): GuideArticle {
  return {
    slug: r.slug, editionSlug: r.edition_slug, revision: r.revision,
    categoryId: r.category_id, titleEn: r.title_en, titlePt: r.title_pt,
    summaryEn: r.summary_en, summaryPt: r.summary_pt,
    summaryKind: r.summary_kind as FactKind, summaryStatus: r.summary_status as ReviewStatus,
    keywords: r.keywords, relatedSlug: r.related_slug, nextSlug: r.next_slug,
    actionId: r.action_id, sourcePage: r.source_page,
    aliasesJson: r.aliases_json, sourceIdsJson: r.source_ids_json,
    calloutKind: r.callout_kind as FactKind | null,
    calloutTitleEn: r.callout_title_en, calloutTitlePt: r.callout_title_pt,
    calloutTextEn: r.callout_text_en, calloutTextPt: r.callout_text_pt,
    pageContentEn: r.page_content_en, pageContentPt: r.page_content_pt,
    createdAtUtc: r.created_at_utc, updatedAtUtc: r.updated_at_utc,
    validUntil: r.valid_until,
    templateType: r.template_type ?? null,
    templatePayload: r.template_payload ?? null,
  };
}

// ---------------------------------------------------------------------------
// Fragments
// ---------------------------------------------------------------------------

/** Append a review-only fragment using a caller-generated stable idempotency ID.
 * The CAS, insert, article + edition revision changes are one D1 transaction.
 * Never accepts a publication status or sort order from a caller.
 */
export interface AppendFragmentInput {
  id: string;
  headingEn: string | null;
  headingPt: string | null;
  textEn: string;
  textPt: string;
  kind: FactKind;
  sourceIdsJson: string;
  verifiedAtUtc: string | null;
  validUntil: string | null;
}

export type AppendFragmentResult =
  | { ok: true; revision: number; fragment: GuideFragment; replayed: boolean }
  | { ok: false; reason: "not_found" | "conflict" | "invalid_transition" };

export async function appendFragment(
  db: D1Database, editionSlug: string, articleSlug: string, input: AppendFragmentInput,
  expectedRevision: number, nowIso: string,
): Promise<AppendFragmentResult> {
  let sourceIds: unknown;
  try { sourceIds = JSON.parse(input.sourceIdsJson); } catch { return { ok: false, reason: "invalid_transition" }; }
  const validDate = (v: string | null) => v === null || (typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v);
  if (!/^append_[A-Za-z0-9_-]{12,72}$/.test(input.id) || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1 ||
      typeof input.textEn !== "string" || !input.textEn.trim() ||
      typeof input.textPt !== "string" || !input.textPt.trim() ||
      (input.headingEn !== null && (typeof input.headingEn !== "string" || !input.headingEn.trim())) ||
      (input.headingPt !== null && (typeof input.headingPt !== "string" || !input.headingPt.trim())) ||
      (input.headingEn === null) !== (input.headingPt === null) ||
      !VALID_FACT_KINDS.has(input.kind) || !Array.isArray(sourceIds) || sourceIds.length > 50 ||
      (input.kind === "official" && sourceIds.length === 0) ||
      !validDate(input.verifiedAtUtc) || !validDate(input.validUntil) ||
      (input.validUntil !== null && input.validUntil <= nowIso) ||
      !(await validateSourceIdsJson(db, editionSlug, input.sourceIdsJson)).ok) {
    return { ok: false, reason: "invalid_transition" };
  }
  // Canonical JSON permits replay across equivalent formatting.
  const sources = JSON.stringify(sourceIds);
  const findById = async (): Promise<GuideFragment | null> =>
    (await listFragments(db, editionSlug, articleSlug)).find((f) => f.id === input.id) ?? null;
  const same = (f: GuideFragment) => f.status !== "retired" && f.headingEn === input.headingEn &&
    f.headingPt === input.headingPt && f.textEn === input.textEn && f.textPt === input.textPt &&
    f.kind === input.kind && f.sourceIdsJson === sources &&
    f.verifiedAtUtc === input.verifiedAtUtc && f.validUntil === input.validUntil;
  const replay = async (): Promise<AppendFragmentResult | null> => {
    const existing = await findById();
    if (!existing) return null;
    const article = await getArticle(db, editionSlug, articleSlug);
    if (!article || !same(existing)) return { ok: false, reason: "conflict" };
    return { ok: true, revision: article.revision, fragment: existing, replayed: true };
  };
  const previous = await replay();
  if (previous) return previous;
  // changes() refers to the immediately preceding write in the D1 batch.
  // Thus a stale revision, duplicate id, or a missing/retired article cannot bump either revision.
  const insert = db.prepare(`
    INSERT INTO guide_fragment
      (id, article_slug, edition_slug, sort_order, kind, status, heading_en, heading_pt,
       text_en, text_pt, source_ids_json, verified_at_utc, valid_until)
    SELECT ?, a.slug, a.edition_slug,
      COALESCE((SELECT MAX(f.sort_order) FROM guide_fragment f
        WHERE f.article_slug=a.slug AND f.edition_slug=a.edition_slug), -1)+1,
      ?, 'review', ?, ?, ?, ?, ?, ?, ?
    FROM guide_article a
    WHERE a.slug=? AND a.edition_slug=? AND a.revision=? AND a.summary_status<>'retired'
    AND NOT EXISTS(SELECT 1 FROM guide_fragment WHERE id=?)
    AND (SELECT COUNT(*) FROM guide_evidence e WHERE e.edition_slug=a.edition_slug
      AND e.id IN (SELECT value FROM json_each(?))) = ?
  `).bind(input.id,input.kind,input.headingEn,input.headingPt,input.textEn,input.textPt,
    sources,input.verifiedAtUtc,input.validUntil,articleSlug,editionSlug,expectedRevision,input.id,
    sources,sourceIds.length);
  const bumpArticle = db.prepare(`
    UPDATE guide_article SET revision=revision+1, updated_at_utc=?,
      summary_status=CASE WHEN summary_status='approved' THEN 'review' ELSE summary_status END
    WHERE slug=? AND edition_slug=? AND revision=? AND changes()=1
      AND EXISTS(SELECT 1 FROM guide_fragment WHERE id=? AND article_slug=? AND edition_slug=?)
  `).bind(nowIso,articleSlug,editionSlug,expectedRevision,input.id,articleSlug,editionSlug);
  const bumpEdition = db.prepare(`
    UPDATE guide_edition SET revision=revision+1,updated_at_utc=?
    WHERE slug=? AND changes()=1
  `).bind(nowIso,editionSlug);
  const results = await db.batch([insert,bumpArticle,bumpEdition]);
  if (results.some((r) => r.meta.changes !== 1)) {
    const retried = await replay();
    if (retried) return retried;
    const article = await getArticle(db,editionSlug,articleSlug);
    return { ok: false, reason: !article ? "not_found" : article.summaryStatus === "retired" ? "invalid_transition" : "conflict" };
  }
  const fragment = await findById();
  if (!fragment) throw new Error("appendFragment committed but readback failed");
  return { ok:true, revision:expectedRevision+1, fragment, replayed:false };
}

/** Undo an unpublished append, by stable identity. Retired tombstones prevent
 * a delayed duplicate POST from re-creating an explicitly rolled-back fragment.
 * Parent article stays in its existing state; reapproval is an explicit act.
 */
export async function rollbackAppendedFragment(
  db: D1Database, editionSlug: string, articleSlug: string, id: string,
  expectedRevision: number, nowIso: string,
): Promise<FragmentPatchResult> {
  if (!/^append_[A-Za-z0-9_-]{12,72}$/.test(id)) return { ok:false,reason:"invalid_transition" };
  const retire = db.prepare(`
    UPDATE guide_fragment SET status='retired'
    WHERE id=? AND article_slug=? AND edition_slug=? AND status='review'
      AND EXISTS(SELECT 1 FROM guide_article WHERE slug=? AND edition_slug=? AND revision=?)
  `).bind(id,articleSlug,editionSlug,articleSlug,editionSlug,expectedRevision);
  const bumpArticle = db.prepare(`
    UPDATE guide_article SET revision=revision+1,updated_at_utc=?
    WHERE slug=? AND edition_slug=? AND revision=? AND changes()=1
  `).bind(nowIso,articleSlug,editionSlug,expectedRevision);
  const bumpEdition = db.prepare(`
    UPDATE guide_edition SET revision=revision+1,updated_at_utc=? WHERE slug=? AND changes()=1
  `).bind(nowIso,editionSlug);
  const results = await db.batch([retire,bumpArticle,bumpEdition]);
  if (results.every((r) => r.meta.changes===1)) return { ok:true,revision:expectedRevision+1 };
  const article = await getArticle(db,editionSlug,articleSlug);
  const fragment = (await listFragments(db,editionSlug,articleSlug)).find((f)=>f.id===id);
  if (!article || !fragment) return { ok:false,reason:"not_found" };
  return { ok:false,reason:article.revision!==expectedRevision?"conflict":"invalid_transition" };
}

export async function replaceFragments(
  db: D1Database,
  editionSlug: string,
  articleSlug: string,
  fragments: Omit<GuideFragment, "id" | "articleSlug" | "editionSlug">[],
): Promise<number> {
  const stmts: D1PreparedStatement[] = [
    db.prepare("DELETE FROM guide_fragment WHERE article_slug = ? AND edition_slug = ?").bind(articleSlug, editionSlug),
  ];
  for (const f of fragments) {
    stmts.push(
      db.prepare(`INSERT INTO guide_fragment
        (id, article_slug, edition_slug, sort_order, kind, status, heading_en, heading_pt,
         text_en, text_pt, source_ids_json, verified_at_utc, valid_until)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(ulid(), articleSlug, editionSlug, f.sortOrder, f.kind, f.status,
          f.headingEn, f.headingPt, f.textEn, f.textPt, f.sourceIdsJson,
          f.verifiedAtUtc, f.validUntil),
    );
  }
  await db.batch(stmts);
  return fragments.length;
}

export async function listFragments(
  db: D1Database,
  editionSlug: string,
  articleSlug: string,
  opts?: { publicOnly?: boolean; nowIso?: string },
): Promise<GuideFragment[]> {
  let sql = "SELECT * FROM guide_fragment WHERE article_slug = ? AND edition_slug = ?";
  const binds: unknown[] = [articleSlug, editionSlug];
  if (opts?.publicOnly) {
    sql += ` AND status IN (${PUBLIC_STATUSES.map(() => "?").join(",")})`;
    binds.push(...PUBLIC_STATUSES);
    const now = opts.nowIso ?? new Date().toISOString();
    sql += " AND (valid_until IS NULL OR valid_until > ?)";
    binds.push(now);
  }
  sql += " ORDER BY sort_order";
  const stmt = db.prepare(sql);
  const { results } = await stmt.bind(...binds).all<FragmentRow>();
  return results.map((r) => ({
    id: r.id, articleSlug: r.article_slug, editionSlug: r.edition_slug,
    sortOrder: r.sort_order, kind: r.kind as FactKind, status: r.status as ReviewStatus,
    headingEn: r.heading_en, headingPt: r.heading_pt,
    textEn: r.text_en, textPt: r.text_pt,
    sourceIdsJson: r.source_ids_json,
    verifiedAtUtc: r.verified_at_utc, validUntil: r.valid_until,
  }));
}

// ---------------------------------------------------------------------------
// Fragment patch (admin editorial corrections)
// ---------------------------------------------------------------------------

export interface FragmentPatch {
  textEn?: string;
  textPt?: string;
  headingEn?: string;
  headingPt?: string;
  /** Change fragment review status (draft→approved, etc). */
  status?: ReviewStatus;
  /** Metadata-only: fragment kind (official|julio|community|historical|practical). NOT a content field. */
  kind?: string;
  /** Metadata-only: JSON-encoded array of source IDs. NOT a content field. */
  sourceIdsJson?: string;
}

// Fragment content fields — editing any of these on an approved fragment
// demotes it to "review". A fragment must NEVER be auto-reapproved.
const FRAGMENT_CONTENT_FIELDS: ReadonlySet<keyof FragmentPatch> = new Set([
  "textEn", "textPt", "headingEn", "headingPt",
]);

// Valid fragment status transitions (from → allowed targets).
const FRAGMENT_STATUS_TRANSITIONS: Record<ReviewStatus, readonly ReviewStatus[]> = {
  draft: ["review", "approved"],
  review: ["approved", "draft"],
  approved: ["review", "retired"],
  retired: ["draft"],
};

export type FragmentPatchResult =
  | { ok: true; revision: number }
  | { ok: false; reason: "not_found" | "conflict" | "invalid_transition" };

/**
 * Patch a single fragment identified by sort_order within an article.
 * Also bumps the parent article's revision via CAS (expectedRevision).
 *
 * ATOMICITY:
 * Both the fragment update and the article revision bump run in a single
 * D1 batch (SQLite transaction). To prevent one succeeding without the other:
 *   - fragUpdate includes an EXISTS check on the article at expectedRevision
 *   - artBump includes an EXISTS check on the fragment at sort_order
 * If either entity is missing or at wrong revision, BOTH match 0 rows.
 * Pre-reads validate existence and status transitions before the batch.
 *
 * Safety rules:
 * - Material content edits on an approved fragment auto-demote it to "review".
 * - Content edit + status=approved in same patch → rejected (invalid_transition).
 * - Status-only transitions are validated against FRAGMENT_STATUS_TRANSITIONS.
 * - Status-only patches do NOT demote the parent article.
 * - Content patches demote an approved parent article back to "review".
 */
export async function patchFragment(
  db: D1Database,
  editionSlug: string,
  articleSlug: string,
  sortOrder: number,
  patch: FragmentPatch,
  expectedRevision: number,
  nowIso: string,
): Promise<FragmentPatchResult> {
  const touchesContent = Object.keys(patch).some(
    (k) => FRAGMENT_CONTENT_FIELDS.has(k as keyof FragmentPatch) &&
           (patch as Record<string, unknown>)[k] !== undefined,
  );

  // Guard: cannot approve a fragment in the same operation as a content edit.
  if (touchesContent && patch.status === "approved") {
    return { ok: false, reason: "invalid_transition" };
  }

  // --- Pre-read: validate fragment exists and status transition is valid ---
  const existing = await db.prepare(
    "SELECT id, status FROM guide_fragment WHERE article_slug = ? AND edition_slug = ? AND sort_order = ?",
  ).bind(articleSlug, editionSlug, sortOrder).first<{ id: string; status: string }>();

  if (!existing) return { ok: false, reason: "not_found" };

  const isStatusOnly = patch.status !== undefined && !touchesContent;

  if (isStatusOnly) {
    const validFromStatuses = (Object.entries(FRAGMENT_STATUS_TRANSITIONS) as [ReviewStatus, readonly ReviewStatus[]][])
      .filter(([, targets]) => targets.includes(patch.status!))
      .map(([from]) => from);
    if (!validFromStatuses.includes(existing.status as ReviewStatus)) {
      return { ok: false, reason: "invalid_transition" };
    }
  }

  // --- Pre-read: validate article exists at expectedRevision ---
  const article = await db.prepare(
    "SELECT revision FROM guide_article WHERE slug = ? AND edition_slug = ?",
  ).bind(articleSlug, editionSlug).first<{ revision: number }>();

  if (!article) return { ok: false, reason: "not_found" };
  if (article.revision !== expectedRevision) return { ok: false, reason: "conflict" };

  // --- Validate enum fields ---
  if (patch.kind !== undefined && !VALID_FACT_KINDS.has(patch.kind)) {
    return { ok: false, reason: "invalid_transition" };
  }
  if (patch.sourceIdsJson !== undefined) {
    const sourceValidation = await validateSourceIdsJson(db, editionSlug, patch.sourceIdsJson);
    if (!sourceValidation.ok) return { ok: false, reason: "invalid_transition" };
  }

  // --- Build fragment SET clause ---
  const sets: string[] = [];
  const binds: unknown[] = [];

  if (patch.textEn !== undefined) { sets.push("text_en = ?"); binds.push(patch.textEn); }
  if (patch.textPt !== undefined) { sets.push("text_pt = ?"); binds.push(patch.textPt); }
  if (patch.headingEn !== undefined) { sets.push("heading_en = ?"); binds.push(patch.headingEn); }
  if (patch.headingPt !== undefined) { sets.push("heading_pt = ?"); binds.push(patch.headingPt); }
  if (patch.kind !== undefined) { sets.push("kind = ?"); binds.push(patch.kind); }
  if (patch.sourceIdsJson !== undefined) { sets.push("source_ids_json = ?"); binds.push(patch.sourceIdsJson); }

  // Auto-demote approved fragments when content changes (never auto-reapprove).
  if (touchesContent) {
    sets.push("status = CASE WHEN status = 'approved' THEN 'review' ELSE status END");
  }

  // Explicit status change — overrides auto-demote (but content+approved is already rejected above).
  if (patch.status !== undefined) {
    if (touchesContent) {
      sets[sets.length - 1] = "status = ?";
      binds.push(patch.status);
    } else {
      sets.push("status = ?");
      binds.push(patch.status);
    }
  }

  if (sets.length === 0) return { ok: false, reason: "not_found" };

  // --- Build atomic batch: cross-reference guards prevent partial commits ---
  // fragUpdate: also check article is at expectedRevision (prevents fragment
  // change if article CAS would fail).
  const fragUpdate = db.prepare(
    `UPDATE guide_fragment SET ${sets.join(", ")}
     WHERE article_slug = ? AND edition_slug = ? AND sort_order = ?
       AND EXISTS (SELECT 1 FROM guide_article
                   WHERE slug = ? AND edition_slug = ? AND revision = ?)`,
  ).bind(...binds, articleSlug, editionSlug, sortOrder, articleSlug, editionSlug, expectedRevision);

  // artBump: also check fragment exists at sort_order (prevents article bump
  // if fragment doesn't exist or was deleted concurrently).
  // Only demote article summary_status when CONTENT fields are changed.
  // Metadata-only patches (kind, sourceIdsJson) or status-only patches
  // must NOT demote the article. This prevents the metadata-demotion bug.
  const artBumpSql = touchesContent
    ? `UPDATE guide_article SET revision = revision + 1, updated_at_utc = ?,
         summary_status = CASE WHEN summary_status = 'approved' THEN 'review' ELSE summary_status END
       WHERE slug = ? AND edition_slug = ? AND revision = ?
         AND EXISTS (SELECT 1 FROM guide_fragment
                     WHERE article_slug = ? AND edition_slug = ? AND sort_order = ?)`
    : `UPDATE guide_article SET revision = revision + 1, updated_at_utc = ?
       WHERE slug = ? AND edition_slug = ? AND revision = ?
         AND EXISTS (SELECT 1 FROM guide_fragment
                     WHERE article_slug = ? AND edition_slug = ? AND sort_order = ?)`;
  const artBump = db.prepare(artBumpSql).bind(
    nowIso, articleSlug, editionSlug, expectedRevision, articleSlug, editionSlug, sortOrder,
  );

  const [fragRes, artRes] = await db.batch([fragUpdate, artBump,
    db.prepare("UPDATE guide_edition SET revision=revision+1,updated_at_utc=? WHERE slug=? AND changes()=1")
      .bind(nowIso,editionSlug),
  ]);

  if (!artRes.meta.changes || artRes.meta.changes === 0) {
    return { ok: false, reason: "conflict" };
  }
  if (!fragRes.meta.changes || fragRes.meta.changes === 0) {
    return { ok: false, reason: "conflict" };
  }
  return { ok: true, revision: expectedRevision + 1 };
}

// ---------------------------------------------------------------------------
// Bulk fragment loader (eliminates N+1 in buildPublicCatalog)
// ---------------------------------------------------------------------------

/**
 * Load ALL fragments for an edition in a single query, grouped by article_slug.
 * Same filtering semantics as listFragments() but avoids N+1 per-article queries.
 */
async function listAllFragmentsByEdition(
  db: D1Database,
  editionSlug: string,
  opts?: { publicOnly?: boolean; nowIso?: string },
): Promise<Map<string, GuideFragment[]>> {
  let sql = "SELECT * FROM guide_fragment WHERE edition_slug = ?";
  const binds: unknown[] = [editionSlug];
  if (opts?.publicOnly) {
    sql += ` AND status IN (${PUBLIC_STATUSES.map(() => "?").join(",")})`;
    binds.push(...PUBLIC_STATUSES);
    const now = opts.nowIso ?? new Date().toISOString();
    sql += " AND (valid_until IS NULL OR valid_until > ?)";
    binds.push(now);
  }
  sql += " ORDER BY article_slug, sort_order";
  const stmt = db.prepare(sql);
  const { results } = await stmt.bind(...binds).all<FragmentRow>();

  const grouped = new Map<string, GuideFragment[]>();
  for (const r of results) {
    const fragment: GuideFragment = {
      id: r.id, articleSlug: r.article_slug, editionSlug: r.edition_slug,
      sortOrder: r.sort_order, kind: r.kind as FactKind, status: r.status as ReviewStatus,
      headingEn: r.heading_en, headingPt: r.heading_pt,
      textEn: r.text_en, textPt: r.text_pt,
      sourceIdsJson: r.source_ids_json,
      verifiedAtUtc: r.verified_at_utc, validUntil: r.valid_until,
    };
    const list = grouped.get(r.article_slug) ?? [];
    list.push(fragment);
    grouped.set(r.article_slug, list);
  }
  return grouped;
}

// ---------------------------------------------------------------------------
// Import runs
// ---------------------------------------------------------------------------

export async function createImportRun(
  db: D1Database,
  editionSlug: string,
  sourceHash: string,
  nowIso: string,
): Promise<string> {
  const id = ulid();
  await db.prepare(`INSERT INTO guide_import_run
    (id, edition_slug, source_hash, status, started_at_utc)
    VALUES (?,?,?,?,?)`)
    .bind(id, editionSlug, sourceHash, "running", nowIso).run();
  return id;
}

export async function finishImportRun(
  db: D1Database,
  runId: string,
  counts: { articles: number; categories: number; evidence: number; fragments: number },
  report: unknown,
  nowIso: string,
): Promise<void> {
  await db.prepare(`UPDATE guide_import_run SET
    status = 'completed', articles_count = ?, categories_count = ?, evidence_count = ?,
    fragments_count = ?, report_json = ?, finished_at_utc = ?
    WHERE id = ?`)
    .bind(counts.articles, counts.categories, counts.evidence, counts.fragments,
      JSON.stringify(report), nowIso, runId).run();
}

export async function getLastImportRun(
  db: D1Database,
  editionSlug: string,
): Promise<GuideImportRun | null> {
  const row = await db.prepare(
    "SELECT * FROM guide_import_run WHERE edition_slug = ? ORDER BY started_at_utc DESC LIMIT 1",
  ).bind(editionSlug).first<{
    id: string; edition_slug: string; source_hash: string; status: string;
    articles_count: number; categories_count: number; evidence_count: number;
    fragments_count: number; report_json: string | null;
    started_at_utc: string; finished_at_utc: string | null;
  }>();
  if (!row) return null;
  return {
    id: row.id, editionSlug: row.edition_slug, sourceHash: row.source_hash,
    status: row.status, articlesCount: row.articles_count,
    categoriesCount: row.categories_count, evidenceCount: row.evidence_count,
    fragmentsCount: row.fragments_count, reportJson: row.report_json,
    startedAtUtc: row.started_at_utc, finishedAtUtc: row.finished_at_utc,
  };
}

// ---------------------------------------------------------------------------
// Single-article detail (D1 optimization: 2-3 queries instead of rebuilding full catalog)
// ---------------------------------------------------------------------------

export interface SingleArticleDetail {
  article: PublicArticle;
  sources: Record<string, { url: string }>;
}

/**
 * Load a single public article with its fragments and referenced sources.
 * Uses 3 parallel queries (article + fragments + evidence) instead of the
 * 4-5 queries that buildPublicCatalog needs for the full catalog.
 *
 * Returns null if the article does not exist, is not approved, or is expired.
 */
export async function getPublicArticleDetail(
  db: D1Database,
  editionSlug: string,
  articleSlug: string,
): Promise<SingleArticleDetail | null> {
  const nowIso = new Date().toISOString();

  // 2 parallel queries: article + fragments (evidence is loaded only if needed).
  const [article, fragments] = await Promise.all([
    getArticle(db, editionSlug, articleSlug),
    listFragments(db, editionSlug, articleSlug, { publicOnly: true, nowIso }),
  ]);

  if (!article) return null;
  // Public filter: only approved + not expired.
  if (!PUBLIC_STATUSES.includes(article.summaryStatus as ReviewStatus)) return null;
  if (article.validUntil && article.validUntil < nowIso) return null;

  // Collect source IDs from article + fragments.
  const artSourceIds: string[] = JSON.parse(article.sourceIdsJson || "[]");
  const allSourceIds = new Set(artSourceIds);
  for (const f of fragments) {
    const fIds: string[] = JSON.parse(f.sourceIdsJson || "[]");
    for (const id of fIds) allSourceIds.add(id);
  }

  // Load only referenced evidence (1 query with IN clause, not full table).
  const sources: Record<string, { url: string }> = {};
  if (allSourceIds.size > 0) {
    const ids = [...allSourceIds];
    const placeholders = ids.map(() => "?").join(",");
    const { results } = await db
      .prepare(`SELECT id, url FROM guide_evidence WHERE edition_slug = ? AND id IN (${placeholders})`)
      .bind(editionSlug, ...ids)
      .all<{ id: string; url: string }>();
    for (const r of results) sources[r.id] = { url: r.url };
  }

  // Build the PublicArticle DTO (same shape as buildPublicCatalog produces).
  const blocks = fragments.map((f) => {
    const block: PublicArticle["blocks"][number] = {
      heading: f.headingEn || f.headingPt ? { en: f.headingEn ?? "", pt: f.headingPt ?? "" } : undefined,
      text: { en: f.textEn, pt: f.textPt },
    };
    return block;
  });

  const callout = article.calloutTextEn && article.calloutTextPt
    ? {
        kind: article.calloutKind ?? "tip",
        title: { en: article.calloutTitleEn ?? "", pt: article.calloutTitlePt ?? "" },
        text: { en: article.calloutTextEn, pt: article.calloutTextPt },
      }
    : null;

  const pageContent = article.pageContentEn && article.pageContentPt
    ? { en: JSON.parse(article.pageContentEn) as string[], pt: JSON.parse(article.pageContentPt) as string[] }
    : null;

  return {
    article: {
      slug: article.slug,
      categoryId: article.categoryId,
      title: { en: article.titleEn, pt: article.titlePt },
      summary: { en: article.summaryEn, pt: article.summaryPt },
      keywords: article.keywords ?? "",
      related: article.relatedSlug,
      next: article.nextSlug,
      actionId: article.actionId,
      sourcePage: article.sourcePage,
      aliases: JSON.parse(article.aliasesJson || "[]"),
      blocks,
      callout,
      pageContent,
      sourceIds: artSourceIds,
      templateType: article.templateType,
      templatePayload: article.templatePayload,
    },
    sources,
  };
}

// ---------------------------------------------------------------------------
// Public catalog builder
// ---------------------------------------------------------------------------

export async function buildPublicCatalog(
  db: D1Database,
  editionSlug: string,
  opts?: { includeAll?: boolean; edition?: GuideEdition },
): Promise<PublicGuideCatalog | null> {
  const edition = opts?.edition ?? await getGuideEdition(db, editionSlug);
  if (!edition) return null;

  const publicOnly = !opts?.includeAll;
  const nowIso = new Date().toISOString();

  // Parallel fetch: 5 queries instead of 4 + N (eliminates N+1 per-article fragment query).
  const [categories, articles, evidence, allFragments] = await Promise.all([
    listCategories(db, editionSlug),
    listArticles(db, editionSlug, { publicOnly, nowIso }),
    listEvidence(db, editionSlug),
    listAllFragmentsByEdition(db, editionSlug, { publicOnly, nowIso }),
  ]);

  const sourceMap: Record<string, { url: string }> = {};
  for (const ev of evidence) sourceMap[ev.id] = { url: ev.url };

  const usedSourceIds = new Set<string>();
  const publicArticles: PublicArticle[] = [];

  for (const a of articles) {
    const fragments = allFragments.get(a.slug) ?? [];
    const artSourceIds: string[] = JSON.parse(a.sourceIdsJson || "[]");
    for (const id of artSourceIds) usedSourceIds.add(id);

    const blocks = fragments.map((f) => {
      const block: PublicArticle["blocks"][number] = {
        heading: f.headingEn || f.headingPt ? { en: f.headingEn ?? "", pt: f.headingPt ?? "" } : undefined,
        text: { en: f.textEn, pt: f.textPt },
      };
      for (const id of JSON.parse(f.sourceIdsJson || "[]") as string[]) usedSourceIds.add(id);
      if (!publicOnly) {
        block.id = f.id;
        block.sortOrder = f.sortOrder;
        block.kind = f.kind;
        block.status = f.status;
        block.sourceIds = JSON.parse(f.sourceIdsJson || "[]");
        block.validUntil = f.validUntil;
        block.verifiedAt = f.verifiedAtUtc;
      }
      return block;
    });

    const callout = a.calloutTextEn && a.calloutTextPt
      ? { kind: a.calloutKind ?? "tip", title: { en: a.calloutTitleEn ?? "", pt: a.calloutTitlePt ?? "" }, text: { en: a.calloutTextEn, pt: a.calloutTextPt } }
      : null;

    const pageContent = a.pageContentEn && a.pageContentPt
      ? { en: JSON.parse(a.pageContentEn) as string[], pt: JSON.parse(a.pageContentPt) as string[] }
      : null;

    const base: PublicArticle = {
      slug: a.slug,
      categoryId: a.categoryId,
      title: { en: a.titleEn, pt: a.titlePt },
      summary: { en: a.summaryEn, pt: a.summaryPt },
      keywords: a.keywords ?? "",
      related: a.relatedSlug,
      next: a.nextSlug,
      actionId: a.actionId,
      sourcePage: a.sourcePage,
      aliases: JSON.parse(a.aliasesJson || "[]"),
      blocks,
      callout,
      pageContent,
      sourceIds: artSourceIds,
      templateType: a.templateType,
      templatePayload: a.templatePayload,
    };
    if (!publicOnly) {
      base.category = a.categoryId;
      base.action = a.actionId;
      base.summaryKind = a.summaryKind;
      base.status = a.summaryStatus;
      base.revision = a.revision;
      base.validUntil = a.validUntil;
    }
    publicArticles.push(base);
  }

  // Only include sources referenced by returned articles.
  const filteredSources: Record<string, { url: string }> = {};
  for (const id of usedSourceIds) {
    if (sourceMap[id]) filteredSources[id] = sourceMap[id];
  }

  return {
    edition: editionSlug,
    revision: edition.revision,
    categories: categories.map((c) => ({ id: c.id, name: { en: c.nameEn, pt: c.namePt } })),
    articles: publicArticles,
    sources: publicOnly ? filteredSources : sourceMap,
  };
}
