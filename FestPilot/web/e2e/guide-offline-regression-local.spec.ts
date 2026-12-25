/**
 * Guide offline regression — deterministic IDB-based E2E (LOCAL runner).
 *
 * Tests the complete offline flow with fixture data:
 *   - Prepare → IDB counts (index + articles, EN + PT)
 *   - Offline reload → IDB fallback renders guide list
 *   - Offline banner detection (isOffline=true)
 *   - Offline search (EN + PT terms)
 *   - Offline article detail (SPA navigation)
 *   - Language switch offline → distinct EN/PT titles
 *   - Edition switch offline → no cross-edition leakage
 *   - Return to original edition → data intact from IDB
 *   - Reconnection → banner hides, fresh data loads
 *
 * GAP ANALYSIS (cases NOT covered elsewhere):
 *   sw-privacy.spec.ts    → SW Cache Storage privacy + shell, NOT IDB offline rendering
 *   guide-recovery-local  → edition A→B→A ONLINE, NOT offline with IDB
 *   qa-guide-smoke-local  → PT/EN empty state, NOT bilingual article titles
 *   offline.spec.js       → prepare UI presence only, NOT actual IDB flow
 *
 * This spec fills: IDB prepare+counts, offline guide rendering, offline search,
 * offline article detail, offline language switch (distinct titles), offline edition
 * switch (no leakage), IDB privacy scan, reconnection after all switches.
 *
 * FIXTURE: 4 articles × 2 languages, 2 categories — small, deterministic, no production.
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_BRASIL, FESTIVAL_BRASIL_SLUG, FESTIVAL_B, FESTIVAL_B_SLUG } from "./test-ids.mjs";

test.use({ viewport: { width: 390, height: 844 } });

// ---------------------------------------------------------------------------
// Fixture: 4 bilingual articles, 2 categories
// ---------------------------------------------------------------------------

const FIXTURE_CATALOG = {
  edition: FESTIVAL_BRASIL_SLUG,
  revision: 42,
  categories: [
    { id: "arrival-entry", nameEn: "Arrival & Entry", namePt: "Chegada e Entrada", sortOrder: 0 },
    { id: "camping", nameEn: "Camping", namePt: "Camping", sortOrder: 1 },
  ],
  sources: {},
  articles: [
    {
      slug: "weather",
      categoryId: "arrival-entry",
      title: { en: "Weather forecast", pt: "Previsão do tempo" },
      summary: { en: "Expect warm days.", pt: "Espere dias quentes." },
      keywords: "weather clima forecast previsão",
      related: null, next: "visa",
      actionId: "check", sourcePage: 1, aliases: [], blocks: [],
      callout: null,
      pageContent: { en: ["Warm days ahead, pack sunscreen."], pt: ["Dias quentes, leve protetor solar."] },
      sourceIds: [],
    },
    {
      slug: "visa",
      categoryId: "arrival-entry",
      title: { en: "Do I need a visa?", pt: "Preciso de visto?" },
      summary: { en: "Check visa requirements.", pt: "Verifique requisitos de visto." },
      keywords: "visa visto passport passaporte",
      related: null, next: "passes",
      actionId: "checklist", sourcePage: 2, aliases: [], blocks: [],
      callout: null,
      pageContent: { en: ["Check requirements before traveling."], pt: ["Verifique requisitos antes de viajar."] },
      sourceIds: [],
    },
    {
      slug: "passes",
      categoryId: "arrival-entry",
      title: { en: "Passes & tickets", pt: "Passes e ingressos" },
      summary: { en: "Full-madness or day pass.", pt: "Full-madness ou diária." },
      keywords: "passes tickets ingressos",
      related: null, next: null,
      actionId: "check", sourcePage: 3, aliases: [], blocks: [],
      callout: null,
      pageContent: { en: ["Full-madness or day pass options."], pt: ["Opções full-madness ou diária."] },
      sourceIds: [],
    },
    {
      slug: "camp-morning",
      categoryId: "camping",
      title: { en: "Morning at camp", pt: "Manhã no camping" },
      summary: { en: "Wake up routines.", pt: "Rotinas ao acordar." },
      keywords: "camping morning manhã",
      related: null, next: null,
      actionId: "check", sourcePage: 4, aliases: [], blocks: [],
      callout: null,
      pageContent: { en: ["Start your day with breakfast at camp."], pt: ["Comece o dia com café no camping."] },
      sourceIds: [],
    },
  ],
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function brasilStore(): Record<string, string> {
  return {
    "fp.festival.slug": FESTIVAL_BRASIL_SLUG,
    "fp.language": "en",
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: { festivalId: FESTIVAL_BRASIL, weekendIds: [], dayKeys: ["FRIDAY"], completed: true },
      favorites: {}, plans: {},
    }),
    "fp.companion.v1": JSON.stringify({
      schema: 1,
      activeEditionKey: FESTIVAL_BRASIL,
      byEdition: {
        [FESTIVAL_BRASIL]: { intentSeen: true, lastIntent: "guide", music: "completed", travel: "notStarted", savedArticleSlugs: [] },
      },
    }),
  };
}

/** Seed localStorage and route guide API to serve FIXTURE_CATALOG. */
async function seedAndRoute(page: import("@playwright/test").Page): Promise<void> {
  const state = brasilStore();
  await page.addInitScript((s) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, state);

  // Serve fixture for catalog endpoint (pathname match — works with any ?lang= query)
  const catalogPath = `/api/guides/${FESTIVAL_BRASIL_SLUG}`;
  await page.route(
    (url) => url.pathname === catalogPath,
    (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(FIXTURE_CATALOG) }),
  );

  // Per-article endpoints (pathname + query match)
  for (const a of FIXTURE_CATALOG.articles) {
    const artPath = `/api/guides/${FESTIVAL_BRASIL_SLUG}/articles/${a.slug}`;
    await page.route(
      (url) => url.pathname === artPath,
      (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(a) }),
    );
  }

  // Belgium has no guide edition
  if (FESTIVAL_B_SLUG) {
    const belgiumPath = `/api/guides/${FESTIVAL_B_SLUG}`;
    await page.route(
      (url) => url.pathname === belgiumPath,
      (route) => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "No guide edition" }) }),
    );
  }
}

