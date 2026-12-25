/**
 * [DEPLOY-GUARD] Regression tests for scripts/guard-prod-bundle.mjs
 *
 * Uses temporary directories with synthetic JS bundles to verify the guard
 * correctly catches forbidden patterns and validates the expected API URL.
 *
 * REQUIRES: Patch 00-guard-testable (adds GUARD_DIST env var support).
 * Without it, the guard always reads from ../dist/assets relative to the script.
 *
 * Lightweight: no build, no network, no JSDOM. Pure filesystem + child_process.
 *
 * Target path: web/scripts/guard-prod-bundle.test.ts
 */

// @vitest-environment node
import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";

// Path to the ACTUAL guard script (located in scripts/ from project root)
const GUARD_SCRIPT = join(import.meta.dirname, "..", "..", "scripts", "guard-prod-bundle.mjs");
const EXPECTED_API = "https://festpilot.trippilot.workers.dev";

// ═══════════════════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════════════════

let tmpDir = "";

/** Create a temp dist/assets directory with the given JS files. */
function setupDist(files: Record<string, string>): string {
  tmpDir = mkdtempSync(join(tmpdir(), "guard-test-"));
  const assets = join(tmpDir, "dist", "assets");
  mkdirSync(assets, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(assets, name), content);
  }
  return join(tmpDir, "dist", "assets");
}

/** Run the guard with GUARD_DIST pointing to our temp directory. */
function runGuard(distPath: string): { code: number; output: string } {
  try {
    const stdout = execFileSync("node", [GUARD_SCRIPT], {
      env: { ...process.env, GUARD_DIST: distPath },
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
    });
    return { code: 0, output: stdout };
  } catch (err: any) {
    return {
      code: err.status ?? 1,
      output: (err.stdout ?? "") + (err.stderr ?? ""),
    };
  }
}

