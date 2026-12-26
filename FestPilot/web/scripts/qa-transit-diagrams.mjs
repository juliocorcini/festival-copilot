/** Isolated Chromium smoke for the public transit diagrams. No API server or D1 required. */
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const base = process.env.FP_TRANSIT_PREVIEW_URL;
assert(base && ["localhost", "127.0.0.1"].includes(new URL(base).hostname), "Set FP_TRANSIT_PREVIEW_URL to loopback preview");
const edition = "tomorrowland-brasil-2027";
const slugs = ["gru-paulista", "luz-transfer", "cgh-rail", "metro-app", "luz-safety"];
const titles = [
  { en: "From GRU to Paulista Avenue", pt: "Do GRU à Avenida Paulista" },
  { en: "Luz Station connections", pt: "Conexões na Estação da Luz" },
  { en: "Rail from Congonhas", pt: "Trem desde Congonhas" },
  { en: "Metro network map and apps", pt: "Mapa da rede e aplicativos" },
  { en: "Safety at Luz", pt: "Segurança na Luz" }
];
const catalog = {
  edition, revision: 1, categories: [{ id: "from-the-airport", name: { en: "Transport", pt: "Transporte" } }], sources: {},
  articles: slugs.map((slug, i) => ({
    slug, categoryId: "from-the-airport", title: titles[i], summary: { en: "Rail route and connections", pt: "Rota ferroviária e conexões" },
    keywords: "metro train trem", articleRevision: 1, related: null, next: null, actionId: "route", sourcePage: 24 + i,
    aliases: [], blocks: [], callout: null, pageContent: null, sourceIds: [], templateType: "custom", templatePayload: {},
  }))
};
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const shots = process.env.FP_TRANSIT_SCREENSHOTS || "/tmp/festpilot-transit-screenshots";
await mkdir(shots, { recursive: true });
try {
  for (const lang of ["pt","en"]) for (const width of [320, 390]) {
    const context = await browser.newContext({ viewport: { width, height: width === 320 ? 568 : 844 }, serviceWorkers: "block" });
    await context.addInitScript(language => localStorage.setItem("fp.language", language), lang);
    // All remote requests are blocked, including production, so browser cannot touch D1.
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/guides/" + edition) return route.fulfill({ json: catalog, headers: { "Access-Control-Allow-Origin": "*" } });
      if (url.origin === new URL(base).origin && !url.pathname.startsWith("/api/")) return route.continue();
      return route.fulfill({ status: 404, json: {}, headers: { "Access-Control-Allow-Origin": "*" } });
    });
    const page = await context.newPage();
    for (const slug of slugs) {
      await page.goto(base + "/f/" + edition + "/guide/" + slug);
      const visual = page.getByTestId(slug === "gru-paulista" || slug === "luz-transfer" ? "guide-visual-metro" : "guide-visual-" + slug);
      await visual.waitFor({ state: "visible", timeout: 15000 });
      const text = await visual.innerText();
      const mandatory = slug === "gru-paulista"
        ? ["Aeroporto–Guarulhos", "Palmeiras–Barra Funda", "Luz", "Vila Sônia", "Paulista–Pernambucanas", "República", "Trianon-Masp", lang === "pt" ? "Permaneça" : "Stay on the same train"]
        : slug === "luz-transfer" ? [lang === "pt" ? "Estação da Luz" : "Luz Station", "Vila Sônia", "Jabaquara", "Sé"]
        : slug === "metro-app" ? ["Google Play", "App Store", "Trivia", "Uber/99", lang === "pt" ? "Mapa oficial completo" : "Full official network map", lang === "pt" ? "ampliar, deslocar e salvar" : "zoom, pan and save"]
        : slug === "luz-safety" ? ["Uber/99", "Santa Ifigênia", lang === "pt" ? "Dentro da Estação da Luz" : "Inside Luz Station", lang === "pt" ? "atenção normal" : "normally aware"]
        : ["Aeroporto de Congonhas", "Morumbi", "Osasco", "Berrini", "Pinheiros", "Campo Belo", "Santa Cruz", "Tucuruvi", "Chácara Klabin", "Vila Madalena", "Trianon-Masp", lang === "pt" ? "Horário experimental da Linha 17 Ouro" : "Line 17 Gold trial operating hours", "2027"];
      for (const needle of mandatory) assert(text.includes(needle), slug + " missing " + needle);
      if (slug === "metro-app") {
        const link = page.getByTestId("metro-map-pdf");
        assert.equal(await link.getAttribute("href"), "https://www.metro.sp.gov.br/wp-content/uploads/2026/07/mapa-da-rede.pdf");
        assert.equal(await link.getAttribute("target"), "_blank");
        assert.equal(await visual.locator('a[href*="play.google.com"]').count(), 2);
        assert.equal(await visual.locator('a[href*="apps.apple.com"]').count(), 2);
      }
      if (slug === "luz-safety") assert(!/last set|último show|festival shuttle/i.test(text));
      assert(await visual.evaluate(el => el.scrollWidth <= el.clientWidth + 1), slug + " visual overflows at " + width);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), slug + " page overflows at " + width);
      await visual.screenshot({ path: shots + "/" + slug + "-" + lang + "-" + width + ".png" });
      console.log("PASS", slug, lang, width);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
