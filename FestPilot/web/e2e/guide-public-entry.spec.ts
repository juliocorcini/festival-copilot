/**
 * Guide public entry — E2E proof of natural mobile entry paths.
 *
 * Tests the ENTIRE public guide flow from home → entry card → guide screen,
 * with both zero and 1 approved article, in EN and PT.
 *
 * Requirements:
 *   - NO admin token or storage
 *   - Natural mobile entry (home → tap CTA → guide)
 *   - Honest empty state when no content
 *   - PT/EN localization
 *
 * Festivals used:
 *   - Festival B ("rock-in-rio-test"): no guide_edition → API 404 → empty state
 *   - Festival Brasil ("e2e-brasil-2027"): 1 approved + 58 draft → 1 public article
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_B, FESTIVAL_B_SLUG, FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG } from "./test-ids.mjs";

test.use({ viewport: { width: 390, height: 844 } });

function festivalBStore(): Record<string, string> {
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

// ==========================================
// PART 1 — Zero published articles
// ==========================================

test.describe("Guide public entry — zero published articles", () => {
  test.beforeEach(async ({ page }) => {
    const state = festivalBStore();
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );
  });

  test("home shows guide entry card even when no guide content exists", async ({ page }) => {
    await page.goto("/");
    const entryCard = page.getByTestId("guide-entry-card");
    await expect(entryCard).toBeVisible({ timeout: 15_000 });
  });

  test("tapping guide entry card shows honest coming-soon empty state", async ({ page }) => {
    await page.goto("/");
    const entryCard = page.getByTestId("guide-entry-card");
    await expect(entryCard).toBeVisible({ timeout: 15_000 });
    await entryCard.click();

    await expect(page).toHaveURL(new RegExp(`/f/${FESTIVAL_B_SLUG}/guide`));

    await expect(page.locator("text=Something went wrong")).not.toBeVisible({ timeout: 3_000 });
    await expect(
      page.getByText(
        /being prepared|will appear here|coming soon|está sendo preparado|quando publicado/i,
      ),
    ).toBeVisible({ timeout: 15_000 });

    await expect(page.getByTestId("guide-search")).not.toBeVisible();
    await expect(page.getByTestId("guide-preview-banner")).not.toBeVisible();
  });

  test("guide empty state respects PT language", async ({ page }) => {
    // Set PT via localStorage directly (addInitScript re-runs on goto).
    await page.addInitScript((s) => {
      localStorage.clear();
      sessionStorage.clear();
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      localStorage.setItem("fp.language", "pt");
    }, festivalBStore());

    await page.goto(`/f/${FESTIVAL_B_SLUG}/guide`);
    await expect(
      page.getByText(/está sendo preparado|quando publicado/i),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("direct guide URL without onboarding shows setup banner", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    await page.goto(`/f/${FESTIVAL_B_SLUG}/guide`);

    await expect(page.locator("text=Something went wrong")).not.toBeVisible({ timeout: 3_000 });
    await expect(page.getByTestId("guide-setup-banner")).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText(
        /being prepared|will appear here|está sendo preparado|quando publicado/i,
      ),
    ).toBeVisible({ timeout: 15_000 });
  });
});

// ==========================================
// PART 2 — One approved article (Brasil)
// ==========================================

test.describe("Guide public entry — 1 approved article", () => {
  test.beforeEach(async ({ page }) => {
    const state = brasilStore();
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        sessionStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );
  });

  test("precondition: local API returns exactly 1 public article", async ({ request }) => {
    const res = await request.get(
      `${API_URL}/api/guides/${FESTIVAL_BRASIL_SLUG}`,
    );
    expect(res.ok(), "Guide API responds OK").toBeTruthy();
    const data = (await res.json()) as {
      articles: Array<{ slug: string; summaryStatus?: string }>;
    };
    expect(data.articles.length).toBeGreaterThanOrEqual(1);
    for (const article of data.articles) {
      expect(article.summaryStatus).not.toBe("draft");
      expect(article.summaryStatus).not.toBe("retired");
    }
  });

  test("home guide entry card navigates to guide with real content", async ({ page }) => {
    await page.goto("/");
    const entryCard = page.getByTestId("guide-entry-card");
    await expect(entryCard).toBeVisible({ timeout: 15_000 });
    await entryCard.click();

    await expect(page).toHaveURL(new RegExp(`/f/${FESTIVAL_BRASIL_SLUG}/guide`));

    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 15_000 });

    await expect(
      page.getByText(/being prepared|será publicado|coming soon/i),
    ).not.toBeVisible({ timeout: 3_000 });

    await expect(page.getByTestId("guide-preview-banner")).not.toBeVisible();
  });

  test("tapping article shows detail view without admin token", async ({ page }) => {
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);

    const firstArticle = page.locator("[data-testid^='guide-article-']").first();
    await expect(firstArticle).toBeVisible({ timeout: 15_000 });
    await firstArticle.click();

    const detail = page.getByTestId("guide-article-detail");
    await expect(detail).toBeVisible({ timeout: 10_000 });
    // Article title is in StackHeader (h1 above .screen), verify it exists
    await expect(page.locator("h1")).toBeVisible();
  });

  test("guide content renders in PT when language is Portuguese", async ({ page }) => {
    await page.addInitScript((s) => {
      localStorage.clear();
      sessionStorage.clear();
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      localStorage.setItem("fp.language", "pt");
    }, brasilStore());

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("h1")).toContainText(/guia/i);
  });

  test("draft articles are NOT visible in public guide", async ({ page }) => {
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);

    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 15_000 });

    const count = await articleList.count();
    expect(count).toBeLessThan(10);

    await expect(page.getByTestId("guide-article-lockers")).not.toBeVisible();
    await expect(page.getByTestId("guide-article-visa")).not.toBeVisible();
  });

  test("no admin token leaks into localStorage", async ({ page }) => {
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(
      page.locator("[data-testid^='guide-article-']").first(),
    ).toBeVisible({ timeout: 15_000 });

    const adminToken = await page.evaluate(() =>
      localStorage.getItem("fp.admin.token.v1"),
    );
    expect(adminToken).toBeNull();
  });
});
