import { test, expect } from "./fixtures.js";

// Phase 2 / Gate 2.1 (updated for Step 03): first-run user walks
// festival → intent → weekend → days → swipe, favorites show on Lineup.
// Identity step is no longer in onboarding (moved to squad/groups per DEC-060 / LEIA 03).
test.describe("Phase 2 — onboarding + lineup favorites", () => {
  test("walks onboarding and builds favorites visible in the Lineup", async ({ page }) => {
    await page.goto("/");
    // Gated into onboarding on first run.
    await expect(page).toHaveURL(/onboarding/);

    // Step 1 — festival selection (no identity step anymore).
    await expect(page.locator("h1")).toContainText("Which festival", { timeout: 20_000 });
    await page.locator(".ob-options .opt", { hasText: "Tomorrowland" }).click();
    await page.screenshot({ path: "e2e/screenshots/phase2-onboarding-festival.png" });
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 2 — intent picker: "What would you like to do first?"
    await expect(page.locator("h1")).toContainText("What would you like to do first", { timeout: 10_000 });
    await page.locator("[data-intent='music']").click();

    // Step 3 — weekend (music flow).
    await expect(page.locator("h1")).toHaveText("Which weekend?", { timeout: 10_000 });
    await page.locator(".opt").first().click();
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 4 — days (all selected by default).
    await expect(page.locator("h1")).toHaveText("Which days?");
    await page.getByRole("button", { name: "Start picking artists" }).click();

    // Step 5 — swipe a few favorites.
    await expect(page.locator(".art-card")).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: "e2e/screenshots/phase2-onboarding-swipe.png" });

    // Undo a swipe: the per-day counter advances on a swipe and steps back on undo (R5.3).
    const counter = page.locator(".swipe-head .swipe-day");
    const firstCount = await counter.textContent();
    await page.locator(".swipe-actions .yes").click();
    await expect(counter).not.toHaveText(firstCount ?? "");
    await page.locator(".swipe-undo.sm").click();
    await expect(counter).toHaveText(firstCount ?? "");

    for (let i = 0; i < 5; i++) await page.locator(".swipe-actions .yes").click();

    // Finish → app shell.
    await page.locator(".ob-skip").click();
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });

    // Lineup shows the favorites we just built (grid of `.gc` cards, favorited → `.gc.on`).
    await page.goto("/lineup");
    await expect(page.locator(".gc.on").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".sec").first()).toContainText("YOUR FAVORITES");
    await page.screenshot({ path: "e2e/screenshots/phase2-lineup.png" });

    // Toggling a favorite off updates the YOUR FAVORITES grid live.
    const before = await page.locator(".gc.on").count();
    await page.locator(".gc.on .gc-heart").first().click();
    await expect(page.locator(".gc.on")).toHaveCount(before - 1);
  });

  // R5.2: the "Grid" pick mode is an alternative to the swipe deck and writes the same favorites.
  test("picks favorites via the grid mode and they reach the Lineup", async ({ page }) => {
    await page.goto("/");
    // Festival selection.
    await page.locator(".ob-options .opt", { hasText: "Tomorrowland" }).click({ timeout: 20_000 });
    await page.getByRole("button", { name: "Continue" }).click();
    // Intent: music.
    await page.locator("[data-intent='music']").click();
    // Weekend → days.
    await expect(page.locator("h1")).toHaveText("Which weekend?", { timeout: 10_000 });
    await page.locator(".opt").first().click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start picking artists" }).click();

    // Switch swipe → grid and tap two acts.
    await expect(page.locator(".art-card")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("tab", { name: "Grid" }).click();
    const cards = page.locator(".gcard");
    await expect(cards.first()).toBeVisible();
    await cards.nth(0).click();
    await cards.nth(1).click();
    await expect(page.locator(".gcard.on")).toHaveCount(2);
    await page.screenshot({ path: "e2e/screenshots/phase2-onboarding-grid.png" });

    await page.getByRole("button", { name: "See my plan" }).click();
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });

    await page.goto("/lineup");
    await expect(page.locator(".gc.on")).toHaveCount(2, { timeout: 20_000 });
  });
});
