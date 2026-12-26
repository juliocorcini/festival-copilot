import { describe, it, expect } from "vitest";
import {
  CONTEXTUAL_ASSETS,
  BRAZIL_GUIDE_EDITION,
  contextualAssetForSlug,
  JOURNEY_ASSET_BASE,
  tierForArticle,
} from "./journeyAssets";
import { JOURNEY_CHAPTERS } from "./journeyChapters";

describe("journeyAssets", () => {
  describe("CONTEXTUAL_ASSETS", () => {
    it("maps at least 20 article slugs", () => {
      const slugs = Object.keys(CONTEXTUAL_ASSETS);
      expect(slugs.length).toBeGreaterThanOrEqual(20);
    });

    it("every asset references a valid .webp file", () => {
      for (const [slug, asset] of Object.entries(CONTEXTUAL_ASSETS)) {
        expect(asset.file, `slug: ${slug}`).toMatch(/\.webp$/);
      }
    });

    it("informative assets have non-empty alt text in both languages", () => {
      for (const [slug, asset] of Object.entries(CONTEXTUAL_ASSETS)) {
        if (asset.informative) {
          expect(asset.altPt.length, `slug: ${slug} altPt`).toBeGreaterThan(0);
          expect(asset.altEn.length, `slug: ${slug} altEn`).toBeGreaterThan(0);
        }
      }
    });

    it("decorative assets have empty alt text", () => {
      for (const [slug, asset] of Object.entries(CONTEXTUAL_ASSETS)) {
        if (!asset.informative) {
          expect(asset.altPt, `slug: ${slug}`).toBe("");
          expect(asset.altEn, `slug: ${slug}`).toBe("");
        }
      }
    });

    it("no two consecutive articles in a chapter share the same asset file", () => {
      for (const ch of JOURNEY_CHAPTERS) {
        let prev: string | null = null;
        for (const slug of ch.slugs) {
          const asset = CONTEXTUAL_ASSETS[slug];
          if (asset) {
            if (prev !== null) {
              expect(asset.file, `consecutive reuse in ${ch.id}: ${slug}`).not.toBe(prev);
            }
            prev = asset.file;
          } else {
            prev = null; // reset on articles without images
          }
        }
      }
    });
  });

  describe("contextualAssetForSlug", () => {
    it("returns the asset for a mapped slug", () => {
      const asset = contextualAssetForSlug("visa", BRAZIL_GUIDE_EDITION);
      expect(asset).not.toBeNull();
      expect(asset!.file).toBe("tickets-bracelet.webp");
    });

    it("returns null for an unmapped slug", () => {
      expect(contextualAssetForSlug("nonexistent-article", BRAZIL_GUIDE_EDITION)).toBeNull();
    });
  });

  it("keeps Brazil artwork edition-scoped and never assigns it to another festival", () => {
    for (const slug of ["visa", "airport", "location", "bracelet-delivery", "medication"]) {
      expect(contextualAssetForSlug(slug, "tomorrowland-belgium-2026")).toBeNull();
      expect(tierForArticle(slug, 5, false, "tomorrowland-belgium-2026")).toBe("mini");
    }
    expect(contextualAssetForSlug("bracelet-delivery", BRAZIL_GUIDE_EDITION)?.file).toBe("bracelet-delivery.webp");
    expect(contextualAssetForSlug("medication", BRAZIL_GUIDE_EDITION)?.file).toBe("festival-medication.webp");
  });

  it("uses the Ilhabela ferry illustration only for its exact Brazil 2027 article", () => {
    const expected = "ilhabela-ferry.webp";
    expect(contextualAssetForSlug("ilhabela-ferry", BRAZIL_GUIDE_EDITION)?.file).toBe(expected);
    expect(contextualAssetForSlug("ilhabela-ferry", "tomorrowland-brasil-2028")).toBeNull();
    expect(contextualAssetForSlug("ilhabela-ferry", "tomorrowland-belgium-2026")).toBeNull();
    expect(Object.entries(CONTEXTUAL_ASSETS).filter(([, asset]) => asset.file === expected).map(([slug]) => slug)).toEqual(["ilhabela-ferry"]);
    expect(tierForArticle("ilhabela-ferry", 4, false, BRAZIL_GUIDE_EDITION)).toBe("hero");
  });

  it("uses the airport cover for Q&A without repeating it in the journey chapter", () => {
    expect(contextualAssetForSlug("airport", BRAZIL_GUIDE_EDITION)?.file).toBe("ch-travel-airport.webp");
    expect(tierForArticle("airport", 1, false, BRAZIL_GUIDE_EDITION)).toBe("mid");
    expect(contextualAssetForSlug("luz-transfer", BRAZIL_GUIDE_EDITION)?.file).toBe("transportation-rail.webp");
  });

  describe("JOURNEY_ASSET_BASE", () => {
    it("points to the journey assets directory", () => {
      expect(JOURNEY_ASSET_BASE).toBe("/assets/journey");
    });
  });

  describe("tierForArticle", () => {
    it("returns hero for articles with contextual assets", () => {
      expect(tierForArticle("visa", 0, false, BRAZIL_GUIDE_EDITION)).toBe("hero");
      expect(tierForArticle("packing", 5, false, BRAZIL_GUIDE_EDITION)).toBe("hero");
    });

    it("returns mid for safety articles without assets", () => {
      expect(tierForArticle("help", 10, true, BRAZIL_GUIDE_EDITION)).toBe("mid");
    });

    it("returns mid for the first 3 articles without assets", () => {
      expect(tierForArticle("weather", 0, false, BRAZIL_GUIDE_EDITION)).toBe("mid");
      expect(tierForArticle("temperatures", 1, false, BRAZIL_GUIDE_EDITION)).toBe("mid");
      expect(tierForArticle("atm", 2, false, BRAZIL_GUIDE_EDITION)).toBe("mid");
    });

    it("returns mini for later articles without assets", () => {
      expect(tierForArticle("plugs", 5, false, BRAZIL_GUIDE_EDITION)).toBe("mini");
      expect(tierForArticle("metro-app", 8, false, BRAZIL_GUIDE_EDITION)).toBe("mini");
    });

    it("hero takes priority over safety (safety with asset = hero)", () => {
      expect(tierForArticle("allowed", 0, true, BRAZIL_GUIDE_EDITION)).toBe("hero");
    });
  });
});