/** Remove fixture routes. */
async function unrouteGuideAPI(page: import("@playwright/test").Page): Promise<void> {
  const catalogPath = `/api/guides/${FESTIVAL_BRASIL_SLUG}`;
  await page.unroute((url) => url.pathname === catalogPath);
  for (const a of FIXTURE_CATALOG.articles) {
    const artPath = `/api/guides/${FESTIVAL_BRASIL_SLUG}/articles/${a.slug}`;
    await page.unroute((url) => url.pathname === artPath);
  }
  if (FESTIVAL_B_SLUG) {
    const belgiumPath = `/api/guides/${FESTIVAL_B_SLUG}`;
    await page.unroute((url) => url.pathname === belgiumPath);
  }
}

/**
 * Actively abort ALL guide API requests.
 * This bypasses browser HTTP cache (page.route intercepts before cache).
 * Result: fetch() rejects → IDB fallback triggers → isOffline=true.
 */
async function blockGuideAPI(page: import("@playwright/test").Page): Promise<void> {
  await page.route(
    (url) => url.pathname.startsWith("/api/guides/"),
    (route) => route.abort("connectionrefused"),
  );
}

/** Unblock previously blocked guide API (removes the abort handler). */
async function unblockGuideAPI(page: import("@playwright/test").Page): Promise<void> {
  await page.unroute((url) => url.pathname.startsWith("/api/guides/"));
}

/** Count records in an IDB object store. */
async function idbCount(page: import("@playwright/test").Page, store: string): Promise<number> {
  return page.evaluate((s) => new Promise<number>((r) => {
    const req = indexedDB.open("festpilot-offline", 1);
    req.onerror = () => r(0);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(s)) { db.close(); r(0); return; }
      const cr = db.transaction(s, "readonly").objectStore(s).count();
      cr.onsuccess = () => { db.close(); r(cr.result); };
      cr.onerror = () => { db.close(); r(0); };
    };
  }), store);
}

