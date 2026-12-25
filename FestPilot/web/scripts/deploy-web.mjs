#!/usr/bin/env node
/**
 * deploy-web.mjs — Single official deploy command for FestPilot web.
 *
 * FAIL-CLOSED: wrangler pages deploy is NEVER invoked unless both
 * build:deploy AND the standalone guard exit 0.
 *
 * Usage:
 *   node scripts/deploy-web.mjs                     # full: build + guard + deploy
 *   node scripts/deploy-web.mjs --skip-build         # guard + deploy only (dist already exists)
 *   DRY_RUN=1 node scripts/deploy-web.mjs            # build + guard, NO deploy (CI mode)
 *
 * Target path: web/scripts/deploy-web.mjs
 *
 * This replaces all prior deploy instructions:
 *   ❌ npm run build && npx wrangler pages deploy dist ...
 *   ✅ node scripts/deploy-web.mjs
 *   ✅ npm run deploy  (package.json alias)
 */
import { execSync } from "node:child_process";
import { join } from "node:path";

const PROJECT = "festpilot";
const BRANCH = "master";
const SKIP_BUILD = process.argv.includes("--skip-build");
const DRY_RUN = !!process.env.DRY_RUN;
const GUARD_SCRIPT = join(import.meta.dirname, "guard-prod-bundle.mjs");

// Security: prevent GUARD_DIST from bypassing the real dist/ check.
// GUARD_DIST is a test-only override; the deploy chain must ALWAYS
// validate the actual dist/assets produced by build:deploy.
delete process.env.GUARD_DIST;

function run(label, cmd) {
  console.log(`\n${"═".repeat(60)}`);
  console.log(`  ${label}`);
  console.log(`${"═".repeat(60)}\n`);
  try {
    execSync(cmd, { stdio: "inherit", cwd: join(import.meta.dirname, "..") });
  } catch {
    console.error(`\n\x1b[31m✗ ${label} FAILED — deploy aborted. Nothing was published.\x1b[0m\n`);
    process.exit(1);
  }
}

// ───────────────────────────────────────────────────────────────
// Step 1: Build (deploy mode — hardcodes prod API_URL + runs guard)
// ───────────────────────────────────────────────────────────────
if (!SKIP_BUILD) {
  run("Step 1/3: build:deploy (tsc + vite + guard)", "npm run build:deploy");
} else {
  console.log("\n⏭️  --skip-build: skipping build:deploy (using existing dist/)");
}

// ───────────────────────────────────────────────────────────────
// Step 2: Standalone guard re-verify (defense-in-depth)
//
// Even though build:deploy already called the guard, we run it
// again here to protect against:
//   (a) someone using --skip-build with a stale/wrong dist
//   (b) a future refactor that removes guard from build:deploy
//   (c) any TOCTOU between build and deploy
// ───────────────────────────────────────────────────────────────
run("Step 2/3: guard (standalone re-verify)", `node ${GUARD_SCRIPT}`);

// ───────────────────────────────────────────────────────────────
// Step 3: Deploy to Cloudflare Pages (only if guard passed)
// ───────────────────────────────────────────────────────────────
if (DRY_RUN) {
  console.log("\n\x1b[33m⚠️  DRY_RUN=1: guard passed but deploy skipped (CI mode).\x1b[0m");
  console.log(`    Would run: npx wrangler pages deploy dist --project-name=${PROJECT} --branch=${BRANCH}\n`);
  process.exit(0);
}

run(
  "Step 3/3: wrangler pages deploy",
  `npx wrangler pages deploy dist --project-name=${PROJECT} --branch=${BRANCH}`,
);

console.log("\n\x1b[32m✅ FestPilot web deployed successfully.\x1b[0m\n");
