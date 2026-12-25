/**
 * [DEPLOY-GUARD] Deploy chain tests — proves guard rejection blocks wrangler.
 *
 * Uses temporary directories with:
 *   - Synthetic JS bundles (fixture dist/)
 *   - Fake wrangler binary (writes marker file when invoked)
 *   - The REAL guard-prod-bundle.mjs (via GUARD_DIST env var)
 *   - A chain script that mimics deploy-web.mjs logic
 *
 * Lightweight: no build, no network, no JSDOM, no real wrangler.
 * Proves the SAFETY PROPERTY: guard exit(1) → wrangler never invoked.
 */

// @vitest-environment node
import { describe, it, expect, afterEach } from "vitest";
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync,
  rmSync, existsSync,
} from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";

const GUARD_SCRIPT = join(import.meta.dirname, "..", "..", "scripts", "guard-prod-bundle.mjs");
const EXPECTED_API = "https://festpilot.trippilot.workers.dev";

let tmpDir = "";

afterEach(() => {
  if (tmpDir) {
    rmSync(tmpDir, { recursive: true, force: true });
    tmpDir = "";
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════════════════

/** Create temp dir with dist/assets and a fake wrangler marker mechanism. */
function setup(files: Record<string, string>): {
  distPath: string;
  markerPath: string;
  chainScript: string;
} {
  tmpDir = mkdtempSync(join(tmpdir(), "deploy-chain-test-"));
  const assets = join(tmpDir, "dist", "assets");
  mkdirSync(assets, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(assets, name), content);
  }

  const distPath = assets;
  const markerPath = join(tmpDir, "WRANGLER_INVOKED");

  // Chain script: guard → if pass → "wrangler" (writes marker)
  // This mirrors the core safety logic of deploy-web.mjs:
  //   guard exit(0) → proceed to deploy
  //   guard exit(non-0) → abort, never invoke wrangler
  const chainScript = join(tmpDir, "chain.mjs");
  writeFileSync(
    chainScript,
    `import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const guardScript = ${JSON.stringify(GUARD_SCRIPT)};
const markerPath = ${JSON.stringify(markerPath)};

// Step 1: Run guard (uses GUARD_DIST from env)
try {
  execSync(\`node \${guardScript}\`, {
    env: { ...process.env },
    stdio: ["pipe", "pipe", "pipe"],
  });
} catch (err) {
  // Guard FAILED — abort. Do NOT invoke wrangler.
  process.stderr.write("Guard failed — deploy aborted.\\n");
  process.exit(1);
}

// Step 2: "Deploy" (fake wrangler — writes marker file)
writeFileSync(markerPath, "wrangler-was-invoked-at:" + new Date().toISOString());
process.stdout.write("Deploy complete (marker written).\\n");
`,
  );

  return { distPath, markerPath, chainScript };
}

/** Run the chain script with GUARD_DIST set. */
function runChain(
  chainScript: string,
  distPath: string,
): { code: number; output: string } {
  try {
    const out = execFileSync("node", [chainScript], {
      env: { ...process.env, GUARD_DIST: distPath },
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 10_000,
    });
    return { code: 0, output: out };
  } catch (err: any) {
    return {
      code: err.status ?? 1,
      output: (err.stdout ?? "") + (err.stderr ?? ""),
    };
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 1 — Safety property: guard rejected → wrangler NEVER invoked
// ═══════════════════════════════════════════════════════════════════════════

describe("[DEPLOY-CHAIN] guard rejected → wrangler blocked", () => {
  it("localhost in bundle → guard fails → marker file does NOT exist", () => {
    const { distPath, markerPath, chainScript } = setup({
      "index-ABC123.js": `const u="http://localhost:8787";fetch(u)`,
    });
    const { code } = runChain(chainScript, distPath);
    expect(code).toBe(1);
    expect(existsSync(markerPath)).toBe(false);
  });

  it("127.0.0.1 in bundle → guard fails → wrangler never invoked", () => {
    const { distPath, markerPath, chainScript } = setup({
      "index-ABC123.js": `const u="http://127.0.0.1:8787";const A="${EXPECTED_API}";`,
    });
    const { code } = runChain(chainScript, distPath);
    expect(code).toBe(1);
    expect(existsSync(markerPath)).toBe(false);
  });

  it("missing API URL → guard fails → wrangler never invoked", () => {
    const { distPath, markerPath, chainScript } = setup({
      "index-ABC123.js": `const API="https://wrong.example.com";fetch(API)`,
    });
    const { code } = runChain(chainScript, distPath);
    expect(code).toBe(1);
    expect(existsSync(markerPath)).toBe(false);
  });

  it("no dist/assets → guard fail-closed → wrangler never invoked", () => {
    tmpDir = mkdtempSync(join(tmpdir(), "deploy-chain-test-"));
    const markerPath = join(tmpDir, "WRANGLER_INVOKED");
    const nonexistent = join(tmpDir, "nope");
    const chainScript = join(tmpDir, "chain.mjs");
    writeFileSync(
      chainScript,
      `import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
try {
  execSync(\`node ${JSON.stringify(GUARD_SCRIPT)}\`, {
    env: { ...process.env },
    stdio: ["pipe", "pipe", "pipe"],
  });
} catch { process.exit(1); }
writeFileSync(${JSON.stringify(markerPath)}, "invoked");`,
    );
    const { code } = runChain(chainScript, nonexistent);
    expect(code).toBe(1);
    expect(existsSync(markerPath)).toBe(false);
  });

  it("incident 803e356 exact pattern → wrangler blocked", () => {
    const { distPath, markerPath, chainScript } = setup({
      "index-B9sAHNKX.js": [
        `import{j as e}from"./vendor-CnP2Zj.js";`,
        `const API_URL="http://127.0.0.1:8787"`,
        `function fetchLineup(){return fetch(API_URL+"/v1/editions")}`,
      ].join(""),
    });
    const { code } = runChain(chainScript, distPath);
    expect(code).toBe(1);
    expect(existsSync(markerPath)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 2 — Guard passes → wrangler IS invoked (positive proof)
// ═══════════════════════════════════════════════════════════════════════════

describe("[DEPLOY-CHAIN] guard passed → wrangler invoked", () => {
  it("clean bundle → guard passes → marker file IS created", () => {
    const { distPath, markerPath, chainScript } = setup({
      "index-ABC123.js": `const API="${EXPECTED_API}";fetch(API+"/v1/lineup")`,
    });
    const { code } = runChain(chainScript, distPath);
    expect(code).toBe(0);
    expect(existsSync(markerPath)).toBe(true);
    const content = readFileSync(markerPath, "utf-8");
    expect(content).toContain("wrangler-was-invoked-at:");
  });

  it("clean bundle with vendor chunks → wrangler invoked", () => {
    const { distPath, markerPath, chainScript } = setup({
      "index-ABC123.js": `const API="${EXPECTED_API}";fetch(API)`,
      "vendor-XYZ.js": `console.log("react")`,
      "lazy-DEF.js": `export default "lazy"`,
    });
    const { code } = runChain(chainScript, distPath);
    expect(code).toBe(0);
    expect(existsSync(markerPath)).toBe(true);
  });
});
