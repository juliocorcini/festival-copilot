/**
 * [FP09-ADMIN] [FP09-REVIEW] Cache invalidation on retire/restore cycle.
 *
 * LEIA requires: "Retirada e rollback também criam nova revisão de distribuição
 * para invalidar caches."
 *
 * This test verifies that each editorial status transition bumps the article
 * revision, so any cache keyed on revision becomes stale.
 *
 * Target path: server/test/guide-cache-invalidation.test.ts
 * Depends: guide-cas.test.ts patterns, sql.js shim, guideRepo
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import {
  getArticle,
  setArticleStatus,
  updateArticleRevision,
  upsertArticle,
  upsertGuideEdition,
  replaceCategories,
  listArticles,
  type GuideArticle,
} from "../src/api/guideRepo";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "..", "migrations");
const NOW = "2026-12-24T21:00:00.000Z";

function loadAllMigrations(): string {
  const files = fs.readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files.map((f) => fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf-8")).join("\n");
}

function makeArticle(slug: string, editionSlug: string, revision = 1): GuideArticle {
  return {
    slug,
    editionSlug,
    revision,
    categoryId: "cat-general",
    titleEn: `Title ${slug}`,
    titlePt: `Título ${slug}`,
    summaryEn: `Summary ${slug}`,
    summaryPt: `Resumo ${slug}`,
    summaryKind: "official",
    summaryStatus: "draft",
    keywords: "cache-test",
    relatedSlug: null,
    nextSlug: null,
    actionId: "check",
    sourcePage: 1,
    aliasesJson: "[]",
    sourceIdsJson: "[]",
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
  };
}

let rawDb: Database;
let db: D1Database;

beforeEach(async () => {
  const schema = loadAllMigrations();
  rawDb = await createSqliteDb(schema);
  db = makeD1(rawDb);
  await upsertGuideEdition(db, { slug: "cache-edition", origin: "test", sourceHash: null }, NOW);
  await replaceCategories(db, "cache-edition", [
    { id: "cat-general", nameEn: "General", namePt: "Geral", sortOrder: 0 },
  ]);
  await upsertArticle(db, makeArticle("cache-art", "cache-edition", 1));
});

// ---------------------------------------------------------------------------
// Cache invalidation: revision bumps on transitions
// ---------------------------------------------------------------------------

describe("[FP09-ADMIN] Cache invalidation — revision bumps on status transitions", () => {

  it("approve bumps revision (cache key changes)", async () => {
    const before = await getArticle(db, "cache-edition", "cache-art");
    expect(before!.revision).toBe(1);

    const result = await setArticleStatus(db, "cache-edition", "cache-art", "approve", 1, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.revision).toBe(2);
      expect(result.article.revision).toBeGreaterThan(before!.revision);
    }
  });

  it("retire bumps revision (invalidates public cache)", async () => {
    // draft → approved (rev 1 → 2)
    await setArticleStatus(db, "cache-edition", "cache-art", "approve", 1, NOW);
    const approved = await getArticle(db, "cache-edition", "cache-art");
    expect(approved!.revision).toBe(2);

    // approved → retired (rev 2 → 3)
    const result = await setArticleStatus(db, "cache-edition", "cache-art", "retire", 2, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.revision).toBe(3);
      expect(result.article.summaryStatus).toBe("retired");
    }
  });

  it("restore bumps revision (invalidates retired cache)", async () => {
    // draft → approved → retired (rev 1 → 2 → 3)
    await setArticleStatus(db, "cache-edition", "cache-art", "approve", 1, NOW);
    await setArticleStatus(db, "cache-edition", "cache-art", "retire", 2, NOW);
    const retired = await getArticle(db, "cache-edition", "cache-art");
    expect(retired!.revision).toBe(3);

    // retired → draft (rev 3 → 4)
    const result = await setArticleStatus(db, "cache-edition", "cache-art", "restore", 3, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.revision).toBe(4);
      expect(result.article.summaryStatus).toBe("draft");
    }
  });

  it("full cycle: draft→approved→retired→restored has strictly increasing revisions", async () => {
    const revisions: number[] = [];

    const a0 = await getArticle(db, "cache-edition", "cache-art");
    revisions.push(a0!.revision); // 1

    const r1 = await setArticleStatus(db, "cache-edition", "cache-art", "approve", 1, NOW);
    expect(r1.ok).toBe(true);
    if (r1.ok) revisions.push(r1.article.revision); // 2

    const r2 = await setArticleStatus(db, "cache-edition", "cache-art", "retire", 2, NOW);
    expect(r2.ok).toBe(true);
    if (r2.ok) revisions.push(r2.article.revision); // 3

    const r3 = await setArticleStatus(db, "cache-edition", "cache-art", "restore", 3, NOW);
    expect(r3.ok).toBe(true);
    if (r3.ok) revisions.push(r3.article.revision); // 4

    // Every transition bumps revision — cache keyed on revision always invalidates
    expect(revisions).toEqual([1, 2, 3, 4]);

    // Each is strictly greater than the previous
    for (let i = 1; i < revisions.length; i++) {
      expect(revisions[i]).toBeGreaterThan(revisions[i - 1]);
    }
  });

  it("retire removes article from public catalog (cache stale = correct)", async () => {
    // Approve so it's public
    await setArticleStatus(db, "cache-edition", "cache-art", "approve", 1, NOW);

    // Verify it's in public catalog
    const pubBefore = await listArticles(db, "cache-edition", { publicOnly: true });
    const foundBefore = pubBefore.find((a) => a.slug === "cache-art");
    expect(foundBefore).toBeTruthy();

    // Retire
    await setArticleStatus(db, "cache-edition", "cache-art", "retire", 2, NOW);

    // No longer in public catalog — any cache using previous revision is stale
    const pubAfter = await listArticles(db, "cache-edition", { publicOnly: true });
    const foundAfter = pubAfter.find((a) => a.slug === "cache-art");
    expect(foundAfter).toBeFalsy();
  });

  it("restore does NOT immediately make article public (re-approval required)", async () => {
    // approve → retire → restore
    await setArticleStatus(db, "cache-edition", "cache-art", "approve", 1, NOW);
    await setArticleStatus(db, "cache-edition", "cache-art", "retire", 2, NOW);
    await setArticleStatus(db, "cache-edition", "cache-art", "restore", 3, NOW);

    // Restored article is in draft state — not public
    const pubAfter = await listArticles(db, "cache-edition", { publicOnly: true });
    const found = pubAfter.find((a) => a.slug === "cache-art");
    expect(found).toBeFalsy();

    // Status is draft (requires re-review and re-approval)
    const article = await getArticle(db, "cache-edition", "cache-art");
    expect(article!.summaryStatus).toBe("draft");
  });

  it("editing approved article bumps revision AND demotes status (double invalidation)", async () => {
    await setArticleStatus(db, "cache-edition", "cache-art", "approve", 1, NOW);
    const approved = await getArticle(db, "cache-edition", "cache-art");
    expect(approved!.revision).toBe(2);
    expect(approved!.summaryStatus).toBe("approved");

    // Edit content
    const editResult = await updateArticleRevision(
      db, "cache-edition", "cache-art", { titleEn: "Edited title" }, 2, NOW,
    );
    expect(editResult.ok).toBe(true);
    if (editResult.ok) {
      expect(editResult.article.revision).toBe(3); // revision bumped
      expect(editResult.article.summaryStatus).toBe("review"); // demoted from approved

      // Not in public catalog anymore (double invalidation: rev changed + status no longer approved)
      const pubAfter = await listArticles(db, "cache-edition", { publicOnly: true });
      const found = pubAfter.find((a) => a.slug === "cache-art");
      expect(found).toBeFalsy();
    }
  });
});
