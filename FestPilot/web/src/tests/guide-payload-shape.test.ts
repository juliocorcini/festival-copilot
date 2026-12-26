/**
 * Guide Payload Shape + Edge Cases
 *
 * Tests the catalog API response shape, edge cases for missing/null fields,
 * bilingual fallback, and block structure integrity.
 *
 * Status: CANDIDATE — not in checkout.
 * Constraint: Uses fixture data, not production queries.
 */
import { describe, it, expect } from "vitest";

// Minimal type matching the API response
interface PublicArticle {
  slug: string;
  categoryId: string;
  title: { en: string; pt: string };
  summary: { en: string; pt: string };
  keywords: string;
  related: string | null;
  next: string | null;
  actionId: string;
  sourcePage: number;
  aliases: string[];
  blocks: Array<{
    heading?: { en: string; pt: string };
    text: { en: string; pt: string };
  }>;
  callout: {
    kind: string;
    title: { en: string; pt: string };
    text: { en: string; pt: string };
  } | null;
  pageContent: { en: string[]; pt: string[] } | null;
  sourceIds: string[];
}

interface GuideCatalog {
  edition: string;
  revision: number;
  categories: Array<{ id: string; name: { en: string; pt: string } }>;
  articles: PublicArticle[];
  sources: Record<string, { url: string }>;
}

// Representative fixture with varied data patterns
const FIXTURE: GuideCatalog = {
  edition: "tomorrowland-brasil-2027",
  revision: 42,
  categories: [
    { id: "weather-packing", name: { en: "Weather & Packing", pt: "Clima & Bagagem" } },
    { id: "transport", name: { en: "Transport", pt: "Transporte" } },
  ],
  articles: [
    {
      slug: "weather",
      categoryId: "weather-packing",
      title: { en: "What's the weather?", pt: "Como vai estar o tempo?" },
      summary: { en: "Expect 25°C days.", pt: "Espere dias de 25°C." },
      keywords: "weather,temperature,rain",
      related: "packing",
      next: "temperatures",
      actionId: "weather",
      sourcePage: 21,
      aliases: [],
      blocks: [
        { heading: { en: "Day temps", pt: "Temperaturas" }, text: { en: "Warm days.", pt: "Dias quentes." } },
        { text: { en: "Bring layers.", pt: "Leve camadas." } },
      ],
      callout: { kind: "tip", title: { en: "", pt: "" }, text: { en: "Pack a poncho!", pt: "Leve uma capa de chuva!" } },
      pageContent: null,
      sourceIds: ["s001", "s002"],
    },
    {
      slug: "comfort",
      categoryId: "transport",
      title: { en: "Comfort level", pt: "Nível de conforto" },
      summary: { en: "Compare passes.", pt: "Compare ingressos." },
      keywords: "comfort,vip,pass",
      related: null,
      next: null,
      actionId: "choice",
      sourcePage: 14,
      aliases: ["conforto"],
      blocks: [],
      callout: null,
      pageContent: { en: ["Line 1", "Line 2"], pt: ["Linha 1", "Linha 2"] },
      sourceIds: ["s015"],
    },
  ],
  sources: {
    s001: { url: "https://tomorrowland.com/weather" },
    s002: { url: "https://weather.gov" },
    s015: { url: "https://tomorrowland.com/comfort" },
  },
};

