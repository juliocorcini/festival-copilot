/**
 * SA5 — Bottom nav, lineup-only mode, discover flow, and edition switch regression (production).
 */
import { test, expect } from "@playwright/test";

const PROD = "https://festpilot.pages.dev";
const BRASIL_ID = "01MAMGJMZ5WQ6G10TEMY83VCVQ";
const BELGIUM_ID = "01KVVF5VERH4AB28NAM6NM65VD";
const BRASIL_SLUG = "tomorrowland-brasil-2027";
const BELGIUM_SLUG = "tomorrowland-belgium-2026";

test.use({ viewport: { width: 390, height: 844 } });

function storeForFestival(festivalId: string, slug: string): Record<string, string> {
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
    "fp.companion.v2": JSON.stringify({
      activeEditionKey: festivalId,
      byEdition: {
        [festivalId]: {
          music: "notStarted",
          travel: "notStarted",
          choices: { weekendId: null, dayKeys: [] },
          intent: "music",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

async function applyStore(page: import("@playwright/test").Page, state: Record<string, string>): Promise<void> {
  await page.goto(PROD);
  await page.evaluate((s) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, state);
}

function primaryNav(page: import("@playwright/test").Page) {
  return page.locator("nav[aria-label='Primary']");
}

test.describe("SA5 — Nav regression (production)", () => {
  test("Brasil bottom nav hides My Plan when withTimetable=false", async ({ page }) => {
    await applyStore(page, storeForFestival(BRASIL_ID, BRASIL_SLUG));
    await page.goto(PROD);
    await page.waitForLoadState("networkidle");

    const nav = primaryNav(page);
    await expect(nav).toBeVisible({ timeout: 15_000 });
    await expect(nav.locator('a[href="/plan"]')).not.toBeVisible();
    await expect(nav.locator('a[href="/timetable"]')).not.toBeVisible();
    await expect(nav.locator('a[href="/lineup"]')).toBeVisible({ timeout: 15_000 });
  });

  test("Belgium bottom nav shows all five tabs including My Plan", async ({ page }) => {
    await applyStore(page, storeForFestival(BELGIUM_ID, BELGIUM_SLUG));
    await page.goto(PROD);
    await page.waitForLoadState("networkidle");

    const nav = primaryNav(page);
    await expect(nav).toBeVisible({ timeout: 20_000 });
    const tabs = nav.locator("a");
    await expect(tabs).toHaveCount(5);
    await expect(nav.locator('a[href="/plan"]')).toBeVisible();
    await expect(nav.locator('a[href="/lineup"]')).toBeVisible({ timeout: 15_000 });
    await expect(nav.locator('a[href="/map"]')).toBeVisible();
    await expect(nav.locator('a[href="/squad"]')).toBeVisible();
  });

  test("Brasil lineup loads with artist grid visible", async ({ page }) => {
    await applyStore(page, storeForFestival(BRASIL_ID, BRASIL_SLUG));
    await page.goto(`${PROD}/lineup`);
    await page.waitForLoadState("networkidle");

    await expect(page.locator(".lineup-note")).toBeVisible({ timeout: 15_000 });
    const grids = page.locator(".grid");
    await expect(grids.first()).toBeVisible({ timeout: 15_000 });
    const totalCards = await grids.evaluateAll((els) =>
      els.reduce((sum, el) => sum + el.querySelectorAll(".gc").length, 0),
    );
    expect(totalCards).toBeGreaterThan(10);
  });

  test("Discover more artists opens music onboarding flow", async ({ page }) => {
    await applyStore(page, storeForFestival(BRASIL_ID, BRASIL_SLUG));
    await page.goto(`${PROD}/lineup`);
    await page.waitForLoadState("networkidle");

    const discover = page.getByTestId("discover-more-artists");
    await expect(discover).toBeVisible({ timeout: 20_000 });
    await discover.click();
    await page.waitForURL("**/onboarding/music**", { timeout: 15_000 });
    expect(page.url()).toContain("discover=1");
  });

  test("edition switch from Brasil to Belgium changes bottom nav tabs", async ({ page }) => {
    await applyStore(page, storeForFestival(BRASIL_ID, BRASIL_SLUG));
    await page.goto(`${PROD}/settings/festival`);
    await page.waitForLoadState("networkidle");

    const selector = page.getByTestId("edition-selector");
    await expect(selector).toBeVisible({ timeout: 20_000 });

    const belgiumBtn = selector.locator(`[data-edition-id="${BELGIUM_ID}"]`);
    await expect(belgiumBtn).toBeVisible();
    await belgiumBtn.click();

    await expect(selector.locator(`[data-edition-id="${BELGIUM_ID}"]`)).toHaveClass(/sel/, {
      timeout: 25_000,
    });
    await page.goto(PROD);
    await page.waitForLoadState("networkidle");

    const nav = primaryNav(page);
    await expect(nav.locator('a[href="/plan"]')).toBeVisible({ timeout: 30_000 });
    await expect(nav.locator("a")).toHaveCount(5);
  });
});