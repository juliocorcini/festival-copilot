/**
 * SA7 — Belgium guide URL without a guide edition (LOCAL runner).
 *
 * Local equivalent of qa-guide-belgium.spec.ts (PROD_ONLY).
 * Festival B has no guide_edition in local D1 → guide API returns 404 → "coming soon".
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_B, FESTIVAL_B_SLUG } from "./test-ids.mjs";

const GUIDE_PATH = `/f/${FESTIVAL_B_SLUG}/guide`;
const BRASIL_GUIDE_EDITION = "e2e-brasil-2027";

test.use({ viewport: { width: 390, height: 844 } });

if (!FESTIVAL_B) {
  throw new Error(
    "[SA7-LOCAL] FATAL: Festival B not seeded. " +
      "global-setup.mjs must insert the e2e-fest-b fixture into local D1.",
  );
}

function belgiumStore(): Record<string, string> {
  return {
    "fp.festival.slug": FESTIVAL_B_SLUG,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId: FESTIVAL_B,
        weekendIds: [],
        dayKeys: [],
        completed: true,
      },
      favorites: {},
      plans: {},
    }),
    "fp.companion.v1": JSON.stringify({
      schema: 1,
      activeEditionKey: FESTIVAL_B,
      byEdition: {
        [FESTIVAL_B]: {
          intentSeen: true,
          music: "completed",
          travel: "notStarted",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

test.describe("SA7 — Belgium guide without edition (local)", () => {
  test.beforeEach(async ({ page }) => {
    const state = belgiumStore();
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );
  });

  test("guide deep link loads gracefully with coming-soon empty state", async ({ page }) => {
    await page.goto(GUIDE_PATH);

    await expect(page.locator("text=Something went wrong")).not.toBeVisible({ timeout: 5_000 });
    await expect(page.getByText(/Guide fetch failed/i)).not.toBeVisible();
    await expect(page.getByText(/fetch failed:\s*404/i)).not.toBeVisible();

    await expect(
      page.getByText(
        /being prepared|está sendo preparado|will appear here|quando publicado|coming soon/i,
      ),
    ).toBeVisible({ timeout: 15_000 });

    await expect(page).toHaveURL(new RegExp(`${FESTIVAL_B_SLUG}/guide`));
  });

  test("back navigation from Belgium guide returns to home", async ({ page }) => {
    await page.goto(GUIDE_PATH);

    await expect(
      page.getByText(
        /being prepared|está sendo preparado|will appear here|quando publicado/i,
      ),
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: "Back" }).click();
    await page.waitForURL("**/", { timeout: 10_000 });
    expect(new URL(page.url()).pathname).toBe("/");
  });
});

test.describe("[FP09-ADMIN] SA7 — Admin guide CRUD auth (local API, read-only)", () => {
  test("PUT article without x-admin-token returns 401", async ({ request }) => {
    const res = await request.put(
      `${API_URL}/admin/guides/${BRASIL_GUIDE_EDITION}/articles/visa`,
      {
        data: { expectedRevision: 1, summaryEn: "should not apply" },
      },
    );
    expect(res.status()).toBe(401);
  });

  test("POST approve without x-admin-token returns 401", async ({ request }) => {
    const res = await request.post(
      `${API_URL}/admin/guides/${BRASIL_GUIDE_EDITION}/articles/visa/approve`,
      { data: { expectedRevision: 1 } },
    );
    expect(res.status()).toBe(401);
  });
});
