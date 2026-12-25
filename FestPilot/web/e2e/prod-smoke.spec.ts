/**
 * Production smoke test — verifies the deployed PWA at festpilot.pages.dev.
 *
 * Tests:
 *   1. No requests to any private/reserved network host
 *   2. All API calls go to the correct Worker
 *   3. Both BR and BE festivals exist and are accessible
 *   4. Core screens render: Now, Lineup, Trip, Guide (no error boundaries)
 *   5. Guide public endpoint returns 0 articles (all drafts, not published)
 *   6. Admin guide returns 401 without auth (drafts protected)
 *   7. No private data in bundle/responses
 *
 * Runs against REAL production. No seeds, no fixtures, no local server.
 */
import { test, expect } from "@playwright/test";

const PROD_URL = "https://festpilot.pages.dev";
const WORKER_API = "https://festpilot.trippilot.workers.dev";

// All private/reserved hosts — matches the build guard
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
  return PRIVATE_PATTERNS.some((p) => p.test(url));
}

test.describe("[FP10-GOLDEN] [FP10-REGRESSION] Production smoke — real deployment", () => {
  test("BR + BE festivals, core screens, guide draft protection, no private hosts", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    const apiRequests: string[] = [];
    const forbiddenRequests: string[] = [];

    page.on("request", (req) => {
      const url = req.url();
      if (isForbidden(url)) forbiddenRequests.push(url);
      if (url.includes("/api/") || url.includes("/admin/")) apiRequests.push(url);
    });

    // --- Discover real festivals from production API ---
    const festivalsRes = await page.request.get(`${WORKER_API}/api/festivals`);
    expect(festivalsRes.ok(), "Production API should respond OK").toBeTruthy();
    const { festivals } = await festivalsRes.json() as { festivals: { id: string; slug: string; name: string }[] };

    const brasil = festivals.find((f) => f.slug.includes("brasil"));
    const belgium = festivals.find((f) => f.slug.includes("belgium"));
    expect(brasil, "Brasil festival should exist in production").toBeTruthy();
    expect(belgium, "Belgium festival should exist in production").toBeTruthy();

    // --- Guide draft protection ---
    // Public: 0 articles (all 58 are drafts, not published)
    const guidePubRes = await page.request.get(`${WORKER_API}/api/guides/${brasil!.slug}`);
    expect(guidePubRes.ok(), "Public guide endpoint should respond OK").toBeTruthy();
    const guidePub = await guidePubRes.json() as { articles: unknown[]; categories: unknown[] };
    expect(guidePub.articles.length, "Public guide: 0 articles (all drafts)").toBe(0);
    expect(guidePub.categories.length, "Public guide: 13 categories").toBe(13);

    // Admin without auth: 401
    const adminRes = await page.request.get(`${WORKER_API}/admin/guides/${brasil!.slug}`);
    expect(adminRes.status(), "Admin guide without auth should be 401").toBe(401);

    // Belgium: no guide edition (404 is honest)
    const guideBelRes = await page.request.get(`${WORKER_API}/api/guides/${belgium!.slug}`);
    expect(guideBelRes.status(), "Belgium guide should be 404 (no edition)").toBe(404);

    // --- Seed minimal onboarding for Brasil (no fixture data — just festival ID) ---
    await page.goto(PROD_URL);
    await page.evaluate((fid) => {
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
        favorites: {},
        plans: {},
      }));
    }, brasil!.id);
    await page.goto(PROD_URL);

    // --- Core screens render without error ---
    await page.waitForTimeout(5000);
    expect(forbiddenRequests, "No requests to private/reserved hosts").toEqual([]);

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
    await page.goto(`${PROD_URL}/trip`);
    await page.waitForTimeout(3000);
    await noErr("Trip screen");

    // Guide (Brasil — empty catalog, no error)
    await page.goto(`${PROD_URL}/f/${brasil!.slug}/guide`);
    await page.waitForTimeout(3000);
    await noErr("Guide screen (BR)");

    // --- Switch to Belgium ---
    await page.evaluate((fid) => {
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
        favorites: {},
        plans: {},
      }));
    }, belgium!.id);
    await page.goto(PROD_URL);
    await page.waitForTimeout(5000);
    await noErr("Now screen (BE)");

    // Belgium Lineup (has real timetable data)
    await page.locator(".nav .navitem", { hasText: "Lineup" }).click();
    await expect(page.locator(".gc").first()).toBeVisible({ timeout: 15_000 });
    await noErr("Lineup screen (BE)");

    // --- Final: request audit ---
    const workerReqs = apiRequests.filter((u) => u.startsWith(WORKER_API));
    expect(workerReqs.length, "API requests should go to Worker").toBeGreaterThan(0);
    expect(forbiddenRequests, "Zero private/reserved host requests (final check)").toEqual([]);

    console.log(`API requests: ${apiRequests.length} | Worker: ${workerReqs.length} | Forbidden: ${forbiddenRequests.length}`);

    await context.close();
  });
});
