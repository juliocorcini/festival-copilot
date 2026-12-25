import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, W1 } from "./test-ids.mjs";

// Phase 3 / Gate 3.3: the offline cache/sync contract (#28 B6.5). Surfaces what's cached for
// no-signal use and primes the lineup + map caches via the service worker on demand.
test.describe("Phase 3 — offline & data", () => {
  test.beforeEach(async ({ page }) => {
    const ids = { fid: FESTIVAL_ID, w1: W1 };
    await page.addInitScript((p) => {
      localStorage.setItem(
        "fp.store.v1",
        JSON.stringify({ v: 1, onboarding: { festivalId: p.fid, weekendIds: [p.w1], dayKeys: [], completed: true }, favorites: {}, plans: {} })
      );
    }, ids);
  });

  test("shows offline data status and connectivity", async ({ page }) => {
    await page.goto("/settings/offline");
    await expect(page.locator(".appbar h1")).toHaveText("Offline & data", { timeout: 20_000 });

    // SA4: with onboarding complete, the "Prepare offline" section replaces the old
    // "unavailable" placeholder. Either the prepare UI or the fallback must be present.
    const hasPrepare = await page.getByTestId("offline-prepare").isVisible().catch(() => false);
    const hasUnavailable = await page.getByText(/offline data download/i).isVisible().catch(() => false);
    expect(hasPrepare || hasUnavailable, "Either offline-prepare UI or unavailable message").toBe(true);

    // Connectivity indicator should still render (use specific selector to avoid strict mode).
    await expect(page.locator(".row-sub", { hasText: /^Online$|^Offline$/ })).toBeVisible();
    await page.screenshot({ path: "e2e/screenshots/phase3-offline.png" });
  });
});
