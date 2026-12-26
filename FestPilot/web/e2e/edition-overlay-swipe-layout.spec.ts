import { expect, test } from "@playwright/test";
import type { FestivalDto, LineupDto } from "../src/data/types";

test.use({ serviceWorkers: "block" });

const BE: FestivalDto = { id: "qa-be", name: "Tomorrowland Belgium 2026", slug: "qa-belgium", timezone: "Europe/Brussels", revision: 1, withTimetable: true };
const BR: FestivalDto = { id: "qa-br", name: "Tomorrowland Brasil 2027", slug: "qa-brasil", timezone: "America/Sao_Paulo", revision: 1, withTimetable: false };
const LONG_ACT = "5NAPBACK B2B KARAKALS & ANOTHER LONG ARTIST NAME";
function lineup(festival: FestivalDto): LineupDto {
  return {
    festival, hasLineup: true, hasTimetable: festival.withTimetable,
    weekends: [{ id: "w1", name: "W1", startDate: "2026-07-16", endDate: "2026-07-19" }],
    stages: [{ id: "s1", sourceStageId: "s1", name: "The Gathering", sortOrder: 0 }],
    performances: [
      { id: "p1", day: "THURSDAY", dateLocal: "2026-07-16" },
      { id: "p2", day: "FRIDAY", dateLocal: "2026-07-17" },
    ].map((p) => ({
      ...p, name: LONG_ACT, sourcePerformanceId: p.id, weekendId: "w1", stageId: "s1",
      startAtUtc: p.dateLocal + "T16:00:00Z", endAtUtc: p.dateLocal + "T18:00:00Z",
      isPlaceholder: false, artists: [{ id: "a1", name: LONG_ACT, imageUrl: null }],
    })),
  };
}

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1363, height: 936 }]) {
  for (const language of ["en", "pt"]) {
    test(`edition overlay and long-name swipe geometry ${viewport.width}px-${language}`, async ({ page, context }) => {
      await page.setViewportSize(viewport);
      // All upstream requests are mocked; no production network or service worker dependency.
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname === "/api/festivals") return route.fulfill({ json: { festivals: [BE, BR] } });
        const match = url.pathname.match(/^\/api\/festivals\/(qa-be|qa-br)\/lineup$/);
        if (match) return route.fulfill({ json: lineup(match[1] === BE.id ? BE : BR) });
        if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
        if (!["localhost", "127.0.0.1"].includes(url.hostname)) return route.abort();
        await route.continue();
      });
      await page.addInitScript(({ br, be, language }) => {
        const onboarding = (festivalId: string) => ({ festivalId, weekendIds: ["w1"], dayKeys: ["THURSDAY", "FRIDAY"], completed: true });
        const progress = (festivalId: string) => ({ intentSeen: true, lastIntent: "music", music: "completed", choices: onboarding(festivalId), savedArticleSlugs: [], travel: "notStarted" });
        if (!localStorage.getItem("fp.store.v1")) {
          localStorage.setItem("fp.store.v1", JSON.stringify({ v: 1, profile: null, onboarding: onboarding(br.id), favorites: {}, plans: {} }));
          localStorage.setItem("fp.companion.v1", JSON.stringify({ schema: 1, activeEditionKey: br.id, byEdition: { [br.id]: progress(br.id), [be.id]: progress(be.id) } }));
        }
        localStorage.setItem("fp.language", language);
      }, { br: BR, be: BE, language });
      await page.goto("/lineup");
      await page.locator(".edition-switcher-trigger").click();
      const sheet = page.locator(".edition-sheet");
      const choice = sheet.locator(`[data-edition-id="${BE.id}"]`);
      await expect(choice).toBeVisible();
      await expect(sheet).toHaveAttribute("aria-modal", "true");
      await expect(sheet.locator(".edition-sheet-note")).toBeVisible();
      // It must be centered within the phone shell and painted above the bottom nav.
      // elementFromPoint tests actual hit-testing, not only computed CSS z-index.
      const geometry = await sheet.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const nav = document.querySelector(".nav")!.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, nav.y + nav.height / 2);
        return { width: r.width, center: r.x + r.width / 2, viewportCenter: innerWidth / 2, aboveNav: !!hit && el.contains(hit), bodyPortal: el.parentElement === document.body };
      });
      expect(geometry.width).toBeLessThanOrEqual(Math.min(480, viewport.width));
      expect(Math.abs(geometry.center - geometry.viewportCenter)).toBeLessThan(2);
      expect(geometry.aboveNav).toBe(true);
      expect(geometry.bodyPortal).toBe(true);
      await page.screenshot({ path: test.info().outputPath("edition-overlay.png") });
      // Verify keyboard dismissal and focus restore; normal pointer switching still works.
      await page.keyboard.press("Tab");
      await expect(sheet.locator(".edition-sheet-close")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(choice).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(page.locator(".edition-switcher-trigger")).toBeFocused();
      await page.locator(".edition-switcher-trigger").click();
      await choice.click();
      await expect(page.locator(".edition-switcher-trigger")).toContainText("Tomorrowland Belgium 2026");
      await page.goto("/onboarding/music?edition=qa-be&discover=1");
      const swipe = page.locator(".art-card");
      await expect(swipe).toBeVisible();
      await expect(swipe.locator(".art-name")).toHaveText(LONG_ACT);
      await expect(swipe.locator(".swipe-cue")).toContainText(language === "pt" ? "Deslize para a direita" : "Swipe right to keep");
      await expect(swipe.locator(".art-note")).toBeVisible();
      const cardGeometry = await swipe.evaluate((el) => {
        const card = el.getBoundingClientRect();
        const name = el.querySelector(".art-name")!.getBoundingClientRect();
        const cue = document.querySelector(".swipe-cue")!.getBoundingClientRect();
        const note = el.querySelector(".art-note")!.getBoundingClientRect();
        const stage = el.closest(".swipe-stage")!.getBoundingClientRect();
        const actions = document.querySelector(".swipe-actions")!.getBoundingClientRect();
        return { cueNameOverlap: cue.bottom > name.top + 1, nameAboveNote: name.bottom <= note.top + 1, captionFits: cue.top >= card.top && note.bottom <= card.bottom + 1, heightFill: card.height / stage.height, actionsFit: actions.bottom <= innerHeight + 1 };
      });
      expect(cardGeometry.cueNameOverlap).toBe(false);
      expect(cardGeometry.nameAboveNote).toBe(true);
      expect(cardGeometry.captionFits).toBe(true);
      expect(cardGeometry.heightFill).toBeGreaterThan(0.95);
      expect(cardGeometry.actionsFit).toBe(true);
      await page.screenshot({ path: test.info().outputPath("swipe.png") });
    });
  }
}
