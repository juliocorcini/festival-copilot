/**
 * Guide CAS (optimistic concurrency) tests.
 *
 * Verifies that updateArticleRevision and setArticleStatus use atomic SQL
 * WHERE revision=? so two concurrent writes with the same expectedRevision
 * result in exactly 1 success + 1 conflict (409).
 *
 * Required gate tags: [FP09-CAS] [FP09-REVIEW] [FP09-ADMIN]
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
  type GuideArticle,
} from "../src/api/guideRepo";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "..", "migrations");
const NOW = "2026-12-24T20:00:00.000Z";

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
    keywords: "test",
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
  await upsertGuideEdition(db, { slug: "test-edition", origin: "test", sourceHash: null }, NOW);
  await replaceCategories(db, "test-edition", [
    { id: "cat-general", nameEn: "General", namePt: "Geral", sortOrder: 0 },
  ]);
  await upsertArticle(db, makeArticle("art-1", "test-edition", 1));
});

describe("[FP09-REVIEW] CAS concurrency — updateArticleRevision", () => {
  it("succeeds with correct expectedRevision", async () => {
    const result = await updateArticleRevision(
      db, "test-edition", "art-1", { titleEn: "Updated" }, 1, NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.titleEn).toBe("Updated");
      expect(result.article.revision).toBe(2);
    }
  });

  it("returns conflict with wrong expectedRevision", async () => {
    const result = await updateArticleRevision(
      db, "test-edition", "art-1", { titleEn: "Updated" }, 99, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("conflict");
  });

  it("returns not_found for nonexistent article", async () => {
    const result = await updateArticleRevision(
      db, "test-edition", "nonexistent", { titleEn: "Updated" }, 1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("not_found");
  });

  it("two concurrent writes with same revision → exactly 1 success + 1 conflict", async () => {
    const [a, b] = await Promise.all([
      updateArticleRevision(db, "test-edition", "art-1", { titleEn: "Writer A" }, 1, NOW),
      updateArticleRevision(db, "test-edition", "art-1", { titlePt: "Writer B" }, 1, NOW),
    ]);

    const successes = [a, b].filter((r) => r.ok);
    const conflicts = [a, b].filter((r) => !r.ok && r.reason === "conflict");

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(1);

    const article = await getArticle(db, "test-edition", "art-1");
    expect(article!.revision).toBe(2);
  });

  it("editing approved article content demotes status to review", async () => {
    await setArticleStatus(db, "test-edition", "art-1", "approve", 1, NOW);
    const approved = await getArticle(db, "test-edition", "art-1");
    expect(approved!.summaryStatus).toBe("approved");

    const result = await updateArticleRevision(
      db, "test-edition", "art-1", { titleEn: "Edited after approval" }, 2, NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.summaryStatus).toBe("review");
      expect(result.article.titleEn).toBe("Edited after approval");
    }
  });

  it("validates summaryKind enum", async () => {
    const result = await updateArticleRevision(
      db, "test-edition", "art-1", { summaryKind: "invalid" as never }, 1, NOW,
    );
    expect(result.ok).toBe(false);
  });

  it("validates sourceIdsJson is valid JSON", async () => {
    const result = await updateArticleRevision(
      db, "test-edition", "art-1", { sourceIdsJson: "not json" }, 1, NOW,
    );
    expect(result.ok).toBe(false);
  });
});

describe("[FP09-ADMIN] CAS concurrency — setArticleStatus", () => {
  it("approve: draft → approved at correct revision", async () => {
    const result = await setArticleStatus(db, "test-edition", "art-1", "approve", 1, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.summaryStatus).toBe("approved");
      expect(result.article.revision).toBe(2);
    }
  });

  it("approve: conflict with wrong revision", async () => {
    const result = await setArticleStatus(db, "test-edition", "art-1", "approve", 99, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("conflict");
  });

  it("retire: approved → retired", async () => {
    await setArticleStatus(db, "test-edition", "art-1", "approve", 1, NOW);
    const result = await setArticleStatus(db, "test-edition", "art-1", "retire", 2, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.article.summaryStatus).toBe("retired");
  });

  it("restore: retired → draft", async () => {
    await setArticleStatus(db, "test-edition", "art-1", "approve", 1, NOW);
    await setArticleStatus(db, "test-edition", "art-1", "retire", 2, NOW);
    const result = await setArticleStatus(db, "test-edition", "art-1", "restore", 3, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.article.summaryStatus).toBe("draft");
  });

  it("invalid transition: draft → retire fails", async () => {
    const result = await setArticleStatus(db, "test-edition", "art-1", "retire", 1, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("two concurrent status changes → exactly 1 success + 1 conflict", async () => {
    const [a, b] = await Promise.all([
      setArticleStatus(db, "test-edition", "art-1", "approve", 1, NOW),
      setArticleStatus(db, "test-edition", "art-1", "approve", 1, NOW),
    ]);

    const successes = [a, b].filter((r) => r.ok);
    const conflicts = [a, b].filter((r) => !r.ok);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
  });
});
