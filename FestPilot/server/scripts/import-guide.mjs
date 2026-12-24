#!/usr/bin/env node
/**
 * Guide catalog importer (Step 04 — LEIA).
 *
 * Reads questions.jsonl + resources.json from the LEIA kit and populates
 * the guide tables in D1 (local only). Reproducible, no network, idempotent.
 *
 * Idempotency rules:
 *   1. If sourceHash matches the last completed import → skip entirely (no-op).
 *   2. Articles with revision > 1 or summary_status ≠ "draft" are NEVER overwritten
 *      (human-edited or already reviewed/approved) — logged as conflicts.
 *   3. Fragments with status ≠ "draft" are NEVER overwritten — logged as conflicts.
 *   4. Identical data with identical sourceHash → no revision bump, no timestamp change.
 *   5. All writes are batched in a single --file call. D1 wrangler --file is atomic
 *      for a single batch (all succeed or none).
 *
 * Usage:
 *   node server/scripts/import-guide.mjs <kit-dir> [--preview] [--edition=slug] [--force]
 *
 * Requires: wrangler d1 migrations applied locally (`npm run db:migrate:local`).
 * NEVER use --remote. This script writes to LOCAL D1 only.
 */

import { readFileSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverDir = join(__dirname, "..");

// ---------------------------------------------------------------------------
// CLI args
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const kitDir = args.find((a) => !a.startsWith("--"));
const preview = args.includes("--preview");
const force = args.includes("--force");
const editionArg = args.find((a) => a.startsWith("--edition="));
const editionSlug = editionArg ? editionArg.split("=")[1] : null;

if (!kitDir) {
  console.error("Usage: node server/scripts/import-guide.mjs <kit-dir> [--preview] [--edition=slug] [--force]");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Read kit files
// ---------------------------------------------------------------------------

const questionsPath = join(kitDir, "questions.jsonl");
const resourcesPath = join(kitDir, "resources.json");

if (!existsSync(questionsPath) || !existsPath(resourcesPath)) {
  console.error("Kit files not found:", questionsPath, resourcesPath);
  process.exit(1);
}

function existsPath(p) { return existsSync(p); }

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
// Check last import sourceHash (skip if identical)
// ---------------------------------------------------------------------------

if (!force) {
  try {
    const checkResult = execFileSync("npx", [
      "wrangler", "d1", "execute", "festpilot", "--local", "--json",
      `--command=SELECT source_hash FROM guide_import_run WHERE edition_slug = '${edition}' AND status = 'completed' ORDER BY finished_at_utc DESC LIMIT 1`,
    ], { cwd: serverDir, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

    const parsed = JSON.parse(checkResult);
    const lastHash = parsed?.[0]?.results?.[0]?.source_hash;
    if (lastHash === sourceHash) {
      console.log("=== Import skipped ===");
      console.log(`Source hash unchanged (${sourceHash.slice(0, 16)}…). Use --force to reimport.`);
      process.exit(0);
    }
  } catch {
    // Table may not exist yet or other error — proceed with import
  }
}

// ---------------------------------------------------------------------------
// Check existing article/fragment states for conflict detection
// ---------------------------------------------------------------------------

let existingArticles = new Map();
let existingFragments = new Map();

try {
  const artResult = execFileSync("npx", [
    "wrangler", "d1", "execute", "festpilot", "--local", "--json",
    `--command=SELECT slug, revision, summary_status FROM guide_article WHERE edition_slug = '${edition}'`,
  ], { cwd: serverDir, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  const artParsed = JSON.parse(artResult);
  for (const row of artParsed?.[0]?.results || []) {
    existingArticles.set(row.slug, { revision: row.revision, status: row.summary_status });
  }
} catch {}

try {
  const fragResult = execFileSync("npx", [
    "wrangler", "d1", "execute", "festpilot", "--local", "--json",
    `--command=SELECT id, status FROM guide_fragment WHERE edition_slug = '${edition}'`,
  ], { cwd: serverDir, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  const fragParsed = JSON.parse(fragResult);
  for (const row of fragParsed?.[0]?.results || []) {
    existingFragments.set(row.id, row.status);
  }
} catch {}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const errors = [];
const warnings = [];

if (articles.length !== 58) errors.push(`Expected 58 articles, got ${articles.length}`);

const sourceIds = Object.keys(resources.sources || {});
if (sourceIds.length < 100) warnings.push(`Expected ~110 sources, got ${sourceIds.length}`);

const categorySet = new Map();
for (const art of articles) {
  if (!art.category || art.category.length !== 2) { errors.push(`Article ${art.slug}: invalid category`); continue; }
  if (!categorySet.has(art.category[0])) categorySet.set(art.category[0], { en: art.category[0], pt: art.category[1] });
}
if (categorySet.size !== 13) warnings.push(`Expected 13 categories, got ${categorySet.size}`);

const slugs = new Set();
for (const art of articles) {
  if (!art.slug) { errors.push(`Article on page ${art.page}: missing slug`); continue; }
  if (slugs.has(art.slug)) errors.push(`Duplicate slug: ${art.slug}`);
  slugs.add(art.slug);
}

for (const art of articles) {
  if (!art.en?.q || !art.pt?.q) errors.push(`${art.slug}: missing question`);
  if (!art.en?.a || !art.pt?.a) errors.push(`${art.slug}: missing answer`);
  if (art.en?.blocks?.length !== art.pt?.blocks?.length) warnings.push(`${art.slug}: EN/PT block count mismatch`);
}

const knownSources = new Set(sourceIds);
for (const art of articles) {
  for (const ref of art.refs || []) {
    if (!knownSources.has(ref)) errors.push(`${art.slug}: unknown source ref ${ref}`);
  }
}

for (const art of articles) {
  if (art.related && !slugs.has(art.related)) warnings.push(`${art.slug}: related slug "${art.related}" not found`);
}

const validActions = new Set(["check", "choice", "ride", "route", "offline", "weather", "budget", "music", "squad", "map", "source", "phrases", "help"]);
for (const art of articles) {
  if (!validActions.has(art.cta)) warnings.push(`${art.slug}: unknown action "${art.cta}"`);
}

const specialPages = articles.filter((a) => a.en?.pageText || a.pt?.pageText);
const toolPages = Object.keys(resources.tools || {});

// ---------------------------------------------------------------------------
// Conflict detection
// ---------------------------------------------------------------------------

const conflicts = [];
const skippedArticles = new Set();

for (const art of articles) {
  const existing = existingArticles.get(art.slug);
  if (existing) {
    const isHumanEdited = existing.revision > 1;
    const isNotDraft = existing.status !== "draft";
    if (isHumanEdited || isNotDraft) {
      conflicts.push({
        type: "article",
        slug: art.slug,
        reason: isHumanEdited ? `revision=${existing.revision} (human-edited)` : `status=${existing.status} (not draft)`,
        action: "preserved",
      });
      skippedArticles.add(art.slug);
    }
  }
}

let totalFragments = 0;
let skippedFragmentCount = 0;
for (const art of articles) {
  for (let i = 0; i < (art.en.blocks || []).length; i++) {
    totalFragments++;
    const fId = `${art.slug}-${edition}-${i}`;
    const existingStatus = existingFragments.get(fId);
    if (existingStatus && existingStatus !== "draft") {
      conflicts.push({
        type: "fragment",
        id: fId,
        articleSlug: art.slug,
        reason: `status=${existingStatus} (not draft)`,
        action: "preserved",
      });
      skippedFragmentCount++;
    }
  }
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

const report = {
  edition, sourceHash,
  articlesTotal: articles.length,
  categoriesTotal: categorySet.size,
  sourcesTotal: sourceIds.length,
  specialPagesTotal: specialPages.length,
  toolPagesTotal: toolPages.length,
  fragmentsTotal: totalFragments,
  conflictsTotal: conflicts.length,
  skippedArticles: skippedArticles.size,
  skippedFragments: skippedFragmentCount,
  enVersions: articles.length,
  ptVersions: articles.length,
  totalLanguageVersions: articles.length * 2,
  errors, warnings, conflicts,
  slugs: articles.map((a) => a.slug).sort(),
  categoriesList: [...categorySet.keys()].sort(),
};

console.log("=== Guide Import Report ===");
console.log(`Edition:            ${edition}`);
console.log(`Source hash:        ${sourceHash.slice(0, 16)}…`);
console.log(`Articles:           ${articles.length} (${articles.length * 2} lang versions)`);
console.log(`Categories:         ${categorySet.size}`);
console.log(`Sources:            ${sourceIds.length}`);
console.log(`Special pages:      ${specialPages.length}`);
console.log(`Tool pages:         ${toolPages.length}`);
console.log(`Fragments:          ${totalFragments}`);
console.log(`Conflicts:          ${conflicts.length} (articles: ${skippedArticles.size}, fragments: ${skippedFragmentCount})`);
console.log(`Errors:             ${errors.length}`);
console.log(`Warnings:           ${warnings.length}`);

if (errors.length > 0) {
  console.log("\n--- ERRORS ---");
  for (const e of errors) console.log("  ✗", e);
  console.error("\nBlocked: fix errors before importing.");
  process.exit(1);
}

if (warnings.length > 0) {
  console.log("\n--- WARNINGS ---");
  for (const w of warnings) console.log("  ⚠", w);
}

if (conflicts.length > 0) {
  console.log("\n--- CONFLICTS (preserved, not overwritten) ---");
  for (const c of conflicts) console.log(`  ⊘ ${c.type} ${c.slug || c.id}: ${c.reason} → ${c.action}`);
}

if (preview) {
  console.log("\n--- PREVIEW MODE (no changes written) ---");
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Build SQL — idempotent upserts, status-aware protection
// ---------------------------------------------------------------------------

function esc(v) {
  if (v === null || v === undefined) return "NULL";
  return "'" + String(v).replace(/'/g, "''") + "'";
}

function slugifyCategory(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function determineCalloutKind(art) {
  if (!art.en?.callout) return null;
  const title = (art.en.callout[0] || "").toLowerCase();
  if (title.startsWith("my ") || title.startsWith("minha ") || title.startsWith("meu ")) return "julio";
  return "practical";
}

const nowIso = new Date().toISOString();
const sql = [];

// Edition upsert — only bump revision if sourceHash actually changed
sql.push(`INSERT INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc)
  VALUES (${esc(edition)}, ${esc(resources.origin)}, 1, ${esc(sourceHash)}, ${esc(nowIso)}, ${esc(nowIso)})
  ON CONFLICT(slug) DO UPDATE SET
    revision = CASE WHEN guide_edition.source_hash = ${esc(sourceHash)} THEN guide_edition.revision ELSE guide_edition.revision + 1 END,
    source_hash = ${esc(sourceHash)},
    updated_at_utc = ${esc(nowIso)};`);

// Categories — upsert each
let catOrder = 0;
const catIdMap = new Map();
for (const [name, langs] of categorySet) {
  const catId = slugifyCategory(name);
  catIdMap.set(name, catId);
  sql.push(`INSERT INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES (${esc(catId)}, ${esc(edition)}, ${esc(langs.en)}, ${esc(langs.pt)}, ${catOrder++})
    ON CONFLICT(id, edition_slug) DO UPDATE SET name_en = excluded.name_en, name_pt = excluded.name_pt, sort_order = excluded.sort_order;`);
}

// Evidence — upsert each source
for (const [id, url] of Object.entries(resources.sources || {})) {
  sql.push(`INSERT INTO guide_evidence (id, edition_slug, url) VALUES (${esc(id)}, ${esc(edition)}, ${esc(url)})
    ON CONFLICT(id, edition_slug) DO UPDATE SET url = excluded.url;`);
}

// Articles — skip if human-edited (revision > 1) or non-draft status
let importedArticleCount = 0;
for (const art of articles) {
  if (skippedArticles.has(art.slug)) continue;

  importedArticleCount++;
  const catId = catIdMap.get(art.category[0]) || "unknown";
  const calloutKind = determineCalloutKind(art);
  const hasCallout = !!art.en?.callout;
  const hasPageContent = !!(art.en?.pageText || art.pt?.pageText);
  const nextSlug = art.related || null;

  // Insert as draft. ON CONFLICT: only update if still draft AND revision <= 1.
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
     category_id = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.category_id ELSE guide_article.category_id END,
     title_en = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.title_en ELSE guide_article.title_en END,
     title_pt = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.title_pt ELSE guide_article.title_pt END,
     summary_en = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.summary_en ELSE guide_article.summary_en END,
     summary_pt = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.summary_pt ELSE guide_article.summary_pt END,
     keywords = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.keywords ELSE guide_article.keywords END,
     related_slug = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.related_slug ELSE guide_article.related_slug END,
     next_slug = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.next_slug ELSE guide_article.next_slug END,
     action_id = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.action_id ELSE guide_article.action_id END,
     aliases_json = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.aliases_json ELSE guide_article.aliases_json END,
     source_ids_json = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.source_ids_json ELSE guide_article.source_ids_json END,
     callout_kind = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.callout_kind ELSE guide_article.callout_kind END,
     callout_title_en = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.callout_title_en ELSE guide_article.callout_title_en END,
     callout_title_pt = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.callout_title_pt ELSE guide_article.callout_title_pt END,
     callout_text_en = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.callout_text_en ELSE guide_article.callout_text_en END,
     callout_text_pt = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.callout_text_pt ELSE guide_article.callout_text_pt END,
     page_content_en = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.page_content_en ELSE guide_article.page_content_en END,
     page_content_pt = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.page_content_pt ELSE guide_article.page_content_pt END,
     updated_at_utc = CASE WHEN guide_article.revision <= 1 AND guide_article.summary_status = 'draft' THEN excluded.updated_at_utc ELSE guide_article.updated_at_utc END;`);

  // Fragments — skip if status ≠ draft (reviewed/approved by human)
  for (let i = 0; i < (art.en.blocks || []).length; i++) {
    const enBlock = art.en.blocks[i];
    const ptBlock = art.pt.blocks?.[i];
    if (!enBlock || !ptBlock) continue;
    const fId = `${art.slug}-${edition}-${i}`;
    const existingStatus = existingFragments.get(fId);
    if (existingStatus && existingStatus !== "draft") continue;

    sql.push(`INSERT INTO guide_fragment
      (id, article_slug, edition_slug, sort_order, kind, status,
       heading_en, heading_pt, text_en, text_pt, source_ids_json)
      VALUES (${esc(fId)}, ${esc(art.slug)}, ${esc(edition)}, ${i}, 'practical', 'draft',
       ${esc(enBlock[0])}, ${esc(ptBlock[0])}, ${esc(enBlock[1])}, ${esc(ptBlock[1])}, '[]')
      ON CONFLICT(id) DO UPDATE SET
       heading_en = CASE WHEN guide_fragment.status = 'draft' THEN excluded.heading_en ELSE guide_fragment.heading_en END,
       heading_pt = CASE WHEN guide_fragment.status = 'draft' THEN excluded.heading_pt ELSE guide_fragment.heading_pt END,
       text_en = CASE WHEN guide_fragment.status = 'draft' THEN excluded.text_en ELSE guide_fragment.text_en END,
       text_pt = CASE WHEN guide_fragment.status = 'draft' THEN excluded.text_pt ELSE guide_fragment.text_pt END;`);
  }
}

// Import run record
const runId = `import-${Date.now()}`;
const finalReport = { ...report, importedArticleCount };
sql.push(`INSERT INTO guide_import_run
  (id, edition_slug, source_hash, status, articles_count, categories_count,
   evidence_count, fragments_count, report_json, started_at_utc, finished_at_utc)
  VALUES (${esc(runId)}, ${esc(edition)}, ${esc(sourceHash)}, 'completed',
   ${articles.length}, ${categorySet.size}, ${sourceIds.length}, ${totalFragments},
   ${esc(JSON.stringify(finalReport))}, ${esc(nowIso)}, ${esc(nowIso)});`);

// ---------------------------------------------------------------------------
// Execute via wrangler d1 — LOCAL ONLY (--file is atomic batch)
// ---------------------------------------------------------------------------

const fullSql = sql.join("\n");
const tempFile = join(kitDir, ".import-temp.sql");

writeFileSync(tempFile, fullSql);

try {
  console.log(`\nExecuting ${sql.length} SQL statements (atomic batch)...`);
  execFileSync("npx", ["wrangler", "d1", "execute", "festpilot", "--local", "--file=" + tempFile], {
    cwd: serverDir,
    encoding: "utf8",
    stdio: "inherit",
  });
  console.log("\n✓ Import completed successfully");
  console.log(`  Articles imported: ${importedArticleCount}/${articles.length}`);
  console.log(`  Categories: ${categorySet.size}`);
  console.log(`  Sources: ${sourceIds.length}`);
  console.log(`  Fragments: ${totalFragments - skippedFragmentCount}/${totalFragments}`);
  console.log(`  Language versions: ${articles.length * 2} (${articles.length} EN + ${articles.length} PT)`);
  if (conflicts.length > 0) {
    console.log(`  Conflicts preserved: ${conflicts.length}`);
    for (const c of conflicts) console.log(`    ⊘ ${c.type} ${c.slug || c.id}: ${c.reason}`);
  }
} catch (e) {
  console.error("\n✗ Import FAILED — no data changed (atomic batch).");
  throw e;
} finally {
  try { unlinkSync(tempFile); } catch {}
}
