/**
 * Post-build guard: FAIL CLOSED if the production bundle contains
 * localhost/private-network URLs. Prevents deploying a dev build
 * to Cloudflare Pages.
 *
 * Usage: node scripts/guard-prod-bundle.mjs
 * Called automatically by `npm run build:prod`.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIST = join(import.meta.dirname, "..", "dist", "assets");

const FORBIDDEN = [
  /127\.0\.0\.1/,
  /localhost/,
  /:8787/,
  /0\.0\.0\.0/,
  /192\.168\.\d+\.\d+/,
  /10\.\d+\.\d+\.\d+/,
];

const REQUIRED = [
  /https:\/\/festpilot\.trippilot\.workers\.dev/,
];

let failed = false;

const jsFiles = readdirSync(DIST).filter((f) => f.endsWith(".js"));

for (const file of jsFiles) {
  const content = readFileSync(join(DIST, file), "utf-8");

  for (const pattern of FORBIDDEN) {
    if (pattern.test(content)) {
      console.error(`\x1b[31m✗ FORBIDDEN\x1b[0m ${pattern} found in ${file}`);
      failed = true;
    }
  }
}

const mainBundle = jsFiles.find((f) => f.startsWith("index-"));
if (mainBundle) {
  const content = readFileSync(join(DIST, mainBundle), "utf-8");
  for (const pattern of REQUIRED) {
    if (!pattern.test(content)) {
      console.error(`\x1b[31m✗ MISSING\x1b[0m ${pattern} not found in ${mainBundle}`);
      failed = true;
    }
  }
}

if (failed) {
  console.error("\n\x1b[31m✗ Production bundle guard FAILED. Do NOT deploy this build.\x1b[0m");
  console.error("  Likely cause: .env has VITE_API_URL pointing to localhost.");
  console.error("  Fix: use `npm run build:prod` or set VITE_API_URL=https://festpilot.trippilot.workers.dev\n");
  process.exit(1);
} else {
  console.log("\x1b[32m✓ Production bundle guard passed — no localhost, correct API URL.\x1b[0m");
}
