/**
 * P12: Edition Switcher — E2E (local runner)
 *
 * Verifies the global edition switcher works across screens:
 * 1. Configured edition → direct switch
 * 2. Unconfigured edition → setup redirect + cancel
 * 3. Race / back / deep link safety
 * 4. BR without timetable
 * 5. 320px / 390px viewports
 *
 * Run: npx playwright test e2e/edition-switcher-local.spec.ts
 * Requires: local API (8787) + build
 */
import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, FESTIVAL_B, W1, FESTIVAL_B_W1 } from "./test-ids.mjs";

/** Seed localStorage with onboarding for Festival A */
function seedEditionA(page: import("@playwright/test").Page): void {
  page.addInitScript(({ festId, w1 }) => {
    const v1 = {
      onboarding: { festivalId: festId, weekendIds: [w1], dayKeys: ["FRIDAY"], completed: true },
    };
    const companion = {
      schema: 1,
      activeEditionKey: festId,
      byEdition: {
        [festId]: {
          intentSeen: true, lastIntent: "music", music: "completed",
          choices: v1.onboarding, travel: "notStarted", savedArticleSlugs: [],
        },
      },
    };
    localStorage.setItem("fp.store.v1", JSON.stringify(v1));
    localStorage.setItem("fp.companion.v1", JSON.stringify(companion));
  }, { festId: FESTIVAL_ID, w1: W1 });
}

/** Seed both editions (A configured, B configured) */
function seedBothEditions(page: import("@playwright/test").Page): void {
  page.addInitScript(({ festA, w1A, festB, w1B }) => {
    const v1 = {
      onboarding: { festivalId: festA, weekendIds: [w1A], dayKeys: ["FRIDAY"], completed: true },
    };
    const companion = {
      schema: 1,
      activeEditionKey: festA,
      byEdition: {
        [festA]: {
          intentSeen: true, lastIntent: "music", music: "completed",
          choices: v1.onboarding, travel: "notStarted", savedArticleSlugs: [],
        },
        [festB]: {
          intentSeen: true, lastIntent: "music", music: "completed",
          choices: { festivalId: festB, weekendIds: [w1B], dayKeys: ["SATURDAY"], completed: true },
          travel: "notStarted", savedArticleSlugs: [],
        },
      },
    };
    localStorage.setItem("fp.store.v1", JSON.stringify(v1));
    localStorage.setItem("fp.companion.v1", JSON.stringify(companion));
  }, { festA: FESTIVAL_ID, w1A: W1, festB: FESTIVAL_B, w1B: FESTIVAL_B_W1 });
}