/** Scan IDB for admin/token/draft/preview strings — returns matches. */
async function idbPrivacyScan(page: import("@playwright/test").Page): Promise<string[]> {
  return page.evaluate(() => new Promise<string[]>((r) => {
    const findings: string[] = [];
    const req = indexedDB.open("festpilot-offline", 1);
    req.onerror = () => r(findings);
    req.onsuccess = () => {
      const db = req.result;
      const stores = Array.from(db.objectStoreNames);
      let pending = stores.length;
      if (pending === 0) { db.close(); r(findings); return; }
      const tx = db.transaction(stores, "readonly");
      for (const s of stores) {
        const cr = tx.objectStore(s).openCursor();
        cr.onsuccess = () => {
          const cursor = (cr as IDBRequest<IDBCursorWithValue | null>).result;
          if (cursor) {
            const json = JSON.stringify(cursor.value);
            if (/admin|token|draft|review|preview/.test(json)) {
              findings.push(`${s}:${cursor.key}`);
            }
            cursor.continue();
          } else { if (--pending === 0) { db.close(); r(findings); } }
        };
        cr.onerror = () => { if (--pending === 0) { db.close(); r(findings); } };
      }
    };
  }));
}

/** Extract article slugs + titles from DOM. */
async function getArticleTitles(page: import("@playwright/test").Page): Promise<Array<{ slug: string; title: string }>> {
  return page.$$eval("[data-testid^='guide-article-']", (els) =>
    els.map((el) => {
      const slug = el.getAttribute("data-testid")?.replace("guide-article-", "") ?? "";
      const titleEl = el.querySelector("span span:first-child");
      return { slug, title: titleEl?.textContent?.trim() ?? "" };
    }),
  );
}

// ===========================================================================
// TESTS
// ===========================================================================

test.describe("Guide offline regression — IDB prepare + offline flow", () => {
  test.setTimeout(90_000);

  test("prepare → IDB counts → offline reload → guide list from IDB", async ({ page, context }) => {
    await seedAndRoute(page);

    // Load app + SW
    await page.goto("/");
    await page.waitForTimeout(3_000);

    // Navigate to offline settings and prepare
    await page.goto("/settings/offline");
    await page.waitForTimeout(2_000);

    const btn = page.getByTestId("offline-prepare-btn").or(page.getByTestId("offline-refresh-btn"));
    await expect(btn).toBeVisible({ timeout: 10_000 });
    await btn.click();
    await expect(page.getByTestId("offline-success")).toBeVisible({ timeout: 60_000 });

    // IDB counts: 4 articles × 2 langs = 8
    const artCount = await idbCount(page, "guide_article_cache");
    expect(artCount, "IDB article cache should have 4×2=8 entries").toBeGreaterThanOrEqual(8);

    const idxCount = await idbCount(page, "guide_index_cache");
    expect(idxCount, "IDB index cache should have ≥2 entries (EN+PT)").toBeGreaterThanOrEqual(2);

    // Privacy: no admin/draft data
    const privacy = await idbPrivacyScan(page);
    expect(privacy, "IDB should contain no admin/draft data").toEqual([]);

    // Navigate to guide while still online — baseline
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(page.locator("[data-testid^='guide-article-']").first()).toBeVisible({ timeout: 15_000 });
    const onlineTitles = await getArticleTitles(page);
    expect(onlineTitles.length).toBeGreaterThanOrEqual(4);

    // Go offline: remove fixture routes, block API (bypasses HTTP cache), set browser offline
    await unrouteGuideAPI(page);
    await blockGuideAPI(page);
    await context.setOffline(true);

    // Reload — SW serves shell, fetch aborted → useGuide falls back to IDB
    await page.reload();
    await page.waitForTimeout(5_000);

    // Offline guide list should render from IDB
    const offlineTitles = await getArticleTitles(page);
    expect(offlineTitles.length, "offline guide should render articles from IDB").toBeGreaterThanOrEqual(4);

    // Offline banner should be visible (IDB fallback sets isOffline=true)
    await expect(page.getByTestId("guide-offline-banner")).toBeVisible({ timeout: 10_000 });

    // Reconnect: unblock API, go online, re-add fixture routes
    await unblockGuideAPI(page);
    await context.setOffline(false);
    await seedAndRoute(page);
    await page.reload();
    await page.waitForTimeout(5_000);

    await expect(page.getByTestId("guide-offline-banner")).not.toBeVisible({ timeout: 5_000 });
    const reconnectTitles = await getArticleTitles(page);
    expect(reconnectTitles.length).toBeGreaterThanOrEqual(4);
  });
});

