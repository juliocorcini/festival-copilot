/**
 * Playwright global setup: discover the local API's festival and weekend IDs so the
 * E2E specs can seed localStorage with the correct IDs.
 *
 * This runs once before all tests and writes the IDs to a JSON file that the shared
 * fixtures.js imports. Zero network calls to production — only the local test API.
 *
 * Festival B (a minimal test fixture for edition-switch E2E) is seeded into the local
 * D1 via `docker exec … wrangler d1 execute --local` when it's missing, so the edition
 * switch spec can exercise a real two-festival switch.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const IDS_FILE = path.join(here, ".test-ids.json");

const FALLBACK = { festivalId: "x", w1: "", w2: "", festivalB: "", festivalBw1: "", festivalBrasil: "", festivalBrasilSlug: "", festivalBrasilW1: "" };

/**
 * Seed a minimal "Festival B" into the local D1 for the edition-switch E2E spec.
 * Uses INSERT OR IGNORE so it's idempotent across runs.
 */
function seedFestivalB() {
  const sql = [
    `INSERT OR IGNORE INTO festival (id, name, slug, timezone, created_at_utc, with_timetable) VALUES ('e2e-fest-b', 'Rock in Rio Test', 'rock-in-rio-test', 'America/Sao_Paulo', '2026-01-01T00:00:00Z', 1)`,
    `INSERT OR IGNORE INTO weekend (id, festival_id, name, start_date, end_date) VALUES ('e2e-wkd-b1', 'e2e-fest-b', 'W1', '2026-10-01 12:00', '2026-10-03 06:00')`,
    `INSERT OR IGNORE INTO stage (id, festival_id, source_stage_id, name, sort_order) VALUES ('e2e-stg-b1', 'e2e-fest-b', 'e2e-stg-b1', 'Palco Mundo', 0)`,
    `INSERT OR IGNORE INTO artist (id, source_artist_id, name, image_url, socials) VALUES ('e2e-art-b1', 'e2e-art-b1', 'Artist Xanadu', null, null), ('e2e-art-b2', 'e2e-art-b2', 'Artist Ypsilon', null, null), ('e2e-art-b3', 'e2e-art-b3', 'Artist Zephyr', null, null)`,
    `INSERT OR IGNORE INTO performance (id, festival_id, weekend_id, stage_id, source_performance_id, name, day, date_local, start_at_utc, end_at_utc, raw_start_time, raw_end_time, is_placeholder, active, source_hash, last_imported_at_utc) VALUES ('e2e-perf-b1', 'e2e-fest-b', 'e2e-wkd-b1', 'e2e-stg-b1', 'e2e-perf-b1', 'Artist Xanadu', 'THURSDAY', '2026-10-01', '2026-10-01T18:00:00Z', '2026-10-01T19:30:00Z', '2026-10-01T15:00-03:00', '2026-10-01T16:30-03:00', 0, 1, null, null), ('e2e-perf-b2', 'e2e-fest-b', 'e2e-wkd-b1', 'e2e-stg-b1', 'e2e-perf-b2', 'Artist Ypsilon', 'THURSDAY', '2026-10-01', '2026-10-01T20:00:00Z', '2026-10-01T21:30:00Z', '2026-10-01T17:00-03:00', '2026-10-01T18:30-03:00', 0, 1, null, null), ('e2e-perf-b3', 'e2e-fest-b', 'e2e-wkd-b1', 'e2e-stg-b1', 'e2e-perf-b3', 'Artist Zephyr', 'FRIDAY', '2026-10-02', '2026-10-02T18:00:00Z', '2026-10-02T19:30:00Z', '2026-10-02T15:00-03:00', '2026-10-02T16:30-03:00', 0, 1, null, null)`,
    `INSERT OR IGNORE INTO performance_artist (performance_id, artist_id, sort_order) VALUES ('e2e-perf-b1', 'e2e-art-b1', 0), ('e2e-perf-b2', 'e2e-art-b2', 0), ('e2e-perf-b3', 'e2e-art-b3', 0)`,
    `INSERT OR IGNORE INTO lineup_revision (festival_id, revision, updated_at_utc) VALUES ('e2e-fest-b', 1, '2026-01-01T00:00:00Z')`,
  ].join("; ");

  try {
    execSync(
      `docker exec -w /app/server festpilot-api npx wrangler d1 execute festpilot --local --command="${sql.replace(/"/g, '\\"')}"`,
      { stdio: "pipe", timeout: 15_000 },
    );
    console.log("[global-setup] Festival B seeded (or already present)");
  } catch (err) {
    console.warn(`[global-setup] Could not seed Festival B: ${err.message}`);
  }
}

