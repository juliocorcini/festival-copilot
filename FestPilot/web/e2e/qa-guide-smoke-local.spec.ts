/**
 * SA5 — Guide flow smoke tests (LOCAL runner).
 *
 * Local equivalent of qa-guide-smoke.spec.ts (PROD_ONLY).
 * Covers 3 scenarios:
 *   1. Empty public guide shows "coming soon" (Festival B, no guide_edition)
 *   2. PT/EN switching updates guide copy
 *   3. Guide does not block lineup — lineup loads after visiting guide
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_B, FESTIVAL_B_SLUG, FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG } from "./test-ids.mjs";

const GUIDE_PATH_EMPTY = `/f/${FESTIVAL_B_SLUG}/guide`;
const GUIDE_PATH_BRASIL = `/f/${FESTIVAL_BRASIL_SLUG}/guide`;

test.use({ viewport: { width: 390, height: 844 } });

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
          music: "notStarted",
          travel: "notStarted",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

function brasilStore(): Record<string, string> {
  return {
    "fp.festival.slug": FESTIVAL_BRASIL_SLUG,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId: FESTIVAL_BRASIL,
        weekendIds: [],
        dayKeys: [],
        completed: true,
      },
      favorites: {},
      plans: {},
    }),
    "fp.companion.v1": JSON.stringify({
      schema: 1,
      activeEditionKey: FESTIVAL_BRASIL,
      byEdition: {
        [FESTIVAL_BRASIL]: {
          intentSeen: true,
          music: "notStarted",
          travel: "notStarted",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

test.describe("SA5 — Guide smoke (local)", () => {
  test("empty public guide shows coming soon, not article not found", async ({ page }) => {
    const state = belgiumStore();
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto(GUIDE_PATH_EMPTY);

    await expect(
      page.getByText(
        /being prepared|está sendo preparado|will appear here|quando publicado/i,
      ),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText("Article not found", { exact: true }),
    ).not.toBeVisible();
    await expect(
      page.getByText("Artigo não encontrado", { exact: true }),
    ).not.toBeVisible();
  });

  test("PT/EN switching updates guide copy", async ({ page }) => {
    const state = belgiumStore();
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto(GUIDE_PATH_EMPTY);
    await expect(page.getByText(/being prepared/i)).toBeVisible({ timeout: 15_000 });

    await page.goto("/settings/appearance");
    const ptBtn = page.locator("button", { hasText: "Português" });
    await expect(ptBtn.first()).toBeVisible({ timeout: 10_000 });
    await ptBtn.first().click();

    await page.goto(GUIDE_PATH_EMPTY);
    await expect(
      page.getByText(/está sendo preparado|quando publicado/i),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("guide does not block lineup — lineup screen loads after visiting guide", async ({
    page,
  }) => {
    const state = brasilStore();
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto(GUIDE_PATH_BRASIL);
    await expect(page.locator("text=Something went wrong")).not.toBeVisible({
      timeout: 5_000,
    });

    await page.goto("/lineup");
    await expect(
      page.locator(".lineup-note, .grid").first(),
    ).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("SA5 — Admin preview guard (local API)", () => {
  test("admin guide preview without x-admin-token returns 401", async ({ request }) => {
    const res = await request.get(
      `${API_URL}/admin/guides/${FESTIVAL_BRASIL_SLUG}`,
    );
    expect(res.status()).toBe(401);
  });
});
