import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_ID, W1, FESTIVAL_B } from "./test-ids.mjs";

const API = API_URL;

/**
 * [FP03-INVITE] Invite flow E2E — real server identity and controlled invites.
 *
 * Uses the same patterns as the squad.spec.js suite: creates identities via the
 * local D1 API, creates groups, obtains real invite tokens, and verifies the
 * full join lifecycle — not just URL/appbar presence.
 *
 * Covers:
 *   - Cold invite (no profile) → preserved through onboarding → join preview
 *   - Hot invite (existing profile + identity) → preview → join → member list
 *   - Existing member → idempotent (redirects to squad home, no duplicate)
 *   - Invalid token → error state shown
 *   - Different edition → join still works (group uses its own edition)
 *   - Invite code entry → navigate to preview
 *   - No identity → signin gate with path preserved
 */

/** A valid 26-char Crockford ULID for a throwaway anon bearer token. */
function ulid() {
  const ENC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let s = "";
  for (let i = 0; i < 26; i++) s += ENC[Math.floor(Math.random() * 32)];
  return s;
}

/** Create a server identity. Returns { token, user } for seeding. */
async function createIdentity(request, name, color = "#0EA5E9") {
  const tok = `anon.${ulid()}`;
  const res = await request.put(`${API}/api/me`, {
    headers: { authorization: `Bearer ${tok}` },
    data: { displayName: name, avatarColor: color },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return { token: tok, user: body.user ?? body };
}

/** Create a squad group. Returns { groupId, inviteToken }. */
async function createGroup(request, ownerIdentity, name, festivalId) {
  const res = await request.post(`${API}/api/groups`, {
    headers: { authorization: `Bearer ${ownerIdentity.token}` },
    data: { name, emoji: "🔥", festivalId },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.group.inviteToken).toMatch(/^[0-9A-HJKMNP-TV-Z]{6}$/);
  return { groupId: body.group.id, inviteToken: body.group.inviteToken };
}

/** Seed completed onboarding + server identity (fp.auth.v1) in the browser. */
function seedWithIdentity(page, fid, wid, identity) {
  return page.addInitScript(({ fid, wid, identity }) => {
    if (sessionStorage.getItem("__e2e_invite_seeded")) return;
    sessionStorage.setItem("__e2e_invite_seeded", "1");
    localStorage.setItem("fp.store.v1", JSON.stringify({
      v: 1,
      profile: { name: identity.user?.displayName ?? "Joiner" },
      onboarding: { festivalId: fid, weekendIds: [wid], dayKeys: ["FRIDAY"], completed: true },
      favorites: {},
      plans: {},
    }));
    localStorage.setItem("fp.companion.v1", JSON.stringify({
      schema: 1,
      activeEditionKey: fid,
      byEdition: { [fid]: { intentSeen: true, lastIntent: "music", music: "completed" } },
    }));
    localStorage.setItem("fp.auth.v1", JSON.stringify({
      token: identity.token,
      user: identity.user,
    }));
  }, { fid, wid, identity });
}

/** Seed completed onboarding WITHOUT a server identity (guest, no profile). */
function seedOnboardingOnly(page, fid, wid) {
  return page.addInitScript(({ fid, wid }) => {
    if (sessionStorage.getItem("__e2e_invite_onb_seeded")) return;
    sessionStorage.setItem("__e2e_invite_onb_seeded", "1");
    localStorage.setItem("fp.store.v1", JSON.stringify({
      v: 1,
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

test.describe("[FP03-INVITE] invite flow with real fixtures", () => {

  test("[FP03-INVITE] cold invite: /j/:token without profile → preserved through onboarding → reaches join gate", async ({
    page,
    request,
  }) => {
    const owner = await createIdentity(request, "Owner Cold");
    const { inviteToken } = await createGroup(request, owner, "COLD CREW", FESTIVAL_ID);

    await page.goto(`/j/${inviteToken}`);

    // Should redirect to onboarding with ?next= containing the invite path.
    await expect(page).toHaveURL(/onboarding/);
    const url = page.url();
    expect(url).toContain("next=");
    expect(decodeURIComponent(url)).toContain(`/j/${inviteToken}`);

    // Complete festival selection.
    await page.locator(".ob-options .opt", { hasText: "Tomorrowland" }).click({ timeout: 20_000 });
    await page.getByRole("button", { name: "Continue" }).click();

    // Intent screen still carries ?next=.
    await expect(page).toHaveURL(/onboarding\/start.*next=/);

    // Choose squad → the invite deep link should be resumed. Without identity,
    // JoinPreview redirects to signin gate preserving the token.
    await page.locator("[data-intent='squad']").click();
    await expect(page).toHaveURL(/(squad\/signin|squad\/join)/, { timeout: 20_000 });
    const finalUrl = decodeURIComponent(page.url());
    expect(finalUrl).toContain(inviteToken);
  });

  test("[FP03-INVITE] hot invite: existing identity → preview → join → member list", async ({
    page,
    request,
  }) => {
    const owner = await createIdentity(request, "Owner Hot");
    const { inviteToken } = await createGroup(request, owner, "HOT SQUAD", FESTIVAL_ID);

    const joiner = await createIdentity(request, "Joiner Hot", "#E91E63");
    await seedWithIdentity(page, FESTIVAL_ID, W1, joiner);
    await page.goto(`/squad/join/${inviteToken}`);

    // Preview: squad name + owner visible.
    await expect(page.getByRole("heading", { name: /HOT SQUAD/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Owner Hot/)).toBeVisible();
    await expect(page.getByText(/invited you to join/)).toBeVisible();
    await expect(page.getByText(/Joiner Hot/)).toBeVisible();

    // Join.
    await page.getByRole("button", { name: "Join squad" }).click();

    // Location consent (DEC-097).
    await expect(page.getByRole("heading", { name: "Never lose your people" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Stay invisible for now" }).click();

    // Share consent (R9.4, DEC-054).
    await expect(page.locator(".share-intro h1")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Not now" }).click();

    // Group home: 2 members.
    await expect(page.getByText(/HOT SQUAD · 2 people/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Owner Hot", { exact: false })).toBeVisible();
    await expect(page.getByText("Joiner Hot", { exact: false })).toBeVisible();
  });

  test("[FP03-INVITE] existing member: revisiting invite → redirects to squad (idempotent)", async ({
    page,
    request,
  }) => {
    const owner = await createIdentity(request, "Owner Idem");
    const { inviteToken } = await createGroup(request, owner, "IDEM CREW", FESTIVAL_ID);

    // Create joiner and join server-side.
    const joiner = await createIdentity(request, "Joiner Idem");
    const joinRes = await request.post(`${API}/api/groups/join`, {
      headers: { authorization: `Bearer ${joiner.token}`, "content-type": "application/json" },
      data: { token: inviteToken },
    });
    expect(joinRes.ok()).toBeTruthy();

    // Visit the same invite as the already-joined member.
    await seedWithIdentity(page, FESTIVAL_ID, W1, joiner);
    await page.goto(`/squad/join/${inviteToken}`);

    // alreadyMember → redirected to squad home.
    await expect(page).toHaveURL(/\/squad/, { timeout: 20_000 });
    // Should NOT show "Join squad" CTA — they're already in.
    await expect(page.getByRole("button", { name: "Join squad" })).not.toBeVisible({ timeout: 5_000 });
  });

  test("[FP03-INVITE] invalid token → shows error state", async ({
    page,
    request,
  }) => {
    const joiner = await createIdentity(request, "Joiner Invalid");
    await seedWithIdentity(page, FESTIVAL_ID, W1, joiner);

    await page.goto("/squad/join/ZZZZZZ");

    // The preview should show the not-found state.
    await expect(page.getByText(/link_off|not found|expired|invalid/i)).toBeVisible({ timeout: 20_000 });
    // "Join squad" button should be disabled.
    await expect(page.getByRole("button", { name: "Join squad" })).toBeDisabled();
  });

  test("[FP03-INVITE] different edition: confirm → switches edition and joins", async ({
    page,
    request,
  }) => {
    // Group for FESTIVAL_B, joiner onboarded for FESTIVAL_ID (different edition).
    const owner = await createIdentity(request, "Owner Diff");
    const { inviteToken } = await createGroup(request, owner, "DIFF FEST CREW", FESTIVAL_B);

    const joiner = await createIdentity(request, "Joiner Diff", "#4CAF50");
    await seedWithIdentity(page, FESTIVAL_ID, W1, joiner);

    await page.goto(`/squad/join/${inviteToken}`);

    // Preview visible despite different edition.
    await expect(page.getByRole("heading", { name: /DIFF FEST CREW/ })).toBeVisible({ timeout: 20_000 });

    // Click "Join squad" → should show edition switch confirmation.
    await page.getByRole("button", { name: "Join squad" }).click();
    await expect(page.locator("[data-testid='edition-switch-confirm']")).toBeVisible({ timeout: 5_000 });

    // Confirm: "Switch and join".
    await page.locator("[data-testid='edition-switch-join']").click();

    // Complete the join flow (location + share consent).
    await expect(page.getByRole("heading", { name: "Never lose your people" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Stay invisible for now" }).click();
    await expect(page.locator(".share-intro h1")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Not now" }).click();

    // Group home with 2 members.
    await expect(page.getByText(/DIFF FEST CREW · 2 people/)).toBeVisible({ timeout: 20_000 });

    // Verify edition was switched to FESTIVAL_B.
    const companion = await page.evaluate(() => JSON.parse(localStorage.getItem("fp.companion.v1") || "{}"));
    expect(companion.activeEditionKey).toBe(FESTIVAL_B);
  });

  test("[FP03-INVITE] different edition: cancel → keeps current edition, no join", async ({
    page,
    request,
  }) => {
    // Group for FESTIVAL_B, joiner onboarded for FESTIVAL_ID.
    const owner = await createIdentity(request, "Owner Cancel");
    const { inviteToken } = await createGroup(request, owner, "CANCEL CREW", FESTIVAL_B);

    const joiner = await createIdentity(request, "Joiner Cancel", "#FF5722");
    await seedWithIdentity(page, FESTIVAL_ID, W1, joiner);

    await page.goto(`/squad/join/${inviteToken}`);

    // Preview visible.
    await expect(page.getByRole("heading", { name: /CANCEL CREW/ })).toBeVisible({ timeout: 20_000 });

    // Click join → edition confirmation shown.
    await page.getByRole("button", { name: "Join squad" }).click();
    await expect(page.locator("[data-testid='edition-switch-confirm']")).toBeVisible({ timeout: 5_000 });

    // Cancel → stays on current edition, navigates away from join.
    await page.locator("[data-testid='edition-switch-cancel']").click();

    // Should navigate to /squad (not join).
    await expect(page).toHaveURL(/\/squad/, { timeout: 10_000 });

    // Edition should still be FESTIVAL_ID (not FESTIVAL_B).
    const companion = await page.evaluate(() => JSON.parse(localStorage.getItem("fp.companion.v1") || "{}"));
    expect(companion.activeEditionKey).toBe(FESTIVAL_ID);

    // Verify no group membership was created: check the API.
    const myGroups = await request.get(`${API}/api/groups/mine`, {
      headers: { authorization: `Bearer ${joiner.token}` },
    });
    const { groups } = await myGroups.json();
    expect(groups.length).toBe(0);
  });

  test("[FP03-INVITE] invite code entry: type real code → navigate to preview", async ({
    page,
    request,
  }) => {
    const owner = await createIdentity(request, "Owner Code");
    const { inviteToken } = await createGroup(request, owner, "CODE CREW", FESTIVAL_ID);

    const joiner = await createIdentity(request, "Joiner Code");
    await seedWithIdentity(page, FESTIVAL_ID, W1, joiner);

    await page.goto("/squad/join");
    const codeInput = page.locator("#invite-code");
    await expect(codeInput).toBeVisible({ timeout: 20_000 });

    await codeInput.fill(inviteToken);
    await page.getByRole("button", { name: /Continue/ }).click();

    // Preview with real token.
    await expect(page).toHaveURL(new RegExp(`squad/join/${inviteToken}`), { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: /CODE CREW/ })).toBeVisible({ timeout: 20_000 });
  });

  test("[FP03-INVITE] no identity: invite token → signin gate with path preserved", async ({
    page,
    request,
  }) => {
    const owner = await createIdentity(request, "Owner Gate");
    const { inviteToken } = await createGroup(request, owner, "GATE CREW", FESTIVAL_ID);

    // Seed only onboarding (no server identity).
    await seedOnboardingOnly(page, FESTIVAL_ID, W1);
    await page.goto(`/squad/join/${inviteToken}`);

    // Without hasProfile → redirected to signin gate with join path preserved.
    await expect(page).toHaveURL(/squad\/signin/, { timeout: 20_000 });
    const url = decodeURIComponent(page.url());
    expect(url).toContain(`/squad/join/${inviteToken}`);
  });
});