/**
 * Seed a synthetic APPROVED guide article for the test-festival edition.
 * Required by entry.spec.js L115 (guide-article-getting-started testid).
 * The public guide API only returns articles with summary_status = 'approved'.
 */
function seedGuideTestFestival() {
  const sql = [
    `INSERT OR IGNORE INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc) VALUES ('test-festival', 'e2e-seed', 1, 'e2e-fixture', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`,
    `INSERT OR IGNORE INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES ('getting-started', 'test-festival', 'Getting Started', 'Primeiros Passos', 0)`,
    `INSERT OR IGNORE INTO guide_article (slug, edition_slug, revision, category_id, title_en, title_pt, summary_en, summary_pt, summary_kind, summary_status, keywords, action_id, source_page, aliases_json, source_ids_json, created_at_utc, updated_at_utc) VALUES ('getting-started', 'test-festival', 1, 'getting-started', 'Getting started at the festival', 'Começando no festival', 'Welcome to the festival guide!', 'Bem-vindo ao guia do festival!', 'practical', 'approved', 'getting started,test', 'checklist', 1, '[]', '[]', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`,
    `INSERT OR IGNORE INTO guide_fragment (id, article_slug, edition_slug, sort_order, kind, status, heading_en, heading_pt, text_en, text_pt, source_ids_json) VALUES ('e2e-frag-gs-1', 'getting-started', 'test-festival', 0, 'practical', 'approved', 'Welcome', 'Bem-vindo', 'Welcome to the festival guide!', 'Bem-vindo ao guia do festival!', '[]')`,
  ].join("; ");

  try {
    execSync(
      `docker exec -w /app/server festpilot-api npx wrangler d1 execute festpilot --local --command="${sql.replace(/"/g, '\\"')}"`,
      { stdio: "pipe", timeout: 15_000 },
    );
    console.log("[global-setup] Guide test-festival seeded (or already present)");
  } catch (err) {
    console.warn(`[global-setup] Could not seed guide test-festival: ${err.message}`);
  }
}

/**
 * Seed a lineup-only Brasil festival (with_timetable=0) for E2E specs that test
 * lineup-only mode and guide navigation with an isolated edition.
 * Also seeds guide data: 1 approved synthetic + 58 KIT drafts for the edition.
 */
function seedFestivalBrasil() {
  // Festival + lineup data (with_timetable=0 triggers lineup_only mode)
  const festSql = [
    `INSERT OR IGNORE INTO festival (id, name, slug, timezone, created_at_utc, with_timetable) VALUES ('e2e-fest-brasil', 'E2E Brasil Lineup-Only', 'e2e-brasil-2027', 'America/Sao_Paulo', '2026-01-01T00:00:00Z', 0)`,
    `INSERT OR IGNORE INTO weekend (id, festival_id, name, start_date, end_date) VALUES ('e2e-wkd-br1', 'e2e-fest-brasil', 'W1', '2027-04-29 12:00', '2027-05-01 06:00')`,
    `INSERT OR IGNORE INTO stage (id, festival_id, source_stage_id, name, sort_order) VALUES ('e2e-stg-br1', 'e2e-fest-brasil', 'e2e-stg-br1', 'Mainstage', 0), ('e2e-stg-br2', 'e2e-fest-brasil', 'e2e-stg-br2', 'Freedom', 1)`,
    `INSERT OR IGNORE INTO artist (id, source_artist_id, name, image_url, socials) VALUES ('e2e-art-br1', 'e2e-art-br1', 'Alok', null, null), ('e2e-art-br2', 'e2e-art-br2', 'Vintage Culture', null, null), ('e2e-art-br3', 'e2e-art-br3', 'KVSH', null, null)`,
    `INSERT OR IGNORE INTO performance (id, festival_id, weekend_id, stage_id, source_performance_id, name, day, date_local, start_at_utc, end_at_utc, raw_start_time, raw_end_time, is_placeholder, active, source_hash, last_imported_at_utc) VALUES ('e2e-perf-br1', 'e2e-fest-brasil', 'e2e-wkd-br1', 'e2e-stg-br1', 'e2e-perf-br1', 'Alok', 'FRIDAY', '2027-04-29', '2027-04-29T22:00:00Z', '2027-04-29T23:30:00Z', '2027-04-29T19:00-03:00', '2027-04-29T20:30-03:00', 0, 1, null, null), ('e2e-perf-br2', 'e2e-fest-brasil', 'e2e-wkd-br1', 'e2e-stg-br2', 'e2e-perf-br2', 'Vintage Culture', 'FRIDAY', '2027-04-29', '2027-04-29T23:00:00Z', '2027-04-30T00:30:00Z', '2027-04-29T20:00-03:00', '2027-04-29T21:30-03:00', 0, 1, null, null), ('e2e-perf-br3', 'e2e-fest-brasil', 'e2e-wkd-br1', 'e2e-stg-br1', 'e2e-perf-br3', 'KVSH', 'SATURDAY', '2027-04-30', '2027-04-30T22:00:00Z', '2027-04-30T23:30:00Z', '2027-04-30T19:00-03:00', '2027-04-30T20:30-03:00', 0, 1, null, null)`,
    `INSERT OR IGNORE INTO performance_artist (performance_id, artist_id, sort_order) VALUES ('e2e-perf-br1', 'e2e-art-br1', 0), ('e2e-perf-br2', 'e2e-art-br2', 0), ('e2e-perf-br3', 'e2e-art-br3', 0)`,
    `INSERT OR IGNORE INTO lineup_revision (festival_id, revision, updated_at_utc) VALUES ('e2e-fest-brasil', 1, '2026-01-01T00:00:00Z')`,
  ].join("; ");

  try {
    execSync(
      `docker exec -w /app/server festpilot-api npx wrangler d1 execute festpilot --local --command="${festSql.replace(/"/g, '\\"')}"`,
      { stdio: "pipe", timeout: 15_000 },
    );
    console.log("[global-setup] Festival Brasil (lineup-only) seeded (or already present)");
  } catch (err) {
    console.warn(`[global-setup] Could not seed Festival Brasil: ${err.message}`);
  }
}

