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

const FALLBACK = { festivalId: "x", w1: "", w2: "", festivalB: "", festivalBw1: "" };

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

export default async function globalSetup() {
  const apiUrl = process.env.VITE_API_URL || "http://127.0.0.1:8787";

  try {
    // Discover existing festivals.
    let festivalsRes = await fetch(`${apiUrl}/api/festivals`);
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
      festivalsRes = await fetch(`${apiUrl}/api/festivals`);
      if (festivalsRes.ok) ({ festivals } = await festivalsRes.json());
    }

    // Festival A = the real ingested one (not the e2e-fest-b fixture).
    const festivalA = festivals.find((f) => f.id !== "e2e-fest-b") ?? festivals[0];
    const lineupRes = await fetch(`${apiUrl}/api/festivals/${festivalA.id}/lineup`);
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
    };

    for (const w of lineup.weekends) {
      if (w.name === "W1") ids.w1 = w.id;
      else if (w.name === "W2") ids.w2 = w.id;
    }

    // Festival B IDs (if present).
    const festB = festivals.find((f) => f.id === "e2e-fest-b");
    if (festB) {
      ids.festivalB = festB.id;
      const bLineup = await fetch(`${apiUrl}/api/festivals/${festB.id}/lineup`).then((r) => r.json());
      ids.festivalBw1 = bLineup.weekends?.[0]?.id ?? "";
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
