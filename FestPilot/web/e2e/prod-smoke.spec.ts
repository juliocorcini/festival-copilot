/**
 * Production smoke test — verifies the deployed PWA at festpilot.pages.dev
 * makes requests to the correct Worker API (not localhost).
 *
 * This test runs against the REAL production deployment.
 */
import { test, expect } from "@playwright/test";

const PROD_URL = "https://festpilot.pages.dev";
const WORKER_API = "https://festpilot.trippilot.workers.dev";
const FORBIDDEN_HOSTS = ["127.0.0.1", "localhost", "0.0.0.0"];

test.describe("Production smoke — real deployment", () => {
  test("no requests to localhost/private hosts; API calls go to Worker", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    const apiRequests: string[] = [];
    const forbiddenRequests: string[] = [];

    page.on("request", (req) => {
      const url = req.url();
      for (const host of FORBIDDEN_HOSTS) {
        if (url.includes(host)) {
          forbiddenRequests.push(url);
        }
      }
      if (url.includes("/api/") || url.includes("/admin/")) {
        apiRequests.push(url);
      }
    });

    // Discover the real Brasil festival ID from the production API
    const festivalsRes = await page.request.get(`${WORKER_API}/api/festivals`);
    const { festivals } = await festivalsRes.json() as { festivals: { id: string; slug: string }[] };
    const brasil = festivals.find((f) => f.slug.includes("brasil"));
    expect(brasil, "Brasil festival should exist in production").toBeTruthy();

    // Seed onboarding with the real production festival ID
    await page.goto(PROD_URL);
    await page.evaluate((fid) => {
      localStorage.setItem(
        "fp.store.v1",
        JSON.stringify({
          v: 1,
          onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
          favorites: {},
          plans: {},
        }),
      );
    }, brasil!.id);
    await page.goto(PROD_URL);

    // Wait for the app to load and make API calls
    await page.waitForTimeout(5000);

    // Verify: no forbidden requests
    expect(forbiddenRequests, "No requests should go to localhost/private hosts").toEqual([]);

    // Verify: API requests go to the Worker
    const workerRequests = apiRequests.filter((url) => url.startsWith(WORKER_API));
    expect(workerRequests.length, "At least one API request should go to the Worker").toBeGreaterThan(0);

    // Verify: app renders (no error boundary)
    const hasError = await page.locator("text=Something went wrong").count();
    expect(hasError, "No error boundary should be visible").toBe(0);

    // Verify: Now screen renders
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 15_000 });

    // Navigate to Lineup
    await page.locator(".nav .navitem", { hasText: "Lineup" }).click();
    await expect(page.locator(".gc").first()).toBeVisible({ timeout: 15_000 });

    // Navigate to Trip — the route should load without error (trip section renders
    // when activeEditionKey exists; without companion data it shows the app header).
    await page.goto(`${PROD_URL}/trip`);
    const tripError = await page.locator("text=Something went wrong").count();
    expect(tripError, "Trip route should not error").toBe(0);

    // Verify: guide public endpoint returns empty catalog (no approved articles yet)
    await page.goto(`${PROD_URL}/f/tomorrowland-brasil-2027/guide`);
    await page.waitForTimeout(3000);
    const guideError = await page.locator("text=Something went wrong").count();
    expect(guideError, "Guide should not show error boundary").toBe(0);

    console.log(`API requests observed: ${apiRequests.length}`);
    console.log(`Worker API requests: ${workerRequests.length}`);
    console.log(`Forbidden requests: ${forbiddenRequests.length}`);

    await context.close();
  });
});