test.describe("Guide offline regression — search offline", () => {
  test.setTimeout(90_000);

  test("offline search returns results for EN and PT terms", async ({ page, context }) => {
    await seedAndRoute(page);
    await page.goto("/");
    await page.waitForTimeout(2_000);

    // Prepare
    await page.goto("/settings/offline");
    await page.waitForTimeout(2_000);
    const btn = page.getByTestId("offline-prepare-btn").or(page.getByTestId("offline-refresh-btn"));
    await btn.click();
    await expect(page.getByTestId("offline-success")).toBeVisible({ timeout: 60_000 });

    // Navigate to guide online
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(page.locator("[data-testid^='guide-article-']").first()).toBeVisible({ timeout: 15_000 });

    // Go offline: block API + browser offline
    await unrouteGuideAPI(page);
    await blockGuideAPI(page);
    await context.setOffline(true);
    await page.reload();
    await page.waitForTimeout(5_000);

    // Search EN: "weather"
    const search = page.getByTestId("guide-search");
    await expect(search).toBeVisible({ timeout: 5_000 });
    await search.fill("weather");
    await page.waitForTimeout(1_000);
    const enResults = await page.locator("[data-testid^='guide-article-']").count();
    expect(enResults, "'weather' should match ≥1 article").toBeGreaterThanOrEqual(1);

    // Clear and search PT: "visto"
    await search.fill("");
    await page.waitForTimeout(500);
    await search.fill("visto");
    await page.waitForTimeout(1_000);
    const ptResults = await page.locator("[data-testid^='guide-article-']").count();
    expect(ptResults, "'visto' should match ≥1 article").toBeGreaterThanOrEqual(1);

    // Cleanup
    await unblockGuideAPI(page);
    await context.setOffline(false);
  });
});

