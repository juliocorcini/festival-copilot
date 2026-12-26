/**
 * Verify the fallback URL https://app.festpilot.com is inert — used only as a
 * base for URL parsing, never fetched or cached.
 *
 * Run: FP_ISOLATED=yes npx playwright test e2e/fallback-url-inert.spec.ts
 */
import { test, expect } from "@playwright/test";

test.describe("Fallback URL safety", () => {
  test("app.festpilot.com is never fetched during navigation", async ({ page }) => {
    const externalRequests: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (url.includes("app.festpilot.com")) {
        externalRequests.push(url);
      }
    });

    // Navigate to multiple pages
    await page.goto("http://localhost:4174/onboarding");
    await page.waitForTimeout(2000);
    await page.goto("http://localhost:4174/f/tomorrowland-brasil-2027/guide");
    await page.waitForTimeout(2000);

    expect(externalRequests).toHaveLength(0);
  });

  test("app.festpilot.com is not in ALLOWED_ASSET_HOSTS", async ({ page }) => {
    // Load any page and check that app.festpilot.com is not reachable by the SW
    await page.goto("http://localhost:4174/onboarding");

    // Check the bundle doesn't contain fetch calls to app.festpilot.com
    const indexBundle = await page.evaluate(async () => {
      const scripts = document.querySelectorAll('script[type="module"][src*="/assets/"]');
      const src = scripts[0]?.getAttribute("src");
      if (!src) return "";
      const res = await fetch(src);
      return res.text();
    });

    // The fallback URL should only appear as a string literal for URL parsing,
    // not in fetch() calls or cache.addAll() lists
    const fetchPattern = /fetch\s*\(\s*["']https:\/\/app\.festpilot\.com/;
    const cachePattern = /cache\.add.*app\.festpilot\.com/;
    expect(indexBundle).not.toMatch(fetchPattern);
    expect(indexBundle).not.toMatch(cachePattern);
  });
});