/**
 * Seed guide data for the e2e-brasil-2027 edition:
 * 1 synthetic approved article + 58 KIT slugs as DRAFT.
 * Used by guide-p0-local.spec.ts to verify draft/approved segregation.
 */
function seedGuideBrasil() {
  const NOW = "2026-01-01T00:00:00Z";
  const SLUG = "e2e-brasil-2027";
  const APPROVED_SLUG = "e2e-approved-guide-test";
  const KIT_DRAFT_SLUGS = [
    "last-entry", "visa", "offline", "location", "passes", "social", "comfort",
    "personalize", "esim", "cards", "atm", "plugs", "weather", "temperatures",
    "packing", "airport", "gru-paulista", "luz-transfer", "cgh-rail", "vcp",
    "metro-night", "metro-app", "luz-safety", "stay", "hotel-area", "shuttle",
    "gru-shuttle", "car", "sao-paulo", "tent-package", "tent-rental", "camp-arrival",
    "pitch", "gathering", "camp-morning", "allowed", "lockers", "pearls", "budget",
    "meals", "lineup", "meetup", "rest", "help", "day-one", "day-two", "shopping",
    "food", "dining", "phrases", "clubs", "laroc", "preparty", "tabs", "beach",
    "rio", "floripa", "northeast",
  ];

  const stmts = [];

  // Edition
  stmts.push(
    `INSERT OR IGNORE INTO guide_edition (slug, origin, revision, created_at_utc, updated_at_utc) VALUES ('${SLUG}', 'e2e-seed', 1, '${NOW}', '${NOW}')`,
  );

  // Categories
  stmts.push(
    `INSERT OR IGNORE INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES ('arrival-entry', '${SLUG}', 'Arrival & Entry', 'Chegada e Entrada', 0)`,
    `INSERT OR IGNORE INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES ('music-friends', '${SLUG}', 'Music & Friends', 'Música e Amigos', 1)`,
  );

  // Synthetic APPROVED article
  stmts.push(
    `INSERT OR IGNORE INTO guide_article (slug, edition_slug, revision, category_id, title_en, title_pt, summary_en, summary_pt, summary_kind, summary_status, keywords, action_id, source_page, aliases_json, source_ids_json, created_at_utc, updated_at_utc) VALUES ('${APPROVED_SLUG}', '${SLUG}', 1, 'arrival-entry', 'E2E Test Article', 'Artigo de Teste E2E', 'Synthetic approved article for E2E testing.', 'Artigo sintético aprovado para testes E2E.', 'practical', 'approved', 'e2e,test', 'read', 0, '[]', '[]', '${NOW}', '${NOW}')`,
  );
  stmts.push(
    `INSERT OR IGNORE INTO guide_fragment (id, article_slug, edition_slug, sort_order, kind, status, heading_en, heading_pt, text_en, text_pt, source_ids_json) VALUES ('e2e-frag-approved-0', '${APPROVED_SLUG}', '${SLUG}', 0, 'practical', 'approved', 'Test Heading', 'Título de Teste', 'This fragment verifies the guide renders approved content.', 'Este fragmento verifica que o guia renderiza conteúdo aprovado.', '[]')`,
  );

  // All 58 KIT slugs as DRAFT
  for (let i = 0; i < KIT_DRAFT_SLUGS.length; i++) {
    const slug = KIT_DRAFT_SLUGS[i];
    const catId = i < 20 ? "arrival-entry" : "music-friends";
    stmts.push(
      `INSERT OR IGNORE INTO guide_article (slug, edition_slug, revision, category_id, title_en, title_pt, summary_en, summary_pt, summary_kind, summary_status, keywords, action_id, source_page, aliases_json, source_ids_json, created_at_utc, updated_at_utc) VALUES ('${slug}', '${SLUG}', 1, '${catId}', 'Draft ${slug}', 'Rascunho ${slug}', 'Draft summary for ${slug}.', 'Resumo rascunho para ${slug}.', 'practical', 'draft', '${slug}', 'read', ${i + 1}, '[]', '[]', '${NOW}', '${NOW}')`,
    );
  }

  // Execute in batches via docker
  const batchSize = 20;
  for (let i = 0; i < stmts.length; i += batchSize) {
    const batch = stmts.slice(i, i + batchSize).join("; ");
    try {
      execSync(
        `docker exec -w /app/server festpilot-api npx wrangler d1 execute festpilot --local --command="${batch.replace(/"/g, '\\"')}"`,
        { stdio: "pipe", timeout: 15_000 },
      );
    } catch {
      // Best-effort: some statements may fail if tables missing.
    }
  }
  console.log("[global-setup] Guide e2e-brasil-2027 seeded (58 drafts + 1 approved)");
}

