import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
test("offline settings saves one full bilingual catalog and preserves it on retry failure", async ({ page, context }) => {
  const ed = "tomorrowland-brasil-2027";
  const id = "qa-brasil";
  const pair = (en: string, pt: string) => ({ en, pt });
  const guide = {
    edition: ed, revision: 42, sources: { official: { url: "https://example.org" } },
    categories: [{ id: "arrival", name: pair("Arrival", "Chegada") }],
    articles: [{ slug: "qa-arrival", categoryId: "arrival", title: pair("QA Arrival", "QA Chegada"),
      summary: pair("Arrive safely", "Chegue bem"), keywords: "arrival chegada", aliases: [],
      blocks: [{ text: pair("Travel steps", "Passos da viagem") }], related: null, next: null,
      actionId: "check", sourcePage: 1, callout: null, pageContent: null, sourceIds: ["official"] }],
  };
  const festival = { id, name: "QA Brasil", slug: ed, timezone: "America/Sao_Paulo", revision: 1, withTimetable: false };
  let fail = false;
  let catalogCalls = 0;
  let detailCalls = 0;
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === `/api/guides/${ed}`) {
      catalogCalls++;
      if (fail) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: guide });
    }
    if (url.pathname.startsWith(`/api/guides/${ed}/articles/`)) {
      detailCalls++;
      return route.fulfill({ status: 503, json: {} });
    }
    if (url.pathname === "/api/festivals") return route.fulfill({ json: { festivals: [festival] } });
    if (url.pathname.endsWith("/lineup")) return route.fulfill({ json: { festival, hasLineup: false, hasTimetable: false, weekends: [], stages: [], performances: [] } });
    if (url.pathname.endsWith("/map")) return route.fulfill({ status: 404, json: {} });
    if (url.pathname === "/api/groups/mine") return route.fulfill({ json: { groups: [] } });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
    if (!["127.0.0.1", "localhost"].includes(url.hostname)) return route.abort();
    await route.continue();
  });
  await page.addInitScript(({ id, ed }) => {
    if (!localStorage.getItem("fp.store.v1")) {
      localStorage.setItem("fp.festival.slug", ed);
      localStorage.setItem("fp.language", "pt");
      localStorage.setItem("fp.store.v1", JSON.stringify({ v: 1, onboarding: { festivalId: id, weekendIds: [], dayKeys: ["FRIDAY"], completed: true }, favorites: {}, plans: {} }));
      localStorage.setItem("fp.companion.v1", JSON.stringify({ schema: 1, activeEditionKey: id, byEdition: { [id]: { intentSeen: true, music: "completed", travel: "notStarted", savedArticleSlugs: [] } } }));
    }
  }, { id, ed });
  await page.goto("/settings/offline");
  await expect(page.getByTestId("offline-prepare-btn")).toBeVisible();
  const before = catalogCalls;
  await page.getByTestId("offline-prepare-btn").click();
  await expect(page.getByTestId("offline-success")).toBeVisible();
  await expect(page.getByTestId("offline-flag-guide")).toBeVisible();
  expect(catalogCalls - before).toBe(1);
  expect(detailCalls).toBe(0);
  // A successful refresh creates a second active manifest, then a failure
  // must leave that manifest untouched, not roll back to the original.
  await page.getByTestId("offline-refresh-btn").click();
  await expect(page.getByTestId("offline-success")).toBeVisible();
  const activeId = () => page.evaluate(() => new Promise<string>((resolve, reject) => {
    const req = indexedDB.open("festpilot-offline");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const r = db.transaction("meta").objectStore("meta").get("active_manifest_id");
      r.onsuccess = () => { db.close(); resolve(r.result.value); };
      r.onerror = () => reject(r.error);
    };
  }));
  const last = await activeId();
  fail = true;
  await page.getByTestId("offline-refresh-btn").click();
  await expect(page.getByTestId("offline-error")).toContainText("não foi possível baixar o guia", { ignoreCase: true });
  expect(await activeId()).toBe(last);
  await context.route(`**/api/guides/${ed}`, r => r.abort("connectionrefused"));
  await page.goto(`/f/${ed}/guide/qa-arrival`);
  await expect(page.getByText("QA Chegada", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Passos da viagem", { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("guide-offline-banner")).toBeVisible();
});