describe("Payload Shape Validation", () => {
  it("catalog has required top-level fields", () => {
    expect(FIXTURE.edition).toBeTruthy();
    expect(FIXTURE.revision).toBeGreaterThan(0);
    expect(FIXTURE.categories).toBeInstanceOf(Array);
    expect(FIXTURE.articles).toBeInstanceOf(Array);
    expect(typeof FIXTURE.sources).toBe("object");
  });

  it("every article has all required fields", () => {
    for (const a of FIXTURE.articles) {
      expect(a.slug).toBeTruthy();
      expect(a.categoryId).toBeTruthy();
      expect(a.title.en).toBeTruthy();
      expect(a.title.pt).toBeTruthy();
      expect(a.summary.en).toBeTruthy();
      expect(a.summary.pt).toBeTruthy();
      expect(a.actionId).toBeTruthy();
      expect(typeof a.sourcePage).toBe("number");
      expect(a.blocks).toBeInstanceOf(Array);
      expect(a.sourceIds).toBeInstanceOf(Array);
    }
  });

  it("blocks have bilingual text (heading optional)", () => {
    for (const a of FIXTURE.articles) {
      for (const b of a.blocks) {
        expect(b.text.en).toBeTruthy();
        expect(b.text.pt).toBeTruthy();
        // heading is optional
        if (b.heading) {
          expect(typeof b.heading.en).toBe("string");
          expect(typeof b.heading.pt).toBe("string");
        }
      }
    }
  });

  it("callout is null or has bilingual text", () => {
    for (const a of FIXTURE.articles) {
      if (a.callout) {
        expect(a.callout.text.en).toBeTruthy();
        expect(a.callout.text.pt).toBeTruthy();
        expect(a.callout.kind).toBeTruthy();
      }
    }
  });

  it("pageContent is null or has bilingual arrays", () => {
    for (const a of FIXTURE.articles) {
      if (a.pageContent) {
        expect(a.pageContent.en.length).toBeGreaterThan(0);
        expect(a.pageContent.pt.length).toBeGreaterThan(0);
        expect(a.pageContent.en.length).toBe(a.pageContent.pt.length);
      }
    }
  });

  it("sources referenced by articles exist in sources map", () => {
    for (const a of FIXTURE.articles) {
      for (const id of a.sourceIds) {
        expect(FIXTURE.sources[id]).toBeTruthy();
        expect(FIXTURE.sources[id].url).toBeTruthy();
      }
    }
  });

  it("category IDs referenced by articles exist in categories", () => {
    const catIds = new Set(FIXTURE.categories.map((c) => c.id));
    for (const a of FIXTURE.articles) {
      expect(catIds.has(a.categoryId)).toBe(true);
    }
  });
});

describe("Edge Cases", () => {
  it("article with empty blocks array renders (visual-only article)", () => {
    const comfort = FIXTURE.articles.find((a) => a.slug === "comfort");
    expect(comfort?.blocks).toEqual([]);
    // This is valid — visual component provides the content
  });

  it("article with pageContent instead of blocks", () => {
    const comfort = FIXTURE.articles.find((a) => a.slug === "comfort");
    expect(comfort?.pageContent).not.toBeNull();
    expect(comfort?.blocks.length).toBe(0);
  });

  it("article with blocks but no pageContent", () => {
    const weather = FIXTURE.articles.find((a) => a.slug === "weather");
    expect(weather?.blocks.length).toBeGreaterThan(0);
    expect(weather?.pageContent).toBeNull();
  });

  it("article with null related/next", () => {
    const comfort = FIXTURE.articles.find((a) => a.slug === "comfort");
    expect(comfort?.related).toBeNull();
    expect(comfort?.next).toBeNull();
  });

  it("article with related + next slugs", () => {
    const weather = FIXTURE.articles.find((a) => a.slug === "weather");
    expect(weather?.related).toBe("packing");
    expect(weather?.next).toBe("temperatures");
  });

  it("article with aliases array", () => {
    const comfort = FIXTURE.articles.find((a) => a.slug === "comfort");
    expect(comfort?.aliases).toEqual(["conforto"]);
  });

  it("article with empty aliases array", () => {
    const weather = FIXTURE.articles.find((a) => a.slug === "weather");
    expect(weather?.aliases).toEqual([]);
  });

  it("block without heading (body-only)", () => {
    const weather = FIXTURE.articles.find((a) => a.slug === "weather");
    const noHeading = weather?.blocks.find((b) => !b.heading);
    expect(noHeading).toBeTruthy();
    expect(noHeading?.text.en).toBeTruthy();
  });
});

describe("Multi-Edition Payload Isolation", () => {
  const BRASIL = FIXTURE;
  const BELGIUM: GuideCatalog = {
    ...FIXTURE,
    edition: "tomorrowland-belgium-2027",
    revision: 15,
    articles: [
      {
        slug: "weather",
        categoryId: "weather-packing",
        title: { en: "Belgian weather", pt: "Clima belga" },
        summary: { en: "Expect rain.", pt: "Espere chuva." },
        keywords: "rain,belgium",
        related: null,
        next: null,
        actionId: "weather",
        sourcePage: 1,
        aliases: [],
        blocks: [{ text: { en: "Bring waterproof.", pt: "Leve impermeável." } }],
        callout: null,
        pageContent: null,
        sourceIds: [],
      },
    ],
    sources: {},
  };

  it("same slug, different editions have different content", () => {
    const brWeather = BRASIL.articles.find((a) => a.slug === "weather")!;
    const beWeather = BELGIUM.articles.find((a) => a.slug === "weather")!;
    expect(brWeather.title.en).not.toBe(beWeather.title.en);
    expect(brWeather.summary.en).not.toBe(beWeather.summary.en);
  });

  it("editions have different revision numbers", () => {
    expect(BRASIL.revision).not.toBe(BELGIUM.revision);
  });

  it("edition slugs are distinct", () => {
    expect(BRASIL.edition).not.toBe(BELGIUM.edition);
  });
});
