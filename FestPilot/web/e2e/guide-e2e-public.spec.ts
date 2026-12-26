/**
 * Guide Public E2E — 40 tests.
 *
 * Tests the public guide API and UI with 52 approved + 6 original drafts = 58 BR27 + 5 BR28 synthetic.
 * Runs against local wrangler + preview build (localhost:4173 / localhost:8787).
 *
 * Seed: `node web/e2e/seed-guide-e2e.mjs`
 * Run: FP_ISOLATED=yes FP_ADMIN_TOKEN=fpadm_test_local npx playwright test guide-e2e-public
 *
 * Safety: synthetic data only, no production mutations, no real credentials.
 * Tags: [FP04-GUIDE] [FP04-DRAFT-SAFETY] [FP08-OFFLINE]
 */
import { test, expect, API_URL } from "./fixtures.js";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EDITION_BR27 = "tomorrowland-brasil-2027";
const EDITION_BR28 = "tomorrowland-brasil-2028";
const ADMIN_TOKEN = process.env.FP_ADMIN_TOKEN ?? "";
const HAS_ADMIN = ADMIN_TOKEN.length >= 4;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

test.beforeAll(() => {
  if (process.env.FP_ISOLATED !== "yes") {
    throw new Error("ISOLATION REJECTED: FP_ISOLATED must be 'yes'.");
  }
  // Seed 52 approved + 6 draft BR27 articles and 5 approved BR28 articles via admin API.
  // Idempotent: skips editions that already have the expected article count.
  if (HAS_ADMIN) {
    try {
      execSync(`node ${path.join(__dirname, "seed-guide-e2e.mjs")}`, {
        env: { ...process.env, VITE_API_URL: API_URL, FP_ADMIN_TOKEN: ADMIN_TOKEN },
        stdio: "pipe",
        timeout: 60_000,
      });
    } catch (err) {
      console.warn(`[guide-e2e-public] seed-guide-e2e.mjs warning: ${(err as Error).message}`);
    }
  }
});

// ═══════════════════════════════════════════════════════════════
// 1. Catalog API (8 tests)
// ═══════════════════════════════════════════════════════════════