afterEach(() => {
  if (tmpDir) {
    rmSync(tmpDir, { recursive: true, force: true });
    tmpDir = "";
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 1 — Guard passes on clean bundle
// ═══════════════════════════════════════════════════════════════════════════

describe("[DEPLOY-GUARD] clean bundle", () => {
  it("passes when bundle contains only the expected API URL", () => {
    const dist = setupDist({
      "index-ABC123.js": `const API="${EXPECTED_API}";fetch(API+"/v1/lineup")`,
      "vendor-XYZ.js": `console.log("vendor chunk")`,
    });
    const { code, output } = runGuard(dist);
    expect(code).toBe(0);
    expect(output).toContain("guard passed");
  });

  it("passes with multiple chunks, all clean", () => {
    const dist = setupDist({
      "index-ABC123.js": `const API="${EXPECTED_API}";fetch(API)`,
      "vendor-XYZ.js": `console.log("react")`,
      "lazy-DEF456.js": `export default function(){return"lazy"}`,
    });
    const { code } = runGuard(dist);
    expect(code).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 2 — Guard catches forbidden patterns
// ═══════════════════════════════════════════════════════════════════════════

describe("[DEPLOY-GUARD] forbidden patterns", () => {
  const forbidden: Array<{ label: string; content: string; keyword: string }> = [
    { label: "localhost",   content: `const u="http://localhost:8787";const A="${EXPECTED_API}";`,   keyword: "localhost" },
    { label: "127.0.0.1",  content: `const u="http://127.0.0.1:8787";const A="${EXPECTED_API}";`,   keyword: "127.0.0.1" },
    { label: ":8787",      content: `const u="https://x.com:8787/api";const A="${EXPECTED_API}";`,  keyword: ":8787" },
    { label: "0.0.0.0",    content: `const u="http://0.0.0.0:5180/";const A="${EXPECTED_API}";`,    keyword: "0.0.0.0" },
    { label: "192.168.x",  content: `const u="http://192.168.1.100/a";const A="${EXPECTED_API}";`,  keyword: "192.168" },
    { label: "10.x.x.x",   content: `const u="http://10.0.0.5/api";const A="${EXPECTED_API}";`,    keyword: "10." },
    { label: "[::1]",      content: `const u="http://[::1]:8787/api";const A="${EXPECTED_API}";`,   keyword: "[::1]" },
    { label: "fe80::",     content: `const u="http://[fe80::1]/api";const A="${EXPECTED_API}";`,    keyword: "fe80" },
  ];

  for (const { label, content, keyword } of forbidden) {
    it(`catches ${label} in bundle`, () => {
      const dist = setupDist({ "index-ABC123.js": content });
      const { code, output } = runGuard(dist);
      expect(code).toBe(1);
      expect(output).toContain("FORBIDDEN");
      expect(output.toLowerCase()).toContain(keyword.toLowerCase());
    });
  }

  it("catches forbidden in vendor chunk (not just main)", () => {
    const dist = setupDist({
      "index-ABC123.js": `const A="${EXPECTED_API}";`,
      "vendor-XYZ.js": `const debug="http://localhost:3000/debug"`,
    });
    const { code, output } = runGuard(dist);
    expect(code).toBe(1);
    expect(output).toContain("FORBIDDEN");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 3 — Guard catches missing/wrong API URL
// ═══════════════════════════════════════════════════════════════════════════

describe("[DEPLOY-GUARD] API URL validation", () => {
  it("fails when expected API URL is missing from main bundle", () => {
    const dist = setupDist({
      "index-ABC123.js": `const API="https://wrong-api.example.com";fetch(API)`,
    });
    const { code, output } = runGuard(dist);
    expect(code).toBe(1);
    expect(output).toContain("MISSING");
  });

  it("fails when wrong worker subdomain is present", () => {
    const dist = setupDist({
      "index-ABC123.js": `const API="https://festpilot-api.staging.workers.dev";const X="${EXPECTED_API}";`,
    });
    const { code, output } = runGuard(dist);
    expect(code).toBe(1);
    expect(output).toContain("WRONG API");
  });

  it("API in vendor chunk does not satisfy main-bundle check", () => {
    const dist = setupDist({
      "index-ABC123.js": `const x="no api here"`,
      "vendor-XYZ.js": `const API="${EXPECTED_API}"`,
    });
    const { code, output } = runGuard(dist);
    expect(code).toBe(1);
    expect(output).toContain("MISSING");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 4 — Guard fail-closed (no dist, no bundles)
// ═══════════════════════════════════════════════════════════════════════════

describe("[DEPLOY-GUARD] fail-closed", () => {
  it("fails when dist/assets does not exist", () => {
    tmpDir = mkdtempSync(join(tmpdir(), "guard-test-"));
    const fake = join(tmpDir, "nonexistent");
    const { code, output } = runGuard(fake);
    expect(code).toBe(1);
    expect(output).toContain("FAIL-CLOSED");
  });

  it("fails when no JS files in dist/assets", () => {
    tmpDir = mkdtempSync(join(tmpdir(), "guard-test-"));
    const assets = join(tmpDir, "dist", "assets");
    mkdirSync(assets, { recursive: true });
    writeFileSync(join(assets, "style.css"), "body{}");
    const { code, output } = runGuard(assets);
    expect(code).toBe(1);
    expect(output).toContain("FAIL-CLOSED");
  });

  it("fails when no index-*.js main bundle found", () => {
    tmpDir = mkdtempSync(join(tmpdir(), "guard-test-"));
    const assets = join(tmpDir, "dist", "assets");
    mkdirSync(assets, { recursive: true });
    writeFileSync(join(assets, "vendor-ABC.js"), `const X="${EXPECTED_API}";`);
    const { code, output } = runGuard(assets);
    expect(code).toBe(1);
    expect(output).toContain("FAIL-CLOSED");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 5 — Exact regression: incident 803e356 (localhost in deploy)
// ═══════════════════════════════════════════════════════════════════════════

describe("[DEPLOY-GUARD] regression: incident 803e356", () => {
  it("reproduces and catches the exact incident pattern", () => {
    const dist = setupDist({
      "index-B9sAHNKX.js": [
        `import{j as e}from"./vendor-CnP2Zj.js";`,
        `const API_URL="http://127.0.0.1:8787"`,
        `function fetchLineup(){return fetch(API_URL+"/v1/editions")}`,
      ].join(""),
    });
    const { code, output } = runGuard(dist);
    expect(code).toBe(1);
    expect(output).toContain("FORBIDDEN");
    expect(output).toContain("127.0.0.1");
    expect(output).toContain("MISSING");
  });

  it("same bundle with correct API would still fail (has 127.0.0.1)", () => {
    const dist = setupDist({
      "index-B9sAHNKX.js": [
        `const API_URL="http://127.0.0.1:8787"`,
        `const PROD="${EXPECTED_API}"`,
      ].join(""),
    });
    const { code, output } = runGuard(dist);
    expect(code).toBe(1);
    expect(output).toContain("FORBIDDEN");
  });
});
