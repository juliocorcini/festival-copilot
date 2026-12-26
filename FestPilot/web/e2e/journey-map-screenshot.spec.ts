import { test, expect } from "@playwright/test";

// Explicitly point to an isolated preview serving a Brazil 2027 guide catalog.
// Default fixture suites do not seed this real edition.
const BASE = process.env.FP_MAP_PREVIEW_URL;
test.skip(!BASE, "Set FP_MAP_PREVIEW_URL to a local preview with the Brazil 2027 guide");
const EDITION = "tomorrowland-brasil-2027";

for (const lang of ["pt", "en"] as const) {
  for (const width of [320, 390]) {
    test(`journey map is legible (${lang}, ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      await page.addInitScript((language) => localStorage.setItem("fp.language", language), lang);
      await page.goto(`${BASE}/f/${EDITION}/journey`, { waitUntil: "domcontentloaded" });
      const map = page.locator("figure.journey-map-figure").first();
      await expect(map).toBeVisible({ timeout: 20000 });
      await expect(map).toContainText("Parque Maeda");
      await expect(map).toContainText(lang === "pt" ? "Mapa ilustrativo" : "Illustrative map");
      await map.scrollIntoViewIfNeeded();
      const bounds = await map.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.width).toBeLessThanOrEqual(width);
      const labels = await map.locator("svg text").evaluateAll(nodes => nodes.map(n => {
        const x = n.getBoundingClientRect();
        return {text:n.textContent, left:x.left, right:x.right, top:x.top, bottom:x.bottom};
      }));
      for (const label of labels) {
        expect(label.left).toBeGreaterThanOrEqual(bounds!.x - 1);
        expect(label.right).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
      }
      await map.screenshot({ path: `/tmp/festpilot-journey-map-v3-${lang}-${width}.png` });
    });
  }
}
