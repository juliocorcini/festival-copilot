/**
 * SA7 — Trip standalone route and home TripCard (production PWA).
 */
import { test, expect } from "@playwright/test";

const PROD = "https://festpilot.pages.dev";
const BRASIL_ID = "01MAMGJMZ5WQ6G10TEMY83VCVQ";
const BRASIL_SLUG = "tomorrowland-brasil-2027";

test.use({ viewport: { width: 390, height: 844 } });

function brasilStore(): Record<string, string> {
  return {
    "fp.festival.slug": BRASIL_SLUG,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId: BRASIL_ID,
        weekendIds: [],
        dayKeys: [],
        completed: true,
      },
      favorites: {},
      plans: {},
    }),
    "fp.companion.v1": JSON.stringify({
      schema: 1,
      activeEditionKey: BRASIL_ID,
      byEdition: {
        [BRASIL_ID]: {
          intentSeen: true,
          music: "completed",
          travel: "notStarted",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

async function seedBrasil(page: import("@playwright/test").Page): Promise<void> {
  await page.goto(PROD);
  await page.evaluate((state) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [k, v] of Object.entries(state)) localStorage.setItem(k, v);
  }, brasilStore());
}

test.describe("[FP06-PLAN] [FP07-BUDGET] SA7 — Trip route (production)", () => {
  test.beforeEach(async ({ page }) => {
    await seedBrasil(page);
  });

  test("/trip renders checklist and Pearls calculator", async ({ page }) => {
    await page.goto(`${PROD}/trip`);
    await page.waitForLoadState("networkidle");

    await expect(page.getByTestId("trip-section")).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId("trip-checklist")).toBeVisible();
    await expect(page.getByTestId("checklist-item-docs-connections")).toBeVisible();
    await expect(page.getByTestId("pearls-calculator")).toBeVisible();
  });

  test("after saving trip data, home shows TripCard; back from trip returns home", async ({ page }) => {
    await page.goto(`${PROD}/trip`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("trip-section")).toBeVisible({ timeout: 25_000 });

    await page
      .getByTestId("checklist-item-docs-connections")
      .getByRole("button", { name: "Mark done" })
      .click();
    await page.getByTestId("trip-back-home").click();
    await page.waitForURL("**/", { timeout: 15_000 });

    await expect(page.getByTestId("trip-card")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("trip-card-checklist")).toContainText(/1\/11|Checklist/i);

    await page.goto(`${PROD}/trip`);
    await page.waitForLoadState("networkidle");
    await page.getByTestId("trip-back-home").click();
    await page.waitForURL("**/", { timeout: 15_000 });
    expect(new URL(page.url()).pathname).toBe("/");
  });
});