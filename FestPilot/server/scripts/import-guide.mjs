#!/usr/bin/env node
/**
 * Guide catalog importer (Step 04 — LEIA).
 *
 * Reads questions.jsonl + resources.json from the LEIA kit and populates
 * the guide tables in D1 (local). Reproducible, no network, idempotent.
 *
 * Usage:
 *   node server/scripts/import-guide.mjs <kit-dir> [--preview] [--edition=slug]
 *
 * Requires: wrangler d1 migrations applied locally.
 */

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

// ---------------------------------------------------------------------------
// CLI args
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const kitDir = args.find((a) => !a.startsWith("--"));
const preview = args.includes("--preview");
const editionArg = args.find((a) => a.startsWith("--edition="));
const editionSlug = editionArg ? editionArg.split("=")[1] : null;

if (!kitDir) {
  console.error("Usage: node server/scripts/import-guide.mjs <kit-dir> [--preview] [--edition=slug]");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Read kit files
// ---------------------------------------------------------------------------

const questionsPath = join(kitDir, "questions.jsonl");
const resourcesPath = join(kitDir, "resources.json");

if (!existsSync(questionsPath) || !existsSync(resourcesPath)) {
  console.error("Kit files not found:", questionsPath, resourcesPath);
  process.exit(1);
}

const questionsRaw = readFileSync(questionsPath, "utf8");
const resourcesRaw = readFileSync(resourcesPath, "utf8");
const resources = JSON.parse(resourcesRaw);

const articles = questionsRaw
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));

const sourceHash = createHash("sha256")
  .update(questionsRaw)
  .update(resourcesRaw)
  .digest("hex");

const edition = editionSlug || resources.slug || "tomorrowland-brasil-2027";

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const errors = [];
const warnings = [];

// Validate article count
if (articles.length !== 58) {
  errors.push(`Expected 58 articles, got ${articles.length}`);
}

// Validate source count
const sourceIds = Object.keys(resources.sources || {});
if (sourceIds.length < 100) {
  warnings.push(`Expected ~110 sources, got ${sourceIds.length}`);
}

// Validate categories
const categorySet = new Map();
for (const art of articles) {
  if (!art.category || art.category.length !== 2) {
    errors.push(`Article ${art.slug}: invalid category`);
    continue;
  }
  const catKey = art.category[0];
  if (!categorySet.has(catKey)) {
    categorySet.set(catKey, { en: art.category[0], pt: art.category[1] });
  }
}
if (categorySet.size !== 13) {
  warnings.push(`Expected 13 categories, got ${categorySet.size}`);
}

// Validate slugs
const slugs = new Set();
for (const art of articles) {
  if (!art.slug) {
    errors.push(`Article on page ${art.page}: missing slug`);
    continue;
  }
  if (slugs.has(art.slug)) {
    errors.push(`Duplicate slug: ${art.slug}`);
  }
  slugs.add(art.slug);
}

// Validate bilingual content
for (const art of articles) {
  if (!art.en?.q || !art.pt?.q) errors.push(`${art.slug}: missing question`);
  if (!art.en?.a || !art.pt?.a) errors.push(`${art.slug}: missing answer`);
  if (art.en?.blocks?.length !== art.pt?.blocks?.length) {
    warnings.push(`${art.slug}: EN/PT block count mismatch`);
  }
}

// Validate refs point to known sources
const knownSources = new Set(sourceIds);
for (const art of articles) {
  for (const ref of art.refs || []) {
    if (!knownSources.has(ref)) {
      errors.push(`${art.slug}: unknown source ref ${ref}`);
    }
  }
}

// Validate related slugs
for (const art of articles) {
  if (art.related && !slugs.has(art.related)) {
    warnings.push(`${art.slug}: related slug "${art.related}" not found`);
  }
}

// Validate actions
const validActions = new Set(["check", "choice", "ride", "route", "offline", "weather", "budget", "music", "squad", "map", "source", "phrases", "help"]);
for (const art of articles) {
  if (!validActions.has(art.cta)) {
    warnings.push(`${art.slug}: unknown action "${art.cta}"`);
  }
}

// Validate no personal data
for (const art of articles) {
  const allText = JSON.stringify(art);
  if (/@[a-zA-Z0-9]+\.[a-zA-Z]/.test(allText) && !/instagram\.com|youtube\.com|gov\.br/.test(allText)) {
    warnings.push(`${art.slug}: potential email address in content`);
  }
}

