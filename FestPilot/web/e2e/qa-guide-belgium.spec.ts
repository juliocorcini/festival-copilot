/**
 * SA7 — Belgium guide URL without a guide edition (production PWA).
 * Plus read-only admin CRUD auth guards (production API).
 */
import { test, expect } from "@playwright/test";

const PROD = "https://festpilot.pages.dev";
const API = "https://festpilot.trippilot.workers.dev";
const BELGIUM_ID = "01KVVF5VERH4AB28NAM6NM65VD";
const BELGIUM_SLUG = "tomorrowland-belgium-2026";
const GUIDE_PATH = `/f/${BELGIUM_SLUG}/guide`;
const BRASIL_GUIDE_EDITION = "tomorrowland-brasil-2027";

test.use({ viewport: { width: 390, height: 844 } });

function belgiumStore(): Record<string, string> {
  return {
    "fp.festival.slug": BELGIUM_SLUG,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId: BELGIUM_ID,
        weekendIds: [],
        dayKeys: [],
        completed: true,
      },
      favorites: {},
      plans: {},
    }),
    "fp.companion.v1": JSON.stringify({
      schema: 1,
      activeEditionKey: BELGIUM_ID,
      byEdition: {
        [BELGIUM_ID]: {
          intentSeen: true,
          music: "completed",
          travel: "notStarted",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

async function seedBelgium(page: import("@playwright/test").Page): Promise<void> {
  await page.goto(PROD);
  await page.evaluate((state) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [k, v] of Object.entries(state)) localStorage.setItem(k, v);
  }, belgiumStore());
}

test.describe("SA7 — Belgium guide without edition (production)", () => {
  test.beforeEach(async ({ page }) => {
    await seedBelgium(page);
  });

  test("guide deep link loads gracefully with coming-soon empty state", async ({ page }) => {
    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");

    await expect(page.locator("text=Something went wrong")).not.toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/Guide fetch failed/i)).not.toBeVisible();
    await expect(page.getByText(/fetch failed:\s*404/i)).not.toBeVisible();

    await expect(
      page.getByText(/being prepared|está sendo preparado|will appear here|quando publicado|coming soon/i),
    ).toBeVisible({ timeout: 20_000 });

    await expect(page).toHaveURL(new RegExp(`${BELGIUM_SLUG}/guide`));
  });

  test("back navigation from Belgium guide returns to home", async ({ page }) => {
    await page.goto(`${PROD}${GUIDE_PATH}`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Back" }).click();
    await page.waitForURL("**/", { timeout: 15_000 });
    expect(new URL(page.url()).pathname).toBe("/");
  });
});

test.describe("[FP09-ADMIN] SA7 — Admin guide CRUD auth (production API, read-only)", () => {
  test("PUT article without x-admin-token returns 401", async ({ request }) => {
    const res = await request.put(
      `${API}/admin/guides/${BRASIL_GUIDE_EDITION}/articles/visa`,
      {
        data: { expectedRevision: 1, summaryEn: "should not apply" },
      },
    );
    expect(res.status()).toBe(401);
  });

  test("POST approve without x-admin-token returns 401", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${BRASIL_GUIDE_EDITION}/articles/visa/approve`,
      { data: { expectedRevision: 1 } },
    );
    expect(res.status()).toBe(401);
  });
});