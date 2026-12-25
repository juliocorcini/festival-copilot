/**
 * Post-build guard: FAIL CLOSED if the production bundle contains
 * localhost/private-network URLs or is missing the required API host.
 *
 * Coverage: 127.0.0.1, localhost, :8787, 0.0.0.0, 192.168.x.x, 10.x.x.x,
 * 172.16-31.x.x, [::1], fe80::, fc00::, fd::.
 *
 * Also FAIL CLOSED if no main JS bundle (index-*.js) is found.
 *
 * Usage: node scripts/guard-prod-bundle.mjs
 * Called automatically by `npm run build:deploy`.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

// Allow override for testing (GUARD_DIST env var points to custom dist/assets).
const DIST = process.env.GUARD_DIST || join(import.meta.dirname, "..", "dist", "assets");

// Fail-closed: dist/assets must exist
if (!existsSync(DIST)) {
  console.error("\x1b[31m✗ FAIL-CLOSED: dist/assets directory not found. Build did not produce output.\x1b[0m");
  process.exit(1);
}

const EXPECTED_API = "https://festpilot.trippilot.workers.dev";

// All private/reserved network patterns
const FORBIDDEN = [
  { pattern: /127\.0\.0\.1/, label: "IPv4 loopback (127.0.0.1)" },
  { pattern: /localhost/, label: "localhost" },
  { pattern: /:8787\b/, label: "Wrangler dev port (:8787)" },
  { pattern: /\b0\.0\.0\.0\b/, label: "IPv4 unspecified (0.0.0.0)" },
  { pattern: /192\.168\.\d+\.\d+/, label: "Private network (192.168.x.x)" },
  { pattern: /\b10\.\d+\.\d+\.\d+/, label: "Private network (10.x.x.x)" },
  { pattern: /172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+/, label: "Private network (172.16-31.x.x)" },
  { pattern: /\[::1\]/, label: "IPv6 loopback ([::1])" },
  { pattern: /fe80::/i, label: "IPv6 link-local (fe80::)" },
  { pattern: /fc00::/i, label: "IPv6 unique local (fc00::)" },
  { pattern: /fd[0-9a-f]{0,2}::/i, label: "IPv6 unique local (fd::)" },
];

let failed = false;
let checked = 0;

const jsFiles = readdirSync(DIST).filter((f) => f.endsWith(".js"));

// Fail-closed: must have at least one JS bundle
if (jsFiles.length === 0) {
  console.error("\x1b[31m✗ FAIL-CLOSED: No JS files in dist/assets. Build produced no bundles.\x1b[0m");
  process.exit(1);
}

// Fail-closed: must have main bundle
const mainBundle = jsFiles.find((f) => f.startsWith("index-"));
if (!mainBundle) {
  console.error("\x1b[31m✗ FAIL-CLOSED: No index-*.js main bundle found in dist/assets.\x1b[0m");
  process.exit(1);
}

for (const file of jsFiles) {
  const content = readFileSync(join(DIST, file), "utf-8");
  checked++;

  for (const { pattern, label } of FORBIDDEN) {
    if (pattern.test(content)) {
      console.error(`\x1b[31m✗ FORBIDDEN\x1b[0m ${label} → ${pattern} found in ${file}`);
      failed = true;
    }
  }
}

// Verify required API URL in main bundle
const mainContent = readFileSync(join(DIST, mainBundle), "utf-8");
if (!mainContent.includes(EXPECTED_API)) {
  console.error(`\x1b[31m✗ MISSING\x1b[0m Expected API URL "${EXPECTED_API}" not found in ${mainBundle}`);
  failed = true;
}

// Verify exact URL (not a different worker subdomain)
const wrongApi = /https:\/\/festpilot-api\.[a-z-]+\.workers\.dev/;
if (wrongApi.test(mainContent)) {
  console.error(`\x1b[31m✗ WRONG API\x1b[0m Found wrong Worker URL (festpilot-api.*.workers.dev) in ${mainBundle}`);
  failed = true;
}

if (failed) {
  console.error(`\n\x1b[31m✗ Production bundle guard FAILED (${checked} files checked). Do NOT deploy.\x1b[0m`);
  console.error("  Cause: build contains private network URLs or wrong API endpoint.");
  console.error("  Fix: use 'npm run build:deploy' (--mode deploy uses .env.deploy)\n");
  process.exit(1);
} else {
  console.log(`\x1b[32m✓ Production bundle guard passed — ${checked} JS files, no private hosts, API URL verified.\x1b[0m`);
}