// Special pages (pages with pageText)
const specialPages = articles.filter((a) => a.en?.pageText || a.pt?.pageText);

// Tool pages
const toolPages = Object.keys(resources.tools || {});

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

const report = {
  edition,
  sourceHash,
  articlesTotal: articles.length,
  categoriesTotal: categorySet.size,
  sourcesTotal: sourceIds.length,
  specialPagesTotal: specialPages.length,
  toolPagesTotal: toolPages.length,
  errors,
  warnings,
  slugs: articles.map((a) => a.slug).sort(),
  categoriesList: [...categorySet.keys()].sort(),
};

console.log("=== Guide Import Report ===");
console.log(`Edition:      ${edition}`);
console.log(`Articles:     ${articles.length}`);
console.log(`Categories:   ${categorySet.size}`);
console.log(`Sources:      ${sourceIds.length}`);
console.log(`Special pages: ${specialPages.length}`);
console.log(`Tool pages:   ${toolPages.length}`);
console.log(`Errors:       ${errors.length}`);
console.log(`Warnings:     ${warnings.length}`);

if (errors.length > 0) {
  console.log("\n--- ERRORS ---");
  for (const e of errors) console.log("  ✗", e);
}

if (warnings.length > 0) {
  console.log("\n--- WARNINGS ---");
  for (const w of warnings) console.log("  ⚠", w);
}

if (errors.length > 0) {
  console.error("\nBlocked: fix errors before importing.");
  process.exit(1);
}

