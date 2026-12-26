import { describe, it, expect } from "vitest";
import {
  CONTEXTUAL_ASSETS,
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
      const asset = contextualAssetForSlug("visa");
      expect(asset).not.toBeNull();
      expect(asset!.file).toBe("tickets-bracelet.webp");
    });

    it("returns null for an unmapped slug", () => {
      expect(contextualAssetForSlug("nonexistent-article")).toBeNull();
    });
  });

  describe("JOURNEY_ASSET_BASE", () => {
    it("points to the journey assets directory", () => {
      expect(JOURNEY_ASSET_BASE).toBe("/assets/journey");
    });
  });

  describe("tierForArticle", () => {
    it("returns hero for articles with contextual assets", () => {
      expect(tierForArticle("visa", 0, false)).toBe("hero");
      expect(tierForArticle("packing", 5, false)).toBe("hero");
    });

    it("returns mid for safety articles without assets", () => {
      expect(tierForArticle("help", 10, true)).toBe("mid");
    });

    it("returns mid for the first 3 articles without assets", () => {
      expect(tierForArticle("weather", 0, false)).toBe("mid");
      expect(tierForArticle("temperatures", 1, false)).toBe("mid");
      expect(tierForArticle("atm", 2, false)).toBe("mid");
    });

    it("returns mini for later articles without assets", () => {
      expect(tierForArticle("plugs", 5, false)).toBe("mini");
      expect(tierForArticle("metro-app", 8, false)).toBe("mini");
    });

    it("hero takes priority over safety (safety with asset = hero)", () => {
      expect(tierForArticle("allowed", 0, true)).toBe("hero");
    });
  });
});