test.describe("Guide offline regression — article detail offline", () => {
  test.setTimeout(90_000);

  test("SPA navigation to article detail works offline", async ({ page, context }) => {
    await seedAndRoute(page);
    await page.goto("/");
    await page.waitForTimeout(2_000);

    await page.goto("/settings/offline");
    await page.waitForTimeout(2_000);
    const btn = page.getByTestId("offline-prepare-btn").or(page.getByTestId("offline-refresh-btn"));
    await btn.click();
    await expect(page.getByTestId("offline-success")).toBeVisible({ timeout: 60_000 });

    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(page.locator("[data-testid^='guide-article-']").first()).toBeVisible({ timeout: 15_000 });

    // Go offline: block API + browser offline
    await unrouteGuideAPI(page);
    await blockGuideAPI(page);
    await context.setOffline(true);
    await page.reload();
    await page.waitForTimeout(5_000);

    // Click "visa" article link (SPA navigation, no network needed)
    const visaLink = page.getByTestId("guide-article-visa").first();
    if (await visaLink.isVisible()) {
      await visaLink.click();
    } else {
      // Fallback: pushState nav
      await page.evaluate(({ slug }) => {
        window.history.pushState({}, "", `/f/${slug}/guide/visa`);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }, { slug: FESTIVAL_BRASIL_SLUG });
    }
    await page.waitForTimeout(3_000);

    // Article detail should render
    await expect(page.getByTestId("guide-article-detail")).toBeVisible({ timeout: 10_000 });
    const text = await page.getByTestId("guide-article-detail").textContent();
    expect(text!.length, "article detail should have content").toBeGreaterThan(20);

    // No preview banner
    await expect(page.getByTestId("guide-preview-banner")).not.toBeVisible();

    // Go back and try "camp-morning" via pushState
    await page.goBack();
    await page.waitForTimeout(2_000);

    await page.evaluate(({ slug }) => {
      window.history.pushState({}, "", `/f/${slug}/guide/camp-morning`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, { slug: FESTIVAL_BRASIL_SLUG });
    await page.waitForTimeout(3_000);

    await expect(page.getByTestId("guide-article-detail")).toBeVisible({ timeout: 10_000 });

    await unblockGuideAPI(page);
    await context.setOffline(false);
  });
});

test.describe("Guide offline regression — language switch offline", () => {
  test.setTimeout(90_000);

  test("switching EN↔PT offline changes article titles", async ({ page, context }) => {
    await seedAndRoute(page);
    await page.goto("/");
    await page.waitForTimeout(2_000);

    await page.goto("/settings/offline");
    await page.waitForTimeout(2_000);
    const btn = page.getByTestId("offline-prepare-btn").or(page.getByTestId("offline-refresh-btn"));
    await btn.click();
    await expect(page.getByTestId("offline-success")).toBeVisible({ timeout: 60_000 });

    // Navigate to guide online (EN)
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(page.locator("[data-testid^='guide-article-']").first()).toBeVisible({ timeout: 15_000 });

    // Go offline: block API + browser offline
    await unrouteGuideAPI(page);
    await blockGuideAPI(page);
    await context.setOffline(true);
    await page.reload();
    await page.waitForTimeout(5_000);

    // Capture EN titles
    const enTitles = await getArticleTitles(page);
    expect(enTitles.length).toBeGreaterThanOrEqual(1);

    // Switch to PT
    await page.evaluate(() => {
      localStorage.setItem("fp.language", "pt");
      window.dispatchEvent(new CustomEvent("fp:setting", { detail: { key: "fp.language" } }));
    });
    await page.waitForTimeout(2_000);

    // Capture PT titles
    const ptTitles = await getArticleTitles(page);
    expect(ptTitles.length).toBeGreaterThanOrEqual(1);

    // At least some titles must differ between EN and PT
    let changedCount = 0;
    for (const pt of ptTitles) {
      const en = enTitles.find((e) => e.slug === pt.slug);
      if (en && en.title !== pt.title) changedCount++;
    }
    expect(changedCount, "some titles must differ between EN and PT").toBeGreaterThan(0);

    // Verify specific known titles from fixture
    const visaPt = ptTitles.find((a) => a.slug === "visa");
    if (visaPt) {
      expect(visaPt.title).toBe("Preciso de visto?");
    }

    // Switch back to EN
    await page.evaluate(() => {
      localStorage.setItem("fp.language", "en");
      window.dispatchEvent(new CustomEvent("fp:setting", { detail: { key: "fp.language" } }));
    });
    await page.waitForTimeout(2_000);

    // EN titles restored
    const restoredTitles = await getArticleTitles(page);
    let matchCount = 0;
    for (const r of restoredTitles) {
      const orig = enTitles.find((e) => e.slug === r.slug);
      if (orig && orig.title === r.title) matchCount++;
    }
    expect(matchCount, "EN titles should be restored after switching back").toBeGreaterThan(0);

    await unblockGuideAPI(page);
    await context.setOffline(false);
  });
});

test.describe("Guide offline regression — edition switch offline (no leakage)", () => {
  test.setTimeout(90_000);

  test("switching to edition without guide data shows empty, no cross-edition leak", async ({
    page,
    context,
  }) => {
    await seedAndRoute(page);
    await page.goto("/");
    await page.waitForTimeout(2_000);

    // Prepare Brasil
    await page.goto("/settings/offline");
    await page.waitForTimeout(2_000);
    const btn = page.getByTestId("offline-prepare-btn").or(page.getByTestId("offline-refresh-btn"));
    await btn.click();
    await expect(page.getByTestId("offline-success")).toBeVisible({ timeout: 60_000 });

    // Navigate to guide online
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await expect(page.locator("[data-testid^='guide-article-']").first()).toBeVisible({ timeout: 15_000 });
    const brasilCount = await page.locator("[data-testid^='guide-article-']").count();
    expect(brasilCount).toBeGreaterThanOrEqual(4);

    // Go offline: block API + browser offline
    await unrouteGuideAPI(page);
    await blockGuideAPI(page);
    await context.setOffline(true);
    await page.reload();
    await page.waitForTimeout(5_000);

    // Switch localStorage to Festival B (Belgium equivalent — no guide edition)
    await page.evaluate(({ festivalB, slugB }) => {
      localStorage.setItem("fp.festival.slug", slugB);
      const store = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      store.activeEditionKey = festivalB;
      if (!store.byEdition) store.byEdition = {};
      store.byEdition[festivalB] = { intentSeen: true, music: "notStarted", travel: "notStarted", savedArticleSlugs: [] };
      localStorage.setItem("fp.companion.v1", JSON.stringify(store));
      const v1 = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      v1.onboarding = { ...v1.onboarding, festivalId: festivalB };
      localStorage.setItem("fp.store.v1", JSON.stringify(v1));
    }, { festivalB: FESTIVAL_B, slugB: FESTIVAL_B_SLUG });

    // Navigate to Festival B guide via pushState
    await page.evaluate((slug) => {
      window.history.pushState({}, "", `/f/${slug}/guide`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, FESTIVAL_B_SLUG);
    await page.waitForTimeout(5_000);

    // KEY CHECK: No Brasil articles should appear under Festival B
    const festBArticles = await getArticleTitles(page);
    // If any articles appear, verify they're not from Brasil
    if (festBArticles.length > 0) {
      const brasilSlugs = FIXTURE_CATALOG.articles.map((a) => a.slug);
      const leaked = festBArticles.filter((a) => brasilSlugs.includes(a.slug));
      expect(leaked, "Brasil articles must not appear under Festival B edition").toEqual([]);
    }

    // Direct article URL under Festival B should not render Brasil content
    await page.evaluate(({ slug }) => {
      window.history.pushState({}, "", `/f/${slug}/guide/visa`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, { slug: FESTIVAL_B_SLUG });
    await page.waitForTimeout(3_000);
    const hasDetail = await page.getByTestId("guide-article-detail").isVisible().catch(() => false);
    expect(hasDetail, "Brasil article should not load under Festival B URL").toBe(false);

    // Switch back to Brasil
    await page.evaluate(({ festivalBrasil, brasilSlug }) => {
      localStorage.setItem("fp.festival.slug", brasilSlug);
      const store = JSON.parse(localStorage.getItem("fp.companion.v1") || "{}");
      store.activeEditionKey = festivalBrasil;
      localStorage.setItem("fp.companion.v1", JSON.stringify(store));
      const v1 = JSON.parse(localStorage.getItem("fp.store.v1") || "{}");
      v1.onboarding = { ...v1.onboarding, festivalId: festivalBrasil };
      localStorage.setItem("fp.store.v1", JSON.stringify(v1));
    }, { festivalBrasil: FESTIVAL_BRASIL, brasilSlug: FESTIVAL_BRASIL_SLUG });

    await page.evaluate((slug) => {
      window.history.pushState({}, "", `/f/${slug}/guide`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, FESTIVAL_BRASIL_SLUG);
    await page.waitForTimeout(5_000);

    // Brasil data should be intact from IDB
    const restoredTitles = await getArticleTitles(page);
    expect(restoredTitles.length, "Brasil articles should restore from IDB after round-trip").toBeGreaterThanOrEqual(1);

    // Article detail should still work
    await page.evaluate(({ slug }) => {
      window.history.pushState({}, "", `/f/${slug}/guide/visa`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, { slug: FESTIVAL_BRASIL_SLUG });
    await page.waitForTimeout(3_000);
    await expect(page.getByTestId("guide-article-detail")).toBeVisible({ timeout: 10_000 });

    // Reconnect: unblock API, go online, re-add fixture routes
    await unblockGuideAPI(page);
    await context.setOffline(false);
    await seedAndRoute(page);
    await page.goto(`/f/${FESTIVAL_BRASIL_SLUG}/guide`);
    await page.waitForTimeout(5_000);
    await expect(page.getByTestId("guide-offline-banner")).not.toBeVisible({ timeout: 5_000 });
  });
});
