/**
 * [FP08-PRIVACY] Guide privacy v4 — identity filter, cross-tab, logout transitions (local).
 *
 * Adapted from recovery-v4/privacy-e2e-v4.spec.ts for the local Playwright harness.
 * Verifies useGuide identity-based synchronous filter: no stale draft/admin catalog
 * after logout, cross-tab token removal, edition switch, or invalid admin token.
 *
 * Requires local D1 (global-setup seeds e2e-brasil-2027: 1 approved + 58 drafts)
 * and FP_ADMIN_TOKEN for admin-preview scenarios (gate runner sets this).
 */
import { test, expect } from "./fixtures.js";
import {
  FESTIVAL_ID,
  W1,
  FESTIVAL_BRASIL,
  FESTIVAL_BRASIL_SLUG,
  FESTIVAL_BRASIL_W1,
  FESTIVAL_B,
  FESTIVAL_B_SLUG,
  FESTIVAL_B_W1,
} from "./test-ids.mjs";

test.use({ viewport: { width: 390, height: 844 } });

const ADMIN_TOKEN = process.env.FP_ADMIN_TOKEN ?? "";
const TOKEN_KEY = "fp.admin.token.v1";
const ADMIN_TOKEN_CHANGE_EVENT = "fp:admin-token-change";

/** Seed localStorage with an edition onboarded (uses discovered festival/weekend IDs). */
function makeStore(
  festivalId: string,
  slug: string,
  extras: Record<string, string> = {},
  weekendIds: string[] = [],
): Record<string, string> {
  return {
    "fp.festival.slug": slug,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId,
        weekendIds,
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
    ...extras,
  };
}

function applyStoreInitScript(
  pageOrContext: { addInitScript: (fn: (s: Record<string, string>) => void, arg: Record<string, string>) => Promise<void> },
  state: Record<string, string>,
): Promise<void> {
  return pageOrContext.addInitScript((s) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, state);
}

