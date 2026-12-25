import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, W1 } from "./test-ids.mjs";

const seed = (favorites) => ({
  v: 1,
  onboarding: { festivalId: FESTIVAL_ID, weekendIds: [W1], dayKeys: [], completed: true },
  favorites,
  plans: {},
});

// Seed once, before the FIRST navigation only — `addInitScript` re-runs on every page load, so an
// unconditional write would wipe favorites built through the UI on a later goto().
const seedOnce = (page, store) =>
  page.addInitScript((s) => {
    if (!localStorage.getItem("fp.store.v1")) localStorage.setItem("fp.store.v1", JSON.stringify(s));
  }, store);

// Phase 3 / R6: the Now & Next home (#18, DEC-022). The hero is NEVER an arbitrary lineup act — it is
// the day's locked plan, else the user's own favorites, else an honest empty state. The plan-driven
// LEAVE-IN hero + the chronology math are covered deterministically by domain/nowNext unit tests.
test.describe("R6 — now & next is sourced, never arbitrary", () => {
  test("with no plan and no favorites: an honest empty state, not a random act", async ({ page }) => {
    await seedOnce(page, seed({}));
    await page.goto("/");
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });
    // No hero is invented from the lineup; the user is pointed at picking artists instead.
    await expect(page.locator(".now-hero")).toHaveCount(0);
    await expect(page.locator(".state h2")).toContainText("Pick the acts");
    await expect(page.getByRole("button", { name: "Browse the lineup" })).toBeVisible();
    await page.screenshot({ path: "e2e/screenshots/r6-now-empty.png" });
  });

  test("with favorites: the hero + up-next come only from the user's picks", async ({ page }) => {
    // Fix Date.now() to a time during the festival so that performances are "upcoming", not past.
    // Friday 17 Jul 2026 12:00 Brussels (10:00 UTC) — right when the first Friday sets begin.
    await page.clock.setFixedTime(new Date("2026-07-17T10:00:00.000Z"));
    await seedOnce(page, seed({}));

    // Build a handful of favorites through the Lineup UI (each click favorites the top "all artists"
    // row, which then jumps into the favorites section). Seeded once, so this survives goto("/").
    await page.goto("/lineup");    // Lineup is a grid of `.gc` cards (favorited → `.gc.on`, jumps into the YOUR FAVORITES grid).
    await expect(page.locator(".gc").first()).toBeVisible({ timeout: 20_000 });
    for (let i = 1; i <= 6; i++) {
      await page.locator(".gc:not(.on) .gc-heart").first().click();
      await expect(page.locator(".gc.on")).toHaveCount(i);
    }
    const favNames = await page.locator(".gc.on .gc-name").allTextContents();
    expect(favNames.length).toBe(6);

    // Now & Next: a real hero, explicitly labelled as favorites-sourced.
    await page.goto("/");    await expect(page.locator(".now-hero")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".src")).toContainText("From your favorites");

    // The hero act MUST be one the user favorited — never an arbitrary lineup act.
    // Multi-artist performances (e.g. "5NAPBACK b2b Karakals") may render only the first artist
    // in the hero, so we split by "b2b" and check constituent matches.
    const heroTitle = (await page.locator(".now-title").textContent())?.trim() ?? "";
    const heroMatch = favNames.some((fn) => {
      const f = fn.trim();
      if (f === heroTitle) return true;
      const parts = f.split(/\s+b2b\s+/i).map((a) => a.trim());
      return parts.length > 1 && parts.includes(heroTitle);
    });
    expect(heroMatch, `hero "${heroTitle}" should come from favorites`).toBe(true);

    // Every act surfaced in the "up next" list is also one of the user's favorites.
    // The same artist may play in different b2b combinations across sets (e.g. favorites grid
    // stores "Alycia Bezgo b2b Portex" but Now shows "Alycia Bezgo b2b Biianco" for a later set).
    // We split BOTH names into constituents and check if any artist name overlaps.
    const laterNames = await page.locator(".list-card .lineup-row .n").allTextContents();
    const splitB2b = (name) => name.trim().split(/\s+b2b\s+/i).map((a) => a.trim());
    for (const name of laterNames) {
      const nowParts = splitB2b(name);
      const match = favNames.some((fn) => {
        const favParts = splitB2b(fn);
        return nowParts.some((np) => favParts.includes(np));
      });
      expect(match, `up-next act "${name.trim()}" should come from favorites`).toBe(true);
    }

    await page.screenshot({ path: "e2e/screenshots/r6-now-favorites.png" });
  });
});
