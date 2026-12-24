import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID } from "./test-ids.mjs";

// Phase 1 smoke: the PWA shell boots, the bottom nav has exactly 5 tabs, the Now screen
// renders the LIVE lineup from the API, tab navigation works, and Settings is reachable
// from the header avatar (no 6th tab — DEC-032).
test.describe("Phase 1 — app shell", () => {
  // Skip first-run onboarding so the shell renders directly (Phase 2 gate).
  test.beforeEach(async ({ page }) => {
    const fid = FESTIVAL_ID;
    await page.addInitScript((id) => {
      localStorage.setItem(
        "fp.store.v1",
        JSON.stringify({ v: 1, onboarding: { festivalId: id, weekendIds: [], dayKeys: [], completed: true }, favorites: {}, plans: {} })
      );
    }, fid);
  });

  test("boots, renders live lineup, navigates tabs, opens settings", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next");
    await expect(page.locator(".nav .navitem")).toHaveCount(5);

    // With no favorites/plan seeded, the Now screen shows its honest empty state with a way forward
    // (R6 — never an arbitrary hero). Live data is proven on the Timetable grid below.
    await expect(page.getByRole("heading", { name: "Pick the acts you can't miss" })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".state .btn-primary", { hasText: "Browse the lineup" })).toBeVisible();
    await page.screenshot({ path: "e2e/screenshots/phase1-now.png", fullPage: false });

    // Tab navigation + live data path: Lineup tab → ViewSwitch "Timetable" → Timetable grid.
    // SA2 made Lineup a permanent tab; Timetable is reached via the ViewSwitch inside Lineup.
    await page.locator(".nav .navitem", { hasText: "Lineup" }).click();
    await expect(page.locator(".view-switch")).toBeVisible({ timeout: 20_000 });
    await page.locator(".view-switch .vs-seg", { hasText: "Timetable" }).click();
    // The Timetable header is an eyebrow (festival name + "TIMETABLE" view tag), not an <h1>.
    await expect(page.locator(".tt-top .view")).toHaveText("TIMETABLE");
    await expect(page.locator(".tt-content .stage").first()).toBeVisible({ timeout: 20_000 });

    await page.locator(".nav .navitem", { hasText: "Map" }).click();
    await expect(page.locator("img.base")).toBeVisible({ timeout: 15_000 });

    // Settings stack via the header avatar's profile menu (Now screen) — no bottom nav there (R9.6).
    // Nav label changed from "Now" to "Home" (preexisting i18n update: nav.now → "Home").
    await page.locator(".nav .navitem", { hasText: "Home" }).click();
    await page.locator(".ava").click();
    await page.locator(".ava-menu-item", { hasText: "Settings" }).click();
    await expect(page.locator(".appbar h1")).toHaveText("Settings");
    await expect(page.getByText("Appearance & language")).toBeVisible();
    await expect(page.locator(".nav")).toHaveCount(0);
    await page.screenshot({ path: "e2e/screenshots/phase1-settings.png", fullPage: false });
  });
});