test.describe("[FP08-PRIVACY] Guide privacy — identity filter (local)", () => {
  test("[FP08-PRIVACY] public app session (FESTIVAL_ID + W1) has no admin token", async ({
    page,
  }) => {
    const state = makeStore(FESTIVAL_ID, "tomorrowland-belgium-2026", {}, [W1]);
    await applyStoreInitScript(page, state);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".appbar")).toBeVisible({ timeout: 15_000 });

    const token = await page.evaluate((key) => localStorage.getItem(key), TOKEN_KEY);
    expect(token, "No admin token in public home session").toBeNull();

    const previewAnywhere = await page.getByTestId("guide-preview-banner").count();
    expect(previewAnywhere, "No preview banner on home").toBe(0);
  });

  test("[FP08-PRIVACY] cross-tab logout clears admin preview (storage event)", async ({
    browser,
  }) => {
    test.skip(!ADMIN_TOKEN, "FP_ADMIN_TOKEN env var required");

    const context = await browser.newContext();
    const adminState = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
      [TOKEN_KEY]: ADMIN_TOKEN,
    }, [FESTIVAL_BRASIL_W1]);

    await applyStoreInitScript(context, adminState);

    const tabA = await context.newPage();
    await tabA.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`, { waitUntil: "domcontentloaded" });
    await expect(tabA.getByTestId("guide-preview-banner")).toBeVisible({ timeout: 20_000 });

    const tabB = await context.newPage();
    await tabB.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`, { waitUntil: "domcontentloaded" });
    await tabB.evaluate((key) => localStorage.removeItem(key), TOKEN_KEY);

    await expect(tabA.getByTestId("guide-preview-banner")).toBeHidden({ timeout: 10_000 });

    const draftCard = tabA.getByTestId("guide-article-last-entry");
    await expect(draftCard, "Draft-only article hidden after cross-tab logout").toBeHidden({
      timeout: 10_000,
    });

    await context.close();
  });

  test("[FP08-PRIVACY] same-tab logout → preview banner gone, no extra draft articles", async ({
    page,
  }) => {
    test.skip(!ADMIN_TOKEN, "FP_ADMIN_TOKEN env var required");

    const adminState = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
      [TOKEN_KEY]: ADMIN_TOKEN,
    }, [FESTIVAL_BRASIL_W1]);
    await applyStoreInitScript(page, adminState);

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`, { waitUntil: "domcontentloaded" });
    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 20_000 });

    const adminCount = await articleList.count();
    expect(adminCount).toBeGreaterThan(1);

    await page.evaluate(
      ({ key, evt }) => {
        localStorage.removeItem(key);
        window.dispatchEvent(new Event(evt));
      },
      { key: TOKEN_KEY, evt: ADMIN_TOKEN_CHANGE_EVENT },
    );

    await expect(page.getByTestId("guide-preview-banner")).toBeHidden({ timeout: 5_000 });
    await expect(page.getByTestId("guide-article-last-entry")).toBeHidden({ timeout: 5_000 });

    await page.waitForLoadState("networkidle").catch(() => {});
    const publicCount = await articleList.count();
    expect(publicCount).toBeLessThanOrEqual(adminCount);
    await expect(page.getByTestId("guide-preview-banner")).toBeHidden();
  });

  test("[FP08-PRIVACY] edition switch → stale articles from previous edition not rendered", async ({
    page,
  }) => {
    const brasilState = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {}, [FESTIVAL_BRASIL_W1]);
    await applyStoreInitScript(page, brasilState);

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`, { waitUntil: "domcontentloaded" });
    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 20_000 });

    const brasilTestIds = await page.evaluate(() =>
      Array.from(document.querySelectorAll("[data-testid^='guide-article-']"))
        .map((el) => el.getAttribute("data-testid") ?? "")
        .filter(Boolean),
    );

    const festBState = makeStore(FESTIVAL_B, FESTIVAL_B_SLUG, {}, [FESTIVAL_B_W1]);
    await page.evaluate((s) => {
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, festBState);

    await page.goto(`/f/${FESTIVAL_B_SLUG}/guide`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);

    for (const testId of brasilTestIds.slice(0, 8)) {
      await expect(page.locator(`[data-testid="${testId}"]`)).toBeHidden();
    }
    await expect(page.getByTestId("guide-preview-banner")).toBeHidden();
  });

  test("[FP08-PRIVACY] fetch timeout → error shown, no stale catalog", async ({ page }) => {
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {}, [FESTIVAL_BRASIL_W1]);
    await applyStoreInitScript(page, state);

    await page.route("**/api/guides/**", () => {
      /* hang — useGuide FETCH_TIMEOUT_MS aborts */
    });

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`, { waitUntil: "domcontentloaded" });

    const errorLocator = page
      .getByText(/timed out/i)
      .or(page.getByText(/check your connection/i));
    await expect(errorLocator.first()).toBeVisible({ timeout: 25_000 });

    expect(await page.locator("[data-testid^='guide-article-']").count()).toBe(0);
    await expect(page.getByTestId("guide-preview-banner")).toBeHidden();
  });

  test("[FP08-PRIVACY] stale admin token 401 → public fallback, token cleared, no preview", async ({
    page,
  }) => {
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
      [TOKEN_KEY]: "expired_invalid_e2e_token",
    }, [FESTIVAL_BRASIL_W1]);
    await applyStoreInitScript(page, state);

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`, { waitUntil: "domcontentloaded" });

    await expect(
      page
        .locator(
          '[data-testid="guide-search"], [data-testid="guide-setup-banner"], .state, [data-testid^="guide-article-"]',
        )
        .first(),
    ).toBeVisible({ timeout: 20_000 });

    // Wait for the 401 fallback chain to complete and clear the token.
    await expect(async () => {
      const t = await page.evaluate((key) => localStorage.getItem(key), TOKEN_KEY);
      expect(t, "Stale token cleared after 401").toBeNull();
    }).toPass({ timeout: 10_000 });
    await expect(page.getByTestId("guide-preview-banner")).toBeHidden();
  });

  test("[FP08-PRIVACY] service worker does not cache guide or admin API responses", async ({
    page,
  }) => {
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {}, [FESTIVAL_BRASIL_W1]);
    await applyStoreInitScript(page, state);

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle").catch(() => {});

    const cachedGuideUrls = await page.evaluate(async () => {
      const names = await caches.keys();
      const matched: string[] = [];
      for (const name of names) {
        const c = await caches.open(name);
        const keys = await c.keys();
        for (const req of keys) {
          if (req.url.includes("/guides/") || req.url.includes("/admin/")) {
            matched.push(req.url);
          }
        }
      }
      return matched;
    });

    expect(cachedGuideUrls, "No guide/admin URLs in SW Cache").toEqual([]);
  });

  test("[FP08-PRIVACY] search hides draft results after admin logout (identity mismatch)", async ({
    page,
  }) => {
    test.skip(!ADMIN_TOKEN, "FP_ADMIN_TOKEN env var required");

    const adminState = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
      [TOKEN_KEY]: ADMIN_TOKEN,
    }, [FESTIVAL_BRASIL_W1]);
    await applyStoreInitScript(page, adminState);

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`, { waitUntil: "domcontentloaded" });
    const searchInput = page.getByTestId("guide-search");
    await expect(searchInput).toBeVisible({ timeout: 20_000 });

    await searchInput.fill("entry");
    await page.waitForTimeout(600);
    const resultsBefore = page.getByTestId("guide-search-results");
    await expect(resultsBefore).toBeVisible();

    await page.evaluate(
      ({ key, evt }) => {
        localStorage.removeItem(key);
        window.dispatchEvent(new Event(evt));
      },
      { key: TOKEN_KEY, evt: ADMIN_TOKEN_CHANGE_EVENT },
    );

    await expect(page.getByTestId("guide-preview-banner")).toBeHidden({ timeout: 5_000 });
    await expect(resultsBefore, "Search results cleared when catalog nullified").toBeHidden({
      timeout: 5_000,
    });
    await expect(page.getByTestId("guide-article-last-entry")).toBeHidden();
  });
});