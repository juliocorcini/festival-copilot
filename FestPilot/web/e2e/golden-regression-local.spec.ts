/**
 * [FP10-GOLDEN] [FP10-REGRESSION] Golden-path regression — LOCAL runner.
 *
 * Twelve focused scenarios ([T01]–[T12]) covering onboarding, lineup, favorites,
 * plan generation, guide, search, trip, edition switch, offline PWA, admin preview,
 * primary navigation, and squad invite entry. Uses fixtures.js + test-ids.mjs against
 * the loopback API seeded by global-setup.mjs.
 */
import { test, expect, API_URL } from "./fixtures.js";
import {
  FESTIVAL_ID,
  FESTIVAL_B,
  FESTIVAL_B_SLUG,
  FESTIVAL_BRASIL,
  FESTIVAL_BRASIL_SLUG,
  W1,
} from "./test-ids.mjs";

test.use({ viewport: { width: 390, height: 844 } });

const ADMIN_TOKEN = process.env.FP_ADMIN_TOKEN ?? "";

function storeForFestival(
  festivalId: string,
  slug: string,
  extras: Record<string, string> = {},
): Record<string, string> {
  return {
    "fp.festival.slug": slug,
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId,
        weekendIds: [W1].filter(Boolean),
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
          travel: "notStarted",
          savedArticleSlugs: [],
        },
      },
    }),
    ...extras,
  };
}

async function seedStore(
  page: import("@playwright/test").Page,
  state: Record<string, string>,
): Promise<void> {
  await page.addInitScript((s) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, state);
}

function ulid(): string {
  const ENC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let s = "";
  for (let i = 0; i < 26; i++) s += ENC[Math.floor(Math.random() * 32)];
  return s;
}

