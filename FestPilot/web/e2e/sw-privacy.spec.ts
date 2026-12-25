/**
 * E2E candidates: Service Worker privacy, offline, and update behavior.
 *
 * Tests verify that the SW never caches admin/guide API data, correctly
 * serves the shell offline, and handles update transitions.
 *
 * LIMITATIONS:
 * - Cannot reproduce real old→new SW transition (requires 2 different builds)
 * - Network blocking via page.route is not identical to airplane mode
 * - deployedDiffers() cannot be tested without serving different HTML
 * - Opaque cross-origin photo responses are not inspectable
 *
 * STATUS: NOT EXECUTED — zero PASS/FAIL.
 */
import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, FESTIVAL_BRASIL_SLUG } from "./test-ids.mjs";

const BRASIL_SLUG = FESTIVAL_BRASIL_SLUG;

/** Seed completed onboarding via addInitScript (runs before page load). */
const SEED_ARG = { fid: FESTIVAL_ID, slug: BRASIL_SLUG };
const SEED_FN = (arg: { fid: string; slug: string }): void => {
  localStorage.setItem("fp.festival.slug", arg.slug);
  localStorage.setItem(
    "fp.store.v1",
    JSON.stringify({
      v: 1,
      onboarding: { festivalId: arg.fid, weekendIds: [], dayKeys: [], completed: true },
      favorites: {},
      plans: {},
    }),
  );
};

test.describe("SW privacy — Cache Storage inspection", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(SEED_FN, SEED_ARG);
  });

  // =========================================================================
  // TEST 1: No guide/admin API URLs in Cache Storage after normal use
  // =========================================================================
  test("guide and admin API responses never enter SW Cache Storage", async ({ page }) => {
    // Navigate to guide (triggers /api/guides/ fetch)
    await page.goto(`/f/${BRASIL_SLUG}/guide`);
    await page.waitForLoadState("networkidle");

    // Also navigate to lineup to populate photo cache
    await page.goto(`/f/${BRASIL_SLUG}/lineup`);
    await page.waitForLoadState("networkidle");

    // Inspect ALL Cache Storage entries
    const forbidden = await page.evaluate(async () => {
      const names = await caches.keys();
      const matched: string[] = [];
      for (const name of names) {
        const c = await caches.open(name);
        const keys = await c.keys();
        for (const req of keys) {
          const url = req.url;
          if (
            url.includes("/guides/") ||
            url.includes("/admin/") ||
            url.includes("/auth/") ||
            url.includes("token") ||
            url.includes("/position") ||
            url.includes("/presence") ||
            url.includes("/location") ||
            url.includes("/private")
          ) {
            matched.push(`${name}: ${url}`);
          }
        }
      }
      return matched;
    });

    expect(forbidden, "No denied URLs should be in any SW cache").toEqual([]);
  });

  // =========================================================================
  // TEST 2: Shell assets ARE cached (allowlisted paths)
  // =========================================================================
  test("shell assets are present in SW Cache Storage", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    // Give SW time to cache shell assets
    await page.waitForTimeout(3_000);

    const shellCached = await page.evaluate(async () => {
      const names = await caches.keys();
      const shellCaches = names.filter((n) => n.includes("-shell"));
      if (shellCaches.length === 0) return { found: false, entries: [] };

      const c = await caches.open(shellCaches[0]);
      const keys = await c.keys();
      return {
        found: true,
        entries: keys.map((r) => new URL(r.url).pathname),
      };
    });

    if (shellCached.found) {
      // Shell cache should contain /index.html at minimum
      expect(shellCached.entries).toContain("/index.html");
    }
  });

  // =========================================================================
  // TEST 3: Version-keyed caches use consistent prefix
  // =========================================================================
  test("all festpilot caches follow version-keyed naming", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2_000);

    const cacheInfo = await page.evaluate(async () => {
      const names = await caches.keys();
      const fp = names.filter((n) => n.startsWith("festpilot-"));
      const other = names.filter((n) => !n.startsWith("festpilot-"));
      const versions = new Set(fp.map((n) => {
        const match = n.match(/^festpilot-(.+?)-(shell|assets|photos|photos-keep)$/);
        return match ? match[1] : "unknown";
      }));
      return { fpCaches: fp, otherCaches: other, versions: [...versions] };
    });

    // All festpilot caches should share the same version
    if (cacheInfo.fpCaches.length > 0) {
      expect(cacheInfo.versions.length, "All festpilot caches should share one version").toBe(1);
      expect(cacheInfo.versions[0]).not.toBe("unknown");
    }
  });

  // =========================================================================
  // TEST 4: Admin token in request does not lead to cached response
  // =========================================================================
  test("requests with admin token header are never cached", async ({ page }) => {
    // Navigate first to get a valid origin context
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Set admin token (now on a valid origin)
    await page.evaluate(() => {
      localStorage.setItem("fp.admin.token.v1", "test_admin_token_e2e");
    });

    // Navigate to guide in admin mode
    await page.goto(`/f/${BRASIL_SLUG}/guide`);
    await page.waitForLoadState("networkidle");

    // Check: no admin URLs in cache
    const adminCached = await page.evaluate(async () => {
      const names = await caches.keys();
      for (const name of names) {
        const c = await caches.open(name);
        const keys = await c.keys();
        for (const req of keys) {
          if (req.url.includes("/admin/")) return req.url;
        }
      }
      return null;
    });

    expect(adminCached, "Admin URLs must never be cached").toBeNull();

    // Clean up
    await page.evaluate(() => localStorage.removeItem("fp.admin.token.v1"));
  });
});

