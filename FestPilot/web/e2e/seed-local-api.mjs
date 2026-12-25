#!/usr/bin/env node
/**
 * Seed the local wrangler dev API with the Belgium lineup fixture.
 *
 * Starts a temporary HTTP server that serves the CDN fixture files from the spike directory,
 * then calls POST /admin/festivals on the local API to trigger a real ingest against the
 * local fixture server. This exercises the full ingest pipeline (resolve → fetch → normalize
 * → diff → upsert) without any network calls to production.
 *
 * Usage: node web/e2e/seed-local-api.mjs [apiUrl] [adminToken]
 *   Defaults: http://127.0.0.1:8787  fpadm_test_local
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API_URL = process.argv[2] || "http://127.0.0.1:8787";
const ADMIN_TOKEN = process.argv[3] || "fpadm_test_local";

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(here, "..", "..", "spikes", "lineup-ingestion", "fixtures");

// Read the __NEXT_DATA__ to extract event + uuid
const nextData = JSON.parse(fs.readFileSync(path.join(FIXTURES, "__NEXT_DATA__.json"), "utf-8"));

// Build a mapping of CDN filenames to fixture files
const fixtureFiles = new Map();
for (const f of fs.readdirSync(FIXTURES)) {
  if (f.startsWith("artist-lineup-cdn.tomorrowland.com_")) {
    const cdnPath = f.replace("artist-lineup-cdn.tomorrowland.com_", "");
    fixtureFiles.set(cdnPath, path.join(FIXTURES, f));
  }
}

// Serve the __NEXT_DATA__ as an HTML page and CDN files as JSON
const fixtureServer = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/en/line-up/" || url.pathname === "/en/line-up") {
    // Serve the page with __NEXT_DATA__ embedded
    const html = `<!doctype html><html><head></head><body>
      <script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script>
    </body></html>`;
    res.writeHead(200, { "content-type": "text/html" });
    res.end(html);
    return;
  }

  // CDN file requests (the fetcher builds paths like /<event>-<weekend>-<uuid>.json)
  const stripped = url.pathname.replace(/^\//, "");
  const fixturePath = fixtureFiles.get(stripped);
  if (fixturePath) {
    res.writeHead(200, {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
    });
    fs.createReadStream(fixturePath).pipe(res);
    return;
  }

  console.log(`[fixture-server] 404: ${url.pathname}`);
  res.writeHead(404);
  res.end("not found");
});

async function main() {
  // Start the fixture server
  await new Promise((resolve) => fixtureServer.listen(0, "127.0.0.1", resolve));
  const fixturePort = fixtureServer.address().port;
  const fixtureOrigin = `http://127.0.0.1:${fixturePort}`;
  console.log(`Fixture server on ${fixtureOrigin}`);

  try {
    // Check API health
    const health = await fetch(`${API_URL}/api/health`);
    if (!health.ok) throw new Error(`API not healthy: ${health.status}`);
    console.log("API healthy:", await health.json());

    // Check if festival already exists
    const existing = await fetch(`${API_URL}/api/festivals`);
    const { festivals } = await existing.json();
    if (festivals.length > 0) {
      console.log(`Already seeded: ${festivals.length} festival(s). Skipping.`);
      return;
    }

    // Onboard the Belgium festival using local fixtures
    // The page URL points to our local fixture server
    const pageUrl = `${fixtureOrigin}/en/line-up/`;
    console.log(`Onboarding from ${pageUrl} ...`);

    const res = await fetch(`${API_URL}/admin/festivals`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": ADMIN_TOKEN,
      },
      body: JSON.stringify({
        name: "Tomorrowland Belgium 2026",
        slug: "tomorrowland-belgium-2026",
        timezone: "Europe/Brussels",
        pageUrl,
        event: "TL26BE",
        uuid: "9205196e-3eef-45c0-a82e-72aa1bb3cf8f",
      }),
    });

    const result = await res.json();
    console.log(`Onboard result (${res.status}):`, JSON.stringify(result, null, 2));

    if (!res.ok) throw new Error(`Onboard failed: ${JSON.stringify(result)}`);

    // Verify
    const verify = await fetch(`${API_URL}/api/festivals`);
    const { festivals: after } = await verify.json();
    console.log(`Festivals after seed: ${after.length}`);
    for (const f of after) console.log(`  ${f.id} ${f.slug} rev=${f.revision} tt=${f.withTimetable}`);

    // Verify lineup
    if (after.length > 0) {
      const lineup = await fetch(`${API_URL}/api/festivals/${after[0].id}/lineup`);
      const data = await lineup.json();
      console.log(`Lineup: ${data.performances?.length ?? 0} performances, ${data.stages?.length ?? 0} stages, ${data.weekends?.length ?? 0} weekends`);
    }

    console.log("\nSeed complete.");
  } finally {
    fixtureServer.close();
  }
}

main().catch((e) => {
  console.error(e);
  fixtureServer.close();
  process.exit(1);
});
