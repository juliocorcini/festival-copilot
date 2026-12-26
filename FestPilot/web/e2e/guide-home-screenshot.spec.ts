import { test, expect } from "@playwright/test";
const BASE = process.env.FP_GUIDE_PREVIEW_URL;
const EDITION = "tomorrowland-brasil-2027";
test.skip(!BASE, "Set FP_GUIDE_PREVIEW_URL to a local preview with the Brazil 2027 guide catalog");
for (const lang of ["pt", "en"] as const) {
  for (const width of [320, 390]) {
    test(`Guide home exposes search and every question (${lang}, ${width})`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      await page.addInitScript(l => localStorage.setItem("fp.language", l), lang);
      await page.goto(`${BASE}/f/${EDITION}/guide`);
      const hero = page.getByTestId("guide-hero-banner");
      const cta = page.getByTestId("guide-hero-cta");
      const faq = page.getByTestId("guide-faq-hint");
      const search = page.getByTestId("guide-search");
      await expect(hero).toBeVisible({ timeout: 20000 });
      await expect(hero.locator("img")).toBeVisible();
      await expect(cta).toContainText(lang === "pt" ? "Inicie sua jornada" : "Start your journey");
      await expect(search).toBeInViewport();
      await expect(page.getByTestId("guide-faq-heading")).toBeVisible();
      const count = Number((await faq.textContent())?.match(/\d+/)?.[0]);
      const unique = await page.locator('[data-testid^="guide-article-"]').evaluateAll(nodes => new Set(nodes.map(n => n.getAttribute("data-testid"))).size);
      expect(unique).toBe(count);
      expect(count).toBeGreaterThan(20);
      await page.screenshot({ path: `/tmp/festpilot-guide-hotfix-${lang}-${width}.png` });
      await search.fill("packing");
      await expect(page.getByTestId("guide-search-results")).toBeVisible();
      await search.fill("");
      await expect(page.getByTestId("guide-faq-heading")).toBeVisible();
      await expect(cta).toHaveAttribute("href", `/f/${EDITION}/journey`);
    });
  }
}
test("bookmark is not journey progress; real progress resumes the right chapter", async ({ page }) => {
  await page.addInitScript(ed => {
    localStorage.setItem("fp.language", "pt");
    localStorage.setItem("fp.companion.v1", JSON.stringify({ schema: 1, activeEditionKey: null, byEdition: {[`guide:${ed}`]: { intentSeen: false, music: "notStarted", travel: "notStarted", savedArticleSlugs: ["packing"] }} }));
  }, EDITION);
  await page.goto(`${BASE}/f/${EDITION}/guide`);
  const cta = page.getByTestId("guide-hero-cta");
  await expect(cta).toContainText("Inicie sua jornada");
  await page.evaluate(ed => {
    const s = JSON.parse(localStorage.getItem("fp.companion.v1")!);
    s.byEdition[`guide:${ed}`].journeyPosition = { chapterId: "dreamville", scrollY: 250 };
    localStorage.setItem("fp.companion.v1", JSON.stringify(s));
    window.dispatchEvent(new Event("fp:companion"));
  }, EDITION);
  await expect(cta).toContainText("Continue sua jornada");
  await expect(cta).toHaveAttribute("href", `/f/${EDITION}/journey/dreamville`);
  await cta.click();
  await expect(page).toHaveURL(new RegExp("/journey/dreamville$"));
});