/**
 * Seed 5 approved guide articles for the tomorrowland-brasil-2028 edition.
 * Required by guide-e2e-public.spec.ts for cross-edition safety tests.
 */
function seedGuideBR28() {
  const NOW = "2026-01-01T00:00:00Z";
  const SLUG = "tomorrowland-brasil-2028";
  const articles = [
    { slug: "visa",    cat: "arrival-entry", titleEn: "Visa Requirements 2028", titlePt: "Requisitos de Visto 2028" },
    { slug: "packing", cat: "practical",     titleEn: "Packing List 2028",      titlePt: "Lista de Bagagem 2028" },
    { slug: "weather", cat: "arrival-entry", titleEn: "Weather 2028",           titlePt: "Clima 2028" },
    { slug: "lineup",  cat: "music-friends", titleEn: "Lineup 2028",            titlePt: "Line-up 2028" },
    { slug: "budget",  cat: "practical",     titleEn: "Budget 2028",            titlePt: "Orcamento 2028" },
  ];
  const stmts = [
    `INSERT OR IGNORE INTO guide_edition (slug, origin, revision, created_at_utc, updated_at_utc) VALUES ('${SLUG}', 'e2e-seed', 1, '${NOW}', '${NOW}')`,
    `INSERT OR IGNORE INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES ('arrival-entry', '${SLUG}', 'Arrival & Entry', 'Chegada e Entrada', 0)`,
    `INSERT OR IGNORE INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES ('practical', '${SLUG}', 'Practical Info', 'Informacoes Praticas', 1)`,
    `INSERT OR IGNORE INTO guide_category (id, edition_slug, name_en, name_pt, sort_order) VALUES ('music-friends', '${SLUG}', 'Music & Friends', 'Musica e Amigos', 2)`,
  ];
  for (let i = 0; i < articles.length; i++) {
    const a = articles[i];
    stmts.push(
      `INSERT OR IGNORE INTO guide_article (slug, edition_slug, revision, category_id, title_en, title_pt, summary_en, summary_pt, summary_kind, summary_status, keywords, action_id, source_page, aliases_json, source_ids_json, created_at_utc, updated_at_utc) VALUES ('${a.slug}', '${SLUG}', 1, '${a.cat}', '${a.titleEn}', '${a.titlePt}', 'Guide for ${a.slug} 2028.', 'Guia para ${a.slug} 2028.', 'practical', 'approved', '${a.slug},2028', 'read', ${i}, '[]', '[]', '${NOW}', '${NOW}')`,
    );
  }
  const batch = stmts.join("; ");
  try {
    execSync(
      `docker exec -w /app/server festpilot-api npx wrangler d1 execute festpilot --local --command="${batch.replace(/"/g, '\\"')}"`,
      { stdio: "pipe", timeout: 15_000 },
    );
    console.log("[global-setup] Guide tomorrowland-brasil-2028 seeded (5 approved)");
  } catch (err) {
    console.warn(`[global-setup] Could not seed BR28 guide: ${err.message}`);
  }
}

