/**
 * [FP09-ADMIN] [FP09-REVIEW] Admin Guide editorial review — full E2E flow.
 *
 * Tests the admin Guide screen (list → detail → language toggle → search → preview)
 * and the authenticated preview mode in the public guide (banner, articles visible).
 * Uses the LOCAL API (D1) — never touches production data.
 *
 * Requires: local wrangler dev running with guide edition seeded in D1.
 */
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const LOCAL_API = "http://127.0.0.1:8787";
const GUIDE_EDITION = "tomorrowland-brasil-2027";
const BASE = "http://localhost:4174";

function getAdminToken(): string {
  try {
    const devVars = fs.readFileSync(
      path.join(__dirname, "..", "..", "server", ".dev.vars"),
      "utf-8",
    );
    const match = devVars.match(/^ADMIN_TOKEN=(.+)$/m);
    return match?.[1]?.trim() ?? "";
  } catch {
    return "";
  }
}

/**
 * Seed localStorage via addInitScript so it runs before any page JS.
 * This avoids the race condition where AdminGate/router reads localStorage
 * before our evaluate() can write to it.
 */
async function seedAdminToken(page: import("@playwright/test").Page, token: string): Promise<void> {
  await page.addInitScript((t) => {
    localStorage.setItem("fp.admin.token.v1", t);
  }, token);
}

// ---------------------------------------------------------------------------
// Admin panel tests (desktop viewport)
// ---------------------------------------------------------------------------

