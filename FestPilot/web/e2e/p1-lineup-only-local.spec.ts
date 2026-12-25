/**
 * P1 regression LOCAL: when hasLineup=true but withTimetable=false,
 * hide timetable/plan tabs, show artists without fake stages, protect deep links.
 *
 * Converted from p1-lineup-only.spec.ts (production) to run against localhost preview
 * with real local D1 API. Uses seeded e2e-fest-brasil (with_timetable=0).
 *
 * Tags: [FP01-LINEUP] [FP01-REGRESSION]
 */
import { test, expect } from "./fixtures.js";
import { FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG } from "./test-ids.mjs";

function brasilOnboardingState(): Record<string, string> {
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
          lastIntent: "music",
          music: "notStarted",
          travel: "notStarted",
          choices: { weekendId: null, dayKeys: [] },
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

test.describe("P1 — lineup_only mode (no timetable) — local runner", () => {
  test.beforeEach(async ({ page }) => {
    const state = brasilOnboardingState();
    await page.addInitScript((s) => {
      localStorage.clear();
      sessionStorage.clear();
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, state);
  });

  test("bottom nav hides Timetable and My Plan tabs for Brasil", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const nav = page.locator("nav[aria-label='Primary']");
    await expect(nav).toBeVisible({ timeout: 10_000 });

    // Timetable and My Plan should NOT be visible for lineup-only festivals.
    const timetableTab = nav.locator("a").filter({ hasText: /timetable|agenda/i });
    const planTab = nav.locator("a").filter({ hasText: /my plan|meu plano/i });
    await expect(timetableTab).not.toBeVisible({ timeout: 3_000 });
    await expect(planTab).not.toBeVisible({ timeout: 3_000 });
  });

  test("lineup screen loads and shows artists without fake stage names", async ({ page }) => {
    await page.goto("/lineup");
    await page.waitForLoadState("networkidle");

    // Should show the lineup note (no timetable yet).
    const lineupNote = page.locator(".lineup-note");
    await expect(lineupNote).toBeVisible({ timeout: 10_000 });

    // Artist grid should be present — grid cards render artist names.
    const grid = page.locator(".grid").first();
    await expect(grid).toBeVisible({ timeout: 10_000 });

    // At least one artist card should exist.
    const cards = page.locator(".gc");
    await expect(cards.first()).toBeVisible({ timeout: 10_000 });

    // If day chips (.gc-chip) are present, they should NOT contain duplicated day+stage names.
    const chips = page.locator(".gc-chip");
    const chipCount = await chips.count();
    for (let i = 0; i < Math.min(5, chipCount); i++) {
      const text = await chips.nth(i).textContent();
      expect(text?.toUpperCase()).not.toMatch(/FRIDAY.*FRIDAY|SATURDAY.*SATURDAY|SUNDAY.*SUNDAY/);
    }
  });

  test("/plan redirects to /lineup when no timetable", async ({ page }) => {
    await page.goto("/plan");
    await page.waitForURL("**/lineup**", { timeout: 10_000 });
    expect(page.url()).toContain("/lineup");
  });

  test("/timetable redirects to /lineup when no timetable", async ({ page }) => {
    await page.goto("/timetable");
    await page.waitForURL("**/lineup**", { timeout: 10_000 });
    expect(page.url()).toContain("/lineup");
  });
});
