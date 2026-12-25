/**
 * [FP07-BUDGET] Pearls budget per-day persistence (local runner).
 *
 * Verifies that individual per-day amounts, rate changes, and converter
 * state survive reload and that edition-switch isolates budgets.
 *
 * BUG FIX: handleDayChange was local-only (setDays) without calling setPearls.
 * After fix: dayBudgets[] persists to fp.companion.v1 and restores on mount.
 */
import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, W1, FESTIVAL_B, FESTIVAL_B_SLUG } from "./test-ids.mjs";

test.use({ viewport: { width: 390, height: 844 } });

const BRASIL_SLUG = "tomorrowland-brasil-2027";

function makeStore(festivalId: string, slug: string, weekendId?: string): Record<string, string> {
  return {
    "fp.festival.slug": slug,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId,
        weekendIds: weekendId ? [weekendId] : [],
        dayKeys: ["FRIDAY"],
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
          music: "completed",
          travel: "inProgress",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

test.describe("[FP07-BUDGET] Pearls per-day persistence (local runner)", () => {
  test("[FP07-BUDGET] editing two day inputs persists and survives reload", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    await context.addInitScript(({ store }) => {
      if (sessionStorage.getItem("__pearls_persist_seeded")) return;
      sessionStorage.setItem("__pearls_persist_seeded", "1");
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
    }, { store: makeStore(FESTIVAL_ID, BRASIL_SLUG, W1) });

    await page.goto("/trip", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("pearls-calculator")).toBeVisible({ timeout: 25_000 });

    // Switch to 3-day option (default) — verify 3 day inputs.
    await page.getByTestId("pearls-days-3").click();
    const dayInputs = page.getByTestId("pearls-day-inputs").locator("input");
    expect(await dayInputs.count()).toBe(3);

    // Set distinct values per day: Friday=35, Saturday=55, Sunday=20.
    await dayInputs.nth(0).fill("35");
    await dayInputs.nth(1).fill("55");
    await dayInputs.nth(2).fill("20");

    // Verify grand total = 110.
    await expect(page.getByTestId("pearls-grand-total")).toContainText("110");

    // Wait for useEffect persistence flush.
    await page.waitForTimeout(500);

    // Verify dayBudgets persisted in localStorage.
    const stored = await page.evaluate(() => {
      const c = JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}");
      const editions = c.byEdition ?? {};
      for (const k of Object.keys(editions)) {
        const pearls = editions[k]?.trip?.pearls;
        if (pearls) return pearls;
      }
      return null;
    });
    expect(stored?.dayBudgets, "dayBudgets should be persisted before reload").toEqual([35, 55, 20]);

    // Reload — values must survive.
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("pearls-calculator")).toBeVisible({ timeout: 25_000 });

    const v0 = await dayInputs.nth(0).inputValue();
    const v1 = await dayInputs.nth(1).inputValue();
    const v2 = await dayInputs.nth(2).inputValue();
    expect(v0).toBe("35");
    expect(v1).toBe("55");
    expect(v2).toBe("20");
    await expect(page.getByTestId("pearls-grand-total")).toContainText("110");

    await context.close();
  });

  test("[FP07-BUDGET] converter disabled without rate, works after user input, persists", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    await context.addInitScript(({ store }) => {
      if (sessionStorage.getItem("__pearls_rate_seeded")) return;
      sessionStorage.setItem("__pearls_rate_seeded", "1");
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
    }, { store: makeStore(FESTIVAL_ID, BRASIL_SLUG, W1) });

    await page.goto("/trip", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("pearls-converter")).toBeVisible({ timeout: 25_000 });

    // Rate starts empty (null) — converter should show "enter rate" prompt.
    const rateInput = page.getByTestId("pearls-rate");
    expect(await rateInput.inputValue(), "rate should start empty").toBe("");
    await expect(page.getByTestId("pearls-no-rate")).toBeVisible();

    // Converter input produces no result while rate is empty.
    await page.getByTestId("pearls-conv-input").fill("10");
    await expect(page.getByTestId("pearls-conv-result")).not.toBeVisible();

    // User enters rate 3.50 — converter activates.
    await rateInput.fill("3.50");
    await expect(page.getByTestId("pearls-no-rate")).not.toBeVisible();
    await expect(page.getByTestId("pearls-conv-result")).toContainText("35");

    // Reload — user-entered rate persists.
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("pearls-converter")).toBeVisible({ timeout: 25_000 });
    expect(await rateInput.inputValue()).toBe("3.5");

    await context.close();
  });

  test("[FP07-BUDGET] edition switch isolates pearls budget (A/B/A)", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    // Seed Festival A.
    await context.addInitScript(({ store }) => {
      if (sessionStorage.getItem("__pearls_aba_seeded")) return;
      sessionStorage.setItem("__pearls_aba_seeded", "1");
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
    }, { store: makeStore(FESTIVAL_ID, BRASIL_SLUG, W1) });

    await page.goto("/trip", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("pearls-calculator")).toBeVisible({ timeout: 25_000 });

    // Set day 0 = 42 for Festival A.
    await page.getByTestId("pearls-days-3").click();
    const dayInputs = page.getByTestId("pearls-day-inputs").locator("input");
    await dayInputs.nth(0).fill("42");

    // Wait for persistence flush.
    await page.waitForTimeout(500);

    // Verify stored value — assert against the exact edition key.
    const storedA = await page.evaluate((festA) => {
      const c = JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}");
      return c.byEdition?.[festA]?.trip?.pearls?.dayBudgets?.[0] ?? null;
    }, FESTIVAL_ID);
    expect(storedA, `dayBudgets[0] for edition ${FESTIVAL_ID}`).toBe(42);

    // Switch to Festival B — only change active edition, preserve companion trip data.
    await page.evaluate(({ festB, slugB }) => {
      localStorage.setItem("fp.festival.slug", slugB);
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1, onboarding: { festivalId: festB, weekendIds: [], dayKeys: ["FRIDAY"], completed: true }, favorites: {}, plans: {},
      }));
      const c = JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}");
      c.activeEditionKey = festB;
      if (!c.byEdition[festB]) c.byEdition[festB] = { intentSeen: true, music: "completed", travel: "inProgress", savedArticleSlugs: [] };
      localStorage.setItem("fp.companion.v1", JSON.stringify(c));
    }, { festB: FESTIVAL_B, slugB: FESTIVAL_B_SLUG });

    await page.goto("/trip", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("pearls-calculator")).toBeVisible({ timeout: 25_000 });

    // Festival B starts fresh — day 0 should not be 42.
    const v0B = await dayInputs.nth(0).inputValue();
    expect(v0B).not.toBe("42");

    // Switch back to Festival A — only change active edition, preserve companion data.
    await page.evaluate(({ festA, slugA, w1 }) => {
      localStorage.setItem("fp.festival.slug", slugA);
      localStorage.setItem("fp.store.v1", JSON.stringify({
        v: 1, onboarding: { festivalId: festA, weekendIds: [w1], dayKeys: ["FRIDAY"], completed: true }, favorites: {}, plans: {},
      }));
      const c = JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}");
      c.activeEditionKey = festA;
      localStorage.setItem("fp.companion.v1", JSON.stringify(c));
    }, { festA: FESTIVAL_ID, slugA: BRASIL_SLUG, w1: W1 });

    await page.goto("/trip", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("pearls-calculator")).toBeVisible({ timeout: 25_000 });

    // Festival A day 0 should still be 42.
    const v0A = await dayInputs.nth(0).inputValue();
    expect(v0A).toBe("42");

    await context.close();
  });
});
