/**
 * [FP10-GOLDEN] [FP10-REGRESSION] Smoke test — LOCAL runner.
 *
 * Converted from prod-smoke.spec.ts (production) to run against localhost preview.
 * Uses fixtures.js harness + test-ids.mjs for seeded festivals.
 *
 * Target: web/e2e/prod-smoke-local.spec.ts (REPLACES prod-smoke.spec.ts for runner)
 * Original: pointed to festpilot.pages.dev + trippilot.workers.dev.
 *
 * Changes from original:
 *   - PROD_URL → "/" (relative, webServer)
 *   - WORKER_API → API_URL from fixtures (localhost:8787)
 *   - Festival discovery from local D1 (seeded by global-setup.mjs)
 *   - Uses FESTIVAL_ID, FESTIVAL_B from test-ids.mjs
 *   - Private host check: verifies no requests escape to PRODUCTION
 *     (inverse of original — now localhost IS expected, production is forbidden)
 *   - Article count assertion adapted: local D1 may have different article counts
 *     than production, but drafts must still be hidden from public
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_ID, FESTIVAL_B, W1, FESTIVAL_B_W1 } from "./test-ids.mjs";

const BRASIL_SLUG = "tomorrowland-brasil-2027";

const PRODUCTION_PATTERNS = [
  /festpilot\.pages\.dev/,
  /trippilot\.workers\.dev/,
  /cloudflareinsights\.com/,
];

function isProductionLeak(url: string): boolean {
  return PRODUCTION_PATTERNS.some((p) => p.test(url));
}

test.describe("[FP10-GOLDEN] [FP10-REGRESSION] Smoke test — local runner", () => {

  test("BR + BE festivals, core screens, guide draft protection, no production leaks", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    const productionLeaks: string[] = [];
    const apiRequests: string[] = [];

    page.on("request", (req) => {
      const url = req.url();
      if (isProductionLeak(url)) productionLeaks.push(url);
      if (url.includes("/api/") || url.includes("/admin/")) apiRequests.push(url);
    });

    // --- Discover festivals from LOCAL API ---
    const festivalsRes = await page.request.get(`${API_URL}/api/festivals`);
    expect(festivalsRes.ok(), "Local API should respond OK").toBeTruthy();
    const { festivals } = await festivalsRes.json() as { festivals: { id: string; slug: string; name: string }[] };

    const brasil = festivals.find((f) => f.id === FESTIVAL_ID);
    const belgium = festivals.find((f) => f.id === FESTIVAL_B);
    expect(brasil, "Brasil festival exists in local D1").toBeTruthy();
    expect(belgium, "Belgium festival exists in local D1").toBeTruthy();

    // --- Guide draft protection ---
    // Public API: drafts must NOT appear
    const guidePubRes = await page.request.get(`${API_URL}/api/guides/${BRASIL_SLUG}`);
    if (guidePubRes.ok()) {
      const guidePub = await guidePubRes.json() as { articles: unknown[]; categories: unknown[] };
      // Guard against vacuous truth: seed has 59 articles (1 approved + 58 draft).
      // Public API filters to approved-only. At least 1 must be returned to prove
      // the loop below actually iterates (otherwise the for-loop passes on 0 items).
      expect(
        guidePub.articles.length,
        "Guide seed must have at least 1 article (vacuous guard)",
      ).toBeGreaterThanOrEqual(1);
      // Every article returned by the public API must be approved, never draft/retired.
      for (const article of guidePub.articles as Array<{ summaryStatus?: string }>) {
        expect(article.summaryStatus).not.toBe("draft");
        expect(article.summaryStatus).not.toBe("retired");
      }
    }
    // 404 is also acceptable (guide edition may not exist in local D1 seed)

    // Admin without auth: 401
    const adminRes = await page.request.get(`${API_URL}/admin/guides/${BRASIL_SLUG}`);
    expect(adminRes.status(), "Admin guide without auth = 401").toBe(401);

    // --- Seed onboarding for Brasil ---
    await page.goto("/");
    await page.evaluate(({ fid }) => {
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
        favorites: {},
        plans: {},
      }));
    }, { fid: FESTIVAL_ID });
    await page.goto("/");

    // --- Core screens render without error ---
    await page.waitForTimeout(5000);
    expect(productionLeaks, "No requests escaped to production").toEqual([]);

    const noErr = async (label: string) => {
      const count = await page.locator("text=Something went wrong").count();
      expect(count, `${label}: no error boundary`).toBe(0);
    };

    // Now & Next
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 15_000 });
    await noErr("Now screen");

    // Lineup
    await page.locator(".nav .navitem", { hasText: "Lineup" }).click();
    await page.waitForTimeout(3000);
    await noErr("Lineup screen");

    // Trip
    await page.goto("/trip");
    await page.waitForTimeout(3000);
    await noErr("Trip screen");

    // Guide (Brasil — may be empty catalog, no error)
    await page.goto(`/f/${BRASIL_SLUG}/guide`);
    await page.waitForTimeout(3000);
    await noErr("Guide screen (BR)");

    // --- Switch to Belgium ---
    await page.evaluate(({ fid }) => {
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
        favorites: {},
        plans: {},
      }));
    }, { fid: FESTIVAL_B });
    await page.goto("/");
    await page.waitForTimeout(5000);
    await noErr("Now screen (BE)");

    // Belgium Lineup (has real timetable data from global-setup seed)
    await page.locator(".nav .navitem", { hasText: "Lineup" }).click();
    await expect(page.locator(".gc").first()).toBeVisible({ timeout: 15_000 });
    await noErr("Lineup screen (BE)");

    // --- Final: request audit ---
    const localReqs = apiRequests.filter((u) => u.includes("127.0.0.1") || u.includes("localhost"));
    expect(localReqs.length, "API requests hit local server").toBeGreaterThan(0);
    expect(productionLeaks, "Zero production leaks (final check)").toEqual([]);

    await context.close();
  });
});