export default async function globalSetup() {
  const apiUrl = process.env.VITE_API_URL || "http://127.0.0.1:8787";

  // Seed all fixtures FIRST via docker exec (always available, idempotent).
  // This runs before any fetch() so API availability doesn't block seeding.
  seedGuideTestFestival();
  seedFestivalBrasil();
  seedGuideBrasil();
  seedGuideBR28();

  // Admin token: guide-p0-local.spec.ts reads from FP_ADMIN_TOKEN env var only.
  // The gate runner must set this env var. Never write tokens to files.

  // Retry helper for transient fetch failures (Docker API may need a moment).
  async function fetchRetry(url, retries = 3) {
    for (let i = 0; i < retries; i++) {
      try {
        const r = await fetch(url);
        if (r.ok) return r;
      } catch { /* retry */ }
      if (i < retries - 1) await new Promise((r) => setTimeout(r, 2000));
    }
    return fetch(url); // final attempt — let it throw
  }

  try {
    // Discover existing festivals.
    let festivalsRes = await fetchRetry(`${apiUrl}/api/festivals`);
    if (!festivalsRes.ok) throw new Error(`API /festivals failed: ${festivalsRes.status}`);
    let { festivals } = await festivalsRes.json();

    if (festivals.length === 0) {
      console.warn("[global-setup] No festivals in local API — tests will use fallback IDs");
      fs.writeFileSync(IDS_FILE, JSON.stringify(FALLBACK));
      return;
    }

    // Seed Festival B for edition-switch E2E if it's not already present.
    if (!festivals.some((f) => f.id === "e2e-fest-b")) {
      seedFestivalB();
    }

    // Re-fetch festivals to include all newly seeded ones (Brasil + B).
    festivalsRes = await fetchRetry(`${apiUrl}/api/festivals`);
    if (festivalsRes.ok) ({ festivals } = await festivalsRes.json());

    // Festival A = the real ingested one (not the e2e fixtures).
    const festivalA = festivals.find((f) => !f.id.startsWith("e2e-")) ?? festivals[0];
    const lineupRes = await fetchRetry(`${apiUrl}/api/festivals/${festivalA.id}/lineup`);
    if (!lineupRes.ok) throw new Error(`API /lineup failed: ${lineupRes.status}`);
    const lineup = await lineupRes.json();

    const ids = {
      festivalId: festivalA.id,
      slug: festivalA.slug,
      timezone: festivalA.timezone,
      w1: "",
      w2: "",
      festivalB: "",
      festivalBw1: "",
      festivalBrasil: "",
      festivalBrasilSlug: "",
      festivalBrasilW1: "",
    };

    for (const w of lineup.weekends) {
      if (w.name === "W1") ids.w1 = w.id;
      else if (w.name === "W2") ids.w2 = w.id;
    }

    // Festival B IDs (if present).
    const festB = festivals.find((f) => f.id === "e2e-fest-b");
    if (festB) {
      ids.festivalB = festB.id;
      const bLineup = await fetchRetry(`${apiUrl}/api/festivals/${festB.id}/lineup`).then((r) => r.json());
      ids.festivalBw1 = bLineup.weekends?.[0]?.id ?? "";
    }

    // Festival Brasil IDs (lineup-only, if present).
    const festBr = festivals.find((f) => f.id === "e2e-fest-brasil");
    if (festBr) {
      ids.festivalBrasil = festBr.id;
      ids.festivalBrasilSlug = festBr.slug;
      const brLineup = await fetchRetry(`${apiUrl}/api/festivals/${festBr.id}/lineup`).then((r) => r.json());
      ids.festivalBrasilW1 = brLineup.weekends?.[0]?.id ?? "";
    }

    fs.writeFileSync(IDS_FILE, JSON.stringify(ids, null, 2));
    console.log(
      `[global-setup] IDs discovered: festival=${ids.festivalId} W1=${ids.w1} W2=${ids.w2}` +
        (ids.festivalB ? ` festB=${ids.festivalB}` : ""),
    );
  } catch (err) {
    console.warn(`[global-setup] Could not reach local API: ${err.message}`);
    fs.writeFileSync(IDS_FILE, JSON.stringify(FALLBACK));
  }
}