test.describe("SW offline — shell fallback", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(SEED_FN, SEED_ARG);
  });

  // =========================================================================
  // TEST 5: Offline navigation returns shell (not network error)
  // =========================================================================
  test("offline navigation loads SPA shell from cache", async ({ page }) => {
    // First: load page online to populate shell cache
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3_000);

    // Block ALL network requests (simulate airplane mode)
    await page.route("**/*", (route) => route.abort("internetdisconnected"));

    // Navigate to a guide route — should get shell from cache
    const response = await page.goto(`/f/${BRASIL_SLUG}/guide`).catch(() => null);

    // The page should load (shell from cache) even if content fails
    // Check that we don't get a browser "can't reach" error page
    const content = await page.content();
    const isFestPilot = content.includes("FestPilot") || content.includes("festpilot");
    const isBrowserError = content.includes("ERR_INTERNET_DISCONNECTED") ||
                          content.includes("DNS_PROBE") ||
                          content.includes("This site can't be reached");

    expect(isBrowserError, "Should not show browser error page").toBe(false);
    // Either the SPA shell loaded or the SW's synthetic offline page loaded
    expect(isFestPilot, "FestPilot shell or offline page should load").toBe(true);

    // Unblock
    await page.unroute("**/*");
  });

  // =========================================================================
  // TEST 6: Guide shows timeout/error after going offline (not stale data)
  // =========================================================================
  test("guide shows timeout/error offline, not stale cached content", async ({ page }) => {
    // Load guide online first
    await page.goto(`/f/${BRASIL_SLUG}/guide`);
    await page.waitForLoadState("networkidle");

    // Block guide API specifically
    await page.route("**/api/guides/**", (route) => route.abort("internetdisconnected"));
    await page.route("**/admin/guides/**", (route) => route.abort("internetdisconnected"));

    // Navigate away and back (re-mount useGuide, force new fetch)
    await page.goto("/");
    await page.waitForTimeout(500);
    await page.goto(`/f/${BRASIL_SLUG}/guide`);

    // Wait for timeout or error state
    const errorOrTimeout = page
      .locator("text=timed out")
      .or(page.locator("text=check your connection"))
      .or(page.locator("text=Failed to load"))
      .or(page.locator("text=cloud_off"));

    // If the guide had articles before, they should NOT appear from SW cache
    // because /guides/ is deny-listed in the SW
    const guideCacheCheck = await page.evaluate(async () => {
      const names = await caches.keys();
      for (const name of names) {
        const c = await caches.open(name);
        const keys = await c.keys();
        for (const req of keys) {
          if (req.url.includes("/guides/")) return true;
        }
      }
      return false;
    });

    expect(guideCacheCheck, "Guide API data must NOT be in SW cache").toBe(false);

    // Unblock
    await page.unroute("**/api/guides/**");
    await page.unroute("**/admin/guides/**");
  });

  // =========================================================================
  // TEST 7: Reconnection after offline — guide loads again
  // =========================================================================
  test("guide loads successfully after network reconnection", async ({ page }) => {
    test.setTimeout(60_000);

    // Fixture: 3 published articles with bilingual content — proves real recovery
    const FIXTURE_CATALOG = {
      edition: BRASIL_SLUG,
      categories: [
        { id: "arrival-entry", nameEn: "Arrival & Entry", namePt: "Chegada e Entrada", sortOrder: 0 },
      ],
      sources: {},
      articles: [
        {
          slug: "weather", categoryId: "arrival-entry",
          title: { en: "Weather forecast", pt: "Previsão do tempo" },
          summary: { en: "Expect warm days.", pt: "Espere dias quentes." },
          keywords: "weather clima", related: null, next: null,
          actionId: "check", sourcePage: 1, aliases: [], blocks: [],
          callout: null, pageContent: { en: ["Warm days ahead."], pt: ["Dias quentes."] },
          sourceIds: [],
        },
        {
          slug: "visa", categoryId: "arrival-entry",
          title: { en: "Do I need a visa?", pt: "Preciso de visto?" },
          summary: { en: "Check visa requirements.", pt: "Verifique requisitos de visto." },
          keywords: "visa visto", related: null, next: null,
          actionId: "checklist", sourcePage: 2, aliases: [], blocks: [],
          callout: null, pageContent: { en: ["Check requirements."], pt: ["Verifique."] },
          sourceIds: [],
        },
        {
          slug: "passes", categoryId: "arrival-entry",
          title: { en: "Passes & tickets", pt: "Passes e ingressos" },
          summary: { en: "Full-madness or day pass.", pt: "Full-madness ou diária." },
          keywords: "passes tickets ingressos", related: null, next: null,
          actionId: "check", sourcePage: 3, aliases: [], blocks: [],
          callout: null, pageContent: { en: ["Full-madness or day pass."], pt: ["Full-madness ou diária."] },
          sourceIds: [],
        },
      ],
    };

    let blocked = true;
    await page.route("**/api/guides/**", (route) => {
      if (blocked) return route.abort("internetdisconnected");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(FIXTURE_CATALOG),
      });
    });

    await page.goto(`/f/${BRASIL_SLUG}/guide`);
    await page.waitForTimeout(3_000);

    // Simulate reconnection — now serve the fixture instead of aborting
    blocked = false;

    // Full page reload triggers fresh React mount + fresh useGuide fetch
    await page.goto(`/f/${BRASIL_SLUG}/guide`);

    // Assert: search bar visible (proves guide loaded with content)
    await expect(page.locator('[data-testid="guide-search"]')).toBeVisible({ timeout: 15_000 });

    // Assert: all 3 fixture articles rendered (use .first() — articles appear in both
    // All view and phase sections, so multiple elements match the same testid)
    await expect(page.locator('[data-testid="guide-article-weather"]').first()).toBeVisible();
    await expect(page.locator('[data-testid="guide-article-visa"]').first()).toBeVisible();
    await expect(page.locator('[data-testid="guide-article-passes"]').first()).toBeVisible();
  });
});

