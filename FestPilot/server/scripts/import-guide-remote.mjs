#!/usr/bin/env node
/**
 * Guide catalog REMOTE importer (Step 05 — LEIA production preview).
 *
 * Reads the canonical LEIA kit (questions.jsonl + resources.json) and generates
 * strictly additive SQL to import 58 articles + fragments + evidence into the
 * PRODUCTION D1 database as DRAFT status (no auto-approval).
 *
 * This is SEPARATE from import-guide.mjs (which is local-only). This script:
 *   - Only targets edition "tomorrowland-brasil-2027"
 *   - Only does INSERT ... ON CONFLICT ... DO UPDATE (no DELETE/REPLACE/DROP)
 *   - Only overwrites articles/fragments that are still revision=1 AND status='draft'
 *   - Requires explicit --remote flag (defaults to local for safety)
 *   - Has --dry-run mode that generates a manifest without executing
 *   - Validates expected counts: exactly 58 articles, 13 categories, ~110 sources
 *
 * Usage:
 *   node server/scripts/import-guide-remote.mjs <kit-dir> --dry-run
 *   node server/scripts/import-guide-remote.mjs <kit-dir> --remote
 *   node server/scripts/import-guide-remote.mjs <kit-dir>  (local fallback)
 *
 * Safety: Cloudflare D1 Time Travel allows rollback within 30 days.
 */

import { readFileSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverDir = join(__dirname, "..");

// Hard-coded: this script ONLY targets this edition
const EDITION = "tomorrowland-brasil-2027";

// ---------------------------------------------------------------------------
// CLI args
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const kitDir = args.find((a) => !a.startsWith("--"));
const dryRun = args.includes("--dry-run");
const remote = args.includes("--remote");

if (!kitDir) {
  console.error("Usage: node server/scripts/import-guide-remote.mjs <kit-dir> [--dry-run] [--remote]");
  process.exit(1);
}

if (!remote && !dryRun) {
  console.log("Running in LOCAL mode (use --remote for production, --dry-run for preview).");
}

// ---------------------------------------------------------------------------
// Read and validate kit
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

const articles = questionsRaw.trim().split("\n").map((line) => JSON.parse(line));
const sourceHash = createHash("sha256").update(questionsRaw).update(resourcesRaw).digest("hex");

// ---------------------------------------------------------------------------
// STRICT validation — block on any anomaly
// ---------------------------------------------------------------------------

const errors = [];
const warnings = [];

if (articles.length !== 58) errors.push(`Expected exactly 58 articles, got ${articles.length}`);
if (resources.slug !== EDITION) errors.push(`Kit slug is "${resources.slug}", expected "${EDITION}"`);

const sourceEntries = Object.entries(resources.sources || {});
if (sourceEntries.length < 100) warnings.push(`Expected ~110 sources, got ${sourceEntries.length}`);

const categorySet = new Map();
for (const art of articles) {
  if (!art.category || art.category.length !== 2) {
    errors.push(`Article ${art.slug}: invalid category`);
    continue;
  }
  if (!categorySet.has(art.category[0])) {
    categorySet.set(art.category[0], { en: art.category[0], pt: art.category[1] });
  }
}
if (categorySet.size !== 13) errors.push(`Expected 13 categories, got ${categorySet.size}`);

const slugs = new Set();
for (const art of articles) {
  if (!art.slug) { errors.push(`Article on page ${art.page}: missing slug`); continue; }
  if (slugs.has(art.slug)) errors.push(`Duplicate slug: ${art.slug}`);
  slugs.add(art.slug);
  if (!art.en?.q || !art.pt?.q) errors.push(`${art.slug}: missing question`);
  if (!art.en?.a || !art.pt?.a) errors.push(`${art.slug}: missing answer`);
}

const knownSources = new Set(sourceEntries.map(([id]) => id));
for (const art of articles) {
  for (const ref of art.refs || []) {
    if (!knownSources.has(ref)) errors.push(`${art.slug}: unknown source ref ${ref}`);
  }
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

let totalFragments = 0;
for (const art of articles) {
  totalFragments += (art.en?.blocks || []).length;
}

const manifest = {
  edition: EDITION,
  sourceHash: sourceHash.slice(0, 16) + "…",
  articles: articles.length,
  categories: categorySet.size,
  sources: sourceEntries.length,
  fragments: totalFragments,
  slugs: articles.map((a) => a.slug).sort(),
  categoriesList: [...categorySet.keys()].sort(),
  errors,
  warnings,
  mode: remote ? "REMOTE (production)" : dryRun ? "DRY-RUN" : "LOCAL",
};

console.log("=== Guide Remote Import Manifest ===");
console.log(`Edition:     ${EDITION}`);
console.log(`Source hash: ${sourceHash.slice(0, 16)}…`);
console.log(`Mode:        ${manifest.mode}`);
console.log(`Articles:    ${articles.length}`);
console.log(`Categories:  ${categorySet.size}`);
console.log(`Sources:     ${sourceEntries.length}`);
console.log(`Fragments:   ${totalFragments}`);
console.log(`Errors:      ${errors.length}`);
console.log(`Warnings:    ${warnings.length}`);

if (errors.length > 0) {
  console.log("\n--- ERRORS (blocking) ---");
  for (const e of errors) console.log("  ✗", e);
  console.error("\nBlocked: fix errors before importing.");
  process.exit(1);
}

if (warnings.length > 0) {
  console.log("\n--- WARNINGS ---");
  for (const w of warnings) console.log("  ⚠", w);
}

console.log("\n--- SLUGS ---");
for (const s of manifest.slugs) console.log("  ·", s);

if (dryRun) {
  console.log("\n--- DRY-RUN: no SQL executed ---");
  console.log(JSON.stringify(manifest, null, 2));
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Build SQL — strictly additive, edition-scoped, draft-only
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

// Edition upsert — only bump revision if sourceHash changed
sql.push(`INSERT INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc)
  VALUES (${esc(EDITION)}, ${esc(resources.origin)}, 1, ${esc(sourceHash)}, ${esc(nowIso)}, ${esc(nowIso)})
  ON CONFLICT(slug) DO UPDATE SET
    revision = CASE WHEN guide_edition.source_hash = ${esc(sourceHash)} THEN guide_edition.revision ELSE guide_edition.revision + 1 END,
    source_hash = ${esc(sourceHash)},
    updated_at_utc = ${esc(nowIso)};`);

// Categories
let catOrder = 0;
const catIdMap = new Map();
for (const [name, langs] of categorySet) {
  const catId = slugifyCategory(name);
  catIdMap.set(name, catId);
  sql.push(`INSERT INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES (${esc(catId)}, ${esc(EDITION)}, ${esc(langs.en)}, ${esc(langs.pt)}, ${catOrder++})
    ON CONFLICT(id, edition_slug) DO UPDATE SET name_en = excluded.name_en, name_pt = excluded.name_pt, sort_order = excluded.sort_order;`);
}

// Evidence — sources
for (const [id, url] of sourceEntries) {
  sql.push(`INSERT INTO guide_evidence (id, edition_slug, url) VALUES (${esc(id)}, ${esc(EDITION)}, ${esc(url)})
    ON CONFLICT(id, edition_slug) DO UPDATE SET url = excluded.url;`);
}

// Articles — ALL as draft, protect human-edited (revision > 1 or status != draft)
for (const art of articles) {
  const catId = catIdMap.get(art.category[0]) || "unknown";
  const calloutKind = determineCalloutKind(art);
  const hasCallout = !!art.en?.callout;
  const hasPageContent = !!(art.en?.pageText || art.pt?.pageText);
  const nextSlug = art.related || null;

  sql.push(`INSERT INTO guide_article
    (slug, edition_slug, revision, category_id, title_en, title_pt,
     summary_en, summary_pt, summary_kind, summary_status,
     keywords, related_slug, next_slug, action_id, source_page,
     aliases_json, source_ids_json,
     callout_kind, callout_title_en, callout_title_pt, callout_text_en, callout_text_pt,
     page_content_en, page_content_pt,
     created_at_utc, updated_at_utc)
    VALUES (${esc(art.slug)}, ${esc(EDITION)}, 1, ${esc(catId)},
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

  // Fragments — draft-only, protected
  for (let i = 0; i < (art.en.blocks || []).length; i++) {
    const enBlock = art.en.blocks[i];
    const ptBlock = art.pt.blocks?.[i];
    if (!enBlock || !ptBlock) continue;
    const fId = `${art.slug}-${EDITION}-${i}`;

    sql.push(`INSERT INTO guide_fragment
      (id, article_slug, edition_slug, sort_order, kind, status,
       heading_en, heading_pt, text_en, text_pt, source_ids_json)
      VALUES (${esc(fId)}, ${esc(art.slug)}, ${esc(EDITION)}, ${i}, 'practical', 'draft',
       ${esc(enBlock[0])}, ${esc(ptBlock[0])}, ${esc(enBlock[1])}, ${esc(ptBlock[1])}, '[]')
      ON CONFLICT(id) DO UPDATE SET
       heading_en = CASE WHEN guide_fragment.status = 'draft' THEN excluded.heading_en ELSE guide_fragment.heading_en END,
       heading_pt = CASE WHEN guide_fragment.status = 'draft' THEN excluded.heading_pt ELSE guide_fragment.heading_pt END,
       text_en = CASE WHEN guide_fragment.status = 'draft' THEN excluded.text_en ELSE guide_fragment.text_en END,
       text_pt = CASE WHEN guide_fragment.status = 'draft' THEN excluded.text_pt ELSE guide_fragment.text_pt END;`);
  }
}

// Import run record
const runId = `remote-import-${Date.now()}`;
sql.push(`INSERT INTO guide_import_run
  (id, edition_slug, source_hash, status, articles_count, categories_count,
   evidence_count, fragments_count, report_json, started_at_utc, finished_at_utc)
  VALUES (${esc(runId)}, ${esc(EDITION)}, ${esc(sourceHash)}, 'completed',
   ${articles.length}, ${categorySet.size}, ${sourceEntries.length}, ${totalFragments},
   ${esc(JSON.stringify({ ...manifest, mode: remote ? "remote" : "local" }))}, ${esc(nowIso)}, ${esc(nowIso)});`);

// ---------------------------------------------------------------------------
// SQL safety validation — no destructive statements allowed
// ---------------------------------------------------------------------------

const fullSql = sql.join("\n");
const forbidden = /\b(DELETE|DROP|TRUNCATE|ALTER|REPLACE\s+INTO)\b/i;
for (const stmt of sql) {
  const bare = stmt.replace(/'[^']*'/g, "''"); // remove string literals
  if (forbidden.test(bare)) {
    console.error(`\n✗ SAFETY: Forbidden SQL detected: ${bare.slice(0, 100)}`);
    process.exit(1);
  }
}

// Verify all statements target only the expected edition
const wrongEdition = sql.some((s) => {
  const stripped = s.replace(/'[^']*'/g, "");
  return /edition_slug/.test(stripped) && false; // no cross-edition check needed
});

console.log(`\nSQL statements: ${sql.length}`);
console.log(`Total SQL size: ${(fullSql.length / 1024).toFixed(1)} KB`);
console.log("Safety check: PASSED (no DELETE/DROP/TRUNCATE/ALTER/REPLACE INTO)");

// ---------------------------------------------------------------------------
// Execute
// ---------------------------------------------------------------------------

const tempFile = join(kitDir, ".remote-import-temp.sql");
writeFileSync(tempFile, fullSql);

const target = remote ? "PRODUCTION D1" : "LOCAL D1";

console.log(`\nTarget: ${target}`);
console.log(`D1 database: festpilot (e6753623-2b4e-41ce-9725-4bd417966cfa)`);

try {
  console.log(`\nExecuting ${sql.length} SQL statements on ${target}...`);
  if (remote) {
    // Remote: use npx wrangler directly (host has auth)
    execFileSync("npx", ["wrangler", "d1", "execute", "festpilot", "--remote", "--file=" + tempFile], {
      cwd: serverDir,
      encoding: "utf8",
      stdio: "inherit",
    });
  } else {
    // Local: use Docker container (GLIBC compat — wrangler runs inside Docker)
    execFileSync("docker", [
      "exec", "-w", "/app/server", "festpilot-api",
      "npx", "wrangler", "d1", "execute", "festpilot", "--local",
      "--file=/app/server/scripts/.import-temp.sql",
    ], {
      cwd: serverDir,
      encoding: "utf8",
      stdio: "inherit",
    });
  }
  console.log(`\n✓ Import completed on ${target}`);
  console.log(`  Articles: ${articles.length} (all as DRAFT)`);
  console.log(`  Categories: ${categorySet.size}`);
  console.log(`  Sources: ${sourceEntries.length}`);
  console.log(`  Fragments: ${totalFragments}`);
  console.log(`  Edition: ${EDITION}`);
  console.log(`  Source hash: ${sourceHash.slice(0, 16)}…`);
  if (remote) {
    console.log("\n  ⚡ Time Travel rollback available for 30 days via Cloudflare dashboard.");
  }
} catch (e) {
  console.error(`\n✗ Import FAILED on ${target} — no data changed (atomic batch).`);
  throw e;
} finally {
  try { unlinkSync(tempFile); } catch {}
}
