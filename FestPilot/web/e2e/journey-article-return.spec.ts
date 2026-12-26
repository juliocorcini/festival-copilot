import { test, expect } from "@playwright/test";
const BASE = process.env.FP_GUIDE_PREVIEW_URL;
const EDITION = "tomorrowland-brasil-2027";
const journey = `${BASE}/f/${EDITION}/journey`;
test.skip(!BASE, "Set FP_GUIDE_PREVIEW_URL to a local preview with the Brazil 2027 guide catalog");

for (const [lang, width, via] of [["pt", 320, "header"], ["en", 390, "browser"], ["pt", 390, "browser"], ["en", 320, "header"]] as const) {
  test(`immediate return preserves exact journey (${lang}, ${width}, ${via})`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.addInitScript(({ ed, language }) => {
      localStorage.setItem("fp.language", language);
      if (!localStorage.getItem("fp.companion.v1")) localStorage.setItem("fp.companion.v1", JSON.stringify({
        schema: 1, activeEditionKey: null,
        byEdition: {[`guide:${ed}`]: {intentSeen: false, music: "notStarted", travel: "notStarted", savedArticleSlugs: [], journeyPersonaDone: true }}
      }));
    }, { ed: EDITION, language: lang });
    await page.goto(journey);
    const scroll = page.locator(".journey-scroll");
    await expect(scroll).toBeVisible({ timeout: 20000 });
    const expand = page.locator(".journey-see-all-btn").first();
    await expect(expand).toBeVisible();
    const chapterId = await expand.locator("xpath=ancestor::*[@data-chapter-id][1]").getAttribute("data-chapter-id");
    const chapter = scroll.locator(`[data-chapter-id="${chapterId}"]`);
    const unexpanded = await chapter.locator("a[href*='/guide/']").count();
    await expand.click();
    await expect.poll(() => chapter.locator("a[href*='/guide/']").count()).toBeGreaterThan(unexpanded);
    const expanded = await chapter.locator("a[href*='/guide/']").count();
    const article = chapter.locator("a[href*='/guide/']").last();
    await article.scrollIntoViewIfNeeded();
    const y = await scroll.evaluate(el => el.scrollTop);
    expect(y).toBeGreaterThan(100);
    await article.click();
    await expect(page.getByTestId("guide-article-detail")).toBeVisible({ timeout: 20000 });
    const captured = await page.evaluate((ed) => {
      const keys = Object.keys(sessionStorage).filter(k => k.startsWith(`fp.journey.return:${ed}:`));
      return JSON.parse(sessionStorage.getItem(keys.at(-1)!)!).scrollY as number;
    }, EDITION);
    // Playwright may pan a partly visible target into the center before tapping.
    // The captured click-time position is the actual pre-navigation offset.
    expect(captured).toBeGreaterThan(100);
    expect(Math.abs(captured-y)).toBeLessThanOrEqual(60);
    if (via === "header") {
      await page.locator("header.appbar").getByRole("button", { name: "Back" }).click();
    } else {
      await page.goBack();
    }
    await expect(page).toHaveURL(journey);
    await expect(scroll).toBeVisible({ timeout: 20000 });
    await expect.poll(async () => Math.abs(await scroll.evaluate(el=>el.scrollTop)-captured), {timeout: 5000}).toBeLessThanOrEqual(8);
    await expect(scroll.locator(`[data-chapter-id="${chapterId}"] a[href*='/guide/']`)).toHaveCount(expanded);
  });
}
test("complete mode and direct chapter entry stay intact", async ({ page }) => {
  await page.addInitScript(ed => {
    localStorage.setItem("fp.language", "en");
    if (!localStorage.getItem("fp.companion.v1")) localStorage.setItem("fp.companion.v1", JSON.stringify({schema:1,activeEditionKey:null,byEdition:{[`guide:${ed}`]:{intentSeen:false,music:"notStarted",travel:"notStarted",savedArticleSlugs:[],journeyPersonaDone:true,journeyMode:"complete"}}}));
  }, EDITION);
  await page.goto(`${journey}/dreamville`);
  const scroll = page.locator(".journey-scroll");
  await expect(scroll).toBeVisible({timeout:20000});
  const article = scroll.locator('[data-chapter-id="dreamville"] a[href*="/guide/"]').first();
  await article.scrollIntoViewIfNeeded();
  const y = await scroll.evaluate(el=>el.scrollTop);
  await article.click();
  await expect(page.getByTestId("guide-article-detail")).toBeVisible({timeout:20000});
  await page.getByRole("button",{name:"Back",exact:true}).first().click();
  await expect(page).toHaveURL(`${journey}/dreamville`);
  await expect.poll(async()=>Math.abs(await scroll.evaluate(el=>el.scrollTop)-y)).toBeLessThanOrEqual(8);
  await expect(page.getByRole("radio",{name:"Complete",exact:true})).toHaveAttribute("aria-checked","true");
});
