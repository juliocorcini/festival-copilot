import { describe, it, expect } from "vitest";
import {
  JOURNEY_CHAPTERS,
  ASSIGNED_SLUGS,
  SAFETY_SLUGS,
  ENTRY_REQUIREMENT_SLUGS,
  chapterById,
  chapterForSlug,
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

  it("chapterById finds prep (first chapter)", () => {
    expect(chapterById("prep")?.order).toBe(1);
  });

  it("chapterById returns undefined for nonexistent", () => {
    expect(chapterById("nonexistent")).toBeUndefined();
  });

  it("chapterForSlug finds help in festival chapter", () => {
    expect(chapterForSlug("help")?.id).toBe("festival");
  });

  it("chapterForSlug finds visa in prep", () => {
    expect(chapterForSlug("visa")?.id).toBe("prep");
  });

  it("chapterForSlug returns undefined for unknown slug", () => {
    expect(chapterForSlug("unknown-slug")).toBeUndefined();
  });

  it("chapterForCategory maps dreamville correctly", () => {
    expect(chapterForCategory("dreamville")?.id).toBe("dreamville");
  });

  it("chapterForCategory maps airport to travel", () => {
    expect(chapterForCategory("from-the-airport")?.id).toBe("travel");
  });

  it("asset manifest matches chapter count", () => {
    expect(ASSET_MANIFEST).toHaveLength(8);
  });

  it("asset manifest has correct dimensions", () => {
    for (const asset of ASSET_MANIFEST) {
      expect(asset.cssWidth).toBe(390);
      expect(asset.cssHeight).toBe(260);
      expect(asset.actualWidth).toBe(1280);
      expect(asset.actualHeight).toBe(853);
      expect(asset.format).toBe("webp");
    }
  });

  it("no duplicate slugs across chapters", () => {
    const all: string[] = [];
    for (const ch of JOURNEY_CHAPTERS) {
      all.push(...ch.slugs);
    }
    expect(new Set(all).size).toBe(all.length);
  });

  it("ASSIGNED_SLUGS matches all slugs from chapters", () => {
    const all = JOURNEY_CHAPTERS.flatMap((ch) => ch.slugs);
    expect(ASSIGNED_SLUGS.size).toBe(all.length);
    for (const s of all) {
      expect(ASSIGNED_SLUGS.has(s)).toBe(true);
    }
  });

  it("all 52 published slugs from handoff are assigned", () => {
    // From JORNADA-NARRATIVE-HANDOFF.md
    // From JORNADA-52-TO-8-CHAPTERS.md (consolidated order)
    const published = [
      // CH-1 prep (13)
      "visa", "passes", "last-entry", "personalize", "esim", "cards", "atm", "plugs", "weather", "temperatures", "packing", "offline", "social",
      // CH-2 travel (10)
      "location", "airport", "gru-paulista", "luz-transfer", "cgh-rail", "vcp", "metro-app", "luz-safety", "shuttle", "car",
      // CH-3 saopaulo (5)
      "sao-paulo", "food", "dining", "phrases", "shopping",
      // CH-4 stay (5)
      "stay", "hotel-area", "tent-package", "camp-arrival", "pitch",
      // CH-5 dreamville (4)
      "gathering", "camp-morning", "comfort", "rest",
      // CH-6 festival (9) — includes preparty/day-one/day-two
      "allowed", "tabs", "pearls", "meals", "meetup", "help", "preparty", "day-one", "day-two",
      // CH-7 exit (0) — departure-checklist candidate, not published
      // CH-8 explore (6)
      "clubs", "laroc", "beach", "floripa", "northeast", "rio",
    ];
    for (const slug of published) {
      expect(ASSIGNED_SLUGS.has(slug), `missing: ${slug}`).toBe(true);
    }
    expect(published.length).toBe(52);
  });

  it("routes editorial additions to the chronological chapter when supplied by the public catalog", () => {
    expect(chapterForSlug("departure-checklist")?.id).toBe("exit");
    expect(chapterForSlug("bracelet-delivery")?.id).toBe("prep");
    expect(chapterForSlug("ticket-change-refund")?.id).toBe("prep");
    expect(chapterForSlug("accessible-festival")?.id).toBe("festival");
    expect(chapterForSlug("access-reentry")?.id).toBe("festival");
    expect(chapterForSlug("sp-pinacoteca-luz")?.id).toBe("saopaulo");
  });

  it("places all seven wave-two FAQs explicitly in their intended journey chapters", () => {
    for (const slug of ["ticket-checkout", "no1-ticket", "festival-mobile-signal", "itu-rain", "ticket-waiting-list", "festival-entry-id"]) {
      expect(chapterForSlug(slug)?.id).toBe("prep");
    }
    expect(chapterForSlug("vcp-to-sao-paulo")?.id).toBe("travel");
    expect(SAFETY_SLUGS.has("itu-rain")).toBe(true);
    expect(SAFETY_SLUGS.has("festival-entry-id")).toBe(true);
    expect(ENTRY_REQUIREMENT_SLUGS.has("festival-entry-id")).toBe(true);
  });

  it("SAFETY_SLUGS are all assigned to chapters", () => {
    for (const s of SAFETY_SLUGS) {
      expect(ASSIGNED_SLUGS.has(s)).toBe(true);
    }
  });

  it("ENTRY_REQUIREMENT_SLUGS are all assigned to chapters", () => {
    for (const s of ENTRY_REQUIREMENT_SLUGS) {
      expect(ASSIGNED_SLUGS.has(s)).toBe(true);
    }
  });

  it("safety slugs include help, luz-safety, allowed, last-entry", () => {
    expect(SAFETY_SLUGS.has("help")).toBe(true);
    expect(SAFETY_SLUGS.has("luz-safety")).toBe(true);
    expect(SAFETY_SLUGS.has("allowed")).toBe(true);
    expect(SAFETY_SLUGS.has("last-entry")).toBe(true);
  });
});