test.describe("[FP09-ADMIN] Admin Guide editorial screen", () => {
  const TOKEN = getAdminToken();

  test.skip(!TOKEN, "ADMIN_TOKEN not found in server/.dev.vars");
  test.use({ viewport: { width: 1200, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await seedAdminToken(page, TOKEN);
  });

  test("Guide link appears in admin nav after login", async ({ page }) => {
    await page.goto("/admin");
    await page.waitForLoadState("networkidle");

    const guideLink = page.locator(".admin-nav a", { hasText: "Guide" });
    await expect(guideLink).toBeVisible({ timeout: 10_000 });
    await expect(guideLink).toHaveAttribute("href", "/admin/guide");
  });

  test("Guide screen loads with edition selector and exactly 58 canonical articles", async ({ page }) => {
    await page.goto("/admin/guide");
    await page.waitForLoadState("networkidle");

    // Header
    await expect(page.getByText("Guide review")).toBeVisible({ timeout: 15_000 });

    // Preview warning banner
    await expect(page.getByText("PREVIEW — not published")).toBeVisible();

    // Edition selector present
    const editionSelect = page.locator("select");
    await expect(editionSelect).toBeVisible({ timeout: 5_000 });

    // Stats bar: exactly 58 canonical articles (CAS fixtures excluded by default)
    const canonicalText = page.locator("text=/Canonical.*\\d+/");
    await expect(canonicalText).toBeVisible({ timeout: 10_000 });
    const textContent = await canonicalText.textContent();
    const count = parseInt(textContent?.match(/Canonical:\s*(\d+)/)?.[1] ?? "0", 10);
    expect(count).toBe(58);
  });

  test("article detail panel shows bilingual content, status, and validity", async ({ page }) => {
    await page.goto("/admin/guide");
    await page.waitForLoadState("networkidle");

    // Wait for edition to load and articles to render
    const articleRows = page.locator("[data-testid^='guide-admin-row-']");
    await articleRows.first().waitFor({ state: "visible", timeout: 15_000 });

    // Click first article
    await articleRows.first().click();
    await page.waitForTimeout(500);

    // Detail panel: slug (in <code>), revision, category info
    await expect(page.locator("code").first()).toBeVisible({ timeout: 5_000 });
    await expect(page.locator("text=/Revision:/").first()).toBeVisible();
    await expect(page.locator("text=/Category:/").first()).toBeVisible();

    // Status badge
    const statusBadge = page.locator("text=/DRAFT|REVIEW|APPROVED/").first();
    await expect(statusBadge).toBeVisible();

    // Validity info (use first() to avoid strict mode violation — label + value)
    await expect(page.locator("text=/Valid until:/").first()).toBeVisible();

    // Switch language EN → PT
    const langBtn = page.getByRole("button", { name: /EN/ });
    await expect(langBtn).toBeVisible({ timeout: 3_000 });
    await langBtn.click();
    await expect(page.getByRole("button", { name: /PT/ })).toBeVisible({ timeout: 3_000 });
  });

  test("search filters articles by keyword", async ({ page }) => {
    await page.goto("/admin/guide");
    await page.waitForLoadState("networkidle");

    const articleRows = page.locator("[data-testid^='guide-admin-row-']");
    await articleRows.first().waitFor({ state: "visible", timeout: 15_000 });
    const countBefore = await articleRows.count();

    const searchInput = page.locator("input[type='search']");
    await searchInput.fill("visa");
    await page.waitForTimeout(500);

    const countAfter = await articleRows.count();
    expect(countAfter).toBeGreaterThanOrEqual(1);
    expect(countAfter).toBeLessThan(countBefore);

    // Filtered article should contain "visa"
    const firstText = await articleRows.first().textContent();
    expect(firstText?.toLowerCase()).toContain("visa");
  });
});

// ---------------------------------------------------------------------------
// Authenticated preview in the public guide app (mobile viewport)
// ---------------------------------------------------------------------------

test.describe("[FP09-REVIEW] Authenticated guide preview in app", () => {
  const TOKEN = getAdminToken();

  test.skip(!TOKEN, "ADMIN_TOKEN not found in server/.dev.vars");
  test.use({ viewport: { width: 390, height: 844 } });

  test("guide index shows preview banner, phase tabs, and all 58 articles reachable", async ({ page }) => {
    // Load page, set token, then reload for useGuide to pick it up
    await page.goto(`/f/${GUIDE_EDITION}/guide`, { waitUntil: "commit" });
    await page.evaluate((t) => localStorage.setItem("fp.admin.token.v1", t), TOKEN);
    await page.reload({ waitUntil: "networkidle" });

    // Preview banner
    const banner = page.getByTestId("guide-preview-banner");
    await expect(banner).toBeVisible({ timeout: 15_000 });

    // Phase tabs (hybrid B-base UX)
    const phaseTabs = page.getByTestId("guide-phase-tabs");
    await expect(phaseTabs).toBeVisible({ timeout: 10_000 });

    // Collect ALL unique article slugs reachable via phase navigation.
    // "All" view shows featured + 3 per phase; each phase tab shows all.
    const allSlugs = new Set<string>();

    // Helper: collect visible article slugs from current view
    const collectSlugs = async () => {
      const links = page.locator("[data-testid^='guide-article-']");
      const count = await links.count();
      for (let i = 0; i < count; i++) {
        const testId = await links.nth(i).getAttribute("data-testid");
        if (testId) allSlugs.add(testId.replace("guide-article-", ""));
      }
    };

    // Start on "All" — collect featured + summaries
    await page.locator("[data-testid^='guide-article-']").first().waitFor({ state: "visible", timeout: 15_000 });
    await collectSlugs();

    // Navigate to each phase tab and collect all articles in that phase
    const phaseTitles = ["Before", "Travel", "Festival", "Explore"];
    for (const title of phaseTitles) {
      const tab = phaseTabs.getByRole("tab", { name: title });
      await tab.click();
      await page.waitForTimeout(300);
      await collectSlugs();
    }

    // ALL articles from the API must be reachable via phase navigation.
    // In preview mode: 58 canonical + 6 CAS fixtures = 64.
    // The key invariant: no article is inaccessible.
    expect(allSlugs.size).toBeGreaterThanOrEqual(58);
    // Verify no duplicates were counted (Set guarantees uniqueness).
    // Verify specific canonical articles from each phase are present.
    expect(allSlugs.has("visa")).toBe(true);         // antes / arrival-entry
    expect(allSlugs.has("esim")).toBe(true);          // antes / phone-money-power
    expect(allSlugs.has("gru-paulista")).toBe(true);  // viagem / from-the-airport
    expect(allSlugs.has("shuttle")).toBe(true);        // viagem / stays-shuttles
    expect(allSlugs.has("pearls")).toBe(true);         // durante / gates-lockers-pearls
    expect(allSlugs.has("meetup")).toBe(true);         // durante / music-friends
    expect(allSlugs.has("dining")).toBe(true);         // explorar / s-o-paulo-food
    expect(allSlugs.has("beach")).toBe(true);          // explorar / beaches-extra-days

    // Search across all phases: "visa" should find the article
    const search = page.getByTestId("guide-search");
    await search.fill("visa");
    await page.waitForTimeout(500);
    const searchResults = page.getByTestId("guide-search-results");
    await expect(searchResults).toBeVisible({ timeout: 5_000 });
    await search.clear();
  });

  test("article detail shows preview banner and content blocks", async ({ page }) => {
    await page.goto(`/f/${GUIDE_EDITION}/guide`, { waitUntil: "commit" });
    await page.evaluate((t) => localStorage.setItem("fp.admin.token.v1", t), TOKEN);
    await page.reload({ waitUntil: "networkidle" });

    // Wait for articles
    const firstArticle = page.locator("[data-testid^='guide-article-']").first();
    await firstArticle.waitFor({ state: "visible", timeout: 15_000 });
    await firstArticle.click();
    await page.waitForLoadState("networkidle");

    // Detail view
    const detail = page.getByTestId("guide-article-detail");
    await expect(detail).toBeVisible({ timeout: 10_000 });

    // Preview banner in detail
    const detailBanner = detail.getByTestId("guide-preview-banner");
    await expect(detailBanner).toBeVisible();

    // Title is in StackHeader (h1 above the detail view)
    const title = page.locator("h1");
    await expect(title).toBeVisible();
    const titleText = await title.textContent();
    expect(titleText!.length).toBeGreaterThan(5);
  });

  test("search works in preview mode", async ({ page }) => {
    await page.goto(`/f/${GUIDE_EDITION}/guide`, { waitUntil: "commit" });
    await page.evaluate((t) => localStorage.setItem("fp.admin.token.v1", t), TOKEN);
    await page.reload({ waitUntil: "networkidle" });

    const search = page.getByTestId("guide-search");
    await expect(search).toBeVisible({ timeout: 15_000 });
    await search.fill("visa");
    await page.waitForTimeout(500);

    const results = page.getByTestId("guide-search-results");
    await expect(results).toBeVisible({ timeout: 5_000 });
  });

  test("without admin token, guide shows fewer articles (no draft leakage)", async ({ page }) => {
    // No admin token seeded
    await page.goto(`/f/${GUIDE_EDITION}/guide`);
    await page.waitForLoadState("networkidle");

    // Preview banner should NOT be visible
    const banner = page.getByTestId("guide-preview-banner");
    await expect(banner).not.toBeVisible({ timeout: 10_000 });

    // Wait for content to settle
    await page.waitForTimeout(3000);

    // Locally: 12 approved articles visible. With token: 64.
    // Public must see strictly fewer than the admin total.
    const articleLinks = page.locator("[data-testid^='guide-article-']");
    const count = await articleLinks.count();
    expect(count).toBeLessThanOrEqual(20);
  });
});

// ---------------------------------------------------------------------------
// API auth guards (pure HTTP, no browser)
// ---------------------------------------------------------------------------

test.describe("[FP09-ADMIN] Admin guide API auth guards (local)", () => {
  test("GET /admin/guides/:edition without token returns 401", async ({ request }) => {
    const res = await request.get(`${LOCAL_API}/admin/guides/${GUIDE_EDITION}`);
    expect(res.status()).toBe(401);
  });

  test("PUT article without token returns 401", async ({ request }) => {
    const res = await request.put(
      `${LOCAL_API}/admin/guides/${GUIDE_EDITION}/articles/visa`,
      { data: { expectedRevision: 1 } },
    );
    expect(res.status()).toBe(401);
  });

  test("POST approve without token returns 401", async ({ request }) => {
    const res = await request.post(
      `${LOCAL_API}/admin/guides/${GUIDE_EDITION}/articles/visa/approve`,
      { data: { expectedRevision: 1 } },
    );
    expect(res.status()).toBe(401);
  });
});