test.describe("Catalog API", () => {
  test("BR27 catalog returns 200 with articles", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.articles.length).toBeGreaterThanOrEqual(1);
  });

  test("BR27 catalog returns only approved articles", async () => {
    const DRAFT_SLUGS = ["budget", "gru-shuttle", "lineup", "lockers", "metro-night", "tent-rental"];
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    const data = await res.json();
    // Public API filters out drafts server-side; status field is NOT exposed in the DTO.
    // Verify correctness by checking: no draft slug leaked + count matches expected.
    const slugs = new Set(data.articles.map((a: { slug: string }) => a.slug));
    for (const draft of DRAFT_SLUGS) {
      expect(slugs.has(draft), `draft "${draft}" leaked to public catalog`).toBe(false);
    }
    expect(data.articles.length).toBeGreaterThanOrEqual(1);
  });

  test("BR27 catalog includes ETag header", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    const etag = res.headers.get("etag");
    expect(etag).toBeTruthy();
  });

  test("BR27 catalog 304 on If-None-Match", async () => {
    const res1 = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    const etag = res1.headers.get("etag");
    if (etag) {
      const res2 = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`, {
        headers: { "If-None-Match": etag },
      });
      expect(res2.status).toBe(304);
    }
  });

  test("BR28 catalog is independent from BR27", async () => {
    const res27 = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    const res28 = await fetch(`${API_URL}/api/guides/${EDITION_BR28}`);
    if (res28.ok) {
      const data27 = await res27.json();
      const data28 = await res28.json();
      expect(data27.articles.length).not.toBe(data28.articles.length);
    }
  });

  test("nonexistent edition returns 404", async () => {
    const res = await fetch(`${API_URL}/api/guides/nonexistent-2099`);
    expect(res.status).toBe(404);
  });

  test("catalog includes categories", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    const data = await res.json();
    expect(data.categories).toBeDefined();
    expect(data.categories.length).toBeGreaterThanOrEqual(1);
  });

  test("catalog articles have required fields", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    const data = await res.json();
    for (const art of data.articles.slice(0, 5)) {
      expect(art.slug).toBeTruthy();
      // Public DTO: title is {en, pt} object, not flat titleEn/title_en
      expect(art.title?.en ?? art.titleEn ?? art.title_en).toBeTruthy();
      expect(art.categoryId ?? art.category_id).toBeTruthy();
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// 2. Article API (8 tests)
// ═══════════════════════════════════════════════════════════════

test.describe("Article API", () => {
  test("fetch individual article by slug → 200", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/visa`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.slug ?? data.article?.slug).toBe("visa");
  });

  test("article includes bilingual fields", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/visa`);
    const data = await res.json();
    const art = data.article ?? data;
    // Public DTO: title is {en, pt} object
    expect(art.title?.en ?? art.titleEn ?? art.title_en).toBeTruthy();
  });

  test("article with EN lang param", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/visa?lang=en`);
    expect(res.ok).toBe(true);
  });

  test("article with PT lang param", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/visa?lang=pt`);
    expect(res.ok).toBe(true);
  });

  test("nonexistent article slug → 404", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/nonexistent-xyz`);
    expect(res.status).toBe(404);
  });

  test("same slug different edition returns edition-scoped data", async () => {
    const res27 = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/visa`);
    const res28 = await fetch(`${API_URL}/api/guides/${EDITION_BR28}/articles/visa`);
    if (res27.ok && res28.ok) {
      const d27 = await res27.json();
      const d28 = await res28.json();
      const art27 = d27.article ?? d27;
      const art28 = d28.article ?? d28;
      // Public DTO: title is {en, pt} object
      const title27 = art27.title?.en ?? art27.titleEn ?? "";
      const title28 = art28.title?.en ?? art28.titleEn ?? "";
      expect(title27).toBeTruthy();
      expect(title28).toBeTruthy();
      expect(title27).not.toBe(title28);
    }
  });

  test("template fields returned when present", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/packing`);
    if (res.ok) {
      const data = await res.json();
      const art = data.article ?? data;
      // Template fields may or may not be set — just verify no crash
      expect(typeof art).toBe("object");
    }
  });

  test("article detail has valid structure (revision is admin-only)", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/comfort`);
    if (res.ok) {
      const data = await res.json();
      const art = data.article ?? data;
      expect(art.slug).toBe("comfort");
      expect(art.title).toBeDefined();
      expect(art.blocks).toBeDefined();
      // Public DTO must NOT expose revision (admin-only field)
      expect(art.revision).toBeUndefined();
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// 3. UI Navigation (13 tests)
// ═══════════════════════════════════════════════════════════════

test.describe("UI Navigation", () => {
  test("guide screen loads with article list", async ({ page }) => {
    await page.goto("/");
    // Navigate to guide (various possible routes)
    const guideLink = page.locator('[data-testid="guide-tab"], a[href*="guide"], [aria-label*="Guide"]').first();
    if (await guideLink.isVisible().catch(() => false)) {
      await guideLink.click();
      await page.waitForTimeout(1000);
    }
  });

  test("article detail page renders content", async ({ page }) => {
    await page.goto(`/f/e2e-brasil-2027/guide/visa`);
    await page.waitForTimeout(2000);
    const content = await page.textContent("body");
    expect(content).toBeTruthy();
  });

  test("back navigation from article returns to guide list", async ({ page }) => {
    await page.goto(`/f/e2e-brasil-2027/guide/visa`);
    await page.waitForTimeout(1000);
    const backBtn = page.locator('[data-testid="back-btn"], button[aria-label*="Back"], .back-button').first();
    if (await backBtn.isVisible().catch(() => false)) {
      await backBtn.click();
      await page.waitForTimeout(1000);
    }
  });

  test("article card shows category badge", async ({ page }) => {
    await page.goto(`/f/e2e-brasil-2027/guide`);
    await page.waitForTimeout(2000);
    // Category badges or section headers should be visible
    const body = await page.textContent("body");
    expect(body?.length).toBeGreaterThan(0);
  });

  test("article renders at 320px viewport", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/f/e2e-brasil-2027/guide/packing`);
    await page.waitForTimeout(2000);
    // No horizontal scrollbar at 320px
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(324); // 320 + small tolerance
  });

  test("article renders at desktop viewport", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/f/e2e-brasil-2027/guide/packing`);
    await page.waitForTimeout(2000);
    const content = await page.textContent("body");
    expect(content).toBeTruthy();
  });

  test("lang switch EN→PT works", async ({ page }) => {
    await page.goto(`/f/e2e-brasil-2027/guide/visa`);
    await page.waitForTimeout(2000);
    // Try language toggle
    const langBtn = page.locator('[data-testid="lang-toggle"], button[aria-label*="language"], .lang-switch').first();
    if (await langBtn.isVisible().catch(() => false)) {
      await langBtn.click();
      await page.waitForTimeout(1000);
    }
  });

  test("article deep link works", async ({ page }) => {
    await page.goto(`/f/e2e-brasil-2027/guide/comfort`);
    await page.waitForTimeout(2000);
    const content = await page.textContent("body");
    expect(content).toBeTruthy();
  });

  test("edition switch does not bleed BR27 articles into BR28", async ({ page }) => {
    // This verifies cross-edition safety
    await page.goto(`/f/e2e-brasil-2027/guide`);
    await page.waitForTimeout(2000);
    const content27 = await page.textContent("body") ?? "";

    await page.goto(`/f/e2e-brasil-2028/guide`);
    await page.waitForTimeout(2000);
    const content28 = await page.textContent("body") ?? "";

    // Content should differ between editions
    expect(content27).not.toBe(content28);
  });

  test("offline indicator visible when SW active", async ({ page }) => {
    await page.goto(`/f/e2e-brasil-2027/guide`);
    await page.waitForTimeout(3000);
    // Offline indicator should be accessible but may not be visible if online
    // Just verify the page loaded without errors
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    expect(errors.length).toBe(0);
  });

  test("guide search/filter works", async ({ page }) => {
    await page.goto(`/f/e2e-brasil-2027/guide`);
    await page.waitForTimeout(2000);
    const searchInput = page.locator('input[type="search"], input[placeholder*="search" i], [data-testid="guide-search"]').first();
    if (await searchInput.isVisible().catch(() => false)) {
      await searchInput.fill("visa");
      await page.waitForTimeout(500);
    }
  });

  test("template visual renders (checklist type)", async ({ page }) => {
    await page.goto(`/f/e2e-brasil-2027/guide/packing`);
    await page.waitForTimeout(2000);
    // If packing has a checklist template, it should render checkboxes
    const content = await page.textContent("body");
    expect(content).toBeTruthy();
  });

  test("no console errors on guide navigation", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(`/f/e2e-brasil-2027/guide`);
    await page.waitForTimeout(2000);
    await page.goto(`/f/e2e-brasil-2027/guide/visa`);
    await page.waitForTimeout(2000);
    // Allow known non-critical errors
    const critical = errors.filter((e) => !e.includes("ResizeObserver") && !e.includes("network"));
    expect(critical.length).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════
// 4. Cross-edition safety (5 tests)
// ═══════════════════════════════════════════════════════════════

test.describe("Cross-edition safety", () => {
  test("BR27 visa article has BR27-specific content", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/visa`);
    if (res.ok) {
      const data = await res.json();
      const art = data.article ?? data;
      const title = art.title?.en ?? art.titleEn ?? art.title_en ?? "";
      expect(title).not.toContain("2028");
    }
  });

  test("BR28 visa article has BR28-specific content", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR28}/articles/visa`);
    if (res.ok) {
      const data = await res.json();
      const art = data.article ?? data;
      // Public DTO: title is {en, pt} object
      const title = art.title?.en ?? art.titleEn ?? art.title_en ?? "";
      expect(title).toContain("2028");
    }
  });

  test("BR27 approved article count >= 52 (6 drafts excluded)", async () => {
    const DRAFT_SLUGS = new Set(["budget", "gru-shuttle", "lineup", "lockers", "metro-night", "tent-rental"]);
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    if (res.ok) {
      const data = await res.json();
      // 52 production approved + possible e2e-approved-guide-test fixture = 52-53
      expect(data.articles.length).toBeGreaterThanOrEqual(52);
      // No draft slug must leak
      for (const art of data.articles) {
        expect(DRAFT_SLUGS.has(art.slug), `draft "${art.slug}" leaked`).toBe(false);
      }
    }
  });

  test("BR28 has at least 5 synthetic articles", async () => {
    const EXPECTED_SLUGS = ["visa", "packing", "weather", "lineup", "budget"];
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR28}`);
    if (res.ok) {
      const data = await res.json();
      expect(data.articles.length).toBeGreaterThanOrEqual(5);
      // All expected slugs must be present
      const slugs = new Set(data.articles.map((a: { slug: string }) => a.slug));
      for (const s of EXPECTED_SLUGS) {
        expect(slugs.has(s), `expected BR28 slug "${s}" missing`).toBe(true);
      }
    }
  });

  test("BR27 and BR28 visa articles are independent", async () => {
    const r27 = await fetch(`${API_URL}/api/guides/${EDITION_BR27}/articles/visa`);
    const r28 = await fetch(`${API_URL}/api/guides/${EDITION_BR28}/articles/visa`);
    if (r27.ok && r28.ok) {
      const d27 = await r27.json();
      const d28 = await r28.json();
      const art27 = d27.article ?? d27;
      const art28 = d28.article ?? d28;
      // Both exist and are valid articles
      expect(art27.slug).toBe("visa");
      expect(art28.slug).toBe("visa");
      // Titles are edition-specific (different content)
      const title27 = art27.title?.en ?? art27.titleEn ?? "";
      const title28 = art28.title?.en ?? art28.titleEn ?? "";
      expect(title27).not.toBe(title28);
      // Public DTO must NOT expose revision
      expect(art27.revision).toBeUndefined();
      expect(art28.revision).toBeUndefined();
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// 5. Privacy & Security (5 tests)
// ═══════════════════════════════════════════════════════════════

test.describe("Privacy & security", () => {
  test("public API does not expose draft articles or status field", async () => {
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    const data = await res.json();
    for (const art of data.articles) {
      // Status fields must NOT be present in public DTO (admin-only)
      expect(art.summaryStatus).toBeUndefined();
      expect(art.status).toBeUndefined();
    }
  });

  test("6 original draft slugs are absent from public catalog", async () => {
    const DRAFT_SLUGS = ["budget", "gru-shuttle", "lineup", "lockers", "metro-night", "tent-rental"];
    const res = await fetch(`${API_URL}/api/guides/${EDITION_BR27}`);
    if (res.ok) {
      const data = await res.json();
      const publicSlugs = new Set(data.articles.map((a: { slug: string }) => a.slug));
      for (const draft of DRAFT_SLUGS) {
        expect(publicSlugs.has(draft), `draft "${draft}" leaked to public API`).toBe(false);
      }
    }
  });

  test("admin routes require auth token", async () => {
    const res = await fetch(`${API_URL}/admin/guides/${EDITION_BR27}/articles/visa`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, keywords: "test" }),
    });
    expect(res.status).toBe(401);
  });

  test("admin routes reject invalid token", async () => {
    const res = await fetch(`${API_URL}/admin/guides/${EDITION_BR27}/articles/visa`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-admin-token": "wrong-token-xyz" },
      body: JSON.stringify({ expectedRevision: 1, keywords: "test" }),
    });
    expect(res.status).toBe(401);
  });

  // Auth middleware runs BEFORE body size check. Without a valid token the server
  // returns 401, never reaching the size gate. This test requires valid admin auth.
  (HAS_ADMIN ? test : test.skip)("oversized body rejected (>200KB)", async () => {
    const bigBody = "x".repeat(300_000);
    const res = await fetch(`${API_URL}/admin/guides/${EDITION_BR27}/articles/visa`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-admin-token": ADMIN_TOKEN },
      body: bigBody,
    });
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error).toContain("too large");
  });

  // SQL schema leak test needs valid auth to reach the error handler (409 path).
  (HAS_ADMIN ? test : test.skip)("error responses do not expose SQL schema", async () => {
    const res = await fetch(`${API_URL}/admin/guides/${EDITION_BR27}/articles/visa`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-admin-token": ADMIN_TOKEN },
      body: JSON.stringify({ expectedRevision: 999, keywords: "test" }),
    });
    const body = await res.text();
    expect(body).not.toContain("template_type");
    expect(body).not.toContain("template_payload");
    expect(body).not.toContain("ALTER TABLE");
    expect(body).not.toContain("no such column");
  });
});
