import { describe, it, expect } from "vitest";
import {
  JOURNEY_CHAPTERS,
  chapterById,
  chapterForCategory,
  ASSET_MANIFEST,
} from "./journeyChapters";

describe("journeyChapters", () => {
  it("defines exactly 8 chapters", () => {
    expect(JOURNEY_CHAPTERS).toHaveLength(8);
  });

  it("chapters have sequential order 1-8", () => {
    expect(JOURNEY_CHAPTERS.map((c) => c.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("every chapter has a unique ID", () => {
    const ids = JOURNEY_CHAPTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every chapter has required fields", () => {
    for (const ch of JOURNEY_CHAPTERS) {
      expect(ch.id).toBeTruthy();
      expect(ch.titleKey).toMatch(/^journey\.ch\./);
      expect(ch.subtitleKey).toMatch(/^journey\.ch\./);
      expect(ch.icon).toBeTruthy();
      expect(ch.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(ch.colorEnd).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(ch.illustrationSlot).toMatch(/^ch-/);
      expect(ch.phaseId).toBeTruthy();
    }
  });

  it("chapterById finds prep", () => {
    expect(chapterById("prep")?.order).toBe(1);
  });

  it("chapterById returns undefined for nonexistent", () => {
    expect(chapterById("nonexistent")).toBeUndefined();
  });

  it("chapterForCategory maps dreamville correctly", () => {
    expect(chapterForCategory("dreamville")?.id).toBe("dreamville");
  });

  it("chapterForCategory maps airport to saopaulo", () => {
    expect(chapterForCategory("from-the-airport")?.id).toBe("saopaulo");
  });

  it("chapterForCategory returns undefined for unknown category", () => {
    expect(chapterForCategory("unknown-cat")).toBeUndefined();
  });

  it("asset manifest matches chapter count", () => {
    expect(ASSET_MANIFEST).toHaveLength(8);
  });

  it("asset manifest has correct dimensions", () => {
    for (const asset of ASSET_MANIFEST) {
      expect(asset.cssWidth).toBe(390);
      expect(asset.cssHeight).toBe(260);
      expect(asset.actualWidth).toBe(780);
      expect(asset.actualHeight).toBe(520);
      expect(asset.format).toBe("webp");
    }
  });

  it("no duplicate category IDs across chapters", () => {
    const all: string[] = [];
    for (const ch of JOURNEY_CHAPTERS) {
      all.push(...ch.categoryIds);
    }
    expect(new Set(all).size).toBe(all.length);
  });
});
