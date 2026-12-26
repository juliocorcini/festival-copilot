/**
 * SA7 — Guide admin preview / public catalog filtering (API repo level).
 *
 * Seeds a mixed-status edition and verifies buildPublicCatalog includeAll behavior
 * matches admin preview vs public API semantics, plus search index scope.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import {
  buildPublicCatalog,
  replaceCategories,
  replaceFragments,
  upsertArticle,
  upsertGuideEdition,
  type GuideArticle,
} from "../src/api/guideRepo";
import { buildSearchIndex } from "../../web/src/domain/guideSearch";

const here = path.dirname(fileURLToPath(import.meta.url));
const allMigrations = fs
  .readdirSync(path.join(here, "..", "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => fs.readFileSync(path.join(here, "..", "migrations", f), "utf-8"))
  .join("\n");

const EDITION = "tomorrowland-brasil-2027";
const NOW = "2026-12-24T12:00:00Z";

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
    titleEn: `Title EN: ${slug}`,
    titlePt: `Título PT: ${slug}`,
    summaryEn: `Summary EN for ${slug} with useful text.`,
    summaryPt: `Resumo PT para ${slug} com texto útil.`,
    summaryKind: "practical",
    summaryStatus: "draft",
    keywords: slug.replace(/-/g, " "),
    relatedSlug: null,
    nextSlug: null,
    actionId: "check",
    sourcePage: 8,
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
    ...overrides,
  };
}

async function seedMixedEdition(d1: D1Database): Promise<void> {
  await upsertGuideEdition(d1, { slug: EDITION, origin: "sa7-test", sourceHash: "sa7" }, NOW);
  await replaceCategories(d1, EDITION, [
    { id: "arrival-entry", nameEn: "Arrival", namePt: "Chegada", sortOrder: 0 },
  ]);

  await upsertArticle(d1, makeArticle("draft-one"));
  await upsertArticle(d1, makeArticle("draft-two"));
  await upsertArticle(d1, makeArticle("draft-three"));
  await upsertArticle(
    d1,
    makeArticle("approved-one", {
      summaryStatus: "approved",
      summaryEn: "Approved EN body text for public readers.",
      summaryPt: "Texto PT aprovado para leitores.",
    }),
  );
  await upsertArticle(d1, makeArticle("retired-one", { summaryStatus: "retired" }));

  await replaceFragments(d1, EDITION, "approved-one", [
    {
      sortOrder: 0,
      kind: "practical",
      status: "approved",
      headingEn: "Approved block",
      headingPt: "Bloco aprovado",
      textEn: "Shown in public catalog.",
      textPt: "Visível no catálogo público.",
      sourceIdsJson: "[]",
      verifiedAtUtc: null,
      validUntil: null,
    },
  ]);
}

describe("SA7 — guide admin preview catalog", () => {
  let d1: D1Database;

  beforeEach(async () => {
    ({ d1 } = await freshDb());
    await seedMixedEdition(d1);
  });

  it("buildPublicCatalog with includeAll=false returns only the approved article", async () => {
    const catalog = await buildPublicCatalog(d1, EDITION);
    expect(catalog).not.toBeNull();
    const slugs = catalog!.articles.map((a) => a.slug).sort();
    expect(slugs).toEqual(["approved-one"]);
  });

  it("buildPublicCatalog with includeAll=true returns all five articles", async () => {
    const catalog = await buildPublicCatalog(d1, EDITION, { includeAll: true });
    expect(catalog).not.toBeNull();
    const slugs = catalog!.articles.map((a) => a.slug).sort();
    expect(slugs).toEqual(["approved-one", "draft-one", "draft-three", "draft-two", "retired-one"]);
  });

  it("approved article in public catalog has non-empty bilingual content", async () => {
    const catalog = await buildPublicCatalog(d1, EDITION);
    const art = catalog!.articles.find((a) => a.slug === "approved-one");
    expect(art).toBeDefined();
    expect(art!.summary.en.trim().length).toBeGreaterThan(10);
    expect(art!.summary.pt.trim().length).toBeGreaterThan(10);
    expect(art!.title.en).toContain("approved-one");
    expect(art!.blocks.length).toBeGreaterThan(0);
    expect(art!.blocks[0].text.en.trim().length).toBeGreaterThan(0);
  });

  it("search index from public catalog indexes only approved articles", async () => {
    const publicCatalog = await buildPublicCatalog(d1, EDITION);
    const index = buildSearchIndex(publicCatalog!.articles);
    expect(index.entries).toHaveLength(1);
    expect(index.entries[0].slug).toBe("approved-one");

    const previewCatalog = await buildPublicCatalog(d1, EDITION, { includeAll: true });
    const previewIndex = buildSearchIndex(previewCatalog!.articles);
    expect(previewIndex.entries).toHaveLength(5);
    const previewSlugs = previewIndex.entries.map((e) => e.slug).sort();
    expect(previewSlugs).toContain("draft-one");
    expect(previewSlugs).toContain("retired-one");
  });
});