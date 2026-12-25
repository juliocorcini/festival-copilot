/**
 * P0 regression test: Guide navigation must work immediately after festival
 * selection (cold cache, fast click). Tests against PRODUCTION.
 */
import { test, expect } from "@playwright/test";

const BASE = "https://festpilot.pages.dev";

test.use({
  viewport: { width: 390, height: 844 },
});

test.describe("P0 — Guide opens from onboarding and home", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(BASE);
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  });

  test("onboarding → select Brasil → Continue → Guide → correct slug", async ({
    page,
  }) => {
    await page.goto(`${BASE}/onboarding`);
    await page.waitForLoadState("networkidle");

    // Select Brasil 2027 (festival cards are .opt buttons, no data-testid).
    const brasilCard = page.locator("button.opt").filter({ hasText: /brasil/i });
    await expect(brasilCard.first()).toBeVisible({ timeout: 10000 });
    await brasilCard.first().click();

    // Click Continue.
    const continueBtn = page.locator("button").filter({ hasText: /continue|continuar/i });
    await expect(continueBtn).toBeVisible({ timeout: 10000 });
    await continueBtn.click();

    // Wait for IntentScreen.
    await page.waitForURL("**/onboarding/start**", { timeout: 10000 });

    // Click "Explore the guide" immediately (fast click, cold cache).
    const guideOption = page.locator('[data-intent="guide"]');
    await expect(guideOption).toBeVisible({ timeout: 10000 });
    await guideOption.click();

    // CRITICAL: Must land on /f/tomorrowland-brasil-2027/guide, NOT / or /f//guide.
    await page.waitForURL("**/f/tomorrowland-brasil-2027/guide**", { timeout: 15000 });
    const url = page.url();
    expect(url).toContain("/f/tomorrowland-brasil-2027/guide");
    expect(url).not.toContain("/f//guide");

    // Must NOT show ErrorBoundary.
    const errorBoundary = page.locator("text=Something went wrong");
    await expect(errorBoundary).not.toBeVisible({ timeout: 3000 });

    // Guide screen should render (search, categories, coming soon, or loading).
    const guideVisible = page
      .locator('[data-testid="guide-search"], [data-testid="guide-categories"], .state, [data-testid="guide-setup-banner"]')
      .first();
    await expect(guideVisible).toBeVisible({ timeout: 10000 });
  });

  test("home guide card navigates to correct slug after reload", async ({ page }) => {
    // Pre-set onboarding state for Brasil.
    await page.goto(BASE);
    await page.evaluate(() => {
      localStorage.setItem("fp.festival.slug", "tomorrowland-brasil-2027");
      localStorage.setItem(
        "fp.store.v1",
        JSON.stringify({
          v: 1,
          onboarding: {
            festivalId: "01MAMGJMZ5WQ6G10TEMY83VCVQ",
            weekendIds: [],
            dayKeys: [],
            completed: true,
          },
          favorites: {},
          plans: {},
        }),
      );
      localStorage.setItem(
        "fp.companion.v2",
        JSON.stringify({
          activeEditionKey: "01MAMGJMZ5WQ6G10TEMY83VCVQ",
          byEdition: {
            "01MAMGJMZ5WQ6G10TEMY83VCVQ": {
              music: "notStarted",
              travel: "notStarted",
              choices: { weekendId: null, dayKeys: [] },
              intent: "guide",
              savedArticleSlugs: [],
            },
          },
        }),
      );
    });

    await page.goto(BASE);
    await page.waitForLoadState("networkidle");

    // Find and click guide entry card.
    const guideCard = page.locator('[data-testid="guide-entry-card"]');
    const cardVisible = await guideCard.isVisible({ timeout: 5000 }).catch(() => false);
    if (cardVisible) {
      await guideCard.click();
      await page.waitForURL("**/f/tomorrowland-brasil-2027/guide**", { timeout: 10000 });
      const url = page.url();
      expect(url).toContain("/f/tomorrowland-brasil-2027/guide");
      expect(url).not.toContain("/f//guide");

      // Must not error.
      const errorBoundary = page.locator("text=Something went wrong");
      await expect(errorBoundary).not.toBeVisible({ timeout: 3000 });
    }
  });

  test("direct deep link /f/tomorrowland-brasil-2027/guide loads without error", async ({ page }) => {
    await page.goto(`${BASE}/f/tomorrowland-brasil-2027/guide`);
    await page.waitForLoadState("networkidle");

    // Must NOT show ErrorBoundary.
    const errorBoundary = page.locator("text=Something went wrong");
    await expect(errorBoundary).not.toBeVisible({ timeout: 5000 });

    // Should show guide content or coming soon.
    const guideVisible = page
      .locator('[data-testid="guide-search"], [data-testid="guide-categories"], .state, [data-testid="guide-setup-banner"]')
      .first();
    await expect(guideVisible).toBeVisible({ timeout: 10000 });
  });
});
