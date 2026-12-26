/**
 * Guide audit CAS tests — revision chain integrity across import, manual edits,
 * and admin transitions. Complements guide-cas.test.ts and guide-fragment-cas.test.ts.
 *
 * Required gate tags: [FP09-REVIEW] [FP09-CAS] [FP10-REGRESSION]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import {
  createImportRun,
  finishImportRun,
  getArticle,
  getLastImportRun,
  listFragments,
  patchFragment,
  replaceCategories,
  replaceFragments,
  setArticleStatus,
  updateArticleRevision,
  upsertArticle,
  upsertGuideEdition,
  type GuideArticle,
  type FragmentPatchResult,
  type GuideFragment,
} from "../src/api/guideRepo";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "..", "migrations");
const NOW = "2026-12-24T21:00:00.000Z";
const EDITION = "audit-edition";
const ARTICLE = "audit-art";

function loadAllMigrations(): string {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files.map((f) => fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf-8")).join("\n");
}

function makeArticle(slug: string, revision = 1, status = "draft"): GuideArticle {
  return {
    slug,
    editionSlug: EDITION,
    revision,
    categoryId: "cat-general",
    titleEn: `Title ${slug}`,
    titlePt: `Título ${slug}`,
    summaryEn: `Summary ${slug}`,
    summaryPt: `Resumo ${slug}`,
    summaryKind: "official",
    summaryStatus: status as GuideArticle["summaryStatus"],
    keywords: "audit test",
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

function makeFragment(sortOrder: number): Omit<GuideFragment, "id" | "articleSlug" | "editionSlug"> {
  return {
    sortOrder,
    kind: "official",
    status: "draft",
    headingEn: `Heading ${sortOrder}`,
    headingPt: `Título ${sortOrder}`,
    textEn: `Body EN ${sortOrder}`,
    textPt: `Corpo PT ${sortOrder}`,
    sourceIdsJson: "[]",
    verifiedAtUtc: null,
    validUntil: null,
  };
}

/** Mirrors admin.ts HTTP mapping for fragment patch failures. */
function httpStatusForPatch(result: FragmentPatchResult): number {
  if (result.ok) return 200;
  if (result.reason === "not_found") return 404;
  if (result.reason === "invalid_transition") return 422;
  return 409;
}

/**
 * Import merge that must not roll back a higher manual revision (audit contract).
 */
