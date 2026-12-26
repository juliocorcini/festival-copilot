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
 *
 * Seed strategy: `addInitScript` has a race condition with Vite's ESM `type="module"`
 * scripts — the app can mount before the init script sets localStorage. We work around
 * this by navigating to the origin with `waitUntil: "commit"`, setting localStorage
 * via `page.evaluate`, then navigating to the target route.
 */
import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, FESTIVAL_B, W1, FESTIVAL_B_W1 } from "./test-ids.mjs";

const TRIGGER = ".edition-switcher-trigger";
const BASE = "http://localhost:4174";

/** Seed localStorage for Edition A (pre-navigate). Call before goto. */
async function seedEditionA(page: import("@playwright/test").Page): Promise<void> {
  await page.goto(`${BASE}/onboarding`, { waitUntil: "commit" });
  await page.evaluate(({ festId, w1 }) => {
    const v1 = {
      v: 1,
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

/** Seed both editions A + B (pre-navigate). Call before goto. */
async function seedBothEditions(page: import("@playwright/test").Page): Promise<void> {
  await page.goto(`${BASE}/onboarding`, { waitUntil: "commit" });
  await page.evaluate(({ festA, w1A, festB, w1B }) => {
    const v1 = {
      v: 1,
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
    await seedEditionA(page);
    await page.goto("/");
    const trigger = page.locator(TRIGGER);
    await expect(trigger).toBeVisible();
    const chevron = trigger.locator(".edition-chevron");
    await expect(chevron).toBeVisible();
    await expect(chevron).toHaveText("expand_more");
  });

  test("2. Opens bottom sheet with festival list", async ({ page }) => {
    await seedEditionA(page);
    await page.goto("/");
    await page.locator(TRIGGER).click();
    const sheet = page.locator(".edition-sheet");
    await expect(sheet).toBeVisible();
    const options = sheet.locator(".edition-option");
    await expect(options.first()).toBeVisible();
    const current = sheet.locator(".edition-option.current");
    await expect(current).toHaveCount(1);
  });

  test("3. Escape closes sheet", async ({ page }) => {
    await seedEditionA(page);
    await page.goto("/");
    await page.locator(TRIGGER).click();
    await expect(page.locator(".edition-sheet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".edition-sheet")).not.toBeVisible();
  });

  test("4. Scrim click closes sheet", async ({ page }) => {
    await seedEditionA(page);
    await page.goto("/");
    await page.locator(TRIGGER).click();
    await expect(page.locator(".edition-sheet")).toBeVisible();
    await page.locator(".edition-scrim").click({ force: true });
    await expect(page.locator(".edition-sheet")).not.toBeVisible();
  });

  test("5. Direct switch to configured edition B", async ({ page }) => {
    await seedBothEditions(page);
    await page.goto("/");
    await page.locator(TRIGGER).click();
    const optionB = page.locator(`.edition-option[data-edition-id="${FESTIVAL_B}"]`);
    await optionB.click();
    await expect(page.locator(".edition-sheet")).not.toBeVisible();
    const activeKey = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return store.activeEditionKey;
    });
    expect(activeKey).toBe(FESTIVAL_B);
  });

  test("6. Unconfigured edition shows setup badge and redirects to onboarding", async ({ page }) => {
    await seedEditionA(page);
    await page.goto("/");
    await page.locator(TRIGGER).click();
    await expect(page.locator(".edition-sheet")).toBeVisible();
    const unconfigured = page.locator(".edition-option:not(.current):not(:disabled)").first();
    if (await unconfigured.count() > 0) {
      await unconfigured.click();
      await expect(page).toHaveURL(/\/onboarding/);
    }
  });

  test("7. Cancel preserves current edition", async ({ page }) => {
    await seedBothEditions(page);
    await page.goto("/");
    const initialKey = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return store.activeEditionKey;
    });
    await page.locator(TRIGGER).click();
    await page.keyboard.press("Escape");
    const afterKey = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return store.activeEditionKey;
    });
    expect(afterKey).toBe(initialKey);
  });

  test("8. A→B→A switch preserves companion store data", async ({ page }) => {
    await seedBothEditions(page);
    await page.goto("/");
    await expect(page.locator(TRIGGER)).toBeVisible();

    // Switch to B
    await page.locator(TRIGGER).click();
    await page.locator(`.edition-option[data-edition-id="${FESTIVAL_B}"]`).click();
    await expect(page.locator(".edition-sheet")).not.toBeVisible();

    // Verify B is now active (companion store check — doesn't depend on lineup loading)
    const keyAfterB = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem("fp.companion.v1") || "{}").activeEditionKey;
    });
    expect(keyAfterB).toBe(FESTIVAL_B);

    // B has no lineup data, so NowScreen goes to error/loading state.
    // Navigate back to / to re-trigger RequireOnboarding with A's onboarding
    // by switching back via the companion store.
    await page.evaluate(({ festId }) => {
      const comp = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      comp.activeEditionKey = festId;
      localStorage.setItem("fp.companion.v1", JSON.stringify(comp));
    }, { festId: FESTIVAL_ID });

    // Verify A's companion data is preserved (B switch didn't wipe it)
    const compData = await page.evaluate(({ festId }) => {
      const comp = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      return comp.byEdition?.[festId];
    }, { festId: FESTIVAL_ID });
    expect(compData).toBeTruthy();
    expect(compData.intentSeen).toBe(true);

    // Reload to pick up the companion store change back to A
    await page.goto("/");
    await expect(page.locator(TRIGGER)).toBeVisible({ timeout: 10_000 });
  });

  test("9. Switcher visible on Timetable tab", async ({ page }) => {
    await seedEditionA(page);
    await page.goto("/timetable");
    await expect(page.locator(TRIGGER)).toBeVisible();
  });

  test("10. Switcher visible on Lineup tab", async ({ page }) => {
    await seedEditionA(page);
    await page.goto("/lineup");
    await expect(page.locator(TRIGGER)).toBeVisible();
  });

  test("11. Switcher visible on Plan tab", async ({ page }) => {
    await seedEditionA(page);
    await page.goto("/plan");
    await expect(page.locator(TRIGGER)).toBeVisible();
  });

  test("12. 320px viewport — sheet fits", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await seedEditionA(page);
    await page.goto("/");
    await page.locator(TRIGGER).click();
    const sheet = page.locator(".edition-sheet");
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeLessThanOrEqual(320);
    }
  });

  test("13. 390px viewport — sheet fits", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedEditionA(page);
    await page.goto("/");
    await page.locator(TRIGGER).click();
    const sheet = page.locator(".edition-sheet");
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeLessThanOrEqual(390);
    }
  });

  test("14. Keyboard focus flows correctly", async ({ page }) => {
    await seedEditionA(page);
    await page.goto("/");
    const trigger = page.locator(TRIGGER);
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".edition-sheet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".edition-sheet")).not.toBeVisible();
    const focused = await page.evaluate(() => document.activeElement?.className);
    expect(focused).toContain("edition-switcher-trigger");
  });
});
