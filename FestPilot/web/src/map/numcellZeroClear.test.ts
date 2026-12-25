/**
 * NumCell 0-on-clear bug (P1-5 from functional deep-dive).
 * Documents that clearing a stage coordinate field → 0 (not null) → stage appears
 * "placed" at coordinate (0, 0) in the Gulf of Guinea. The save logic filters by
 * `lng !== null`, but 0 ≠ null so the corrupted stage passes through.
 *
 * These tests verify the CURRENT buggy behavior, then verify the fix shape.
 * Import path: would run alongside AdminMapEditorScreen tests.
 */
import { describe, expect, it } from "vitest";

// Reproduce the NumCell onChange logic (extracted from AdminMapEditorScreen.tsx L698)
function numCellOnChange_CURRENT(inputValue: string): number {
  return inputValue === "" ? 0 : Number(inputValue);
}

// The proposed fix:
function numCellOnChange_FIXED(inputValue: string): number | null {
  return inputValue === "" ? null : Number(inputValue);
}

// The placedStages filter from AdminMapEditorScreen.tsx
function isPlaced(stage: { lng: number | null; lat: number | null }): boolean {
  return stage.lng !== null && stage.lat !== null;
}

describe("P1-5: NumCell 0-on-clear corrupts stage placement state", () => {
  describe("CURRENT behavior (bug)", () => {
    it("clearing a coordinate field yields 0, not null", () => {
      const result = numCellOnChange_CURRENT("");
      expect(result).toBe(0); // BUG: should be null
    });

    it("a stage with lng=0 passes the placedStages filter", () => {
      const stage = { lng: numCellOnChange_CURRENT(""), lat: 51.09 };
      expect(isPlaced(stage)).toBe(true); // BUG: should be false (field was cleared)
    });

    it("a fully cleared stage appears placed at (0, 0) — Gulf of Guinea", () => {
      const stage = {
        lng: numCellOnChange_CURRENT(""), // → 0
        lat: numCellOnChange_CURRENT(""), // → 0
      };
      expect(isPlaced(stage)).toBe(true); // BUG
      expect(stage.lng).toBe(0);
      expect(stage.lat).toBe(0);
    });

    it("bbox contamination: a (0,0) stage + a real stage spans a huge area", () => {
      const stages = [
        { lng: 0, lat: 0 },           // corrupted
        { lng: 4.386, lat: 51.092 },   // real TML coordinate
      ];
      const lngs = stages.map((s) => s.lng);
      const lats = stages.map((s) => s.lat);
      const bbox = {
        west: Math.min(...lngs),
        east: Math.max(...lngs),
        south: Math.min(...lats),
        north: Math.max(...lats),
      };
      // The bbox spans from equator/prime-meridian to Belgium — covers 1/4 of Europe!
      expect(bbox.west).toBe(0);
      expect(bbox.south).toBe(0);
      expect(bbox.east - bbox.west).toBeGreaterThan(4); // degrees of longitude
      expect(bbox.north - bbox.south).toBeGreaterThan(50); // degrees of latitude
    });
  });

  describe("FIXED behavior (proposed)", () => {
    it("clearing a coordinate field yields null", () => {
      const result = numCellOnChange_FIXED("");
      expect(result).toBeNull();
    });

    it("a stage with lng=null does NOT pass the placedStages filter", () => {
      const stage = { lng: numCellOnChange_FIXED(""), lat: 51.09 };
      expect(isPlaced(stage)).toBe(false); // correct: field was cleared → not placed
    });

    it("typing a valid coordinate still works", () => {
      expect(numCellOnChange_FIXED("4.386")).toBe(4.386);
      expect(numCellOnChange_FIXED("51.092")).toBe(51.092);
      expect(numCellOnChange_FIXED("0")).toBe(0); // explicit zero IS valid
    });
  });
});
