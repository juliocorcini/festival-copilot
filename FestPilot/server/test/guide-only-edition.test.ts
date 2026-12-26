/**
 * [FP09-ADMIN] [FP09-REVIEW] Guide-only edition — no festival/lineup required.
 *
 * LEIA requires: "Se a edição existe só no guia, permitir registro editorial
 * sem criar falso festival musical."
 *
 * This test verifies that a guide edition can exist and function (articles,
 * categories, approval, search) without any corresponding entry in the
 * festivals/lineup system.
 *
 * Target path: server/test/guide-only-edition.test.ts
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
  getGuideEdition,
  listGuideEditions,
  listArticles,
  setArticleStatus,
  upsertArticle,
  upsertGuideEdition,
  replaceCategories,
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
    categoryId: "cat-info",
    titleEn: `Guide-only: ${slug}`,
    titlePt: `Apenas-guia: ${slug}`,
    summaryEn: `Summary for ${slug}`,
    summaryPt: `Resumo de ${slug}`,
    summaryKind: "official",
    summaryStatus: "draft",
    keywords: "guide-only test",
    relatedSlug: null,
    nextSlug: null,
    actionId: "read",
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
});

// ---------------------------------------------------------------------------
// Guide-only edition (no festival, no lineup, no timetable)
// ---------------------------------------------------------------------------

describe("[FP09-ADMIN] Guide-only edition — editorial without festival", () => {

  it("creates a guide-only edition without referencing any festival", async () => {
    await upsertGuideEdition(db, {
      slug: "guide-only-event",
      origin: "editorial",
      sourceHash: null,
    }, NOW);

    const edition = await getGuideEdition(db, "guide-only-event");
    expect(edition).toBeTruthy();
    expect(edition!.slug).toBe("guide-only-event");
    expect(edition!.origin).toBe("editorial");
    expect(edition!.revision).toBe(1);
  });

  it("lists guide-only edition alongside festival editions", async () => {
    // Create a "festival" edition and a "guide-only" edition
    await upsertGuideEdition(db, { slug: "festival-edition", origin: "api", sourceHash: "abc123" }, NOW);
    await upsertGuideEdition(db, { slug: "guide-only-edition", origin: "editorial", sourceHash: null }, NOW);

    const editions = await listGuideEditions(db);
    expect(editions).toHaveLength(2);

    const slugs = editions.map((e) => e.slug);
    expect(slugs).toContain("festival-edition");
    expect(slugs).toContain("guide-only-edition");
  });

  it("supports full article lifecycle without lineup data", async () => {
    // Create guide-only edition with categories and articles
    await upsertGuideEdition(db, { slug: "standalone-guide", origin: "editorial", sourceHash: null }, NOW);
    await replaceCategories(db, "standalone-guide", [
      { id: "cat-info", nameEn: "Information", namePt: "Informação", sortOrder: 0 },
      { id: "cat-tips", nameEn: "Tips", namePt: "Dicas", sortOrder: 1 },
    ]);

    await upsertArticle(db, makeArticle("getting-there", "standalone-guide"));
    await upsertArticle(db, makeArticle("local-tips", "standalone-guide"));

    // Both articles exist
    const a1 = await getArticle(db, "standalone-guide", "getting-there");
    const a2 = await getArticle(db, "standalone-guide", "local-tips");
    expect(a1).toBeTruthy();
    expect(a2).toBeTruthy();

    // Approve one — it should appear in public catalog
    await setArticleStatus(db, "standalone-guide", "getting-there", "approve", 1, NOW);

    const publicArticles = await listArticles(db, "standalone-guide", { publicOnly: true });
    expect(publicArticles).toHaveLength(1);
    const pub = publicArticles[0];
    expect(pub.slug).toBe("getting-there");

    // Draft stays hidden from public
    const draftInPublic = publicArticles.find((a) => a.slug === "local-tips");
    expect(draftInPublic).toBeFalsy();
  });

  it("CAS concurrency works identically for guide-only editions", async () => {
    await upsertGuideEdition(db, { slug: "cas-guide-only", origin: "editorial", sourceHash: null }, NOW);
    await replaceCategories(db, "cas-guide-only", [
      { id: "cat-info", nameEn: "Info", namePt: "Info", sortOrder: 0 },
    ]);
    await upsertArticle(db, makeArticle("cas-test-art", "cas-guide-only"));

    // Two concurrent approvals: exactly 1 success + 1 conflict
    const [a, b] = await Promise.all([
      setArticleStatus(db, "cas-guide-only", "cas-test-art", "approve", 1, NOW),
      setArticleStatus(db, "cas-guide-only", "cas-test-art", "approve", 1, NOW),
    ]);

    const successes = [a, b].filter((r) => r.ok);
    const conflicts = [a, b].filter((r) => !r.ok);
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
  });

  it("retire/restore cycle works for guide-only edition", async () => {
    await upsertGuideEdition(db, { slug: "lifecycle-guide", origin: "editorial", sourceHash: null }, NOW);
    await replaceCategories(db, "lifecycle-guide", [
      { id: "cat-info", nameEn: "Info", namePt: "Info", sortOrder: 0 },
    ]);
    await upsertArticle(db, makeArticle("lifecycle-art", "lifecycle-guide"));

    // draft → approved → retired → restored
    const r1 = await setArticleStatus(db, "lifecycle-guide", "lifecycle-art", "approve", 1, NOW);
    expect(r1.ok).toBe(true);

    const r2 = await setArticleStatus(db, "lifecycle-guide", "lifecycle-art", "retire", 2, NOW);
    expect(r2.ok).toBe(true);

    const r3 = await setArticleStatus(db, "lifecycle-guide", "lifecycle-art", "restore", 3, NOW);
    expect(r3.ok).toBe(true);
    if (r3.ok) {
      expect(r3.article.summaryStatus).toBe("draft");
      expect(r3.article.revision).toBe(4);
    }
  });

  it("edition revision bumps independently (not tied to lineup_revision)", async () => {
    // LEIA: "Não reaproveitar lineup_revision para guia"
    await upsertGuideEdition(db, { slug: "rev-guide", origin: "editorial", sourceHash: null }, NOW);

    const e1 = await getGuideEdition(db, "rev-guide");
    expect(e1!.revision).toBe(1);

    // Update the edition (simulate re-import or metadata change)
    await upsertGuideEdition(db, { slug: "rev-guide", origin: "editorial", sourceHash: "hash-v2" }, NOW);

    const e2 = await getGuideEdition(db, "rev-guide");
    expect(e2!.revision).toBe(2);
    expect(e2!.sourceHash).toBe("hash-v2");
  });

  it("two guide-only editions don't cross-contaminate articles", async () => {
    await upsertGuideEdition(db, { slug: "event-a", origin: "editorial", sourceHash: null }, NOW);
    await upsertGuideEdition(db, { slug: "event-b", origin: "editorial", sourceHash: null }, NOW);

    await replaceCategories(db, "event-a", [
      { id: "cat-info", nameEn: "Info", namePt: "Info", sortOrder: 0 },
    ]);
    await replaceCategories(db, "event-b", [
      { id: "cat-info", nameEn: "Info", namePt: "Info", sortOrder: 0 },
    ]);

    await upsertArticle(db, makeArticle("shared-slug", "event-a"));
    await upsertArticle(db, makeArticle("shared-slug", "event-b"));

    // Approve only event-a's article
    await setArticleStatus(db, "event-a", "shared-slug", "approve", 1, NOW);

    // event-a has 1 public article, event-b has 0
    const pubA = await listArticles(db, "event-a", { publicOnly: true });
    const pubB = await listArticles(db, "event-b", { publicOnly: true });
    expect(pubA).toHaveLength(1);
    expect(pubB).toHaveLength(0);

    // event-b's article is still draft
    const artB = await getArticle(db, "event-b", "shared-slug");
    expect(artB!.summaryStatus).toBe("draft");
  });
});