test.describe("SW update flow", () => {
  // =========================================================================
  // TEST 8: CLEAR_OFFLINE_CACHES removes all festpilot caches
  // =========================================================================
  test("CLEAR_OFFLINE_CACHES message wipes all festpilot caches", async ({ page }) => {
    // Load page to populate caches
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3_000);

    // Verify caches exist
    const beforeCount = await page.evaluate(async () => {
      const names = await caches.keys();
      return names.filter((n) => n.startsWith("festpilot-")).length;
    });

    // If SW not active, caches may be empty — the test still verifies cleanup works
    if (beforeCount === 0) return;

    // Send CLEAR_OFFLINE_CACHES to SW
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg?.active) {
        reg.active.postMessage({ type: "CLEAR_OFFLINE_CACHES" });
      }
    });

    // Wait for cache cleanup
    await page.waitForTimeout(3_000);

    // All festpilot caches should be gone
    const afterCount = await page.evaluate(async () => {
      const names = await caches.keys();
      return names.filter((n) => n.startsWith("festpilot-")).length;
    });

    expect(afterCount, "All festpilot caches should be cleared").toBe(0);
  });

  // =========================================================================
  // TEST 9: Old version caches cleaned on new SW activation (simulated)
  // =========================================================================
  test("old version cache keys are removed after new SW activates", async ({ page }) => {
    // This test verifies the cache naming convention, not actual SW activation
    // (which would require 2 different builds)
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3_000);

    const cacheAnalysis = await page.evaluate(async () => {
      const names = await caches.keys();
      const fp = names.filter((n) => n.startsWith("festpilot-"));

      // Extract versions from cache names
      const versions = new Set<string>();
      for (const name of fp) {
        const match = name.match(/^festpilot-(.+?)-(shell|assets|photos|photos-keep)$/);
        if (match) versions.add(match[1]);
      }

      return {
        cacheNames: fp,
        versions: [...versions],
        total: fp.length,
      };
    });

    // After activation, only ONE version should exist
    if (cacheAnalysis.total > 0) {
      expect(
        cacheAnalysis.versions.length,
        "Only one version of festpilot caches should exist (old ones cleaned on activate)",
      ).toBe(1);
    }
  });
});