if (preview) {
  console.log("\n--- PREVIEW MODE (no changes written) ---");
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Build SQL statements
// ---------------------------------------------------------------------------

function esc(v) {
  if (v === null || v === undefined) return "NULL";
  return "'" + String(v).replace(/'/g, "''") + "'";
}

function slugifyCategory(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function determineCalloutKind(art) {
  if (!art.en?.callout) return null;
  const title = (art.en.callout[0] || "").toLowerCase();
  if (title.startsWith("my ") || title.startsWith("minha ") || title.startsWith("meu ")) return "julio";
  return "practical";
}

const nowIso = new Date().toISOString();
const sql = [];

// Edition upsert
sql.push(`INSERT INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc)
  VALUES (${esc(edition)}, ${esc(resources.origin)}, 1, ${esc(sourceHash)}, ${esc(nowIso)}, ${esc(nowIso)})
  ON CONFLICT(slug) DO UPDATE SET revision = guide_edition.revision + 1, source_hash = ${esc(sourceHash)}, updated_at_utc = ${esc(nowIso)};`);

// Categories
sql.push(`DELETE FROM guide_category WHERE edition_slug = ${esc(edition)};`);
let catOrder = 0;
const catIdMap = new Map();
for (const [name, langs] of categorySet) {
  const catId = slugifyCategory(name);
  catIdMap.set(name, catId);
  sql.push(`INSERT INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES (${esc(catId)}, ${esc(edition)}, ${esc(langs.en)}, ${esc(langs.pt)}, ${catOrder++});`);
}

// Evidence
sql.push(`DELETE FROM guide_evidence WHERE edition_slug = ${esc(edition)};`);
for (const [id, url] of Object.entries(resources.sources || {})) {
  sql.push(`INSERT INTO guide_evidence (id, edition_slug, url) VALUES (${esc(id)}, ${esc(edition)}, ${esc(url)});`);
}

// Fragments (delete all first for idempotency)
sql.push(`DELETE FROM guide_fragment WHERE edition_slug = ${esc(edition)};`);

// Articles + fragments
let totalFragments = 0;
for (const art of articles) {
  const catId = catIdMap.get(art.category[0]) || "unknown";
  const calloutKind = determineCalloutKind(art);
  const hasCallout = !!art.en?.callout;
  const hasPageContent = !!(art.en?.pageText || art.pt?.pageText);

  // Build next_slug chain: related article is the natural "next"
  const nextSlug = art.related || null;

  sql.push(`INSERT INTO guide_article
    (slug, edition_slug, revision, category_id, title_en, title_pt,
     summary_en, summary_pt, summary_kind, summary_status,
     keywords, related_slug, next_slug, action_id, source_page,
     aliases_json, source_ids_json,
     callout_kind, callout_title_en, callout_title_pt, callout_text_en, callout_text_pt,
     page_content_en, page_content_pt,
     created_at_utc, updated_at_utc)
    VALUES (${esc(art.slug)}, ${esc(edition)}, 1, ${esc(catId)},
     ${esc(art.en.q)}, ${esc(art.pt.q)},
     ${esc(art.en.a)}, ${esc(art.pt.a)}, 'practical', 'draft',
     ${esc(art.keywords || null)}, ${esc(art.related || null)}, ${esc(nextSlug)},
     ${esc(art.cta)}, ${art.page},
     ${esc(JSON.stringify([]))}, ${esc(JSON.stringify(art.refs || []))},
     ${esc(calloutKind)},
     ${hasCallout ? esc(art.en.callout[0]) : "NULL"},
     ${hasCallout ? esc(art.pt.callout[0]) : "NULL"},
     ${hasCallout ? esc(art.en.callout[1]) : "NULL"},
     ${hasCallout ? esc(art.pt.callout[1]) : "NULL"},
     ${hasPageContent ? esc(JSON.stringify(art.en.pageText || [])) : "NULL"},
     ${hasPageContent ? esc(JSON.stringify(art.pt.pageText || [])) : "NULL"},
     ${esc(nowIso)}, ${esc(nowIso)})
    ON CONFLICT(slug, edition_slug) DO UPDATE SET
     revision = guide_article.revision + 1,
     category_id = excluded.category_id,
     title_en = excluded.title_en, title_pt = excluded.title_pt,
     summary_en = excluded.summary_en, summary_pt = excluded.summary_pt,
     keywords = excluded.keywords, related_slug = excluded.related_slug,
     next_slug = excluded.next_slug, action_id = excluded.action_id,
     aliases_json = excluded.aliases_json, source_ids_json = excluded.source_ids_json,
     callout_kind = excluded.callout_kind,
     callout_title_en = excluded.callout_title_en, callout_title_pt = excluded.callout_title_pt,
     callout_text_en = excluded.callout_text_en, callout_text_pt = excluded.callout_text_pt,
     page_content_en = excluded.page_content_en, page_content_pt = excluded.page_content_pt,
     updated_at_utc = excluded.updated_at_utc;`);

  // Body fragments (blocks)
  for (let i = 0; i < (art.en.blocks || []).length; i++) {
    const enBlock = art.en.blocks[i];
    const ptBlock = art.pt.blocks?.[i];
    if (!enBlock || !ptBlock) continue;
    totalFragments++;
    const fId = `${art.slug}-${edition}-${i}`;
    sql.push(`INSERT INTO guide_fragment
      (id, article_slug, edition_slug, sort_order, kind, status,
       heading_en, heading_pt, text_en, text_pt, source_ids_json)
      VALUES (${esc(fId)}, ${esc(art.slug)}, ${esc(edition)}, ${i}, 'practical', 'draft',
       ${esc(enBlock[0])}, ${esc(ptBlock[0])}, ${esc(enBlock[1])}, ${esc(ptBlock[1])}, '[]');`);
  }
}

// Import run record
const runId = `import-${Date.now()}`;
const finalReport = { ...report, fragmentsTotal: totalFragments };
sql.push(`INSERT INTO guide_import_run
  (id, edition_slug, source_hash, status, articles_count, categories_count,
   evidence_count, fragments_count, report_json, started_at_utc, finished_at_utc)
  VALUES (${esc(runId)}, ${esc(edition)}, ${esc(sourceHash)}, 'completed',
   ${articles.length}, ${categorySet.size}, ${sourceIds.length}, ${totalFragments},
   ${esc(JSON.stringify(finalReport))}, ${esc(nowIso)}, ${esc(nowIso)});`);

// ---------------------------------------------------------------------------
// Execute via wrangler d1
// ---------------------------------------------------------------------------

const fullSql = sql.join("\n");
const tempFile = join(kitDir, ".import-temp.sql");

import { writeFileSync, unlinkSync } from "node:fs";
writeFileSync(tempFile, fullSql);

try {
  console.log(`\nExecuting ${sql.length} SQL statements...`);
  execFileSync("npx", ["wrangler", "d1", "execute", "festpilot", "--local", "--file=" + tempFile], {
    cwd: join(import.meta.url.replace("file://", ""), "..", ".."),
    encoding: "utf8",
    stdio: "inherit",
  });
  console.log("\n✓ Import completed successfully");
  console.log(`  Articles: ${articles.length}, Categories: ${categorySet.size}, Sources: ${sourceIds.length}, Fragments: ${totalFragments}`);
} finally {
  try { unlinkSync(tempFile); } catch {}
}
