/**
 * SA5 — Guide flow smoke tests against production PWA + production API checks in-browser.
 */
import { test, expect } from "@playwright/test";

const PROD = "https://festpilot.pages.dev";
const API = "https://festpilot.trippilot.workers.dev";
const BRASIL_ID = "01MAMGJMZ5WQ6G10TEMY83VCVQ";
const BRASIL_SLUG = "tomorrowland-brasil-2027";
const GUIDE_PATH = `/f/${BRASIL_SLUG}/guide`;

test.use({ viewport: { width: 390, height: 844 } });

function brasilStorePayload(): Record<string, string> {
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
    "fp.companion.v2": JSON.stringify({
      activeEditionKey: BRASIL_ID,
      byEdition: {
        [BRASIL_ID]: {
          music: "notStarted",
          travel: "notStarted",
          choices: { weekendId: null, dayKeys: [] },
          intent: "guide",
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
  }, brasilStorePayload());
}

test.describe("SA5 — Guide smoke (production)", () => {
  test.beforeEach(async ({ page }) => {
    await seedBrasil(page);
  });

  test("deep link /f/tomorrowland-brasil-2027/guide loads without ErrorBoundary", async ({ page }) => {
    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");

    await expect(page.locator("text=Something went wrong")).not.toBeVisible({ timeout: 5000 });
    await expect(page).toHaveURL(new RegExp(`${BRASIL_SLUG}/guide`));
    await expect(page.locator(".state, [data-testid='guide-setup-banner']").first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("empty public guide shows coming soon, not article not found", async ({ page }) => {
    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText(/being prepared|está sendo preparado|will appear here|quando publicado/i),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Article not found", { exact: true })).not.toBeVisible();
    await expect(page.getByText("Artigo não encontrado", { exact: true })).not.toBeVisible();
  });

  test("search shows no-results for query when guide test articles enable the search UI", async ({ page }) => {
    await page.evaluate(() => localStorage.setItem("__fp_guide_test", "1"));
    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");

    const search = page.getByTestId("guide-search");
    await expect(search).toBeVisible({ timeout: 15_000 });
    await search.fill("quantum physics theorem");
    await expect(page.getByTestId("guide-no-results")).toBeVisible({ timeout: 10_000 });
  });

  test("back navigation from guide returns to home", async ({ page }) => {
    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Back" }).click();
    await page.waitForURL("**/", { timeout: 10_000 });
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("PT/EN switching updates guide copy", async ({ page }) => {
    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/being prepared/i)).toBeVisible({ timeout: 15_000 });

    await page.goto(`${PROD}/settings/appearance`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Português" }).click();

    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/está sendo preparado|quando publicado/i)).toBeVisible({ timeout: 15_000 });
  });

  test("guide does not block lineup — lineup screen loads after visiting guide", async ({ page }) => {
    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("text=Something went wrong")).not.toBeVisible();

    await page.goto(`${PROD}/lineup`);
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".lineup-note, .grid").first()).toBeVisible({ timeout: 25_000 });
  });
});

test.describe("SA5 — Admin preview guard (API)", () => {
  test("admin guide preview without x-admin-token returns 401", async ({ request }) => {
    const res = await request.get(`${API}/admin/guides/${BRASIL_SLUG}`);
    expect(res.status()).toBe(401);
  });
});