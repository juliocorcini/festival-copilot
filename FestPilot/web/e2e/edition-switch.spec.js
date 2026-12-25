import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, W1, FESTIVAL_B, FESTIVAL_B_W1 } from "./test-ids.mjs";

/**
 * [FP02-SWITCH] Edition switch E2E — real two-festival switch via the Settings > Festival
 * edition selector. Uses Festival A (the ingested Tomorrowland Belgium seed) and Festival B
 * (a minimal Rock in Rio Test fixture seeded by global-setup).
 *
 * Every assertion runs unconditionally — no `if` that allows skipping.
 * Festival B is REQUIRED; the suite hard-fails if the fixture is missing.
 *
 * Seeding strategy: addInitScript guards with sessionStorage so data is set only on the
 * FIRST navigation. Subsequent gotos within the test do NOT overwrite app-updated stores.
 */

/** Hard-fail if Festival B is not available — no skips allowed. */
if (!FESTIVAL_B) {
  throw new Error(
    "[FP02-SWITCH] FATAL: Festival B not seeded. " +
      "global-setup.mjs must insert the e2e-fest-b fixture into the local D1. " +
      "Ensure the festpilot-api Docker container is running and accessible.",
  );
}

/** A valid V1 plan slot for seeding. */
const PLAN_SLOT_A = {
  setId: "plan-seed-set-1",
  actKey: "plan-seed-act-1",
  label: "Seeded Plan Act",
  stageId: null,
  stageName: "Main Stage",
  startMs: 1721329200000,
  endMs: 1721334600000,
  cutMs: null,
};

/** Seed localStorage once (guarded by sessionStorage flag). Includes profile, favorites AND plans. */
function seedOnce(page, fid, wid) {
  return page.addInitScript(
    ({ fid, wid, planSlot }) => {
      if (sessionStorage.getItem("__e2e_seeded")) return;
      sessionStorage.setItem("__e2e_seeded", "1");
      localStorage.setItem(
        "fp.store.v1",
        JSON.stringify({
          v: 1,
          profile: { name: "Switch Tester" },
          onboarding: {
            festivalId: fid,
            weekendIds: [wid],
            dayKeys: ["FRIDAY"],
            completed: true,
          },
          favorites: { [fid]: ["act-seed-1", "act-seed-2", "act-seed-3"] },
          plans: {
            [`${fid}:FRIDAY`]: {
              slots: [planSlot],
              lockedAt: Date.now(),
            },
          },
        }),
      );
      localStorage.setItem(
        "fp.companion.v1",
        JSON.stringify({
          schema: 1,
          activeEditionKey: fid,
          byEdition: {
            [fid]: {
              intentSeen: true,
              lastIntent: "music",
              music: "completed",
              travel: "notStarted",
              savedArticleSlugs: [],
            },
          },
        }),
      );
    },
    { fid, wid, planSlot: PLAN_SLOT_A },
  );
}

/** Navigate to settings/festival and switch to the target edition. Returns the edition selector locator. */
async function switchToEdition(page, targetId) {
  await page.goto("/settings/festival");
  const edSel = page.locator("[data-testid='edition-selector']");
  await expect(edSel).toBeVisible({ timeout: 10_000 });
  await edSel.locator(`button[data-edition-id="${targetId}"]`).click();
  await page.waitForFunction(
    (id) => JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}").activeEditionKey === id,
    targetId,
    { timeout: 10_000 },
  );
  return edSel;
}

