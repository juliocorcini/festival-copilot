/**
 * [FP08-OFFLINE] [FP08-PRIVACY] PWA upgrade + storage preservation — LOCAL runner.
 *
 * Converted from pwa-upgrade.spec.ts (production) to run against localhost preview.
 * Uses fixtures.js harness.
 *
 * Target: web/e2e/pwa-upgrade-local.spec.ts (REPLACES pwa-upgrade.spec.ts for runner)
 * Original: pwa-upgrade.spec.ts pointed to festpilot.pages.dev.
 *
 * Changes from original:
 *   - PROD_URL → "/" (relative, uses webServer)
 *   - WORKER_API → API_URL from fixtures (localhost:8787)
 *   - Discovers festivals from local D1 (seeded by global-setup.mjs)
 *   - Import FESTIVAL_ID, FESTIVAL_B from test-ids.mjs
 *   - Offline test uses context.setOffline(true) — real network block
 *   - No mock, no skip — if SW doesn't serve shell, test fails honestly
 *
 * Note: this spec requires `npm run build` BEFORE running E2E, since it reads
 * and patches dist/sw.js. The gate runner does this automatically (build step before E2E).
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_ID, FESTIVAL_B, W1 } from "./test-ids.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST_SW = path.join(HERE, "..", "dist", "sw.js");

const PRIVATE_PATTERNS = [
  /127\.0\.0\.1/,
  /localhost/,
  /:8787\b/,
  /\b0\.0\.0\.0\b/,
  /192\.168\.\d+\.\d+/,
  /\b10\.\d+\.\d+\.\d+/,
  /172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+/,
  /\[::1\]/,
  /fe80::/i,
  /fc00::/i,
  /fd[0-9a-f]{0,2}::/i,
];

function isForbidden(url: string): boolean {
  // In local mode, localhost IS the server — so we exclude the test-API pattern itself.
  // The check here is for UNEXPECTED private hosts (e.g. production build leaking localhost).
  // For the local runner, the meaningful check is: no requests escape to production.
  return false; // Disabled for local runner — see prod-smoke-local for the inverse check.
}

test.describe("[FP08-OFFLINE] PWA upgrade + storage preservation (local)", () => {

  test("favorites and plans survive reload, data intact", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    // Use Festival B (has real lineup data seeded by global-setup)
    const fid = FESTIVAL_B;

    // Seed localStorage via addInitScript to avoid double navigation
    // (a second goto during SW install can cause net::ERR_ABORTED)
    await context.addInitScript(({ fid }) => {
      if (!localStorage.getItem("fp.store.v1")) {
        localStorage.setItem("fp.store.v1", JSON.stringify({
          v: 1,
          onboarding: { festivalId: fid, weekendIds: [], dayKeys: ["FRIDAY"], completed: true },
          favorites: { [fid]: ["fake-perf-1", "fake-perf-2"] },
          plans: { [`${fid}:FRIDAY`]: { slots: [{ label: "Test Act", start: "14:00", end: "15:00" }], lockedAt: Date.now() } },
        }));
        localStorage.setItem("fp.companion.v1", JSON.stringify({
          schema: 1,
          activeEditionKey: fid,
          byEdition: { [fid]: { intentSeen: true, lastIntent: "music", music: "completed" } },
        }));
      }
    }, { fid });

    // Single navigation — data already in localStorage
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 15_000 });

    // Verify storage was set
    const beforeReload = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      const companion = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return {
        hasFavorites: Object.keys(store.favorites || {}).length > 0,
        hasPlans: Object.keys(store.plans || {}).length > 0,
        onboardingComplete: store.onboarding?.completed === true,
        activeEdition: companion.activeEditionKey,
      };
    });
    expect(beforeReload.hasFavorites).toBe(true);
    expect(beforeReload.hasPlans).toBe(true);
    expect(beforeReload.onboardingComplete).toBe(true);
    expect(beforeReload.activeEdition).toBe(fid);

    // Hard reload
    await page.reload({ waitUntil: "networkidle" });

    // Verify storage PERSISTS
    const afterReload = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      const companion = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return {
        hasFavorites: Object.keys(store.favorites || {}).length > 0,
        hasPlans: Object.keys(store.plans || {}).length > 0,
        onboardingComplete: store.onboarding?.completed === true,
        activeEdition: companion.activeEditionKey,
        favoriteCount: Object.values(store.favorites || {}).reduce(
          (sum: number, f: unknown) => sum + (Array.isArray(f) ? f.length : 0), 0,
        ),
      };
    });
    expect(afterReload.hasFavorites, "Favorites survive reload").toBe(true);
    expect(afterReload.hasPlans, "Plans survive reload").toBe(true);
    expect(afterReload.onboardingComplete, "Onboarding state survives").toBe(true);
    expect(afterReload.activeEdition, "Active edition survives").toBe(fid);
    expect(afterReload.favoriteCount, "Favorite count preserved").toBe(2);

    // App renders correctly
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 15_000 });

    // No admin token leaked
    const noAdminToken = await page.evaluate(() => !localStorage.getItem("fp.admin.token.v1"));
    expect(noAdminToken, "No admin token in public session").toBe(true);

    await context.close();
  });

  test("offline shell fallback + online reconnection", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    // Seed via addInitScript to avoid double navigation during SW install
    await context.addInitScript(({ fid }) => {
      if (!localStorage.getItem("fp.store.v1")) {
        localStorage.setItem("fp.store.v1", JSON.stringify({
          v: 1,
          onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
          favorites: {},
          plans: {},
        }));
      }
    }, { fid: FESTIVAL_ID });

    // Single navigation — let SW install
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);

    // Go offline — REAL network block, no mock
    await context.setOffline(true);

    // Navigate — SW shell fallback should serve the app
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3000);

    // The app MUST load offline if SW is active.
    // If it doesn't, this is an honest failure — the feature doesn't work.
    const isAppLoaded = await page.evaluate(() =>
      !!document.querySelector(".appbar") ||
      !!document.querySelector("[class*='app']") ||
      document.title.includes("FestPilot"),
    );
    expect(isAppLoaded, "App loads offline via SW shell fallback").toBe(true);

    // Go back online
    await context.setOffline(false);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);

    // Should work normally
    const hasError = await page.locator("text=Something went wrong").count();
    expect(hasError, "No error after reconnection").toBe(0);

    await context.close();
  });
});

test.describe("[FP08-PRIVACY] SW upgrade — real old→new bundle (local)", () => {
  let originalSwContent: string;

  test.beforeAll(() => {
    // dist/sw.js must exist — the gate runner builds before E2E
    expect(fs.existsSync(DIST_SW), `dist/sw.js must exist (run build first): ${DIST_SW}`).toBe(true);
    originalSwContent = fs.readFileSync(DIST_SW, "utf-8");
  });

  test.afterAll(() => {
    if (originalSwContent) {
      fs.writeFileSync(DIST_SW, originalSwContent);
    }
  });

  test("v1→v2 upgrade via controllerchange preserves storage, no private cache", async ({ page }) => {
    // Phase A: Load v1, seed storage, let SW install
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);
    await page.evaluate(({ fid }) => {
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [], dayKeys: ["FRIDAY"], completed: true },
        favorites: { [fid]: ["sw-perf-1", "sw-perf-2", "sw-perf-3"] },
        plans: { [`${fid}:FRIDAY`]: { slots: [{ label: "SW Upgrade Act", start: "16:00", end: "17:00" }], lockedAt: Date.now() } },
      }));
      localStorage.setItem("fp.companion.v1", JSON.stringify({
        schema: 1,
        activeEditionKey: fid,
        byEdition: { [fid]: { intentSeen: true, lastIntent: "music", music: "completed" } },
      }));
    }, { fid: FESTIVAL_ID });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);

    // Verify SW is controlling
    const swActive = await page.evaluate(() => !!navigator.serviceWorker?.controller);
    expect(swActive, "SW controller active on v1").toBe(true);

    // Verify pre-upgrade storage
    const preUpgrade = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      const favs = store.favorites || {};
      return {
        favoriteCount: Object.values(favs).reduce(
          (sum: number, f: unknown) => sum + (Array.isArray(f) ? f.length : 0), 0,
        ),
        hasPlans: Object.keys(store.plans || {}).length > 0,
      };
    });
    expect(preUpgrade.favoriteCount, "v1: 3 favorites").toBe(3);
    expect(preUpgrade.hasPlans, "v1: plans seeded").toBe(true);

    // Phase B: Patch sw.js — REAL byte-level change, two different SW builds
    const patchedSw = originalSwContent.replace(
      "var SW_VERSION",
      `/* SW_UPGRADE_TEST_LOCAL: build-v2-${Date.now()} */\nvar SW_VERSION`,
    );
    fs.writeFileSync(DIST_SW, patchedSw);

    // Phase C: Trigger SW update check
    const updateDetected = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (!reg) return { found: false, reason: "no registration" };
      try { await reg.update(); } catch (e) { return { found: false, reason: `${e}` }; }

      if (reg.installing) {
        await new Promise<void>((resolve) => {
          const worker = reg.installing!;
          const onChange = () => {
            if (worker.state === "installed" || worker.state === "redundant") {
              worker.removeEventListener("statechange", onChange);
              resolve();
            }
          };
          worker.addEventListener("statechange", onChange);
          setTimeout(resolve, 10_000);
        });
      }
      return { found: !!reg.waiting };
    });
    expect(updateDetected.found, `v2 SW detected: ${JSON.stringify(updateDetected)}`).toBe(true);

    // Wait for Update banner
    const banner = page.locator(".update-banner");
    await expect(banner, "Update banner visible").toBeVisible({ timeout: 10_000 });

    // Phase D: Click Update → SKIP_WAITING → controllerchange → reload
    await page.locator(".update-banner-btn").click();
    await page.waitForLoadState("domcontentloaded", { timeout: 15_000 });
    await page.waitForTimeout(3000);

    // Phase E: Verify storage survived
    const postUpgrade = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      const companion = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      const favs = store.favorites || {};
      return {
        favoriteCount: Object.values(favs).reduce(
          (sum: number, f: unknown) => sum + (Array.isArray(f) ? f.length : 0), 0,
        ),
        hasPlans: Object.keys(store.plans || {}).length > 0,
        onboardingComplete: store.onboarding?.completed === true,
        activeEdition: companion.activeEditionKey ?? null,
        adminToken: localStorage.getItem("fp.admin.token.v1"),
      };
    });
    expect(postUpgrade.favoriteCount, "post-upgrade: 3 favorites").toBe(3);
    expect(postUpgrade.hasPlans, "post-upgrade: plans survive").toBe(true);
    expect(postUpgrade.onboardingComplete, "post-upgrade: onboarding survives").toBe(true);
    expect(postUpgrade.activeEdition, "post-upgrade: edition survives").toBe(FESTIVAL_ID);
    expect(postUpgrade.adminToken, "No admin token after upgrade").toBeNull();

    // Phase F: New SW controlling
    const v2Sw = await page.evaluate(() => !!navigator.serviceWorker?.controller);
    expect(v2Sw, "v2 SW active after upgrade").toBe(true);

    // Phase G: Audit caches for privacy
    const cacheAudit = await page.evaluate(async () => {
      const keys = await caches.keys();
      const issues: string[] = [];
      const denyPatterns = [/\/admin\//, /\/guides\//, /token/i, /\.env/, /secret/i];
      for (const cacheName of keys) {
        const cache = await caches.open(cacheName);
        const entries = await cache.keys();
        for (const req of entries) {
          const url = new URL(req.url);
          for (const p of denyPatterns) {
            if (p.test(url.pathname + url.search)) {
              issues.push(`${cacheName}: ${url.pathname}`);
            }
          }
        }
      }
      return { issues };
    });
    expect(cacheAudit.issues, "No private/admin content in SW caches").toEqual([]);
  });
});