async function createIdentity(
  request: import("@playwright/test").APIRequestContext,
  name: string,
) {
  const tok = `anon.${ulid()}`;
  const res = await request.put(`${API_URL}/api/me`, {
    headers: { authorization: `Bearer ${tok}` },
    data: { displayName: name, avatarColor: "#0EA5E9" },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return { token: tok, user: body.user ?? body };
}

async function createGroup(
  request: import("@playwright/test").APIRequestContext,
  owner: { token: string },
  name: string,
  festivalId: string,
) {
  const res = await request.post(`${API_URL}/api/groups`, {
    headers: { authorization: `Bearer ${owner.token}` },
    data: { name, emoji: "🔥", festivalId },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.group.inviteToken as string;
}

test.describe.configure({ timeout: 90_000 });

test.describe("[FP10-GOLDEN] [FP10-REGRESSION] Golden path regression (local)", () => {
  test("[T01] app loads and onboarding completes to Now & Next", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    await page.goto("/");
    await expect(page).toHaveURL(/onboarding/, { timeout: 20_000 });
    await expect(page.locator("h1")).toContainText(/which festival/i, { timeout: 20_000 });

    await page.locator(".ob-options .opt", { hasText: /Tomorrowland/i }).first().click();
    await page.getByRole("button", { name: /continue/i }).click();
    await expect(page).toHaveURL(/onboarding\/start/, { timeout: 15_000 });

    await page.locator("[data-intent='music']").click();
    await expect(page).toHaveURL(/onboarding\/music/, { timeout: 15_000 });
    await page.locator(".ob-skip").click();

    await expect(page).toHaveURL("/", { timeout: 25_000 });
    await expect(page.locator(".appbar h1")).toHaveText("Now & Next", { timeout: 20_000 });
  });

  test("[T02] lineup displays artist grid", async ({ page }) => {
    await seedStore(page, storeForFestival(FESTIVAL_ID, "tomorrowland-brasil-2027"));
    await page.goto("/lineup");
    await expect(page.locator(".grid").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".gc").first()).toBeVisible({ timeout: 20_000 });
  });

  test("[T03] favoriting an artist persists after reload", async ({ browser }) => {
    // Use a fresh context so addInitScript seeds only on first goto, not reload.
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    await context.addInitScript(({ fid, store }) => {
      if (sessionStorage.getItem("__t03_seeded")) return;
      sessionStorage.setItem("__t03_seeded", "1");
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
    }, { fid: FESTIVAL_ID, store: storeForFestival(FESTIVAL_ID, "tomorrowland-brasil-2027") });

    await page.goto("/lineup", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".grid .gc").first()).toBeVisible({ timeout: 25_000 });

    await page.locator(".gc-heart").first().click();
    await expect(page.locator('.gc-heart[aria-pressed="true"]').first()).toBeVisible({ timeout: 5_000 });

    const beforeReload = await page.evaluate((fid) => {
      const store = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      const list = store.favorites?.[fid] ?? [];
      return Array.isArray(list) ? list.length : 0;
    }, FESTIVAL_ID);
    expect(beforeReload).toBeGreaterThanOrEqual(1);

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator(".grid .gc").first()).toBeVisible({ timeout: 25_000 });

    const afterReload = await page.evaluate((fid) => {
      const store = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      const list = store.favorites?.[fid] ?? [];
      return Array.isArray(list) ? list.length : 0;
    }, FESTIVAL_ID);
    expect(afterReload).toBe(beforeReload);
    await context.close();
  });

  test("[T04] plan generation lock-in produces My Plan timeline", async ({ page }) => {
    await seedStore(page, storeForFestival(FESTIVAL_ID, "tomorrowland-brasil-2027"));
    await page.goto("/timetable");
    await expect(page.locator(".tt-content .stage").first()).toBeVisible({ timeout: 25_000 });

    const stages = page.locator(".tt-content .stage");
    const stageCount = Math.min(await stages.count(), 4);
    for (let s = 0; s < stageCount; s++) {
      const hearts = stages.nth(s).locator(".set .heart");
      const perStage = Math.min(await hearts.count(), 2);
      for (let k = 0; k < perStage; k++) await hearts.nth(k).click();
    }

    await page.locator(".tt-lk").click();
    await Promise.race([
      page.locator(".lk-clash-title").waitFor({ state: "visible", timeout: 25_000 }),
      page.locator(".celebrate-title").waitFor({ state: "visible", timeout: 25_000 }),
    ]);
    let guard = 0;
    while ((await page.locator(".lk-clash-title").count()) > 0 && guard++ < 40) {
      await page.locator(".lk-lock").click();
      await page.waitForTimeout(80);
    }
    await expect(page.locator(".celebrate-title")).toHaveText("LOCKED IN!", { timeout: 25_000 });
    await page.locator(".celebrate-actions .btn-primary", { hasText: "View My Plan" }).click();
    await expect(page.locator(".plan-tl")).toBeVisible({ timeout: 25_000 });
    expect(await page.locator(".plan-card").count()).toBeGreaterThan(0);
  });

  test("[T05] guide loads approved content for Brasil edition", async ({ page }) => {
    await seedStore(page, storeForFestival(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG));
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 20_000 });
    expect(await articleList.count()).toBeGreaterThanOrEqual(1);
  });

  test("[T06] guide search finds matching articles", async ({ page }) => {
    await seedStore(page, storeForFestival(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG));
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    const searchInput = page.getByTestId("guide-search");
    await expect(searchInput).toBeVisible({ timeout: 20_000 });
    // Search for "test" — matches the approved article "E2E Test Article" (keywords: e2e,test).
    await searchInput.fill("test");
    const results = page.getByTestId("guide-search-results");
    await expect(results).toBeVisible({ timeout: 10_000 });
    expect(await results.locator("[data-testid^='guide-article-']").count()).toBeGreaterThanOrEqual(1);
  });

  test("[T07] trip checklist renders on /trip", async ({ page }) => {
    await seedStore(page, storeForFestival(FESTIVAL_ID, "tomorrowland-brasil-2027"));
    await page.goto("/trip");
    await expect(page.getByTestId("trip-section")).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId("trip-checklist")).toBeVisible();
    await expect(page.getByTestId("checklist-item-docs-connections")).toBeVisible();
  });

  test("[T08] edition switch changes active festival context", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    // Seed Festival Brasil on first load only.
    await context.addInitScript(({ store }) => {
      if (sessionStorage.getItem("__t08_seeded")) return;
      sessionStorage.setItem("__t08_seeded", "1");
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
    }, { store: storeForFestival(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG) });

    await page.goto("/", { waitUntil: "load" });
    const nav = page.locator("nav[aria-label='Primary']");
    await expect(nav).toBeVisible({ timeout: 15_000 });
    // Wait for any app-initiated redirects to settle before evaluating localStorage.
    await page.waitForLoadState("networkidle");

    const activeBefore = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      return store.onboarding?.festivalId;
    });
    expect(activeBefore).toBe(FESTIVAL_BRASIL);

    // Switch to Festival B by overwriting the store and reloading.
    await page.evaluate((s) => {
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, storeForFestival(FESTIVAL_B, FESTIVAL_B_SLUG));

    await page.reload({ waitUntil: "load" });
    await expect(nav).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    const activeAfter = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      return store.onboarding?.festivalId;
    });
    expect(activeAfter).toBe(FESTIVAL_B);
    expect(activeAfter).not.toBe(activeBefore);
    await context.close();
  });

  test("[T09] PWA serves app shell while offline", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await context.addInitScript(({ fid }) => {
      localStorage.setItem(
        "fp.store.v1",
        JSON.stringify({
          v: 1,
          onboarding: { festivalId: fid, weekendIds: [], dayKeys: [], completed: true },
          favorites: {},
          plans: {},
        }),
      );
    }, { fid: FESTIVAL_ID });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);

    await context.setOffline(true);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3000);

    const isAppLoaded = await page.evaluate(
      () =>
        !!document.querySelector(".appbar") ||
        document.title.toLowerCase().includes("festpilot"),
    );
    expect(isAppLoaded, "App shell loads offline via service worker").toBe(true);

    await context.setOffline(false);
    await context.close();
  });

  test("[T10] admin preview shows banner with valid token", async ({ page }) => {
    test.skip(!ADMIN_TOKEN, "FP_ADMIN_TOKEN required for admin preview golden path");

    await seedStore(
      page,
      storeForFestival(FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, {
        "fp.admin.token.v1": ADMIN_TOKEN,
      }),
    );

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(page.getByTestId("guide-preview-banner")).toBeVisible({ timeout: 20_000 });
    const articleList = page.locator("[data-testid^='guide-article-']");
    await expect(articleList.first()).toBeVisible({ timeout: 20_000 });
    expect(await articleList.count()).toBeGreaterThan(1);
  });

  test("[T11] primary navigation reaches major tabs", async ({ page }) => {
    if (!FESTIVAL_B) {
      throw new Error("Festival B not seeded — global-setup.mjs must provide festivalB id");
    }
    await seedStore(page, storeForFestival(FESTIVAL_B, FESTIVAL_B_SLUG));
    await page.goto("/");
    const nav = page.locator("nav[aria-label='Primary']");
    await expect(nav).toBeVisible({ timeout: 15_000 });

    const routes = ["/", "/lineup", "/plan", "/map", "/squad"];
    for (const href of routes) {
      if (href === "/") {
        await nav.locator('a[href="/"]').first().click();
      } else {
        await nav.locator(`a[href="${href}"]`).click();
      }
      await page.waitForTimeout(1500);
      expect(new URL(page.url()).pathname).toBe(href === "/" ? "/" : href);
      const errors = await page.locator("text=Something went wrong").count();
      expect(errors, `No error on ${href}`).toBe(0);
    }
  });

  test("[T12] squad invite flow opens join preview", async ({ page, request }) => {
    const owner = await createIdentity(request, "Golden Owner");
    const joiner = await createIdentity(request, "Golden Joiner");
    const inviteToken = await createGroup(request, owner, "GOLDEN CREW", FESTIVAL_ID);

    // Seed store with festival + authenticated joiner with profile.
    await seedStore(page, {
      ...storeForFestival(FESTIVAL_ID, "tomorrowland-brasil-2027"),
      "fp.auth.v1": JSON.stringify({ token: joiner.token, user: joiner.user }),
    });

    await page.goto(`/squad/join/${inviteToken}`);
    // The join preview should show the group name or the join button.
    // The page should NOT show an error boundary.
    await expect(
      page.locator('.join-screen, [data-testid="edition-switch-join"]').first(),
    ).toBeVisible({ timeout: 20_000 });
    const errors = await page.locator("text=Something went wrong").count();
    expect(errors, "No error boundary on join").toBe(0);
  });
});