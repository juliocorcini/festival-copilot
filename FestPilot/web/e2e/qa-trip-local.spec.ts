/**
 * [FP06-PLAN] [FP06-HOME] [FP07-BUDGET] Trip route and home TripCard — LOCAL runner.
 *
 * Converted from qa-trip.spec.ts (production) to run against localhost preview.
 * Uses fixtures.js harness (SW settle, animation freeze, API_URL).
 *
 * Target: web/e2e/qa-trip-local.spec.ts (REPLACES qa-trip.spec.ts for runner)
 * Original: qa-trip.spec.ts pointed to festpilot.pages.dev — incompatible with gate runner.
 *
 * Changes from original:
 *   - PROD url → "/" (relative, uses webServer from playwright.config)
 *   - Import from "./fixtures.js" (SW settle, API_URL)
 *   - Import test IDs from "./test-ids.mjs" (Festival A seeded by global-setup)
 *   - Added [FP06-HOME] marker (missing from original)
 *   - Synthetic fixtures use FESTIVAL_ID from global-setup, not hardcoded production IDs
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_ID, W1 } from "./test-ids.mjs";

const BRASIL_SLUG = "tomorrowland-brasil-2027";

test.use({ viewport: { width: 390, height: 844 } });

function brasilStore(): Record<string, string> {
  return {
    "fp.festival.slug": BRASIL_SLUG,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId: FESTIVAL_ID,
        weekendIds: [W1],
        dayKeys: ["FRIDAY"],
        completed: true,
      },
      favorites: {},
      plans: {},
    }),
    "fp.companion.v1": JSON.stringify({
      schema: 1,
      activeEditionKey: FESTIVAL_ID,
      byEdition: {
        [FESTIVAL_ID]: {
          intentSeen: true,
          music: "completed",
          travel: "notStarted",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

async function seedBrasil(page: import("@playwright/test").Page): Promise<void> {
  await page.addInitScript((state) => {
    if (sessionStorage.getItem("__e2e_qa_trip_seeded")) return;
    sessionStorage.setItem("__e2e_qa_trip_seeded", "1");
    for (const [k, v] of Object.entries(state)) localStorage.setItem(k, v);
  }, brasilStore());
}

test.describe("[FP06-PLAN] [FP07-BUDGET] Trip route (local runner)", () => {
  test.beforeEach(async ({ page }) => {
    await seedBrasil(page);
  });

  test("/trip renders checklist and Pearls calculator", async ({ page }) => {
    await page.goto("/trip");
    await expect(page.getByTestId("trip-section")).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId("trip-checklist")).toBeVisible();
    await expect(page.getByTestId("checklist-item-docs-connections")).toBeVisible();
    await expect(page.getByTestId("pearls-calculator")).toBeVisible();
  });

  test("after saving trip data, home shows TripCard; back from trip returns home", async ({ page }) => {
    await page.goto("/trip");
    await expect(page.getByTestId("trip-section")).toBeVisible({ timeout: 25_000 });

    await page
      .getByTestId("checklist-item-docs-connections")
      .getByRole("button", { name: "Mark done" })
      .click();
    await page.getByTestId("trip-back-home").click();
    await page.waitForURL("**/", { timeout: 15_000 });

    await expect(page.getByTestId("trip-card")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("trip-card-checklist")).toContainText(/1\/11|Checklist/i);

    await page.goto("/trip");
    await page.getByTestId("trip-back-home").click();
    await page.waitForURL("**/", { timeout: 15_000 });
    expect(new URL(page.url()).pathname).toBe("/");
  });
});

test.describe("[FP06-HOME] TripCard in home with phase priority (local runner)", () => {
  test("TripCard shows countdown and checklist progress on home", async ({ page }) => {
    // Seed with trip data including checklist items done
    await page.addInitScript(({ fid, wid }) => {
      if (sessionStorage.getItem("__e2e_home_trip")) return;
      sessionStorage.setItem("__e2e_home_trip", "1");
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [wid], dayKeys: ["FRIDAY"], completed: true },
        favorites: {},
        plans: {},
      }));
      localStorage.setItem("fp.companion.v1", JSON.stringify({
        schema: 1,
        activeEditionKey: fid,
        byEdition: {
          [fid]: {
            intentSeen: true,
            music: "completed",
            travel: "inProgress",
            savedArticleSlugs: [],
            trip: {
              passType: "dreamville",
              stayType: "camping",
              dayOfPlan: {},
              checklist: [
                { id: "docs-connections", group: "before-flight", status: "done" },
                { id: "insurance-prescriptions", group: "before-flight", status: "done" },
                { id: "tickets-vouchers", group: "before-flight", status: "done" },
                { id: "payment-data", group: "before-flight", status: "pending" },
                { id: "schedule-return", group: "before-itu", status: "pending" },
                { id: "tent-or-room", group: "before-itu", status: "na" },
                { id: "weather-rules", group: "before-itu", status: "pending" },
                { id: "personal-items", group: "before-itu", status: "pending" },
                { id: "locker-belongings", group: "after-weekend", status: "pending" },
                { id: "wristband-refund", group: "after-weekend", status: "pending" },
                { id: "flight-luggage", group: "after-weekend", status: "pending" },
              ],
            },
          },
        },
      }));
    }, { fid: FESTIVAL_ID, wid: W1 });

    await page.goto("/");
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });

    // TripCard visible
    await expect(page.getByTestId("trip-card")).toBeVisible({ timeout: 10_000 });

    // Checklist progress: 3 done out of total applicable (varies by seed data)
    await expect(page.getByTestId("trip-card-checklist")).toContainText(/3\/\d+/i);

    // Tap navigates to /trip
    await page.getByTestId("trip-card").click();
    await expect(page).toHaveURL(/\/trip/, { timeout: 10_000 });
  });

  test("TripCard hidden when no trip data", async ({ page }) => {
    // Seed minimal — music-only, no trip
    await page.addInitScript(({ fid, wid }) => {
      if (sessionStorage.getItem("__e2e_no_trip")) return;
      sessionStorage.setItem("__e2e_no_trip", "1");
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1,
        onboarding: { festivalId: fid, weekendIds: [wid], dayKeys: ["FRIDAY"], completed: true },
        favorites: {},
        plans: {},
      }));
      localStorage.setItem("fp.companion.v1", JSON.stringify({
        schema: 1,
        activeEditionKey: fid,
        byEdition: { [fid]: { intentSeen: true, music: "completed", travel: "notStarted", savedArticleSlugs: [] } },
      }));
    }, { fid: FESTIVAL_ID, wid: W1 });

    await page.goto("/");
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });

    // TripCard not visible (no trip data)
    await expect(page.getByTestId("trip-card")).not.toBeVisible({ timeout: 5_000 });
  });
});
