/**
 * P1 regression: when hasLineup=true but withTimetable=false (Brasil 2027),
 * hide timetable/plan tabs, show artists without fake stages, protect deep links.
 */
import { test, expect } from "@playwright/test";

// Use the production URL (not per-deploy URL) so localStorage is consistent.
const BASE = "https://festpilot.pages.dev";
const BRASIL_ID = "01MAMGJMZ5WQ6G10TEMY83VCVQ";
const BRASIL_SLUG = "tomorrowland-brasil-2027";

test.use({ viewport: { width: 390, height: 844 } });

function brasilOnboardingState(): Record<string, string> {
  return {
    "fp.festival.slug": BRASIL_SLUG,
    // Onboarding lives INSIDE fp.store.v1 (not a separate key).
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId: BRASIL_ID,
        weekendIds: [],
        dayKeys: [],
        completed: true,
      },
      favorites: {},
      plans: {},
    }),
    "fp.companion.v2": JSON.stringify({
      activeEditionKey: BRASIL_ID,
      byEdition: {
        [BRASIL_ID]: {
          music: "notStarted",
          travel: "notStarted",
          choices: { weekendId: null, dayKeys: [] },
          intent: "music",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

test.describe("P1 — lineup_only mode (no timetable)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(BASE);
    const state = brasilOnboardingState();
    await page.evaluate((s) => {
      localStorage.clear();
      sessionStorage.clear();
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, state);
  });

  test("bottom nav hides Timetable and My Plan tabs for Brasil", async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState("networkidle");

    // Now, Map, Squad should be visible.
    const nav = page.locator("nav[aria-label='Primary']");
    await expect(nav).toBeVisible({ timeout: 10000 });

    // Timetable and My Plan should NOT be visible.
    const timetableTab = nav.locator("a").filter({ hasText: /timetable|agenda/i });
    const planTab = nav.locator("a").filter({ hasText: /my plan|meu plano/i });
    await expect(timetableTab).not.toBeVisible({ timeout: 3000 });
    await expect(planTab).not.toBeVisible({ timeout: 3000 });
  });

  test("lineup screen loads and shows artists without fake stage names", async ({ page }) => {
    await page.goto(`${BASE}/lineup`);
    await page.waitForLoadState("networkidle");

    // Should show the lineup note (no timetable yet).
    const lineupNote = page.locator(".lineup-note");
    await expect(lineupNote).toBeVisible({ timeout: 10000 });

    // Artist grid should be present (day grouping creates one .grid per day section).
    const grid = page.locator(".grid").first();
    await expect(grid).toBeVisible({ timeout: 10000 });

    // Cards should NOT contain day-label "stage" names like "FRIDAY", "SATURDAY", "SUNDAY"
    // in the stage chip position (the .gc-chip element).
    const chips = page.locator(".gc-chip");
    const count = await chips.count();
    expect(count).toBeGreaterThan(0);

    // Sample first few chips — they should show day names but not duplicated as stage+day.
    for (let i = 0; i < Math.min(5, count); i++) {
      const text = await chips.nth(i).textContent();
      // Should NOT match patterns like "FRIDAY · Friday" (duplicated day info).
      expect(text?.toUpperCase()).not.toMatch(/FRIDAY.*FRIDAY|SATURDAY.*SATURDAY|SUNDAY.*SUNDAY/);
    }
  });

  test("/plan redirects to /lineup when no timetable", async ({ page }) => {
    await page.goto(`${BASE}/plan`);
    await page.waitForURL("**/lineup**", { timeout: 10000 });
    expect(page.url()).toContain("/lineup");
  });

  test("/timetable redirects to /lineup when no timetable", async ({ page }) => {
    await page.goto(`${BASE}/timetable`);
    await page.waitForURL("**/lineup**", { timeout: 10000 });
    expect(page.url()).toContain("/lineup");
  });
});