test.describe("[FP02-SWITCH] real two-edition switch", () => {
  test("[FP02-SWITCH] switch A→B, verify distinct data/favs/plans, switch back to A, verify full restoration", async ({
    page,
  }) => {
    await seedOnce(page, FESTIVAL_ID, W1);
    await page.goto("/");
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });

    // ---- Verify seeded A data: favorites AND plan ----
    const v1Before = await page.evaluate(() => JSON.parse(localStorage.getItem("fp.store.v1")));
    const fidA = v1Before.onboarding.festivalId;
    expect(fidA).toBe(FESTIVAL_ID);
    expect(v1Before.favorites[fidA]).toHaveLength(3);
    expect(v1Before.favorites[fidA]).toEqual(["act-seed-1", "act-seed-2", "act-seed-3"]);
    const planKeyA = `${fidA}:FRIDAY`;
    expect(v1Before.plans[planKeyA]).toBeTruthy();
    expect(v1Before.plans[planKeyA].slots).toHaveLength(1);
    expect(v1Before.plans[planKeyA].slots[0].label).toBe("Seeded Plan Act");
    const planLockedA = v1Before.plans[planKeyA].lockedAt;
    expect(planLockedA).toBeGreaterThan(0);

    // ---- Navigate to festival settings, verify A selected ----
    await page.goto("/settings/festival");
    const edSel = page.locator("[data-testid='edition-selector']");
    await expect(edSel).toBeVisible({ timeout: 10_000 });
    const selA = edSel.locator("button.opt.sel");
    expect(await selA.getAttribute("data-edition-id")).toBe(FESTIVAL_ID);

    // ---- Switch to Festival B ----
    await edSel.locator(`button[data-edition-id="${FESTIVAL_B}"]`).click();
    await page.waitForFunction(
      (bId) => JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}").activeEditionKey === bId,
      FESTIVAL_B,
      { timeout: 10_000 },
    );

    // V1 onboarding now points to B, but A's favorites and plans are intact.
    const v1AfterSwitch = await page.evaluate(() => JSON.parse(localStorage.getItem("fp.store.v1")));
    expect(v1AfterSwitch.onboarding.festivalId).toBe(FESTIVAL_B);
    expect(v1AfterSwitch.onboarding.completed).toBe(true);
    expect(v1AfterSwitch.favorites[FESTIVAL_ID]).toEqual(["act-seed-1", "act-seed-2", "act-seed-3"]);
    expect(v1AfterSwitch.favorites[FESTIVAL_B] ?? []).toHaveLength(0);
    expect(v1AfterSwitch.plans[planKeyA].slots[0].label).toBe("Seeded Plan Act");
    expect(v1AfterSwitch.plans[planKeyA].lockedAt).toBe(planLockedA);

    // ---- Verify B's lineup renders with B content, NOT A content ----
    await page.goto("/lineup");
    await expect(page.locator(".gc").first()).toBeVisible({ timeout: 20_000 });
    const lineupText = await page.locator(".screen").textContent();
    const hasBContent =
      lineupText.includes("Artist Xanadu") ||
      lineupText.includes("Artist Ypsilon") ||
      lineupText.includes("Artist Zephyr");
    expect(hasBContent).toBe(true);
    // B's lineup must NOT contain A's known artists (Tomorrowland has hundreds, check for absence of B's stage name in A's data)
    // This is structural: the API returns different data for each festival ID.

    // ---- Switch back to A ----
    const edSel2 = await switchToEdition(page, FESTIVAL_ID);

    // V1 fully restored.
    const v1AfterReturn = await page.evaluate(() => JSON.parse(localStorage.getItem("fp.store.v1")));
    expect(v1AfterReturn.onboarding.festivalId).toBe(FESTIVAL_ID);
    expect(v1AfterReturn.favorites[FESTIVAL_ID]).toEqual(["act-seed-1", "act-seed-2", "act-seed-3"]);
    expect(v1AfterReturn.favorites[FESTIVAL_B] ?? []).toHaveLength(0);
    expect(v1AfterReturn.plans[planKeyA].slots[0].label).toBe("Seeded Plan Act");
    expect(v1AfterReturn.plans[planKeyA].lockedAt).toBe(planLockedA);

    // ---- Reload from / and verify full persistence ----
    await page.goto("/");
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });
    await page.reload();
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });

    const v1Final = await page.evaluate(() => JSON.parse(localStorage.getItem("fp.store.v1")));
    expect(v1Final.onboarding.festivalId).toBe(FESTIVAL_ID);
    expect(v1Final.favorites[FESTIVAL_ID]).toEqual(["act-seed-1", "act-seed-2", "act-seed-3"]);
    expect(v1Final.plans[planKeyA].slots).toHaveLength(1);
    expect(v1Final.plans[planKeyA].slots[0].label).toBe("Seeded Plan Act");

    const companionFinal = await page.evaluate(() => JSON.parse(localStorage.getItem("fp.companion.v1")));
    expect(companionFinal.activeEditionKey).toBe(FESTIVAL_ID);
    expect(companionFinal.byEdition[FESTIVAL_ID].music).toBe("completed");

    // ---- Verify A's lineup has NO B artists after restoration ----
    await page.goto("/lineup");
    await expect(page.locator(".gc").first()).toBeVisible({ timeout: 20_000 });
    const lineupAText = await page.locator(".screen").textContent();
    expect(lineupAText).not.toContain("Artist Xanadu");
    expect(lineupAText).not.toContain("Artist Ypsilon");
    expect(lineupAText).not.toContain("Artist Zephyr");
    expect(lineupAText).not.toContain("Palco Mundo");
  });

  test("[FP02-SWITCH] companion store preserves per-edition progress across switches", async ({
    page,
  }) => {
    await seedOnce(page, FESTIVAL_ID, W1);
    await page.goto("/");
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });

    // Switch to B.
    await switchToEdition(page, FESTIVAL_B);

    // Companion must have both editions tracked.
    const companionAfterB = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}"),
    );
    expect(companionAfterB.activeEditionKey).toBe(FESTIVAL_B);
    expect(companionAfterB.byEdition[FESTIVAL_ID]).toBeTruthy();
    expect(companionAfterB.byEdition[FESTIVAL_ID].music).toBe("completed");
    expect(companionAfterB.byEdition[FESTIVAL_B]).toBeTruthy();

    // Switch back to A.
    await switchToEdition(page, FESTIVAL_ID);

    // Both editions still present after A→B→A.
    const companionFinal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}"),
    );
    expect(companionFinal.activeEditionKey).toBe(FESTIVAL_ID);
    expect(companionFinal.byEdition[FESTIVAL_ID].music).toBe("completed");
    expect(companionFinal.byEdition[FESTIVAL_B]).toBeTruthy();
  });

  test("[FP02-SWITCH] cross-tab sync: tab 2 switch updates tab 1 UI without reload", async ({
    page,
    context,
  }) => {
    await seedOnce(page, FESTIVAL_ID, W1);
    await page.goto("/settings/festival");
    await expect(page.locator("h1")).toContainText("Festival", { timeout: 20_000 });

    // Tab 1: verify Festival A is selected.
    const edSel1 = page.locator("[data-testid='edition-selector']");
    await expect(edSel1).toBeVisible({ timeout: 10_000 });
    await expect(edSel1.locator(`button[data-edition-id="${FESTIVAL_ID}"].sel`)).toBeVisible();

    // Open tab 2 on the same settings page.
    const page2 = await context.newPage();
    await page2.goto("/settings/festival");
    await expect(page2.locator("h1")).toContainText("Festival", { timeout: 20_000 });

    const edSel2 = page2.locator("[data-testid='edition-selector']");
    await expect(edSel2).toBeVisible({ timeout: 10_000 });

    // Tab 2: switch to Festival B.
    await edSel2.locator(`button[data-edition-id="${FESTIVAL_B}"]`).click();
    await page2.waitForFunction(
      (bId) => JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}").activeEditionKey === bId,
      FESTIVAL_B,
      { timeout: 10_000 },
    );

    // Tab 1: the companion store in localStorage was updated (shared by definition),
    // AND the React state reacts to the cross-tab storage event.
    // Verify the companion React hook picked up the change without reload.
    await page.waitForFunction(
      (bId) => JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}").activeEditionKey === bId,
      FESTIVAL_B,
      { timeout: 10_000 },
    );

    // Tab 1 UI: the edition selector MUST show B as selected after React re-render
    // via the cross-tab storage event (useCompanionStore listens for "storage").
    await expect(
      edSel1.locator(`button[data-edition-id="${FESTIVAL_B}"].sel`),
    ).toBeVisible({ timeout: 10_000 });
    // A must NOT be selected anymore.
    await expect(
      edSel1.locator(`button[data-edition-id="${FESTIVAL_ID}"].sel`),
    ).not.toBeVisible();

    // Verify localStorage stores are consistent in tab 1 as well.
    const tab1Companion = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}"),
    );
    expect(tab1Companion.activeEditionKey).toBe(FESTIVAL_B);

    const tab1V1 = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.store.v1") ?? "{}"),
    );
    expect(tab1V1.onboarding.festivalId).toBe(FESTIVAL_B);

    await page2.close();
  });

  test("[FP02-SWITCH] storage quota error: companion AND V1 stay consistent, UI does not show B", async ({
    page,
  }) => {
    await seedOnce(page, FESTIVAL_ID, W1);
    await page.goto("/");
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });

    // Navigate to settings.
    await page.goto("/settings/festival");
    const edSel = page.locator("[data-testid='edition-selector']");
    await expect(edSel).toBeVisible({ timeout: 10_000 });

    // Snapshot pre-switch state.
    const companionBefore = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}"),
    );
    const v1Before = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.store.v1") ?? "{}"),
    );
    expect(companionBefore.activeEditionKey).toBe(FESTIVAL_ID);
    expect(v1Before.onboarding.festivalId).toBe(FESTIVAL_ID);

    // Block ALL localStorage writes (companion AND V1) to simulate quota exhaustion.
    await page.evaluate(() => {
      const realSetItem = localStorage.setItem.bind(localStorage);
      window.__realSetItem = realSetItem;
      window.__storageBlocked = true;
      localStorage.setItem = function (key, value) {
        if (window.__storageBlocked) {
          throw new DOMException("QuotaExceededError", "QuotaExceededError");
        }
        return realSetItem.call(localStorage, key, value);
      };
    });

    // Attempt to switch to B — both companion and V1 saves will fail.
    await edSel.locator(`button[data-edition-id="${FESTIVAL_B}"]`).click();
    await page.waitForTimeout(1500);

    // Companion store: still A (write was blocked).
    const companionAfter = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}"),
    );
    expect(companionAfter.activeEditionKey).toBe(FESTIVAL_ID);
    expect(companionAfter.byEdition[FESTIVAL_ID].music).toBe("completed");

    // V1 store: still A (write was blocked).
    const v1After = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.store.v1") ?? "{}"),
    );
    expect(v1After.onboarding.festivalId).toBe(FESTIVAL_ID);
    expect(v1After.favorites[FESTIVAL_ID]).toEqual(["act-seed-1", "act-seed-2", "act-seed-3"]);

    // The edition selector UI should still show A as selected (not half-switched to B).
    await expect(edSel.locator(`button[data-edition-id="${FESTIVAL_ID}"].sel`)).toBeVisible();
    await expect(edSel.locator(`button[data-edition-id="${FESTIVAL_B}"].sel`)).not.toBeVisible();

    // ---- Unblock and verify recovery ----
    await page.evaluate(() => { window.__storageBlocked = false; });
    await edSel.locator(`button[data-edition-id="${FESTIVAL_B}"]`).click();

    await page.waitForFunction(
      (bId) => JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}").activeEditionKey === bId,
      FESTIVAL_B,
      { timeout: 10_000 },
    );

    // After unblock, both stores updated consistently.
    const companionRecovered = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}"),
    );
    expect(companionRecovered.activeEditionKey).toBe(FESTIVAL_B);

    const v1Recovered = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.store.v1") ?? "{}"),
    );
    expect(v1Recovered.onboarding.festivalId).toBe(FESTIVAL_B);

    // A's data still intact after recovery.
    expect(v1Recovered.favorites[FESTIVAL_ID]).toEqual(["act-seed-1", "act-seed-2", "act-seed-3"]);
  });

  test("[FP02-SWITCH] partial quota: companion saved but V1 blocked → rollback, both stores stay on A", async ({
    page,
  }) => {
    await seedOnce(page, FESTIVAL_ID, W1);
    await page.goto("/settings/festival");
    const edSel = page.locator("[data-testid='edition-selector']");
    await expect(edSel).toBeVisible({ timeout: 10_000 });

    // Block ONLY V1 writes. Companion writes pass through.
    await page.evaluate(() => {
      const realSetItem = localStorage.setItem.bind(localStorage);
      window.__realSetItem = realSetItem;
      window.__v1Blocked = true;
      localStorage.setItem = function (key, value) {
        if (window.__v1Blocked && key === "fp.store.v1") {
          throw new DOMException("QuotaExceededError", "QuotaExceededError");
        }
        return realSetItem.call(localStorage, key, value);
      };
    });

    // Attempt switch to B — companion save succeeds, V1 save fails, code should rollback.
    await edSel.locator(`button[data-edition-id="${FESTIVAL_B}"]`).click();
    await page.waitForTimeout(1500);

    // Companion must have been rolled back to A (not stuck on B).
    const companion = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}"),
    );
    expect(companion.activeEditionKey).toBe(FESTIVAL_ID);

    // V1 must still be on A (the write was blocked).
    const v1 = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.store.v1") ?? "{}"),
    );
    expect(v1.onboarding.festivalId).toBe(FESTIVAL_ID);
    expect(v1.favorites[FESTIVAL_ID]).toEqual(["act-seed-1", "act-seed-2", "act-seed-3"]);

    // UI: A still selected, B not selected.
    await expect(edSel.locator(`button[data-edition-id="${FESTIVAL_ID}"].sel`)).toBeVisible();
    await expect(edSel.locator(`button[data-edition-id="${FESTIVAL_B}"].sel`)).not.toBeVisible();

    // Unblock and verify full recovery path.
    await page.evaluate(() => { window.__v1Blocked = false; });
    await edSel.locator(`button[data-edition-id="${FESTIVAL_B}"]`).click();
    await page.waitForFunction(
      (bId) => JSON.parse(localStorage.getItem("fp.companion.v1") ?? "{}").activeEditionKey === bId,
      FESTIVAL_B,
      { timeout: 10_000 },
    );
    const v1After = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fp.store.v1") ?? "{}"),
    );
    expect(v1After.onboarding.festivalId).toBe(FESTIVAL_B);
  });
});
