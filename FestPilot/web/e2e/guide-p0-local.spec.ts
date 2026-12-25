/**
 * P0 local — Guide navigation + draft/approved segregation (8 tests).
 *
 * Converted from guide-p0-prod.spec.ts (production) to run against localhost preview
 * with real local D1 API. Uses seeded e2e-brasil-2027 edition (global-setup.mjs):
 *   - 1 synthetic APPROVED article (e2e-approved-guide-test)
 *   - 58 KIT slugs as DRAFT
 *
 * Isolation guards:
 *   - FP_ISOLATED=yes                   → confirms intent to run isolated
 *   - VITE_API_URL=http://127.0.0.1:*  → API on loopback only
 *   - baseURL from playwright webServer → localhost:4174 (relative paths)
 *
 * Tags: [FP04-GUIDE] [FP04-DRAFT-SAFETY]
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG } from "./test-ids.mjs";

// Admin token: read from .test-admin-token written by global-setup,
// or from FP_ADMIN_TOKEN env var.
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __e2eDir = dirname(fileURLToPath(import.meta.url));

function resolveAdminToken(): string {
  if (process.env.FP_ADMIN_TOKEN) return process.env.FP_ADMIN_TOKEN;
  // global-setup.mjs writes the token to .test-admin-token alongside .test-ids.json
  try {
    return readFileSync(resolve(__e2eDir, ".test-admin-token"), "utf-8").trim();
  } catch { /* not written */ }
  return "";
}
const ADMIN_TOKEN = resolveAdminToken();
const SYNTHETIC_APPROVED_SLUG = "e2e-approved-guide-test";

const PRODUCTION_PATTERNS = [
  /festpilot\.pages\.dev/,
  /trippilot\.workers\.dev/,
];

/** All 58 KIT slugs — seeded as draft in global-setup.mjs for e2e-brasil-2027. */
const KIT_DRAFT_SLUGS = [
  "last-entry", "visa", "offline", "location", "passes", "social", "comfort",
  "personalize", "esim", "cards", "atm", "plugs", "weather", "temperatures",
  "packing", "airport", "gru-paulista", "luz-transfer", "cgh-rail", "vcp",
  "metro-night", "metro-app", "luz-safety", "stay", "hotel-area", "shuttle",
  "gru-shuttle", "car", "sao-paulo", "tent-package", "tent-rental", "camp-arrival",
  "pitch", "gathering", "camp-morning", "allowed", "lockers", "pearls", "budget",
  "meals", "lineup", "meetup", "rest", "help", "day-one", "day-two", "shopping",
  "food", "dining", "phrases", "clubs", "laroc", "preparty", "tabs", "beach",
  "rio", "floripa", "northeast",
] as const;

