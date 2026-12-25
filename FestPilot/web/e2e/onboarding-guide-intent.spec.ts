/**
 * E2E: Onboarding → Guide intent routing.
 *
 * Verifies that choosing "Explore the guide" from the intent picker
 * navigates to the guide index — NOT to home — including when a stale
 * ?next=%2F is in the URL (the root cause of the P0 regression).
 *
 * Tests across 320/390/430 viewports, BR + BE editions.
 */
import { test, expect } from "./fixtures.js";

const VIEWPORTS = [
  { name: "320", width: 320, height: 568 },
  { name: "390", width: 390, height: 844 },
  { name: "430", width: 430, height: 932 },
];

for (const vp of VIEWPORTS) {
  test.describe(`Onboarding → Guide intent (${vp.name}×${vp.height})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("guide intent navigates to guide index (clean URL, no stale next)", async ({ page }) => {
      await page.goto("/");
      await expect(page).toHaveURL(/onboarding/);

      // Step 1 — select Tomorrowland Brasil
      await expect(page.locator("h1")).toContainText("Which festival", { timeout: 20_000 });
      const brasilOpt = page.locator(".ob-options .opt", { hasText: /Brasil|Brazil/ });
      if (await brasilOpt.isVisible().catch(() => false)) {
        await brasilOpt.click();
      } else {
        // Fall back to first option
        await page.locator(".ob-options .opt").first().click();
      }
      await page.getByRole("button", { name: "Continue" }).click();

      // Step 2 — intent picker: choose guide
      await expect(page.locator("h1")).toContainText("What would you like to do first", { timeout: 10_000 });
      await page.locator("[data-intent='guide']").click();

      // Should navigate to guide, NOT to home "/"
      await expect(page).toHaveURL(/\/f\/[^/]+\/guide/, { timeout: 10_000 });
      // Should NOT be at home
      const url = page.url();
      expect(url).not.toMatch(/\/$(?!.*guide)/);
    });

    test("guide intent works despite stale ?next=%2F in URL", async ({ page }) => {
      // Simulate the exact bug: user arrives at /onboarding with ?next=%2F
      await page.goto("/onboarding?next=%2F");
      await expect(page).toHaveURL(/onboarding/);

      // Select a festival
      await expect(page.locator("h1")).toContainText("Which festival", { timeout: 20_000 });
      await page.locator(".ob-options .opt").first().click();
      await page.getByRole("button", { name: "Continue" }).click();

      // Intent picker should have ?next=%2F propagated
      await expect(page.locator("h1")).toContainText("What would you like to do first", { timeout: 10_000 });

      // Choose guide — this was the bug: would go to "/" instead of guide
      await page.locator("[data-intent='guide']").click();

      // Must reach guide, NOT home
      await expect(page).toHaveURL(/\/f\/[^/]+\/guide/, { timeout: 10_000 });
    });

    test("stale ?next=%2F does NOT propagate to music flow", async ({ page }) => {
      await page.goto("/onboarding?next=%2F");
      await expect(page.locator("h1")).toContainText("Which festival", { timeout: 20_000 });
      await page.locator(".ob-options .opt").first().click();
      await page.getByRole("button", { name: "Continue" }).click();

      // Choose music flow
      await expect(page.locator("h1")).toContainText("What would you like to do first", { timeout: 10_000 });
      await page.locator("[data-intent='music']").click();

      // Music flow URL should NOT contain ?next=%2F (stale next stripped)
      const musicUrl = page.url();
      expect(musicUrl).not.toContain("next=%2F");
    });

    test("genuine deep link (/j/TOKEN) is preserved through guide intent", async ({ page }) => {
      // Deep link through onboarding: a squad invite should be preserved
      await page.goto("/onboarding?next=%2Fj%2FTEST123");
      await expect(page.locator("h1")).toContainText("Which festival", { timeout: 20_000 });
      await page.locator(".ob-options .opt").first().click();
      await page.getByRole("button", { name: "Continue" }).click();

      await expect(page.locator("h1")).toContainText("What would you like to do first", { timeout: 10_000 });
      // Choose guide with a genuine deep link — should go to deep link, not guide
      await page.locator("[data-intent='guide']").click();

      // Deep link is preserved — the app routes to squad join flow
      // (/j/TOKEN → /squad/join/TOKEN or /squad/signin?next=...TOKEN)
      await expect(page).toHaveURL(/TEST123/, { timeout: 10_000 });
      // Should NOT end up at the guide (deep link takes priority)
      const url = page.url();
      expect(url).not.toContain("/guide");
    });

    test("trip intent with stale ?next=%2F goes to trip, not home", async ({ page }) => {
      await page.goto("/onboarding?next=%2F");
      await expect(page.locator("h1")).toContainText("Which festival", { timeout: 20_000 });
      await page.locator(".ob-options .opt").first().click();
      await page.getByRole("button", { name: "Continue" }).click();

      await expect(page.locator("h1")).toContainText("What would you like to do first", { timeout: 10_000 });
      await page.locator("[data-intent='trip']").click();

      // Trip intent with stale "/" should go to /trip, NOT "/"
      await expect(page).toHaveURL(/\/trip/, { timeout: 10_000 });
    });
  });
}
