/**
 * SA5 — Bottom nav, discover flow, and edition switch regression (LOCAL runner).
 *
 * Local equivalent of qa-nav-regression.spec.ts (PROD_ONLY).
 * Covers 3 scenarios:
 *   1. Belgium (Festival B) shows all 5 bottom nav tabs (with_timetable=1)
 *   2. Discover more artists opens music onboarding flow
 *   3. Edition switch from Brasil to Festival B changes bottom nav tabs
 */
import { test, expect } from "./fixtures.js";
import { FESTIVAL_B, FESTIVAL_B_SLUG, FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG } from "./test-ids.mjs";

test.use({ viewport: { width: 390, height: 844 } });

if (!FESTIVAL_B) {
  throw new Error(
    "[SA5-NAV-LOCAL] FATAL: Festival B not seeded. " +
      "global-setup.mjs must insert the e2e-fest-b fixture into local D1.",
  );
}

function storeForFestival(
  festivalId: string,
  slug: string,
): Record<string, string> {
  return {
    "fp.festival.slug": slug,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId,
        weekendIds: [],
        dayKeys: [],
        completed: true,
      },
      favorites: {},
      plans: {},
    }),
    "fp.companion.v1": JSON.stringify({
      schema: 1,
      activeEditionKey: festivalId,
      byEdition: {
        [festivalId]: {
          intentSeen: true,
          music: "notStarted",
          travel: "notStarted",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

function primaryNav(page: import("@playwright/test").Page) {
  return page.locator("nav[aria-label='Primary']");
}

test.describe("SA5 — Nav regression (local)", () => {
  test("Belgium (Festival B) bottom nav shows all five tabs including My Plan", async ({
    page,
  }) => {
    const state = storeForFestival(FESTIVAL_B, FESTIVAL_B_SLUG);
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto("/");

    const nav = primaryNav(page);
    await expect(nav).toBeVisible({ timeout: 15_000 });

    const tabs = nav.locator("a");
    await expect(tabs).toHaveCount(5);
    await expect(nav.locator('a[href="/plan"]')).toBeVisible();
    await expect(nav.locator('a[href="/lineup"]')).toBeVisible();
    await expect(nav.locator('a[href="/map"]')).toBeVisible();
    await expect(nav.locator('a[href="/squad"]')).toBeVisible();
  });

  test("Discover more artists opens music onboarding flow", async ({ page }) => {
    const state = storeForFestival(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG);
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto("/lineup");

    const discover = page.getByTestId("discover-more-artists");
    await expect(discover).toBeVisible({ timeout: 20_000 });
    await discover.click();
    await page.waitForURL("**/onboarding/music**", { timeout: 15_000 });
    expect(page.url()).toContain("discover=1");
  });

  test("edition switch from Brasil to Festival B changes bottom nav tabs", async ({
    page,
  }) => {
    const state = storeForFestival(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG);
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto("/");
    const nav = primaryNav(page);
    await expect(nav).toBeVisible({ timeout: 10_000 });
    await expect(
      nav.locator("a").filter({ hasText: /my plan|meu plano/i }),
    ).not.toBeVisible({ timeout: 3_000 });

    await page.goto("/settings/festival");
    const edSel = page.getByTestId("edition-selector");
    await expect(edSel).toBeVisible({ timeout: 15_000 });

    const festBBtn = edSel.locator(`[data-edition-id="${FESTIVAL_B}"]`);
    await expect(festBBtn).toBeVisible({ timeout: 10_000 });
    await festBBtn.click();

    await expect(
      edSel.locator(`[data-edition-id="${FESTIVAL_B}"]`),
    ).toHaveClass(/sel/, { timeout: 15_000 });

    // Navigate back via stack header (not page.goto which re-runs addInitScript)
    await page.goBack();
    await page.waitForURL("**/settings**", { timeout: 10_000 });
    // Go to home via nav
    const homeLink = page.locator('a[href="/"]').first();
    await expect(homeLink).toBeVisible({ timeout: 10_000 });
    await homeLink.click();
    await page.waitForURL("**/", { timeout: 10_000 });

    const navAfter = primaryNav(page);
    await expect(navAfter).toBeVisible({ timeout: 15_000 });
    // Festival B has with_timetable=1 → Plan tab should appear
    await expect(navAfter.locator('a[href="/plan"]')).toBeVisible({ timeout: 15_000 });
    await expect(navAfter.locator("a")).toHaveCount(5);
  });
});