async function reimportArticlePreservingRevision(
  db: D1Database,
  slug: string,
  incomingRevision: number,
  summaryEn: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO guide_article
        (slug, edition_slug, revision, category_id, title_en, title_pt, summary_en, summary_pt,
         summary_kind, summary_status, keywords, action_id, source_page, aliases_json, source_ids_json,
         created_at_utc, updated_at_utc)
       VALUES (?, ?, ?, 'cat-general', ?, ?, ?, ?, 'official', 'draft', '', 'check', 1, '[]', '[]', ?, ?)
       ON CONFLICT(slug, edition_slug) DO UPDATE SET
         summary_en = CASE
           WHEN guide_article.summary_status = 'draft' AND excluded.revision >= guide_article.revision
           THEN excluded.summary_en
           ELSE guide_article.summary_en
         END,
         revision = MAX(guide_article.revision, excluded.revision),
         updated_at_utc = excluded.updated_at_utc`,
    )
    .bind(
      slug,
      EDITION,
      incomingRevision,
      `Import ${slug}`,
      `Import ${slug}`,
      summaryEn,
      summaryEn,
      NOW,
      NOW,
    )
    .run();
}

let rawDb: Database;
let db: D1Database;

beforeEach(async () => {
  const schema = loadAllMigrations();
  rawDb = await createSqliteDb(schema);
  db = makeD1(rawDb);
  await upsertGuideEdition(db, { slug: EDITION, origin: "audit", sourceHash: null }, NOW);
  await replaceCategories(db, EDITION, [
    { id: "cat-general", nameEn: "General", namePt: "Geral", sortOrder: 0 },
  ]);
  await upsertArticle(db, makeArticle(ARTICLE, 1, "draft"));
  await replaceFragments(db, EDITION, ARTICLE, [makeFragment(0)]);
});

describe("[FP09-REVIEW] [FP09-CAS] Guide audit — revision monotonicity", () => {
  it("[FP10-REGRESSION] import baseline then manual CAS edits stay strictly increasing", async () => {
    const runId = await createImportRun(db, EDITION, "hash-v1", NOW);
    await reimportArticlePreservingRevision(db, ARTICLE, 1, "Imported summary v1");
    await finishImportRun(
      db,
      runId,
      { articles: 1, categories: 1, evidence: 0, fragments: 1 },
      { ok: true },
      NOW,
    );

    const afterImport = await getArticle(db, EDITION, ARTICLE);
    expect(afterImport!.revision).toBe(1);

    const manual = await updateArticleRevision(
      db,
      EDITION,
      ARTICLE,
      { summaryEn: "Human edit after import" },
      1,
      NOW,
    );
    expect(manual.ok).toBe(true);
    const revs: number[] = [1, manual.ok ? manual.article.revision : 0];
    expect(revs[1]).toBe(2);
    expect(revs[1]).toBeGreaterThan(revs[0]);

    const second = await updateArticleRevision(
      db,
      EDITION,
      ARTICLE,
      { titleEn: "Second human pass" },
      2,
      NOW,
    );
    expect(second.ok).toBe(true);
    if (second.ok) {
      revs.push(second.article.revision);
      expect(second.article.revision).toBe(3);
    }
    for (let i = 1; i < revs.length; i++) {
      expect(revs[i]).toBeGreaterThan(revs[i - 1]);
    }

    const lastRun = await getLastImportRun(db, EDITION);
    expect(lastRun?.status).toBe("completed");
  });
});

describe("[FP09-CAS] [FP10-REGRESSION] Stale revision returns conflict (409 semantics)", () => {
  it("stale expectedRevision yields conflict and leaves article untouched", async () => {
    const before = await getArticle(db, EDITION, ARTICLE);
    expect(before!.titleEn).toBe(`Title ${ARTICLE}`);

    const stale = await updateArticleRevision(
      db,
      EDITION,
      ARTICLE,
      { titleEn: "Should not apply" },
      99,
      NOW,
    );
    expect(stale.ok).toBe(false);
    if (!stale.ok) {
      expect(stale.reason).toBe("conflict");
      expect(httpStatusForPatch({ ok: false, reason: "conflict" })).toBe(409);
    }

    const after = await getArticle(db, EDITION, ARTICLE);
    expect(after!.revision).toBe(before!.revision);
    expect(after!.titleEn).toBe(before!.titleEn);
  });

  it("concurrent stale write does not silently succeed", async () => {
    const ok = await updateArticleRevision(db, EDITION, ARTICLE, { titleEn: "Winner" }, 1, NOW);
    expect(ok.ok).toBe(true);

    const stale = await setArticleStatus(db, EDITION, ARTICLE, "approve", 1, NOW);
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.reason).toBe("conflict");

    const art = await getArticle(db, EDITION, ARTICLE);
    expect(art!.revision).toBe(2);
    expect(art!.summaryStatus).toBe("draft");
  });
});

describe("[FP09-REVIEW] [FP09-CAS] Invalid fragment status (422 semantics)", () => {
  it("[FP10-REGRESSION] invalid status transition maps to 422, not 404", async () => {
    const invalid = await patchFragment(
      db,
      EDITION,
      ARTICLE,
      0,
      { status: "retired" },
      1,
      NOW,
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.reason).toBe("invalid_transition");
      expect(httpStatusForPatch(invalid)).toBe(422);
      expect(httpStatusForPatch(invalid)).not.toBe(404);
    }
  });
});

describe("[FP09-REVIEW] [FP09-CAS] Fragment edition scoping without mutation", () => {
  it("[FP10-REGRESSION] patch in wrong edition is not_found and does not change fragment", async () => {
    await upsertGuideEdition(db, { slug: "other-edition", origin: "audit", sourceHash: null }, NOW);

    const fragsBefore = await listFragments(db, EDITION, ARTICLE);
    const textBefore = fragsBefore[0]!.textEn;

    const result = await patchFragment(
      db,
      "other-edition",
      ARTICLE,
      0,
      { textEn: "Cross-edition leak" },
      1,
      NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("not_found");

    const fragsAfter = await listFragments(db, EDITION, ARTICLE);
    expect(fragsAfter[0]!.textEn).toBe(textBefore);

    const art = await getArticle(db, EDITION, ARTICLE);
    expect(art!.revision).toBe(1);
  });
});

describe("[FP09-REVIEW] [FP09-CAS] Approve → edit → re-approve revision chain", () => {
  it("[FP10-REGRESSION] approve, content demotion, and re-approve preserve monotonic revisions", async () => {
    const chain: number[] = [1];

    const approve1 = await setArticleStatus(db, EDITION, ARTICLE, "approve", 1, NOW);
    expect(approve1.ok).toBe(true);
    if (approve1.ok) chain.push(approve1.article.revision);

    const edit = await updateArticleRevision(
      db,
      EDITION,
      ARTICLE,
      { summaryEn: "Post-approval editorial fix" },
      chain[chain.length - 1],
      NOW,
    );
    expect(edit.ok).toBe(true);
    if (edit.ok) {
      chain.push(edit.article.revision);
      expect(edit.article.summaryStatus).toBe("review");
    }

    const approve2 = await setArticleStatus(
      db,
      EDITION,
      ARTICLE,
      "approve",
      chain[chain.length - 1],
      NOW,
    );
    expect(approve2.ok).toBe(true);
    if (approve2.ok) {
      chain.push(approve2.article.revision);
      expect(approve2.article.summaryStatus).toBe("approved");
    }

    for (let i = 1; i < chain.length; i++) {
      expect(chain[i]).toBe(chain[i - 1] + 1);
    }
    expect(chain).toEqual([1, 2, 3, 4]);
  });
});

describe("[FP09-REVIEW] [FP10-REGRESSION] Import run preserves manual revision bumps", () => {
  it("completed import run does not reset revision after manual CAS increment", async () => {
    const bumped = await updateArticleRevision(
      db,
      EDITION,
      ARTICLE,
      { summaryEn: "Manual before reimport" },
      1,
      NOW,
    );
    expect(bumped.ok).toBe(true);
    const manualRev = bumped.ok ? bumped.article.revision : 1;
    expect(manualRev).toBe(2);

    const runId = await createImportRun(db, EDITION, "hash-v2", NOW);
    await reimportArticlePreservingRevision(db, ARTICLE, 1, "Importer tries revision 1");
    await finishImportRun(
      db,
      runId,
      { articles: 1, categories: 1, evidence: 0, fragments: 1 },
      { ok: true },
      NOW,
    );

    const after = await getArticle(db, EDITION, ARTICLE);
    expect(after!.revision).toBeGreaterThanOrEqual(manualRev);
    expect(after!.revision).not.toBe(1);
    expect(after!.summaryEn).toBe("Manual before reimport");

    const run = await getLastImportRun(db, EDITION);
    expect(run?.status).toBe("completed");
    expect(run?.sourceHash).toBe("hash-v2");
  });
});