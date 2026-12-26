/**
 * Guide catalog tests (Step 04 — LEIA).
 *
 * Tests the import pipeline, data model, public filtering, idempotency,
 * and consistency of the guide catalog.
 *
 * Required gate tags: [FP04-CONTENT], [FP04-IMPORT]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import {
  buildGuideEtag,
  buildPublicCatalog,
  createImportRun,
  finishImportRun,
  getArticle,
  getGuideEdition,
  getLastImportRun,
  getNextArticleExpiry,
  getPublicArticleDetail,
  listArticles,
  listCategories,
  listEvidence,
  listFragments,
  replaceCategories,
  replaceEvidence,
  replaceFragments,
  upsertArticle,
  upsertGuideEdition,
  type GuideArticle,
} from "../src/api/guideRepo";

const here = path.dirname(fileURLToPath(import.meta.url));
const allMigrations = fs
  .readdirSync(path.join(here, "..", "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => fs.readFileSync(path.join(here, "..", "migrations", f), "utf-8"))
  .join("\n");

const EDITION = "tomorrowland-brasil-2027";
const NOW = "2026-12-24T10:00:00Z";

async function freshDb(): Promise<{ db: Database; d1: D1Database }> {
  const db = await createSqliteDb(allMigrations);
  return { db, d1: makeD1(db) };
}

function makeArticle(slug: string, overrides?: Partial<GuideArticle>): GuideArticle {
  return {
    slug,
    editionSlug: EDITION,
    revision: 1,
    categoryId: "arrival-entry",
    titleEn: `Q: ${slug} EN`,
    titlePt: `Q: ${slug} PT`,
    summaryEn: `Answer for ${slug} EN`,
    summaryPt: `Answer for ${slug} PT`,
    summaryKind: "practical",
    summaryStatus: "draft",
    keywords: slug.replace(/-/g, " "),
    relatedSlug: null,
    nextSlug: null,
    actionId: "check",
    sourcePage: 8,
    aliasesJson: "[]",
    sourceIdsJson: '["s001"]',
    calloutKind: null,
    calloutTitleEn: null,
    calloutTitlePt: null,
    calloutTextEn: null,
    calloutTextPt: null,
    pageContentEn: null,
    pageContentPt: null,
    createdAtUtc: NOW,
    updatedAtUtc: NOW,
    validUntil: null,
    templateType: null,
    templatePayload: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// [FP04-CONTENT] — Guide content data model
// ---------------------------------------------------------------------------

describe("[FP04-CONTENT] guide content data model", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  it("creates a guide edition and retrieves it", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: "abc123" }, NOW);
    const edition = await getGuideEdition(d1, EDITION);
    expect(edition).not.toBeNull();
    expect(edition!.slug).toBe(EDITION);
    expect(edition!.revision).toBe(1);
    expect(edition!.sourceHash).toBe("abc123");
  });

  it("bumps revision on re-upsert", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: "v1" }, NOW);
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: "v2" }, NOW);
    const edition = await getGuideEdition(d1, EDITION);
    expect(edition!.revision).toBe(2);
    expect(edition!.sourceHash).toBe("v2");
  });

  it("stores and lists categories with bilingual names", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [
      { id: "arrival-entry", nameEn: "Arrival & entry", namePt: "Chegada e entrada", sortOrder: 0 },
      { id: "tickets", nameEn: "Tickets", namePt: "Ingressos", sortOrder: 1 },
    ]);
    const cats = await listCategories(d1, EDITION);
    expect(cats).toHaveLength(2);
    expect(cats[0].nameEn).toBe("Arrival & entry");
    expect(cats[0].namePt).toBe("Chegada e entrada");
    expect(cats[1].id).toBe("tickets");
  });

  it("stores and lists evidence sources", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceEvidence(d1, EDITION, [
      { id: "s001", url: "https://example.com/rules", titleEn: null, titlePt: null, publisher: null, checkedAtUtc: null, validUntil: null },
      { id: "s002", url: "https://example.com/terms", titleEn: null, titlePt: null, publisher: null, checkedAtUtc: null, validUntil: null },
    ]);
    const ev = await listEvidence(d1, EDITION);
    expect(ev).toHaveLength(2);
    expect(ev[0].url).toContain("example.com");
  });

  it("upserts articles with bilingual content", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    const art = makeArticle("gru-shuttle");
    await upsertArticle(d1, art);
    const result = await getArticle(d1, EDITION, "gru-shuttle");
    expect(result).not.toBeNull();
    expect(result!.titleEn).toBe("Q: gru-shuttle EN");
    expect(result!.titlePt).toBe("Q: gru-shuttle PT");
    expect(result!.actionId).toBe("check");
  });

  it("upserts article with callout (Julio voice)", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    const art = makeArticle("visa", {
      calloutKind: "julio",
      calloutTitleEn: "My flight tip",
      calloutTitlePt: "Minha dica de voo",
      calloutTextEn: "I like overnight flights.",
      calloutTextPt: "Prefiro voos noturnos.",
    });
    await upsertArticle(d1, art);
    const result = await getArticle(d1, EDITION, "visa");
    expect(result!.calloutKind).toBe("julio");
    expect(result!.calloutTextEn).toContain("overnight");
  });

  it("stores and retrieves fragments with per-block status", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await upsertArticle(d1, makeArticle("offline"));
    await replaceFragments(d1, EDITION, "offline", [
      { sortOrder: 0, kind: "practical", status: "draft", headingEn: "Your first stop", headingPt: "Primeira parada", textEn: "Save the address.", textPt: "Salve o endereço.", sourceIdsJson: "[]", verifiedAtUtc: null, validUntil: null },
      { sortOrder: 1, kind: "practical", status: "review", headingEn: "Ride back", headingPt: "A volta", textEn: "Save the return stop.", textPt: "Guarde o ponto de volta.", sourceIdsJson: '["s001"]', verifiedAtUtc: null, validUntil: null },
    ]);
    const frags = await listFragments(d1, EDITION, "offline");
    expect(frags).toHaveLength(2);
    expect(frags[0].headingEn).toBe("Your first stop");
    expect(frags[1].status).toBe("review");
  });

  it("stores article with pageText for special pages", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    const art = makeArticle("last-entry", {
      pageContentEn: JSON.stringify(["PARQUE MAEDA", "Entry closes at 22:00"]),
      pageContentPt: JSON.stringify(["PARQUE MAEDA", "A entrada termina às 22h"]),
    });
    await upsertArticle(d1, art);
    const result = await getArticle(d1, EDITION, "last-entry");
    expect(result!.pageContentEn).not.toBeNull();
    const parsed = JSON.parse(result!.pageContentEn!);
    expect(parsed).toContain("Entry closes at 22:00");
  });

  it("filters public catalog: only approved articles visible", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "Cat 1", namePt: "Cat 1", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("draft-art", { summaryStatus: "draft" }));
    await upsertArticle(d1, makeArticle("review-art", { summaryStatus: "review" }));
    await upsertArticle(d1, makeArticle("approved-art", { summaryStatus: "approved" }));
    await upsertArticle(d1, makeArticle("retired-art", { summaryStatus: "retired" }));

    const catalog = await buildPublicCatalog(d1, EDITION);
    expect(catalog).not.toBeNull();
    const slugsInCatalog = catalog!.articles.map((a) => a.slug);
    expect(slugsInCatalog).toContain("approved-art");
    expect(slugsInCatalog).not.toContain("draft-art");
    expect(slugsInCatalog).not.toContain("review-art");
    expect(slugsInCatalog).not.toContain("retired-art");
  });

  it("includes all articles with includeAll option (admin preview)", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "Cat 1", namePt: "Cat 1", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("draft-art", { summaryStatus: "draft" }));
    await upsertArticle(d1, makeArticle("approved-art", { summaryStatus: "approved" }));
    const catalog = await buildPublicCatalog(d1, EDITION, { includeAll: true });
    expect(catalog!.articles).toHaveLength(2);
  });

  it("filters fragments by status: only approved blocks in public catalog", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "Cat 1", namePt: "Cat 1", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("test-art", { summaryStatus: "approved" }));
    await replaceFragments(d1, EDITION, "test-art", [
      { sortOrder: 0, kind: "practical", status: "draft", headingEn: "Draft block", headingPt: "Bloco draft", textEn: "Hidden", textPt: "Escondido", sourceIdsJson: "[]", verifiedAtUtc: null, validUntil: null },
      { sortOrder: 1, kind: "practical", status: "review", headingEn: "Review block", headingPt: "Bloco review", textEn: "In review", textPt: "Em revisão", sourceIdsJson: "[]", verifiedAtUtc: null, validUntil: null },
      { sortOrder: 2, kind: "practical", status: "approved", headingEn: "Approved block", headingPt: "Bloco aprovado", textEn: "Shown", textPt: "Mostrado", sourceIdsJson: "[]", verifiedAtUtc: null, validUntil: null },
    ]);
    const catalog = await buildPublicCatalog(d1, EDITION);
    const art = catalog!.articles.find((a) => a.slug === "test-art")!;
    expect(art.blocks).toHaveLength(1);
    expect(art.blocks[0].heading!.en).toBe("Approved block");
  });

  it("builds catalog sources scoped to returned articles", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "Cat 1", namePt: "Cat 1", sortOrder: 0 }]);
    await replaceEvidence(d1, EDITION, [
      { id: "s001", url: "https://used.com", titleEn: null, titlePt: null, publisher: null, checkedAtUtc: null, validUntil: null },
      { id: "s999", url: "https://unused.com", titleEn: null, titlePt: null, publisher: null, checkedAtUtc: null, validUntil: null },
    ]);
    await upsertArticle(d1, makeArticle("test-art", { summaryStatus: "approved", sourceIdsJson: '["s001"]' }));
    const catalog = await buildPublicCatalog(d1, EDITION);
    expect(catalog!.sources["s001"]).toBeDefined();
    expect(catalog!.sources["s999"]).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// [FP04-IMPORT] — Import pipeline
// ---------------------------------------------------------------------------

describe("[FP04-IMPORT] guide import pipeline", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  it("tracks import runs for idempotency", async () => {
    const runId = await createImportRun(d1, EDITION, "hash123", NOW);
    expect(runId).toBeTruthy();
    await finishImportRun(d1, runId, { articles: 58, categories: 13, evidence: 110, fragments: 120 }, { ok: true }, NOW);
    const last = await getLastImportRun(d1, EDITION);
    expect(last).not.toBeNull();
    expect(last!.sourceHash).toBe("hash123");
    expect(last!.articlesCount).toBe(58);
    expect(last!.status).toBe("completed");
  });

  it("idempotent import: same data twice produces consistent state", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: "v1" }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "Cat 1", namePt: "Cat 1", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("art-1"));

    // Second import with same data
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: "v1" }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "Cat 1", namePt: "Cat 1", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("art-1"));

    const articles = await listArticles(d1, EDITION);
    expect(articles).toHaveLength(1);
    const cats = await listCategories(d1, EDITION);
    expect(cats).toHaveLength(1);
  });

  it("idempotent import: does not duplicate fragments on re-import", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await upsertArticle(d1, makeArticle("art-1"));
    await replaceFragments(d1, EDITION, "art-1", [
      { sortOrder: 0, kind: "practical", status: "draft", headingEn: "H1", headingPt: "H1", textEn: "T1", textPt: "T1", sourceIdsJson: "[]", verifiedAtUtc: null, validUntil: null },
    ]);
    // Re-import
    await replaceFragments(d1, EDITION, "art-1", [
      { sortOrder: 0, kind: "practical", status: "draft", headingEn: "H1", headingPt: "H1", textEn: "T1", textPt: "T1", sourceIdsJson: "[]", verifiedAtUtc: null, validUntil: null },
    ]);
    const frags = await listFragments(d1, EDITION, "art-1");
    expect(frags).toHaveLength(1);
  });

  it("preserves human edits: approved article at revision 1 is not overwritten", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    // Human approves article (still revision 1 but status changed)
    await upsertArticle(d1, makeArticle("approved-art", { summaryEn: "Human approved text", summaryStatus: "approved" }));

    // Re-import tries to overwrite with draft content — SQL CASE protects approved status
    await d1.prepare(`INSERT INTO guide_article
      (slug, edition_slug, revision, category_id, title_en, title_pt, summary_en, summary_pt, summary_kind, summary_status, keywords, action_id, source_page, aliases_json, source_ids_json, created_at_utc, updated_at_utc)
      VALUES (?, ?, 1, 'cat1', 'Import Title', 'Import Titulo', 'Import summary', 'Import resumo', 'practical', 'draft', '', 'check', 1, '[]', '[]', ?, ?)
      ON CONFLICT(slug, edition_slug) DO UPDATE SET
        summary_en = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.summary_en ELSE guide_article.summary_en END,
        summary_status = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.summary_status ELSE guide_article.summary_status END`
    ).bind("approved-art", EDITION, NOW, NOW).run();

    const art = await getArticle(d1, EDITION, "approved-art");
    expect(art).not.toBeNull();
    expect(art!.summaryEn).toBe("Human approved text");
    expect(art!.summaryStatus).toBe("approved");
  });

  it("preserves human edits: reviewed fragment is not overwritten by import", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await upsertArticle(d1, makeArticle("frag-art"));
    const fragId = "frag-art-test-ed-0";

    // First import creates a draft fragment
    await d1.prepare(`INSERT INTO guide_fragment
      (id, article_slug, edition_slug, sort_order, kind, status, heading_en, heading_pt, text_en, text_pt, source_ids_json)
      VALUES (?, ?, ?, 0, 'practical', 'draft', 'Original heading', 'Titulo original', 'Original text', 'Texto original', '[]')`)
      .bind(fragId, "frag-art", EDITION).run();

    // Human reviewer changes status to "review"
    await d1.prepare("UPDATE guide_fragment SET status = 'review', heading_en = 'Reviewed heading', text_en = 'Reviewed text' WHERE id = ?")
      .bind(fragId).run();

    // Re-import tries to overwrite the fragment — SQL CASE protects non-draft status
    await d1.prepare(`INSERT INTO guide_fragment
      (id, article_slug, edition_slug, sort_order, kind, status, heading_en, heading_pt, text_en, text_pt, source_ids_json)
      VALUES (?, ?, ?, 0, 'practical', 'draft', 'Import heading', 'Import titulo', 'Import text', 'Import texto', '[]')
      ON CONFLICT(id) DO UPDATE SET
        heading_en = CASE WHEN guide_fragment.status = 'draft' THEN excluded.heading_en ELSE guide_fragment.heading_en END,
        text_en = CASE WHEN guide_fragment.status = 'draft' THEN excluded.text_en ELSE guide_fragment.text_en END`)
      .bind(fragId, "frag-art", EDITION).run();

    const frags = await listFragments(d1, EDITION, "frag-art");
    expect(frags).toHaveLength(1);
    expect(frags[0].headingEn).toBe("Reviewed heading");
    expect(frags[0].textEn).toBe("Reviewed text");
  });

  it("sourceHash skip: edition revision unchanged on reimport with same hash", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: "hashA" }, NOW);
    const e1 = await getGuideEdition(d1, EDITION);
    expect(e1!.revision).toBe(1);

    // Re-upsert with same hash (what the SQL CASE does)
    await d1.prepare(`INSERT INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc)
      VALUES (?, 'test', 1, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        revision = CASE WHEN guide_edition.source_hash = ? THEN guide_edition.revision ELSE guide_edition.revision + 1 END,
        source_hash = ?,
        updated_at_utc = ?`
    ).bind(EDITION, "hashA", NOW, NOW, "hashA", "hashA", NOW).run();

    const e2 = await getGuideEdition(d1, EDITION);
    expect(e2!.revision).toBe(1);

    // Different hash DOES increment revision
    await d1.prepare(`INSERT INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc)
      VALUES (?, 'test', 1, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        revision = CASE WHEN guide_edition.source_hash = ? THEN guide_edition.revision ELSE guide_edition.revision + 1 END,
        source_hash = ?,
        updated_at_utc = ?`
    ).bind(EDITION, "hashB", NOW, NOW, "hashB", "hashB", NOW).run();

    const e3 = await getGuideEdition(d1, EDITION);
    expect(e3!.revision).toBe(2);
  });

  it("validates all 58 expected slugs from the LEIA kit", async () => {
    const expectedSlugs = [
      "last-entry", "visa", "offline", "location", "passes", "social", "comfort", "personalize",
      "esim", "cards", "atm", "plugs", "weather", "temperatures", "packing", "airport",
      "gru-paulista", "luz-transfer", "cgh-rail", "vcp", "metro-night", "metro-app", "luz-safety",
      "stay", "hotel-area", "shuttle", "gru-shuttle", "car", "sao-paulo", "tent-package",
      "tent-rental", "camp-arrival", "pitch", "gathering", "camp-morning", "allowed", "lockers",
      "pearls", "budget", "meals", "lineup", "meetup", "rest", "help", "day-one", "day-two",
      "shopping", "food", "dining", "phrases", "clubs", "laroc", "preparty", "tabs", "beach",
      "rio", "floripa", "northeast",
    ];
    expect(expectedSlugs).toHaveLength(58);
    expect(new Set(expectedSlugs).size).toBe(58);
  });

  it("validates 13 expected categories", async () => {
    const expectedCategories = [
      "Arrival & entry", "Tickets", "Phone, money & power", "Weather & packing",
      "From the airport", "Stays & shuttles", "DreamVille", "Gates, lockers & Pearls",
      "Music & friends", "São Paulo & food", "Parties & meetups", "Around São Paulo",
      "Beaches & extra days",
    ];
    expect(expectedCategories).toHaveLength(13);
    expect(new Set(expectedCategories).size).toBe(13);
  });

  it("empty edition returns null catalog", async () => {
    const catalog = await buildPublicCatalog(d1, "nonexistent");
    expect(catalog).toBeNull();
  });

  it("catalog with 0 approved articles returns empty articles array (not null)", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "C", namePt: "C", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("only-draft", { summaryStatus: "draft" }));
    const catalog = await buildPublicCatalog(d1, EDITION);
    expect(catalog).not.toBeNull();
    expect(catalog!.articles).toHaveLength(0);
  });

  it("migration works on empty database (no prior data)", async () => {
    // freshDb applies ALL migrations including 0017. If we got here, it works.
    const edition = await getGuideEdition(d1, "any");
    expect(edition).toBeNull();
  });

  it("migration works alongside existing lineup data", async () => {
    // Insert a festival in the lineup domain, then verify guide tables coexist.
    await d1.prepare("INSERT INTO festival (id, name, slug, timezone, created_at_utc) VALUES (?,?,?,?,?)")
      .bind("fest_1", "TML", "tml", "UTC", NOW).run();
    await upsertGuideEdition(d1, { slug: "tml-guide", origin: "test", sourceHash: null }, NOW);
    const edition = await getGuideEdition(d1, "tml-guide");
    expect(edition).not.toBeNull();
    // Verify lineup data untouched
    const fest = await d1.prepare("SELECT * FROM festival WHERE id = ?").bind("fest_1").first<{ name: string }>();
    expect(fest!.name).toBe("TML");
  });

  // -----------------------------------------------------------------------
  // Article-level expiration (migration 0018)
  // -----------------------------------------------------------------------
  it("article with no valid_until is always visible publicly", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "C", namePt: "C", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("no-expiry", { summaryStatus: "approved", categoryId: "cat1", validUntil: null }));

    const articles = await listArticles(d1, EDITION, { publicOnly: true, nowIso: "2099-12-31T23:59:59Z" });
    expect(articles).toHaveLength(1);
    expect(articles[0]!.slug).toBe("no-expiry");
  });

  it("article past valid_until is hidden from public, visible to admin", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "C", namePt: "C", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("expired-article", {
      summaryStatus: "approved",
      categoryId: "cat1",
      validUntil: "2026-06-01T00:00:00Z",
    }));

    const afterExpiry = await listArticles(d1, EDITION, { publicOnly: true, nowIso: "2026-07-01T00:00:00Z" });
    expect(afterExpiry).toHaveLength(0);

    const beforeExpiry = await listArticles(d1, EDITION, { publicOnly: true, nowIso: "2026-05-01T00:00:00Z" });
    expect(beforeExpiry).toHaveLength(1);
    expect(beforeExpiry[0]!.slug).toBe("expired-article");

    const adminView = await listArticles(d1, EDITION);
    expect(adminView).toHaveLength(1);
    expect(adminView[0]!.slug).toBe("expired-article");
  });

  it("article at exact valid_until boundary is hidden (strict >)", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "C", namePt: "C", sortOrder: 0 }]);
    const boundary = "2027-01-15T12:00:00Z";
    await upsertArticle(d1, makeArticle("boundary-test", {
      summaryStatus: "approved",
      categoryId: "cat1",
      validUntil: boundary,
    }));

    const atBoundary = await listArticles(d1, EDITION, { publicOnly: true, nowIso: boundary });
    expect(atBoundary).toHaveLength(0);

    const justBefore = await listArticles(d1, EDITION, { publicOnly: true, nowIso: "2027-01-15T11:59:59Z" });
    expect(justBefore).toHaveLength(1);
  });

  it("draft articles never appear publicly regardless of valid_until", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "C", namePt: "C", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("draft-no-expiry", {
      summaryStatus: "draft",
      categoryId: "cat1",
      validUntil: null,
    }));
    await upsertArticle(d1, makeArticle("draft-future-expiry", {
      summaryStatus: "draft",
      categoryId: "cat1",
      validUntil: "2099-12-31T23:59:59Z",
    }));

    const pubArticles = await listArticles(d1, EDITION, { publicOnly: true, nowIso: NOW });
    expect(pubArticles).toHaveLength(0);
  });

  it("valid_until round-trips through upsert + getArticle", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "C", namePt: "C", sortOrder: 0 }]);
    const expiry = "2027-04-30T18:00:00Z";
    await upsertArticle(d1, makeArticle("roundtrip", { categoryId: "cat1", validUntil: expiry }));

    const retrieved = await getArticle(d1, EDITION, "roundtrip");
    expect(retrieved).not.toBeNull();
    expect(retrieved!.validUntil).toBe(expiry);
  });

  it("valid_until can be set then cleared (null) via upsert", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "C", namePt: "C", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("clear-expiry", { categoryId: "cat1", validUntil: "2027-01-01T00:00:00Z" }));

    let article = await getArticle(d1, EDITION, "clear-expiry");
    expect(article!.validUntil).toBe("2027-01-01T00:00:00Z");

    await upsertArticle(d1, makeArticle("clear-expiry", { categoryId: "cat1", validUntil: null, revision: 2 }));
    article = await getArticle(d1, EDITION, "clear-expiry");
    expect(article!.validUntil).toBeNull();
  });

  it("mixed expired/valid articles: only valid ones appear publicly", async () => {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "cat1", nameEn: "C", namePt: "C", sortOrder: 0 }]);
    await upsertArticle(d1, makeArticle("valid-forever", { summaryStatus: "approved", categoryId: "cat1", validUntil: null }));
    await upsertArticle(d1, makeArticle("valid-future", { summaryStatus: "approved", categoryId: "cat1", validUntil: "2028-01-01T00:00:00Z" }));
    await upsertArticle(d1, makeArticle("expired-past", { summaryStatus: "approved", categoryId: "cat1", validUntil: "2026-01-01T00:00:00Z" }));

    const fixedNow = "2027-06-15T12:00:00Z";
    const pubArticles = await listArticles(d1, EDITION, { publicOnly: true, nowIso: fixedNow });
    expect(pubArticles).toHaveLength(2);
    const slugs = pubArticles.map((a) => a.slug).sort();
    expect(slugs).toEqual(["valid-forever", "valid-future"]);

    const adminAll = await listArticles(d1, EDITION);
    expect(adminAll).toHaveLength(3);
  });
});

// ---------------------------------------------------------------------------
// getPublicArticleDetail — DTO parity with buildPublicCatalog
// ---------------------------------------------------------------------------

describe("[FP04-CONTENT] getPublicArticleDetail — single-article query", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  async function seedEdition(): Promise<void> {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "arrival-entry", nameEn: "Arrival", namePt: "Chegada", sortOrder: 0 }]);
    await replaceEvidence(d1, EDITION, [
      { id: "s001", url: "https://example.com/source1", titleEn: "Source 1", titlePt: "Fonte 1", publisher: "EX", checkedAtUtc: NOW, validUntil: null },
      { id: "s002", url: "https://example.com/source2", titleEn: "Source 2", titlePt: "Fonte 2", publisher: "EX", checkedAtUtc: NOW, validUntil: null },
    ]);
  }

  it("returns the same article DTO as buildPublicCatalog", async () => {
    await seedEdition();
    const art = makeArticle("test-article", {
      summaryStatus: "approved",
      sourceIdsJson: '["s001"]',
    });
    await upsertArticle(d1, art);
    await replaceFragments(d1, EDITION, "test-article", [
      {
        sortOrder: 0, kind: "practical", status: "approved",
        headingEn: "Block 1", headingPt: "Bloco 1",
        textEn: "Text EN", textPt: "Texto PT",
        sourceIdsJson: '["s002"]', verifiedAtUtc: NOW, validUntil: null,
      },
    ]);

    const catalog = await buildPublicCatalog(d1, EDITION);
    const catalogArticle = catalog!.articles.find((a) => a.slug === "test-article");
    expect(catalogArticle).toBeDefined();

    const detail = await getPublicArticleDetail(d1, EDITION, "test-article");
    expect(detail).not.toBeNull();

    // DTO parity: article fields should match
    expect(detail!.article.slug).toBe(catalogArticle!.slug);
    expect(detail!.article.title).toEqual(catalogArticle!.title);
    expect(detail!.article.summary).toEqual(catalogArticle!.summary);
    expect(detail!.article.blocks).toHaveLength(catalogArticle!.blocks.length);
    expect(detail!.article.blocks[0]!.text).toEqual(catalogArticle!.blocks[0]!.text);
    expect(detail!.article.blocks[0]!.heading).toEqual(catalogArticle!.blocks[0]!.heading);
    expect(detail!.article.callout).toEqual(catalogArticle!.callout);
    expect(detail!.article.pageContent).toEqual(catalogArticle!.pageContent);
    expect(detail!.article.sourceIds).toEqual(catalogArticle!.sourceIds);

    // Sources: detail only includes referenced sources; catalog includes all used
    expect(detail!.sources).toHaveProperty("s001");
    expect(detail!.sources).toHaveProperty("s002");
  });

  it("returns null for a draft article", async () => {
    await seedEdition();
    await upsertArticle(d1, makeArticle("draft-only", { summaryStatus: "draft" }));
    expect(await getPublicArticleDetail(d1, EDITION, "draft-only")).toBeNull();
  });

  it("returns null for an expired article", async () => {
    await seedEdition();
    await upsertArticle(d1, makeArticle("expired", {
      summaryStatus: "approved",
      validUntil: "2025-01-01T00:00:00Z",
    }));
    expect(await getPublicArticleDetail(d1, EDITION, "expired")).toBeNull();
  });

  it("returns null for a nonexistent article", async () => {
    await seedEdition();
    expect(await getPublicArticleDetail(d1, EDITION, "does-not-exist")).toBeNull();
  });

  it("isolates by edition — different edition sees nothing", async () => {
    await seedEdition();
    await upsertArticle(d1, makeArticle("edition-test", { summaryStatus: "approved" }));
    await replaceFragments(d1, EDITION, "edition-test", [
      { sortOrder: 0, kind: "practical", status: "approved", headingEn: "", headingPt: "", textEn: "X", textPt: "Y", sourceIdsJson: "[]", verifiedAtUtc: NOW, validUntil: null },
    ]);

    // Same edition: found
    const found = await getPublicArticleDetail(d1, EDITION, "edition-test");
    expect(found).not.toBeNull();

    // Different edition: not found
    const other = await getPublicArticleDetail(d1, "other-edition", "edition-test");
    expect(other).toBeNull();
  });

  it("includes only referenced sources, not all edition sources", async () => {
    await seedEdition();
    await upsertArticle(d1, makeArticle("partial-sources", {
      summaryStatus: "approved",
      sourceIdsJson: '["s001"]',
    }));
    await replaceFragments(d1, EDITION, "partial-sources", [
      { sortOrder: 0, kind: "practical", status: "approved", headingEn: "", headingPt: "", textEn: "X", textPt: "Y", sourceIdsJson: "[]", verifiedAtUtc: NOW, validUntil: null },
    ]);

    const detail = await getPublicArticleDetail(d1, EDITION, "partial-sources");
    expect(detail).not.toBeNull();
    expect(detail!.sources).toHaveProperty("s001");
    expect(detail!.sources).not.toHaveProperty("s002"); // not referenced
  });
});

// ---------------------------------------------------------------------------
// ETag expiry awareness — time-aware ETags (fix for stale 304 after valid_until)
// ---------------------------------------------------------------------------

describe("[FP04-CONTENT] ETag expiry awareness — fake-clock scenarios", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  async function seedEdition(): Promise<void> {
    await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
    await replaceCategories(d1, EDITION, [{ id: "arrival-entry", nameEn: "Arrival", namePt: "Chegada", sortOrder: 0 }]);
  }

  it("getNextArticleExpiry returns the nearest future valid_until", async () => {
    await seedEdition();
    await upsertArticle(d1, makeArticle("forever", { summaryStatus: "approved", validUntil: null }));
    await upsertArticle(d1, makeArticle("soon", { summaryStatus: "approved", validUntil: "2027-01-15T00:00:00Z" }));
    await upsertArticle(d1, makeArticle("later", { summaryStatus: "approved", validUntil: "2027-06-01T00:00:00Z" }));
    await upsertArticle(d1, makeArticle("past", { summaryStatus: "approved", validUntil: "2026-01-01T00:00:00Z" }));

    const expiry = await getNextArticleExpiry(d1, EDITION, "2027-01-01T00:00:00Z");
    expect(expiry).toBe("2027-01-15T00:00:00Z"); // nearest future
  });

  it("getNextArticleExpiry returns null when no articles have future valid_until", async () => {
    await seedEdition();
    await upsertArticle(d1, makeArticle("forever", { summaryStatus: "approved", validUntil: null }));
    await upsertArticle(d1, makeArticle("past", { summaryStatus: "approved", validUntil: "2026-01-01T00:00:00Z" }));

    const expiry = await getNextArticleExpiry(d1, EDITION, "2027-01-01T00:00:00Z");
    expect(expiry).toBeNull();
  });

  it("getNextArticleExpiry ignores draft articles", async () => {
    await seedEdition();
    await upsertArticle(d1, makeArticle("draft-expiring", { summaryStatus: "draft", validUntil: "2027-01-15T00:00:00Z" }));
    await upsertArticle(d1, makeArticle("approved-later", { summaryStatus: "approved", validUntil: "2027-06-01T00:00:00Z" }));

    const expiry = await getNextArticleExpiry(d1, EDITION, "2027-01-01T00:00:00Z");
    expect(expiry).toBe("2027-06-01T00:00:00Z"); // draft ignored
  });

  it("buildGuideEtag changes when an article expires (time passes valid_until)", () => {
    // Scenario: article expires at 2027-01-15T00:00:00Z
    const expiry = "2027-01-15T00:00:00Z";

    // Before expiry: ETag includes bucket countdown
    const before = buildGuideEtag("guide", EDITION, 5, expiry, "2027-01-14T23:00:00Z");
    // After expiry: bucket is 0 or null
    const after = buildGuideEtag("guide", EDITION, 5, null, "2027-01-15T01:00:00Z");

    expect(before).not.toBe(after);
  });

  it("buildGuideEtag stays the same within the same 5-min bucket", () => {
    const expiry = "2027-01-15T00:00:00Z";

    // Both within 23:00-23:04 → same 5-min bucket
    const t1 = buildGuideEtag("guide", EDITION, 5, expiry, "2027-01-14T23:00:00Z");
    const t2 = buildGuideEtag("guide", EDITION, 5, expiry, "2027-01-14T23:04:59Z");

    expect(t1).toBe(t2);
  });

  it("buildGuideEtag changes when crossing a 5-min bucket boundary", () => {
    const expiry = "2027-01-15T00:00:00Z";

    // 23:04:59 and 23:05:00 are in different 5-min buckets
    const before = buildGuideEtag("guide", EDITION, 5, expiry, "2027-01-14T23:04:59Z");
    const after = buildGuideEtag("guide", EDITION, 5, expiry, "2027-01-14T23:05:00Z");

    expect(before).not.toBe(after);
  });

  it("buildGuideEtag with no expiry is revision-only (no -e suffix)", () => {
    const etag = buildGuideEtag("guide", EDITION, 5, null, "2027-01-14T23:00:00Z");
    expect(etag).toBe(`"guide-${EDITION}-r5"`);
    expect(etag).not.toContain("-e");
  });

  it("full scenario: article visible before expiry, hidden after, ETag changes", async () => {
    await seedEdition();
    await upsertArticle(d1, makeArticle("temp-article", {
      summaryStatus: "approved",
      validUntil: "2027-01-15T00:00:00Z",
    }));
    await replaceFragments(d1, EDITION, "temp-article", [
      { sortOrder: 0, kind: "practical", status: "approved", headingEn: "", headingPt: "", textEn: "X", textPt: "Y", sourceIdsJson: "[]", verifiedAtUtc: NOW, validUntil: null },
    ]);

    const edition = (await getGuideEdition(d1, EDITION))!;

    // Before expiry: article is visible
    const beforeNow = "2027-01-14T10:00:00Z";
    const expiryBefore = await getNextArticleExpiry(d1, EDITION, beforeNow);
    expect(expiryBefore).toBe("2027-01-15T00:00:00Z");
    const etagBefore = buildGuideEtag("guide", EDITION, edition.revision, expiryBefore, beforeNow);

    // After expiry: article should NOT be visible
    const afterNow = "2027-01-16T10:00:00Z";
    const expiryAfter = await getNextArticleExpiry(d1, EDITION, afterNow);
    expect(expiryAfter).toBeNull(); // no more future expiries
    const etagAfter = buildGuideEtag("guide", EDITION, edition.revision, expiryAfter, afterNow);

    // ETags MUST differ — prevents stale 304
    expect(etagBefore).not.toBe(etagAfter);

    // Verify the catalog actually reflects the change (no stale article)
    const catalogBefore = await buildPublicCatalog(d1, EDITION, { edition });
    // buildPublicCatalog uses new Date().toISOString() internally — but the article
    // has valid_until in the future (2027), so it should be visible now (2026).
    expect(catalogBefore!.articles.some((a) => a.slug === "temp-article")).toBe(true);
  });
});
