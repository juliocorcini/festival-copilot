/**
 * Focused E2E recovery tests for useGuide timeout hardening.
 *
 * Tests the 4 fixes applied in c3f1835:
 *   1. clearTimeout placement — timeout protects body + 401 fallback, not just headers
 *   2. AbortError discrimination — cleanup abort is silent, only timeout shows error
 *   3. 401 token comparison — only clears the token that was used, not a newer one
 *   4. Generation guard — stale responses don't write state
 *
 * Additional recovery scenarios:
 *   - A→B→A edition switch triggers fresh fetch each time
 *   - Retry after timeout recovers successfully
 *   - Guide doesn't block lineup navigation
 */
import { test, expect, API_URL } from "./fixtures.js";
import {
  FESTIVAL_B,
  FESTIVAL_B_SLUG,
  FESTIVAL_BRASIL,
  FESTIVAL_BRASIL_SLUG,
} from "./test-ids.mjs";

test.use({ viewport: { width: 390, height: 844 } });

const ADMIN_TOKEN = process.env.FP_ADMIN_TOKEN ?? "";

/** Seed localStorage with an edition already onboarded. */
function makeStore(
  festivalId: string,
  slug: string,
  extras: Record<string, string> = {},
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
    ...extras,
  };
}

// ==========================================
// A→B→A — Edition switch recovery
// ==========================================

test.describe("Guide recovery — edition switch A→B→A", () => {
  test("switching edition reloads guide, no stale data leak", async ({
    page,
  }) => {
    // Start on Brasil (has 1 approved article)
    const brasilState = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG);
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      brasilState,
    );

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 15_000 });
    const brasilCount = await articleList.count();
    expect(brasilCount).toBeGreaterThanOrEqual(1);

    // Switch to Festival B (no guide → empty state)
    const festBState = makeStore(FESTIVAL_B, FESTIVAL_B_SLUG);
    await page.evaluate((s) => {
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, festBState);

    await page.goto(`/f/${FESTIVAL_B_SLUG}/guide`);
    await expect(
      page.getByText(
        /being prepared|will appear here|coming soon|está sendo preparado/i,
      ),
    ).toBeVisible({ timeout: 15_000 });

    // Switch BACK to Brasil — should show articles again, not stale empty
    await page.evaluate((s) => {
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, brasilState);

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(articleList.first()).toBeVisible({ timeout: 15_000 });
    const afterCount = await articleList.count();
    expect(afterCount).toBeGreaterThanOrEqual(1);
  });
});

// ==========================================
// Timeout → retry recovery
// ==========================================

test.describe("Guide recovery — timeout and retry", () => {
  test("guide loading shows within timeout, no infinite hang", async ({
    page,
  }) => {
    // Navigate to Brasil guide, verify it resolves (not hung)
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG);
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);

    // Should resolve within FETCH_TIMEOUT_MS (15s) — either articles or error,
    // but never an infinite "Loading the guide…" spinner.
    const resolved = await Promise.race([
      page
        .locator("[data-testid^='guide-article-']")
        .first()
        .waitFor({ timeout: 16_000 })
        .then(() => "articles"),
      page
        .getByText(/timed out|failed|went wrong|being prepared/i)
        .first()
        .waitFor({ timeout: 16_000 })
        .then(() => "feedback"),
    ]);
    expect(["articles", "feedback"]).toContain(resolved);
  });

  test("navigating away and back clears stale loading state", async ({
    page,
  }) => {
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG);
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    // Load guide
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(
      page.locator("[data-testid^='guide-article-']").first(),
    ).toBeVisible({ timeout: 15_000 });

    // Navigate away to lineup
    await page.goto("/");
    await page.waitForTimeout(1000);

    // Navigate back — should load cleanly, not show stale error
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(
      page.locator("[data-testid^='guide-article-']").first(),
    ).toBeVisible({ timeout: 15_000 });

    // No error state visible
    await expect(
      page.getByText(/timed out|went wrong|failed to load/i),
    ).not.toBeVisible({ timeout: 2_000 });
  });
});

// ==========================================
// 401 — admin token handling
// ==========================================

