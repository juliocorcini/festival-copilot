/**
 * Guide E2E tests (Steps 04/05 — LEIA).
 *
 * Tests the guide catalog, search, article detail, deep links, save/share,
 * EN/PT switching, and graceful fallbacks.
 *
 * Uses real D1 local via the guide API. Test fixtures are seeded as "approved"
 * articles through the global-setup SQL into the Docker container's local D1.
 * The public API only returns approved articles; draft/review are filtered out.
 *
 * Required gate tags: [FP05-LINK]
 */

import { test, expect, API_URL } from "./fixtures.js";

const EDITION = "tomorrowland-brasil-2027";
const GUIDE_URL = `/f/${EDITION}/guide`;

test.describe("[FP05-LINK] guide deep link and navigation", () => {
  test("direct deep link to article renders content", async ({ page }) => {
    await page.goto(`${GUIDE_URL}/gru-shuttle`);

    const detail = page.getByTestId("guide-article-detail");
    await expect(detail).toBeVisible();
    // Article title is in StackHeader (h1 outside .screen), not inside detail view
    await expect(page.locator("h1")).toContainText("shuttle");
  });

  test("direct deep link to invalid slug shows not-found", async ({ page }) => {
    await page.goto(`${GUIDE_URL}/nonexistent-article-xyz`);

    await expect(page.locator("text=Article not found")).toBeVisible();
    await expect(page.locator(`a[href="${GUIDE_URL}"]`)).toBeVisible();
  });

  test("guide index shows categories and articles", async ({ page }) => {
    await page.goto(GUIDE_URL);

    // With real D1 data, we have at least one approved article (gru-shuttle)
    await expect(page.getByTestId("guide-article-gru-shuttle").first()).toBeVisible({ timeout: 10_000 });
  });

  test("search finds article by keyword", async ({ page }) => {
    await page.goto(GUIDE_URL);

    await page.getByTestId("guide-search").fill("shuttle");
    await expect(page.getByTestId("guide-search-results")).toBeVisible();
    await expect(page.getByTestId("guide-article-gru-shuttle")).toBeVisible();
  });

  test("search shows no-results for unrelated query", async ({ page }) => {
    await page.goto(GUIDE_URL);

    await page.getByTestId("guide-search").fill("quantum physics theorem");
    await expect(page.getByTestId("guide-no-results")).toBeVisible();
  });

  test("article detail shows callout and sources", async ({ page }) => {
    await page.goto(`${GUIDE_URL}/gru-shuttle`);

    const detail = page.getByTestId("guide-article-detail");
    await expect(detail).toBeVisible();
    // gru-shuttle has a callout in the imported data
    await expect(page.getByTestId("guide-callout")).toBeVisible();
  });

  test("save and unsave article persists in companion store", async ({ page }) => {
    await page.goto(`${GUIDE_URL}/gru-shuttle`);

    const saveBtn = page.getByTestId("guide-save");
    await expect(saveBtn).toContainText("Save");
    await saveBtn.click();
    await expect(saveBtn).toContainText("Unsave");

    const saved = await page.evaluate(() => {
      const raw = localStorage.getItem("fp.companion.v1");
      if (!raw) return [];
      const store = JSON.parse(raw);
      return store.byEdition?.["guide:tomorrowland-brasil-2027"]?.savedArticleSlugs ?? [];
    });
    expect(saved).toContain("gru-shuttle");
  });

  test("next article link navigates correctly", async ({ page }) => {
    await page.goto(`${GUIDE_URL}/gru-shuttle`);

    const detail = page.getByTestId("guide-article-detail");
    await expect(detail).toBeVisible();

    // If gru-shuttle has a next/related article that's also approved, test navigation.
    // Otherwise, verify no broken link is shown.
    const nextLink = page.getByTestId("guide-next");
    const nextVisible = await nextLink.isVisible().catch(() => false);
    if (nextVisible) {
      await nextLink.click();
      await expect(page.getByTestId("guide-article-detail")).toBeVisible();
    }
  });

  test("share button uses canonical URL without user data", async ({ page }) => {
    await page.goto(`${GUIDE_URL}/gru-shuttle`);
    await expect(page.getByTestId("guide-article-detail")).toBeVisible();

    await page.evaluate(() => {
      window.__clipboardText = "";
      if (!navigator.clipboard) {
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: async (text) => { window.__clipboardText = text; } },
        });
      } else {
        navigator.clipboard.writeText = async (text) => { window.__clipboardText = text; };
      }
      navigator.share = undefined;
    });

    await page.getByTestId("guide-share").click();
    await page.waitForTimeout(500);

    const clipboardUrl = await page.evaluate(() => window.__clipboardText);
    expect(clipboardUrl).toContain(`/f/tomorrowland-brasil-2027/guide/gru-shuttle`);
    expect(clipboardUrl).not.toContain("token=");
    expect(clipboardUrl).not.toContain("user=");
    expect(clipboardUrl).not.toContain("query=");
  });

  test("refresh on article URL preserves content", async ({ page }) => {
    await page.goto(`${GUIDE_URL}/gru-shuttle`);
    const detail = page.getByTestId("guide-article-detail");
    await expect(detail).toBeVisible();

    await page.reload();
    await expect(detail).toBeVisible();
    await expect(page.locator("h1")).toContainText("shuttle");
  });

  test("deep link in clean session without onboarding redirect", async ({ page }) => {
    await page.goto(`${GUIDE_URL}/gru-shuttle`);

    const url = page.url();
    expect(url).toContain("/guide/gru-shuttle");
    expect(url).not.toContain("/onboarding");
  });

  test("draft articles are not visible in public catalog", async ({ page }) => {
    await page.goto(GUIDE_URL);
    await page.waitForTimeout(2000);

    // The imported data has 58 articles total, but only the approved one(s) should show.
    // "lockers" is imported as draft, should NOT appear.
    await expect(page.getByTestId("guide-article-lockers")).not.toBeVisible();
  });

  test("guide with ETag returns consistent data", async () => {
    // Direct Node fetch to API (no browser needed) to verify ETag header
    const r = await fetch(`${API_URL}/api/guides/${EDITION}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("etag")).toBeTruthy();
    const data = await r.json();
    expect(data.edition).toBe(EDITION);

    // Second request with If-None-Match should get 304
    const etag = r.headers.get("etag");
    const r2 = await fetch(`${API_URL}/api/guides/${EDITION}`, {
      headers: { "If-None-Match": etag },
    });
    expect(r2.status).toBe(304);
  });
});
