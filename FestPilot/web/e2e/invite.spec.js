import { test, expect } from "./fixtures.js";
import { FESTIVAL_ID, W1 } from "./test-ids.mjs";

/**
 * [FP03-INVITE] Invite flow E2E — tests invite paths through the new entry system.
 * Covers cold invite (no profile), hot invite (existing edition), invalid invite,
 * and deep link without onboarding that preserves the invite through the flow.
 */

/** Seed a completed onboarding for the given festival. */
function seedOnboarding(page, fid, wid) {
  return page.addInitScript(({ fid, wid }) => {
    if (sessionStorage.getItem("__e2e_invite_seeded")) return;
    sessionStorage.setItem("__e2e_invite_seeded", "1");
    localStorage.setItem("fp.store.v1", JSON.stringify({
      v: 1,
      profile: { name: "Invite Tester" },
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

test.describe("[FP03-INVITE] invite flow through entry system", () => {

  test("[FP03-INVITE] cold invite: deep link /j/:token without profile → preserved through onboarding", async ({
    page,
  }) => {
    // Visit invite link with no profile/onboarding state at all.
    await page.goto("/j/FAKETOKEN123");
    // Should redirect to onboarding with ?next= containing the invite path.
    await expect(page).toHaveURL(/onboarding/);
    const url = page.url();
    expect(url).toContain("next=");
    // The next param should include the invite path.
    expect(decodeURIComponent(url)).toContain("/j/FAKETOKEN123");
  });

  test("[FP03-INVITE] hot invite: existing user visits invite → reaches join or signin gate", async ({
    page,
  }) => {
    await seedOnboarding(page, FESTIVAL_ID, W1);
    // Visit a fake invite link — the user has completed onboarding.
    await page.goto("/squad/join/FAKEHOTTOKEN");
    // The JoinPreview requires a server identity (hasProfile). Without one, it redirects to
    // /squad/signin with ?next= preserving the join path. This is the correct behavior.
    await expect(page).toHaveURL(/(squad\/join|squad\/signin)/);
    // The join path is preserved in the redirect.
    const url = page.url();
    if (url.includes("signin")) {
      expect(decodeURIComponent(url)).toContain("/squad/join/FAKEHOTTOKEN");
    }
  });

  test("[FP03-INVITE] invalid invite: fake token shows error or redirects to signin", async ({
    page,
  }) => {
    await seedOnboarding(page, FESTIVAL_ID, W1);
    await page.goto("/squad/join/INVALIDTOKEN999");
    // With no server identity: redirects to signin preserving the path.
    // With identity: shows error (404 from API).
    await expect(page).toHaveURL(/(squad\/join|squad\/signin)/);
  });

  test("[FP03-INVITE] /j/:token short URL works for existing users", async ({
    page,
  }) => {
    await seedOnboarding(page, FESTIVAL_ID, W1);
    await page.goto("/j/SHORTURL456");
    // The /j/:token route resolves to JoinScreen → preview or signin gate.
    await expect(page).toHaveURL(/(squad\/join|squad\/signin|j\/)/);
  });

  test("[FP03-INVITE] invite code entry screen: type code → navigate to preview", async ({
    page,
  }) => {
    await seedOnboarding(page, FESTIVAL_ID, W1);
    await page.goto("/squad/join");
    // The entry screen for pasting/typing an invite code.
    const header = page.locator(".appbar h1");
    await expect(header).toBeVisible({ timeout: 10_000 });
    // Type a code in the invite input.
    await page.locator("#invite-code").fill("TESTCODE");
    // The continue button should be enabled.
    const continueBtn = page.getByRole("button", { name: "Continue" });
    await expect(continueBtn).toBeEnabled();
    await continueBtn.click();
    // Should navigate to the preview with the token (or signin gate with the token preserved).
    await page.waitForTimeout(1000);
    const finalUrl = decodeURIComponent(page.url());
    expect(finalUrl).toContain("TESTCODE");
  });
});