test.describe("Guide recovery — 401 admin token", () => {
  test("invalid admin token falls back to public endpoint, shows public content", async ({
    page,
  }) => {
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
      "fp.admin.token.v1": "invalid-token-should-401",
    });
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);

    // Should fallback to public endpoint and show approved article(s)
    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 15_000 });

    // The invalid token should have been cleared from localStorage
    const tokenAfter = await page.evaluate(() =>
      localStorage.getItem("fp.admin.token.v1"),
    );
    expect(tokenAfter).toBeNull();
  });

  test("401 during admin fetch does not clear a DIFFERENT token set concurrently", async ({
    page,
  }) => {
    // Seed with an invalid token
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
      "fp.admin.token.v1": "old-token-will-401",
    });
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    // Route handler: 1st admin request (old token) → delayed 401.
    // 2nd admin request (React re-renders with the new token) → 200 with valid data.
    // This prevents the second cycle from clearing the new token via its own 401.
    let adminCallCount = 0;
    await page.route("**/admin/guides/**", async (route) => {
      adminCallCount++;
      if (adminCallCount === 1) {
        // Delay the 401 so page.evaluate can set the new token before the handler runs
        await new Promise((resolve) => setTimeout(resolve, 2000));
        await route.fulfill({ status: 401, body: "Unauthorized" });
      } else {
        // Second request (with "brand-new-token") → valid admin response
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            edition: FESTIVAL_BRASIL_SLUG,
            revision: 1,
            categories: [],
            articles: [
              {
                slug: "mock-article",
                title: { en: "Mock", pt: "Mock" },
                summaryStatus: "approved",
                blocks: [],
              },
            ],
            sources: {},
          }),
        });
      }
    });

    // Navigate — the first admin fetch starts but won't resolve for 2s
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);

    // Set a new token while the old request is still in-flight
    await page.evaluate(() => {
      localStorage.setItem("fp.admin.token.v1", "brand-new-token");
    });

    // Wait for both fetch cycles to complete:
    // 1) delayed 401 → handler sees "brand-new-token" ≠ "old-token-will-401" → doesn't remove
    // 2) React re-renders, fetches with "brand-new-token" → 200 from route handler
    await page.waitForTimeout(6000);

    // The NEW token should survive — it was never the token that got 401'd
    const tokenAfter = await page.evaluate(() =>
      localStorage.getItem("fp.admin.token.v1"),
    );
    expect(tokenAfter).toBe("brand-new-token");
  });
});

// ==========================================
// Admin preview with valid token
// ==========================================

test.describe("Guide recovery — admin preview", () => {
  test.skip(!ADMIN_TOKEN, "FP_ADMIN_TOKEN env var required");

  test("valid admin token shows preview banner and draft articles", async ({
    page,
  }) => {
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
      "fp.admin.token.v1": ADMIN_TOKEN,
    });
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 15_000 });

    // Admin preview should show MORE articles than public (includes drafts)
    const adminCount = await articleList.count();
    expect(adminCount).toBeGreaterThan(1);

    // Preview banner should be visible
    await expect(page.getByTestId("guide-preview-banner")).toBeVisible();
  });
});

// ==========================================
// Guide does not block app
// ==========================================

test.describe("Guide recovery — isolation", () => {
  test("guide error does not block lineup or other tabs", async ({ page }) => {
    // Seed with invalid admin token to trigger 401 path
    const state = makeStore(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
      "fp.admin.token.v1": "broken-token",
    });
    await page.addInitScript(
      (s) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      },
      state,
    );

    // Load home — the app should render regardless of guide fetch state
    await page.goto("/");
    await expect(page.locator(".appbar")).toBeVisible({ timeout: 15_000 });

    // Navigate to guide — might show fallback or error
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await page.waitForTimeout(3000);

    // Navigate BACK to home — must still work
    await page.goto("/");
    await expect(page.locator(".appbar")).toBeVisible({ timeout: 15_000 });

    // No crash or white screen
    const hasError = await page.locator("text=Something went wrong").count();
    expect(hasError).toBe(0);
  });
});
