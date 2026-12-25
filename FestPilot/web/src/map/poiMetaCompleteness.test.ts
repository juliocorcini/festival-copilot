/**
 * POI meta completeness guard (P2 gap from audit).
 * Ensures every declared POI type has a corresponding entry in POI_META and that
 * all types render distinct glyphs/colors on the map — a silent drift would leave
 * an amenity invisible on the map or sharing a colour with another type.
 *
 * Import path: web/src/map/poiMeta.ts (sibling test alongside mapBase.test.ts etc.)
 */
import { describe, expect, it } from "vitest";
import { POI_META, POI_TYPE_ORDER, poiMeta } from "./poiMeta";
import { POI_TYPES, type PoiType } from "../data/types";

describe("POI_META completeness (DEC-065)", () => {
  it("has an entry for every declared POI type", () => {
    for (const type of POI_TYPES) {
      expect(POI_META[type], `missing POI_META entry for "${type}"`).toBeDefined();
      expect(POI_META[type].label).toBeTruthy();
      expect(POI_META[type].glyph).toBeTruthy();
      expect(POI_META[type].color).toBeTruthy();
    }
  });

  it("POI_TYPE_ORDER matches POI_TYPES exactly (no drift)", () => {
    expect([...POI_TYPE_ORDER]).toEqual([...POI_TYPES]);
  });

  it("all types have distinct colours (no visual collision on the map)", () => {
    const colors = Object.values(POI_META).map((m) => m.color);
    expect(new Set(colors).size).toBe(colors.length);
  });

  it("all types have distinct glyphs (no ambiguous icons)", () => {
    const glyphs = Object.values(POI_META).map((m) => m.glyph);
    expect(new Set(glyphs).size).toBe(glyphs.length);
  });

  it("poiMeta() returns a valid entry for every known type", () => {
    for (const type of POI_TYPES) {
      const meta = poiMeta(type);
      expect(meta.label.length).toBeGreaterThan(0);
    }
  });

  it("poiMeta() falls back to landmark for unknown types", () => {
    const meta = poiMeta("spaceship" as PoiType);
    expect(meta).toEqual(POI_META.landmark);
  });
});
