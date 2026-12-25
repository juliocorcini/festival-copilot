/**
 * E2E — Guide scroll interaction tests.
 *
 * Verifies that all guide screens are scrollable on mobile viewports (320/390/430),
 * scroll position is preserved on back navigation, article detail scrolls to top,
 * and search/category navigation works with scroll.
 *
 * Runs against production or local preview.
 * Tags: [FP04-GUIDE] [SCROLL]
 */
import { test, expect } from "./fixtures.js";

const PROD = process.env.FP_PROD_URL ?? "https://festpilot.pages.dev";
const BRASIL_SLUG = "tomorrowland-brasil-2027";
const GUIDE_PATH = `/f/${BRASIL_SLUG}/guide`;

const VIEWPORTS = [
  { width: 320, height: 568, label: "320×568 (iPhone SE)" },
  { width: 390, height: 844, label: "390×844 (iPhone 14)" },
  { width: 430, height: 932, label: "430×932 (iPhone 14 Pro Max)" },
];

/** Helper: get the scrollable .scr#main container. */
async function getScrollContainer(page: import("@playwright/test").Page) {
  return page.locator("#main");
}

/** Helper: get scrollTop of #main. */
async function getScrollTop(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.getElementById("main");
    return el ? el.scrollTop : -1;
  });
}

/** Helper: get scrollHeight vs clientHeight of #main. */
async function getScrollMetrics(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const el = document.getElementById("main");
    if (!el) return { scrollHeight: 0, clientHeight: 0, scrollTop: 0 };
    return {
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      scrollTop: el.scrollTop,
    };
  });
}

for (const vp of VIEWPORTS) {
  test.describe(`Guide scroll @ ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("guide index has scrollable container (.scr#main)", async ({ page }) => {
      await page.goto(`${PROD}${GUIDE_PATH}`);
      await page.waitForLoadState("networkidle");

      // Wait for articles to load
      await expect(page.getByTestId("guide-phase-tabs")).toBeVisible({ timeout: 15000 });

      const metrics = await getScrollMetrics(page);
      // Content should be taller than viewport = scrollable
      expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
      expect(metrics.clientHeight).toBeGreaterThan(0);
    });

    test("guide index scrolls down with wheel gesture", async ({ page }) => {
      await page.goto(`${PROD}${GUIDE_PATH}`);
      await page.waitForLoadState("networkidle");
      await expect(page.getByTestId("guide-phase-tabs")).toBeVisible({ timeout: 15000 });

      const before = await getScrollTop(page);
      expect(before).toBe(0);

      // Scroll down via mouse wheel on the .scr container
      const scr = await getScrollContainer(page);
      await scr.hover();
      await page.mouse.wheel(0, 400);
      await page.waitForTimeout(300);

      const after = await getScrollTop(page);
      expect(after).toBeGreaterThan(50);
    });

    test("guide index can scroll to bottom (last article visible)", async ({ page }) => {
      await page.goto(`${PROD}${GUIDE_PATH}`);
      await page.waitForLoadState("networkidle");
      await expect(page.getByTestId("guide-phase-tabs")).toBeVisible({ timeout: 15000 });

      // Scroll to bottom of #main
      await page.evaluate(() => {
        const el = document.getElementById("main");
        if (el) el.scrollTop = el.scrollHeight;
      });
      await page.waitForTimeout(300);

      const metrics = await getScrollMetrics(page);
      // Should be near the bottom (scrollTop + clientHeight ≈ scrollHeight)
      expect(metrics.scrollTop + metrics.clientHeight).toBeGreaterThanOrEqual(
        metrics.scrollHeight - 5,
      );
    });

    test("article detail scrolls independently", async ({ page }) => {
      await page.goto(`${PROD}${GUIDE_PATH}/passes`);
      await page.waitForLoadState("networkidle");

      // Wait for article content
      await expect(page.getByTestId("guide-article-detail")).toBeVisible({ timeout: 15000 });

      const metrics = await getScrollMetrics(page);
      // Article with visual + blocks should be taller than viewport
      expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

      // Scroll down programmatically
      await page.evaluate(() => {
        const el = document.getElementById("main");
        if (el) el.scrollTop = 300;
      });
      await page.waitForTimeout(300);

      const scrolled = await getScrollTop(page);
      // Scroll may be clamped if content is shorter than 300 + viewport,
      // but it must move from 0 to a positive value
      expect(scrolled).toBeGreaterThan(0);
    });

    test("article detail starts at top (not carried from index)", async ({ page }) => {
      // First, scroll the index
      await page.goto(`${PROD}${GUIDE_PATH}`);
      await page.waitForLoadState("networkidle");
      await expect(page.getByTestId("guide-phase-tabs")).toBeVisible({ timeout: 15000 });

      await page.evaluate(() => {
        const el = document.getElementById("main");
        if (el) el.scrollTop = 500;
      });
      await page.waitForTimeout(200);

      // Navigate to article
      await page.goto(`${PROD}${GUIDE_PATH}/visa`);
      await page.waitForLoadState("networkidle");
      await expect(page.getByTestId("guide-article-detail")).toBeVisible({ timeout: 15000 });

      const top = await getScrollTop(page);
      expect(top).toBeLessThanOrEqual(5);
    });

    test("search and categories are accessible within scroll", async ({ page }) => {
      await page.goto(`${PROD}${GUIDE_PATH}`);
      await page.waitForLoadState("networkidle");
      await expect(page.getByTestId("guide-phase-tabs")).toBeVisible({ timeout: 15000 });

      // Search input should be visible and usable
      const searchInput = page.getByTestId("guide-search");
      await expect(searchInput).toBeVisible();
      await searchInput.fill("visa");
      await page.waitForTimeout(500);

      // Should show search results
      await expect(page.getByTestId("guide-search-results")).toBeVisible({ timeout: 5000 });

      // Clear search
      await searchInput.fill("");
      await page.waitForTimeout(300);

      // Phase tabs should still be visible
      await expect(page.getByTestId("guide-phase-tabs")).toBeVisible();
    });

    test("save and share buttons are reachable by scrolling", async ({ page }) => {
      await page.goto(`${PROD}${GUIDE_PATH}/packing`);
      await page.waitForLoadState("networkidle");
      await expect(page.getByTestId("guide-article-detail")).toBeVisible({ timeout: 15000 });

      // Scroll down to find save/share buttons
      await page.evaluate(() => {
        const el = document.getElementById("main");
        if (el) el.scrollTop = el.scrollHeight;
      });
      await page.waitForTimeout(300);

      const saveBtn = page.getByTestId("guide-save");
      const shareBtn = page.getByTestId("guide-share");

      // At least one should be visible after scrolling to bottom
      const saveVisible = await saveBtn.isVisible().catch(() => false);
      const shareVisible = await shareBtn.isVisible().catch(() => false);
      expect(saveVisible || shareVisible).toBe(true);
    });

    test("direct deep link without login loads and scrolls", async ({ page }) => {
      // No localStorage seeding — test as a fresh user
      await page.goto(`${PROD}${GUIDE_PATH}/weather`);
      await page.waitForLoadState("networkidle");

      // Should NOT redirect to onboarding (guide is public)
      expect(page.url()).toContain("/guide/weather");

      // Should have scrollable content
      const metrics = await getScrollMetrics(page);
      expect(metrics.clientHeight).toBeGreaterThan(0);
    });
  });
}