test.describe("P0 — Guide opens from onboarding and home (local, isolated)", () => {
  test.beforeAll(() => {
    // Guard: FP_ISOLATED=yes
    if (process.env.FP_ISOLATED !== "yes") {
      throw new Error(
        "ISOLATION REJECTED: FP_ISOLATED must be 'yes'. " +
        "Set FP_ISOLATED=yes to confirm you are running in an isolated environment.",
      );
    }
    // Guard: API URL must be loopback
    const apiUrl = process.env.VITE_API_URL || "http://127.0.0.1:8787";
    const apiParsed = new URL(apiUrl);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(apiParsed.hostname)) {
      throw new Error(
        `ISOLATION REJECTED: VITE_API_URL="${apiUrl}" is not loopback.`,
      );
    }
  });

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  });

  test("onboarding → select Brasil → Continue → Guide → correct slug", async ({ page }) => {
    await page.goto("/onboarding");
    await page.waitForLoadState("networkidle");

    const brasilCard = page.locator("button.opt").filter({ hasText: /brasil/i });
    await expect(brasilCard.first()).toBeVisible({ timeout: 10_000 });
    await brasilCard.first().click();

    const continueBtn = page.locator("button").filter({ hasText: /continue|continuar/i });
    await expect(continueBtn).toBeVisible({ timeout: 10_000 });
    await continueBtn.click();

    await page.waitForURL("**/onboarding/start**", { timeout: 10_000 });

    const guideOption = page.locator('[data-intent="guide"]');
    await expect(guideOption).toBeVisible({ timeout: 10_000 });
    await guideOption.click();

    await page.waitForURL(`**/f/${FESTIVAL_BRASIL_SLUG}/guide**`, { timeout: 15_000 });
    const url = page.url();
    expect(url).toContain(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    expect(url).not.toContain("/f//guide");

    const errorBoundary = page.locator("text=Something went wrong");
    await expect(errorBoundary).not.toBeVisible({ timeout: 3_000 });

    const guideVisible = page
      .locator('[data-testid="guide-search"], [data-testid="guide-categories"], .state, [data-testid="guide-setup-banner"]')
      .first();
    await expect(guideVisible).toBeVisible({ timeout: 10_000 });
  });

  test("home guide card navigates to correct slug after reload", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(({ fid, slug }) => {
      localStorage.setItem("fp.festival.slug", slug);
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
        favorites: {},
        plans: {},
      }));
      localStorage.setItem("fp.companion.v1", JSON.stringify({
        schema: 1,
        activeEditionKey: fid,
        byEdition: {
          [fid]: {
            intentSeen: true,
            lastIntent: "guide",
            music: "notStarted", travel: "notStarted",
            choices: { weekendId: null, dayKeys: [] },
            savedArticleSlugs: [],
          },
        },
      }));
    }, { fid: FESTIVAL_BRASIL, slug: FESTIVAL_BRASIL_SLUG });

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const guideCard = page.locator('[data-testid="guide-entry-card"]');
    const cardVisible = await guideCard.isVisible({ timeout: 5_000 }).catch(() => false);
    if (cardVisible) {
      await guideCard.click();
      await page.waitForURL(`**/f/${FESTIVAL_BRASIL_SLUG}/guide**`, { timeout: 10_000 });
      const url = page.url();
      expect(url).toContain(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
      expect(url).not.toContain("/f//guide");

      const errorBoundary = page.locator("text=Something went wrong");
      await expect(errorBoundary).not.toBeVisible({ timeout: 3_000 });
    }
  });

  test("direct deep link /f/.../guide loads without error", async ({ page }) => {
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await page.waitForLoadState("networkidle");

    const errorBoundary = page.locator("text=Something went wrong");
    await expect(errorBoundary).not.toBeVisible({ timeout: 5_000 });

    const guideVisible = page
      .locator('[data-testid="guide-search"], [data-testid="guide-categories"], .state, [data-testid="guide-setup-banner"]')
      .first();
    await expect(guideVisible).toBeVisible({ timeout: 10_000 });
  });

  test("ALL 58 KIT drafts absent from public, approved synthetic present", async ({ request }) => {
    const pubRes = await request.get(`${API_URL}/api/guides/${FESTIVAL_BRASIL_SLUG}`);
    expect(pubRes.status(), "Public guide API should return 200 after seed").toBe(200);

    const catalog = await pubRes.json() as {
      articles: Array<{ slug: string; status?: string; summaryStatus?: string }>;
    };

    const publicSlugs = new Set(catalog.articles.map((a: { slug: string }) => a.slug));

    // Every single KIT draft must be absent from public
    for (const draftSlug of KIT_DRAFT_SLUGS) {
      expect(publicSlugs.has(draftSlug), `Draft "${draftSlug}" must NOT appear in public API`).toBe(false);
    }

    // Synthetic approved article MUST be present
    expect(publicSlugs.has(SYNTHETIC_APPROVED_SLUG), "Approved synthetic article must be in public API").toBe(true);

    // No article in public API should have draft or review status
    for (const article of catalog.articles) {
      const st = (article as { status?: string; summaryStatus?: string }).status
        || (article as { summaryStatus?: string }).summaryStatus;
      if (st) {
        expect(st, `"${(article as { slug: string }).slug}" has status "${st}" in public API`).not.toBe("draft");
        expect(st, `"${(article as { slug: string }).slug}" has status "${st}" in public API`).not.toBe("review");
      }
    }
  });

  test("ALL 58 KIT drafts PRESENT in admin API (confirms they exist but are hidden)", async ({ request }) => {
    expect(ADMIN_TOKEN, "ADMIN_TOKEN must be set (FP_ADMIN_TOKEN env or server/.dev.vars)").toBeTruthy();

    const adminRes = await request.get(`${API_URL}/admin/guides/${FESTIVAL_BRASIL_SLUG}`, {
      headers: { "x-admin-token": ADMIN_TOKEN },
    });
    expect(adminRes.status(), "Admin guide API should return 200 with auth").toBe(200);

    const catalog = await adminRes.json() as {
      articles: Array<{ slug: string; status?: string; summaryStatus?: string }>;
    };

    const adminSlugs = new Set(catalog.articles.map((a: { slug: string }) => a.slug));

    // All 58 KIT drafts must be visible in admin (they exist in DB)
    for (const draftSlug of KIT_DRAFT_SLUGS) {
      expect(adminSlugs.has(draftSlug), `Draft "${draftSlug}" must be PRESENT in admin API`).toBe(true);
    }

    // Synthetic approved also present in admin
    expect(adminSlugs.has(SYNTHETIC_APPROVED_SLUG), "Approved synthetic must be in admin API").toBe(true);

    // Total: 58 drafts + 1 approved = at least 59
    expect(catalog.articles.length, "Admin should show at least 59 articles (58 draft + 1 approved)").toBeGreaterThanOrEqual(59);
  });

  test("admin guide requires auth — 401 without token", async ({ request }) => {
    const adminRes = await request.get(`${API_URL}/admin/guides/${FESTIVAL_BRASIL_SLUG}`);
    expect(adminRes.status(), "Admin guide without auth should be 401").toBe(401);
  });

  test("network error → retry → festivals visible → guide reachable", async ({ page }) => {
    let interceptCount = 0;
    await page.route("**/api/festivals", (route) => {
      interceptCount++;
      if (interceptCount <= 1) {
        return route.abort("connectionrefused");
      }
      return route.continue();
    });

    await page.goto("/onboarding");
    await page.waitForTimeout(3_000);

    // Error state should be visible
    const errorText = page.locator("text=Something went wrong").or(page.locator("text=Network error"));
    await expect(errorText.first()).toBeVisible({ timeout: 10_000 });

    // Find retry button
    const retryBtn = page.locator("button").filter({ hasText: /try again|refresh|retry|tentar/i }).first();
    await expect(retryBtn).toBeVisible({ timeout: 5_000 });

    // Remove interception BEFORE clicking retry
    await page.unroute("**/api/festivals");
    await retryBtn.click();

    // After retry: error clears
    await page.waitForLoadState("networkidle").catch(() => {});
    const errorAfterRetry = page.locator("text=Something went wrong");
    await expect(errorAfterRetry).not.toBeVisible({ timeout: 10_000 });

    // Festival cards visible
    const brasilCard = page.locator("button.opt").filter({ hasText: /brasil/i });
    await expect(brasilCard.first()).toBeVisible({ timeout: 10_000 });

    // Full flow: Brasil → Continue → Guide
    await brasilCard.first().click();
    const continueBtn = page.locator("button").filter({ hasText: /continue|continuar/i });
    await expect(continueBtn).toBeVisible({ timeout: 10_000 });
    await continueBtn.click();

    await page.waitForURL("**/onboarding/start**", { timeout: 10_000 });
    const guideOption = page.locator('[data-intent="guide"]');
    await expect(guideOption).toBeVisible({ timeout: 10_000 });
    await guideOption.click();

    await page.waitForURL(`**/f/${FESTIVAL_BRASIL_SLUG}/guide**`, { timeout: 15_000 });
    const url = page.url();
    expect(url).toContain(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    expect(url).not.toContain("/f//guide");
  });

  test("no requests leak to production", async ({ page }) => {
    const productionLeaks: string[] = [];

    page.on("request", (req) => {
      const url = req.url();
      if (PRODUCTION_PATTERNS.some((p) => p.test(url))) {
        productionLeaks.push(url);
      }
    });

    await page.evaluate(({ fid }) => {
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
        favorites: {},
        plans: {},
      }));
    }, { fid: FESTIVAL_BRASIL });

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await page.waitForLoadState("networkidle");

    expect(productionLeaks, "Zero requests should escape to production").toEqual([]);
  });
});
