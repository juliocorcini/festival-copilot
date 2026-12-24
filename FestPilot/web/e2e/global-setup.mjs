/**
 * Playwright global setup: discover the local API's festival and weekend IDs so the
 * E2E specs can seed localStorage with the correct IDs.
 *
 * This runs once before all tests and writes the IDs to a JSON file that the shared
 * fixtures.js imports. Zero network calls to production — only the local test API.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const IDS_FILE = path.join(here, ".test-ids.json");

export default async function globalSetup() {
  const apiUrl = process.env.VITE_API_URL || "http://127.0.0.1:8787";

  try {
    // Fetch the first (seed) festival's IDs
    const festivalsRes = await fetch(`${apiUrl}/api/festivals`);
    if (!festivalsRes.ok) throw new Error(`API /festivals failed: ${festivalsRes.status}`);
    const { festivals } = await festivalsRes.json();

    if (festivals.length === 0) {
      console.warn("[global-setup] No festivals in local API — tests will use fallback IDs");
      fs.writeFileSync(IDS_FILE, JSON.stringify({ festivalId: "x", w1: "", w2: "" }));
      return;
    }

    const festival = festivals[0];
    const lineupRes = await fetch(`${apiUrl}/api/festivals/${festival.id}/lineup`);
    if (!lineupRes.ok) throw new Error(`API /lineup failed: ${lineupRes.status}`);
    const lineup = await lineupRes.json();

    const ids = {
      festivalId: festival.id,
      slug: festival.slug,
      timezone: festival.timezone,
      w1: "",
      w2: "",
    };

    for (const w of lineup.weekends) {
      if (w.name === "W1") ids.w1 = w.id;
      else if (w.name === "W2") ids.w2 = w.id;
    }

    fs.writeFileSync(IDS_FILE, JSON.stringify(ids, null, 2));
    console.log(`[global-setup] IDs discovered: festival=${ids.festivalId} W1=${ids.w1} W2=${ids.w2}`);
  } catch (err) {
    console.warn(`[global-setup] Could not reach local API: ${err.message}`);
    fs.writeFileSync(IDS_FILE, JSON.stringify({ festivalId: "x", w1: "", w2: "" }));
  }
}
