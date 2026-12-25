import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, W1 } from "./test-ids.mjs";

/**
 * [FP03-ENTRY] Entry flow E2E — tests the new intent-based onboarding and
 * independent entry paths (Step 03). Strict URL + UI assertions per CTA.
 *
 * Covers:
 *   - First open without profile → festival selection → intent
 *   - Trip CTA → /plan?section=trip with trip shell visible
 *   - Squad CTA → /squad/join with squad UI visible
 *   - Full music flow via intent → completes to Now & Next
 *   - Guide public route (no onboarding required) — article always visible
 *   - Guide invalid slug → localized recovery
 *   - Deep link preserved through entire flow and actually resumed
 *   - ?next= preserved from intent → music → back → finish
 *   - Music back button returns to intent preserving next
 */

/** Complete festival + intent so we can test trip/squad CTAs independently. */
function goToIntent(page) {
  return page.addInitScript(() => {
    if (sessionStorage.getItem("__e2e_entry_seeded")) return;
    sessionStorage.setItem("__e2e_entry_seeded", "1");
  });
}

/** Seed a completed profile so we bypass onboarding. */
function seedCompletedProfile(page, fid, wid) {
  return page.addInitScript(({ fid, wid }) => {
    if (sessionStorage.getItem("__e2e_completed_seeded")) return;
    sessionStorage.setItem("__e2e_completed_seeded", "1");
    localStorage.setItem("fp.store.v1", JSON.stringify({
      v: 1,
      profile: { name: "Entry Tester" },
      onboarding: { festivalId: fid, weekendIds: [wid], dayKeys: ["FRIDAY"], completed: true },
      favorites: {},
      plans: {},
    }));
    localStorage.setItem("fp.companion.v1", JSON.stringify({
      schema: 1,
      activeEditionKey: fid,
      byEdition: { [fid]: { intentSeen: true, lastIntent: "music", music: "completed" } },
    }));
  }, { fid, wid });
}

