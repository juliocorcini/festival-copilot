/**
 * Fragment CAS (optimistic concurrency) + status transition tests.
 *
 * Verifies patchFragment atomicity:
 * - Both fragment update and article revision bump succeed or both fail.
 * - Cross-reference SQL guards prevent one-sided commits.
 * - Material content edits auto-demote approved fragments.
 * - Status-only transitions are validated.
 * - Content + approved in same patch is rejected.
 *
 * Required gate tags: [FP09-CAS] [FP09-REVIEW]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import {
  getArticle,
  listFragments,
  patchFragment,
  replaceCategories,
  replaceFragments,
  setArticleStatus,
  upsertArticle,
  upsertGuideEdition,
  type GuideArticle,
  type GuideFragment,
} from "../src/api/guideRepo";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "..", "migrations");
const NOW = "2026-12-24T20:00:00.000Z";
const EDITION = "test-edition";
const ARTICLE = "art-frag";

function loadAllMigrations(): string {
  const files = fs.readdirSync(MIGRATIONS_DIR)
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

function makeFragment(sortOrder: number, status = "draft"): Omit<GuideFragment, "id" | "articleSlug" | "editionSlug"> {
  return {
    sortOrder,
    kind: "official",
    status: status as GuideFragment["status"],
    headingEn: `Heading EN ${sortOrder}`,
    headingPt: `Heading PT ${sortOrder}`,
    textEn: `Text EN block ${sortOrder}`,
    textPt: `Text PT block ${sortOrder}`,
    sourceIdsJson: "[]",
    verifiedAtUtc: null,
    validUntil: null,
  };
}

let rawDb: Database;
let db: D1Database;

beforeEach(async () => {
  const schema = loadAllMigrations();
  rawDb = await createSqliteDb(schema);
  db = makeD1(rawDb);
  await upsertGuideEdition(db, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
  await replaceCategories(db, EDITION, [
    { id: "cat-general", nameEn: "General", namePt: "Geral", sortOrder: 0 },
  ]);
  // Insert known evidence sources for sourceIdsJson validation tests
  await db.batch([
    db.prepare("INSERT INTO guide_evidence (id, edition_slug, url) VALUES (?, ?, ?)").bind("s001", EDITION, "https://example.com/s001"),
    db.prepare("INSERT INTO guide_evidence (id, edition_slug, url) VALUES (?, ?, ?)").bind("s002", EDITION, "https://example.com/s002"),
    db.prepare("INSERT INTO guide_evidence (id, edition_slug, url) VALUES (?, ?, ?)").bind("s003", EDITION, "https://example.com/s003"),
  ]);
  await upsertArticle(db, makeArticle(ARTICLE, 1, "draft"));
  await replaceFragments(db, EDITION, ARTICLE, [
    makeFragment(0, "draft"),
    makeFragment(1, "approved"),
    makeFragment(2, "review"),
  ]);
});

// ---------------------------------------------------------------------------
// Atomicity: both fragment and article change, or neither
// ---------------------------------------------------------------------------

describe("[FP09-CAS] patchFragment atomicity", () => {
  it("content edit succeeds: fragment + article both change", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0, { textEn: "Updated EN" }, 1, NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.revision).toBe(2);

    const art = await getArticle(db, EDITION, ARTICLE);
    expect(art!.revision).toBe(2);

    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 0)!.textEn).toBe("Updated EN");
  });

  it("wrong expectedRevision → conflict, neither changes", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0, { textEn: "Updated EN" }, 99, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("conflict");

    const art = await getArticle(db, EDITION, ARTICLE);
    expect(art!.revision).toBe(1);

    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 0)!.textEn).toBe("Text EN block 0");
  });

  it("nonexistent fragment (wrong sortOrder) → not_found, article not bumped", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 999, { textEn: "Updated" }, 1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("not_found");

    const art = await getArticle(db, EDITION, ARTICLE);
    expect(art!.revision).toBe(1);
  });

  it("nonexistent article → not_found, nothing changes", async () => {
    const result = await patchFragment(
      db, EDITION, "nonexistent", 0, { textEn: "Updated" }, 1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("not_found");
  });
});

// ---------------------------------------------------------------------------
// Content edits auto-demote approved fragments
// ---------------------------------------------------------------------------

describe("[FP09-REVIEW] patchFragment — content demotes approved", () => {
  it("editing an approved fragment demotes it to review", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 1, { textEn: "Changed after approval" }, 1, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    const f1 = frags.find((f) => f.sortOrder === 1)!;
    expect(f1.textEn).toBe("Changed after approval");
    expect(f1.status).toBe("review");
  });

  it("editing a draft fragment keeps draft status", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0, { textPt: "Texto novo" }, 1, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 0)!.status).toBe("draft");
  });

  it("content edit on approved article demotes parent to review", async () => {
    await setArticleStatus(db, EDITION, ARTICLE, "approve", 1, NOW);
    const art1 = await getArticle(db, EDITION, ARTICLE);
    expect(art1!.summaryStatus).toBe("approved");

    const result = await patchFragment(
      db, EDITION, ARTICLE, 0, { textEn: "Edit demotes parent" }, 2, NOW,
    );
    expect(result.ok).toBe(true);

    const art2 = await getArticle(db, EDITION, ARTICLE);
    expect(art2!.summaryStatus).toBe("review");
  });

  it("content + status=approved is rejected (invalid_transition)", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0, { textEn: "New text", status: "approved" }, 1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");

    const art = await getArticle(db, EDITION, ARTICLE);
    expect(art!.revision).toBe(1);
  });

  it("content + status=draft is allowed (further demote)", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 1, { textEn: "Rewrite", status: "draft" }, 1, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    const f1 = frags.find((f) => f.sortOrder === 1)!;
    expect(f1.status).toBe("draft");
    expect(f1.textEn).toBe("Rewrite");
  });
});

// ---------------------------------------------------------------------------
// Status-only transitions (no article demotion)
// ---------------------------------------------------------------------------

describe("[FP09-REVIEW] patchFragment — status-only transitions", () => {
  it("draft → approved (status-only) succeeds", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0, { status: "approved" }, 1, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 0)!.status).toBe("approved");
  });

  it("status-only does NOT demote approved parent article", async () => {
    await setArticleStatus(db, EDITION, ARTICLE, "approve", 1, NOW);
    const art1 = await getArticle(db, EDITION, ARTICLE);
    expect(art1!.summaryStatus).toBe("approved");

    const result = await patchFragment(
      db, EDITION, ARTICLE, 0, { status: "approved" }, 2, NOW,
    );
    expect(result.ok).toBe(true);

    const art2 = await getArticle(db, EDITION, ARTICLE);
    expect(art2!.summaryStatus).toBe("approved");
  });

  it("review → approved succeeds", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 2, { status: "approved" }, 1, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 2)!.status).toBe("approved");
  });

  it("approved → retired succeeds", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 1, { status: "retired" }, 1, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 1)!.status).toBe("retired");
  });

  it("draft → retired is invalid_transition", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0, { status: "retired" }, 1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");

    const art = await getArticle(db, EDITION, ARTICLE);
    expect(art!.revision).toBe(1);
  });

  it("approved → draft is invalid_transition", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 1, { status: "draft" }, 1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("retired → draft succeeds (restore)", async () => {
    // First retire the approved fragment (sortOrder=1)
    await patchFragment(db, EDITION, ARTICLE, 1, { status: "retired" }, 1, NOW);
    // Then restore
    const result = await patchFragment(
      db, EDITION, ARTICLE, 1, { status: "draft" }, 2, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 1)!.status).toBe("draft");
  });
});

// ---------------------------------------------------------------------------
// Concurrency
// ---------------------------------------------------------------------------

describe("[FP09-CAS] patchFragment concurrency", () => {
  it("two concurrent content edits → exactly 1 success + 1 conflict", async () => {
    const [a, b] = await Promise.all([
      patchFragment(db, EDITION, ARTICLE, 0, { textEn: "Writer A" }, 1, NOW),
      patchFragment(db, EDITION, ARTICLE, 0, { textPt: "Writer B" }, 1, NOW),
    ]);

    const successes = [a, b].filter((r) => r.ok);
    const conflicts = [a, b].filter((r) => !r.ok);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(1);

    const art = await getArticle(db, EDITION, ARTICLE);
    expect(art!.revision).toBe(2);
  });

  it("two concurrent status changes on same fragment → 1 success + 1 conflict", async () => {
    const [a, b] = await Promise.all([
      patchFragment(db, EDITION, ARTICLE, 0, { status: "approved" }, 1, NOW),
      patchFragment(db, EDITION, ARTICLE, 0, { status: "review" }, 1, NOW),
    ]);

    const successes = [a, b].filter((r) => r.ok);
    const failures = [a, b].filter((r) => !r.ok);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Edition scoping
// ---------------------------------------------------------------------------

describe("[FP09-REVIEW] patchFragment — edition scoping", () => {
  it("patching fragment in wrong edition returns not_found", async () => {
    await upsertGuideEdition(db, { slug: "other-edition", origin: "test", sourceHash: null }, NOW);
    const result = await patchFragment(
      db, "other-edition", ARTICLE, 0, { textEn: "Wrong edition" }, 1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("not_found");
  });
});

// ---------------------------------------------------------------------------
// Metadata-only patches: MUST NOT demote approved content
// Regression for the touchesContent bug (SHA 9dc43a2) and artBumpSql fix.
// ---------------------------------------------------------------------------

describe("[FP09-META] patchFragment — metadata-only preserves approved status", () => {
  it("patching kind on an approved fragment does NOT demote it", async () => {
    // First approve the fragment
    const approve = await patchFragment(db, EDITION, ARTICLE, 0, { status: "approved" }, 1, NOW);
    expect(approve.ok).toBe(true);

    // Patch kind (metadata only)
    const result = await patchFragment(db, EDITION, ARTICLE, 0, { kind: "julio" }, 2, NOW);
    expect(result.ok).toBe(true);

    // Fragment should still be approved
    const frags = await listFragments(db, EDITION, ARTICLE);
    const frag0 = frags.find((f) => f.sortOrder === 0)!;
    expect(frag0.status).toBe("approved");
    expect(frag0.kind).toBe("julio");
  });

  it("patching sourceIdsJson on an approved fragment does NOT demote it", async () => {
    const approve = await patchFragment(db, EDITION, ARTICLE, 0, { status: "approved" }, 1, NOW);
    expect(approve.ok).toBe(true);

    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { sourceIdsJson: "[\"s001\", \"s002\"]" },
      2, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    const frag0 = frags.find((f) => f.sortOrder === 0)!;
    expect(frag0.status).toBe("approved");
    expect(frag0.sourceIdsJson).toBe("[\"s001\", \"s002\"]");
  });

  it("patching kind does NOT demote the parent article summary_status", async () => {
    // Approve article first
    await setArticleStatus(db, EDITION, ARTICLE, "approve", 1, NOW);
    const artBefore = await getArticle(db, EDITION, ARTICLE);
    expect(artBefore!.summaryStatus).toBe("approved");

    // Patch fragment kind (metadata only)
    const result = await patchFragment(db, EDITION, ARTICLE, 0, { kind: "julio" }, 2, NOW);
    expect(result.ok).toBe(true);

    // Article summary should still be approved
    const artAfter = await getArticle(db, EDITION, ARTICLE);
    expect(artAfter!.summaryStatus).toBe("approved");
  });

  it("patching textEn DOES demote an approved fragment to review", async () => {
    const approve = await patchFragment(db, EDITION, ARTICLE, 0, { status: "approved" }, 1, NOW);
    expect(approve.ok).toBe(true);

    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { textEn: "New content" },
      2, NOW,
    );
    expect(result.ok).toBe(true);

    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 0)!.status).toBe("review");
  });

  it("patching textEn DOES demote the parent article summary_status", async () => {
    await setArticleStatus(db, EDITION, ARTICLE, "approve", 1, NOW);

    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { textEn: "New content that should trigger demotion" },
      2, NOW,
    );
    expect(result.ok).toBe(true);

    const artAfter = await getArticle(db, EDITION, ARTICLE);
    expect(artAfter!.summaryStatus).toBe("review");
  });

  it("patch with undefined content fields + defined metadata does NOT demote", async () => {
    // This tests the specific Object.keys({textEn: undefined, kind: "julio"}) scenario
    const approve = await patchFragment(db, EDITION, ARTICLE, 0, { status: "approved" }, 1, NOW);
    expect(approve.ok).toBe(true);

    // Simulate admin.ts passing undefined content fields alongside metadata
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { textEn: undefined, textPt: undefined, headingEn: undefined, headingPt: undefined, kind: "julio", sourceIdsJson: "[\"s001\"]" },
      2, NOW,
    );
    expect(result.ok).toBe(true);

    // Fragment and article must remain approved
    const frags = await listFragments(db, EDITION, ARTICLE);
    expect(frags.find((f) => f.sortOrder === 0)!.status).toBe("approved");

    const art = await getArticle(db, EDITION, ARTICLE);
    // Article summary should NOT be demoted by metadata-only fragment patch
    expect(art!.summaryStatus).toBe("draft"); // article was draft (only fragment was approved)
  });

  it("rejects invalid kind enum value", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { kind: "INVALID_KIND" as never },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("rejects malformed sourceIdsJson", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { sourceIdsJson: "not valid json[" },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("accepts valid kind enum values", async () => {
    let rev = 1;
    for (const kind of ["official", "julio", "community", "historical", "practical"] as const) {
      const result = await patchFragment(
        db, EDITION, ARTICLE, 0,
        { kind },
        rev, NOW,
      );
      expect(result.ok).toBe(true);
      rev++;
    }
  });

  it("accepts valid sourceIdsJson with known IDs", async () => {
    const art = await getArticle(db, EDITION, ARTICLE);
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { sourceIdsJson: '["s001", "s002"]' },
      art!.revision, NOW,
    );
    expect(result.ok).toBe(true);
  });

  it("accepts empty sourceIdsJson array", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { sourceIdsJson: '[]' },
      1, NOW,
    );
    expect(result.ok).toBe(true);
  });

  it("rejects sourceIdsJson with unknown source ID", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { sourceIdsJson: '["s001", "s999"]' },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("rejects sourceIdsJson with duplicate IDs", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { sourceIdsJson: '["s001", "s001"]' },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("rejects sourceIdsJson that is not an array", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { sourceIdsJson: '"s001"' },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("rejects sourceIdsJson with non-string elements", async () => {
    const result = await patchFragment(
      db, EDITION, ARTICLE, 0,
      { sourceIdsJson: '[123, "s001"]' },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });
});