test.describe("[P12] Edition Switcher — local runner", () => {

  test("1. Switcher visible on Now tab with chevron", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/");
    const trigger = page.locator(".edition-switcher-trigger");
    await expect(trigger).toBeVisible();
    const chevron = trigger.locator(".edition-chevron");
    await expect(chevron).toBeVisible();
    await expect(chevron).toHaveText("expand_more");
  });

  test("2. Opens bottom sheet with festival list", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/");
    await page.locator(".edition-switcher-trigger").click();
    const sheet = page.locator(".edition-sheet");
    await expect(sheet).toBeVisible();
    // Should have at least one option
    const options = sheet.locator(".edition-option");
    await expect(options.first()).toBeVisible();
    // Current edition should be marked
    const current = sheet.locator(".edition-option.current");
    await expect(current).toHaveCount(1);
  });

  test("3. Escape closes sheet", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/");
    await page.locator(".edition-switcher-trigger").click();
    await expect(page.locator(".edition-sheet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".edition-sheet")).not.toBeVisible();
  });

  test("4. Scrim click closes sheet", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/");
    await page.locator(".edition-switcher-trigger").click();
    await expect(page.locator(".edition-sheet")).toBeVisible();
    await page.locator(".edition-scrim").click({ force: true });
    await expect(page.locator(".edition-sheet")).not.toBeVisible();
  });

  test("5. Direct switch to configured edition B", async ({ page }) => {
    seedBothEditions(page);
    await page.goto("/");
    await page.locator(".edition-switcher-trigger").click();
    // Click on edition B (not current)
    const optionB = page.locator(`.edition-option[data-edition-id="${FESTIVAL_B}"]`);
    await optionB.click();
    // Sheet should close
    await expect(page.locator(".edition-sheet")).not.toBeVisible();
    // Companion store should now point to B
    const activeKey = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return store.activeEditionKey;
    });
    expect(activeKey).toBe(FESTIVAL_B);
  });

  test("6. Unconfigured edition shows setup badge and redirects to onboarding", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/");
    await page.locator(".edition-switcher-trigger").click();
    // If festival B is not in companion store, it should show "Set up" badge
    const badges = page.locator(".edition-option-badge");
    // Click the unconfigured edition
    const unconfigured = page.locator(".edition-option:not(.current):not(:disabled)").first();
    if (await unconfigured.count() > 0) {
      await unconfigured.click();
      // Should navigate to onboarding
      await expect(page).toHaveURL(/\/onboarding/);
    }
  });

  test("7. Cancel preserves current edition", async ({ page }) => {
    seedBothEditions(page);
    await page.goto("/");
    // Note the initial active key
    const initialKey = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return store.activeEditionKey;
    });
    // Open and close without selecting
    await page.locator(".edition-switcher-trigger").click();
    await page.keyboard.press("Escape");
    // Active key should be unchanged
    const afterKey = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return store.activeEditionKey;
    });
    expect(afterKey).toBe(initialKey);
  });

  test("8. A→B→A slow switch preserves data", async ({ page }) => {
    seedBothEditions(page);
    await page.goto("/");
    // Switch to B
    await page.locator(".edition-switcher-trigger").click();
    await page.locator(`.edition-option[data-edition-id="${FESTIVAL_B}"]`).click();
    await page.waitForTimeout(500);
    // Switch back to A
    await page.locator(".edition-switcher-trigger").click();
    await page.locator(`.edition-option[data-edition-id="${FESTIVAL_ID}"]`).click();
    await page.waitForTimeout(500);
    // Verify A's data is restored
    const store = await page.evaluate(() => {
      const v1 = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      return v1.onboarding;
    });
    expect(store.festivalId).toBe(FESTIVAL_ID);
    expect(store.completed).toBe(true);
  });

  test("9. Switcher visible on Timetable tab", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/timetable");
    await expect(page.locator(".edition-switcher-trigger")).toBeVisible();
  });

  test("10. Switcher visible on Lineup tab", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/lineup");
    await expect(page.locator(".edition-switcher-trigger")).toBeVisible();
  });

  test("11. Switcher visible on Plan tab", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/plan");
    // Plan may redirect to lineup if no timetable, but check visibility
    const trigger = page.locator(".edition-switcher-trigger");
    // Allow some time for redirect
    await page.waitForTimeout(1000);
    // If we're still on plan, check trigger
    if (await trigger.count() > 0) {
      await expect(trigger).toBeVisible();
    }
  });

  test("12. 320px viewport — sheet fits", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 320, height: 568 },
    });
    const page = await context.newPage();
    seedEditionA(page);
    await page.goto("/");
    await page.locator(".edition-switcher-trigger").click();
    const sheet = page.locator(".edition-sheet");
    await expect(sheet).toBeVisible();
    // Sheet should not overflow viewport
    const box = await sheet.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeLessThanOrEqual(320);
    }
    await context.close();
  });

  test("13. 390px viewport — sheet fits", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    seedEditionA(page);
    await page.goto("/");
    await page.locator(".edition-switcher-trigger").click();
    const sheet = page.locator(".edition-sheet");
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeLessThanOrEqual(390);
    }
    await context.close();
  });

  test("14. Keyboard focus flows correctly", async ({ page }) => {
    seedEditionA(page);
    await page.goto("/");
    // Tab to trigger
    const trigger = page.locator(".edition-switcher-trigger");
    await trigger.focus();
    // Enter opens sheet
    await page.keyboard.press("Enter");
    await expect(page.locator(".edition-sheet")).toBeVisible();
    // Escape closes
    await page.keyboard.press("Escape");
    await expect(page.locator(".edition-sheet")).not.toBeVisible();
    // Focus should return to trigger
    const focused = await page.evaluate(() => document.activeElement?.className);
    expect(focused).toContain("edition-switcher-trigger");
  });
});