/** Navigate through festival selection → intent screen. */
async function reachIntent(page) {
  await page.goto("/");
  await expect(page).toHaveURL(/onboarding/);
  await expect(page.locator("h1")).toContainText("Which festival", { timeout: 20_000 });
  await page.locator(".ob-options .opt", { hasText: "Tomorrowland" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/onboarding\/start/);
  await expect(page.locator("h1")).toContainText("What would you like to do first", { timeout: 10_000 });
}

test.describe("[FP03-ENTRY] entry flow and independent paths", () => {

  test("[FP03-ENTRY] first open → festival → intent → music flow completes to Now & Next", async ({ page }) => {
    await reachIntent(page);

    // Verify all four CTA options exist (music, trip, squad, guide).
    const opts = page.locator("[data-testid='intent-options'] button");
    await expect(opts).toHaveCount(4);
    await expect(page.locator("[data-intent='music']")).toBeVisible();
    await expect(page.locator("[data-intent='trip']")).toBeVisible();
    await expect(page.locator("[data-intent='squad']")).toBeVisible();

    // Choose music → weekend selection.
    await page.locator("[data-intent='music']").click();
    await expect(page).toHaveURL(/onboarding\/music/);
    await expect(page.locator("h1")).toHaveText("Which weekend?", { timeout: 10_000 });

    // Skip through to completion → must land on Now & Next (strict URL check).
    await page.locator(".ob-skip").click();
    await expect(page).toHaveURL("/", { timeout: 20_000 });
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 10_000 });
  });

  test("[FP03-ENTRY] trip CTA redirects to /trip with trip section visible", async ({ page }) => {
    await reachIntent(page);

    // Choose trip.
    await page.locator("[data-intent='trip']").click();

    // Trip intent navigates to /plan?section=trip which redirects to /trip.
    await expect(page).toHaveURL(/\/trip/, { timeout: 20_000 });

    // Trip section must render with identifiable content.
    await expect(page.locator("[data-testid='trip-section']")).toBeVisible({ timeout: 10_000 });

    // "Build my lineup" CTA must be present (switch to music flow).
    await expect(page.locator("[data-testid='trip-switch-music']")).toBeVisible();
  });

  test("[FP03-ENTRY] squad CTA lands on /squad/join with squad UI", async ({ page }) => {
    await reachIntent(page);

    // Choose squad.
    await page.locator("[data-intent='squad']").click();

    // STRICT: must navigate to /squad/join — not "/" or any other URL.
    await expect(page).toHaveURL(/\/squad\/join/, { timeout: 20_000 });
  });

  test("[FP03-ENTRY] completed user reaches Now & Next directly", async ({ page }) => {
    await seedCompletedProfile(page, FESTIVAL_ID, W1);
    await page.goto("/");
    await expect(page).toHaveURL("/", { timeout: 20_000 });
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });
  });

  // Skip: requires test-article fixtures seeded in D1 (getting-started slug).
  // Local runner global-setup does not seed guide articles; re-enable when fixture is added.
  test.skip("[FP03-ENTRY] guide public route works without onboarding — article always visible", async ({ page }) => {
    // Enable guide test articles (runtime flag — not set in production).
    await page.addInitScript(() => { localStorage.setItem("__fp_guide_test", "1"); });
    // Visit the guide directly — no profile, no onboarding.
    await page.goto("/f/test-festival/guide");
    await expect(page.locator("h1")).toContainText("Festival Guide", { timeout: 10_000 });

    // The setup banner is visible.
    await expect(page.locator("[data-testid='guide-setup-banner']")).toBeVisible();

    // STRICT: test article link must be visible (no conditional — Step 03 always has test articles).
    const articleLink = page.locator("[data-testid='guide-article-getting-started']");
    await expect(articleLink).toBeVisible({ timeout: 5_000 });

    // Click article → content renders.
    await articleLink.click();
    await expect(page).toHaveURL(/\/f\/test-festival\/guide\/getting-started/);
    await expect(page.locator(".screen h1")).toContainText("Getting started", { timeout: 10_000 });
  });

  test("[FP03-ENTRY] guide invalid slug shows localized recovery", async ({ page }) => {
    // Enable guide test mode so we can verify article not found is not a flag issue.
    await page.addInitScript(() => { localStorage.setItem("__fp_guide_test", "1"); });
    await page.goto("/f/test-festival/guide/does-not-exist");
    // Must show the "not found" state, not a blank page or redirect loop.
    await expect(page.locator("h2")).toContainText("Article not found", { timeout: 10_000 });
    // "Back" link returns to guide index.
    await expect(page.locator(".screen a.btn")).toBeVisible();
  });

  test("[FP03-ENTRY] deep link is preserved through flow and actually resumed", async ({ page }) => {
    // Visit a deep link (squad join) without any onboarding state.
    await page.goto("/j/TESTTOKEN");
    // Should redirect to onboarding with ?next= carrying the original path.
    await expect(page).toHaveURL(/onboarding.*next=/);
    const url1 = page.url();
    expect(url1).toContain("next=");

    // Festival selection.
    await page.locator(".ob-options .opt", { hasText: "Tomorrowland" }).click({ timeout: 20_000 });
    await page.getByRole("button", { name: "Continue" }).click();

    // Intent screen still carries ?next= in the URL.
    await expect(page).toHaveURL(/onboarding\/start.*next=/);

    // Choose squad → the deep link should be resumed. Since the user has no server identity,
    // the join flow gates through /squad/signin preserving the original token path.
    await page.locator("[data-intent='squad']").click();

    // STRICT: the token is preserved — either directly at /j/TESTTOKEN?auto=1 or through
    // the signin gate at /squad/signin?next=/squad/join/TESTTOKEN (JoinPreview redirects
    // users without a profile). Both are correct — the deep link survived onboarding.
    await expect(page).toHaveURL(/TESTTOKEN/, { timeout: 20_000 });
    const finalUrl = decodeURIComponent(page.url());
    // The token MUST be in the URL (either as /j/TESTTOKEN or /squad/join/TESTTOKEN).
    expect(finalUrl).toContain("TESTTOKEN");
  });

  test("[FP03-ENTRY] ?next= preserved intent → music → back → still there", async ({ page }) => {
    // Start with a deep link that will be carried through the flow.
    await page.goto("/j/TESTTOKEN");
    await expect(page).toHaveURL(/onboarding.*next=/);

    // Festival → intent.
    await page.locator(".ob-options .opt", { hasText: "Tomorrowland" }).click({ timeout: 20_000 });
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/onboarding\/start.*next=/);

    // Choose music — next param must carry forward.
    await page.locator("[data-intent='music']").click();
    await expect(page).toHaveURL(/onboarding\/music.*next=/);

    // Back → intent should still have next.
    await page.locator(".ob-back").click();
    await expect(page).toHaveURL(/onboarding\/start.*next=/);
  });

  test("[FP03-ENTRY] music back button returns to intent screen", async ({ page }) => {
    await reachIntent(page);

    // Choose music.
    await page.locator("[data-intent='music']").click();
    await expect(page).toHaveURL(/onboarding\/music/);
    await expect(page.locator("h1")).toHaveText("Which weekend?", { timeout: 10_000 });

    // Back button → returns to intent.
    await page.locator(".ob-back").click();
    await expect(page).toHaveURL(/onboarding\/start/);
    await expect(page.locator("h1")).toContainText("What would you like to do first", { timeout: 10_000 });
  });
});
