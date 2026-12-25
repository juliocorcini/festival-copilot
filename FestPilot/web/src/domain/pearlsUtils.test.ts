/**
 * [FP07-BUDGET] Pearls arithmetic — REAL imports from domain/pearlsUtils.
 *
 * REPLACES pearlsArithmetic.test.ts (23 tests that tested copies).
 * Now imports the ACTUAL production functions.
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  presetTotal,
  presetTable,
  QUICK_PRESETS,
  DAY_OPTIONS,
  type DayOption,
} from "./pearlsUtils";

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 1 — LEIA reference table (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-BUDGET] LEIA Pearls reference table (REAL import)", () => {
  it("40 Pearls/day × 1 day = 40", () => expect(presetTotal(40, 1)).toBe(40));
  it("40 Pearls/day × 3 days = 120", () => expect(presetTotal(40, 3)).toBe(120));
  it("40 Pearls/day × 4 days = 160", () => expect(presetTotal(40, 4)).toBe(160));
  it("50 Pearls/day × 1 day = 50", () => expect(presetTotal(50, 1)).toBe(50));
  it("50 Pearls/day × 3 days = 150", () => expect(presetTotal(50, 3)).toBe(150));
  it("50 Pearls/day × 4 days = 200", () => expect(presetTotal(50, 4)).toBe(200));
  it("60 Pearls/day × 1 day = 60", () => expect(presetTotal(60, 1)).toBe(60));
  it("60 Pearls/day × 3 days = 180", () => expect(presetTotal(60, 3)).toBe(180));
  it("60 Pearls/day × 4 days = 240", () => expect(presetTotal(60, 4)).toBe(240));

  it("presetTable produces all 9 entries matching LEIA table", () => {
    const table = presetTable();
    const expected: Record<number, Record<DayOption, number>> = {
      40: { 1: 40, 3: 120, 4: 160 },
      50: { 1: 50, 3: 150, 4: 200 },
      60: { 1: 60, 3: 180, 4: 240 },
    };
    expect(table).toHaveLength(3);
    for (const row of table) {
      for (const d of DAY_OPTIONS) {
        expect(row.totals[d]).toBe(expected[row.perDay]![d]);
      }
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 2 — Edge cases (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-BUDGET] Pearls edge cases (REAL import)", () => {
  it("0 Pearls/day × any days = 0", () => expect(presetTotal(0, 3)).toBe(0));
  it("any Pearls × 0 days = 0", () => expect(presetTotal(50, 0)).toBe(0));
  it("decimal precision: 33.33 × 3 ≈ 99.99", () => expect(presetTotal(33.33, 3)).toBeCloseTo(99.99, 2));
  it("NaN × 3 = NaN (caller guards)", () => expect(presetTotal(NaN, 3)).toBeNaN());
  it("50 × NaN = NaN (caller guards)", () => expect(presetTotal(50, NaN)).toBeNaN());
  it("negative: -40 × 3 = -120 (caller guards)", () => expect(presetTotal(-40, 3)).toBe(-120));
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 3 — Constants integrity
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-BUDGET] constants integrity (REAL import)", () => {
  it("QUICK_PRESETS = [40, 50, 60]", () => {
    expect([...QUICK_PRESETS]).toEqual([40, 50, 60]);
  });

  it("DAY_OPTIONS = [1, 3, 4]", () => {
    expect([...DAY_OPTIONS]).toEqual([1, 3, 4]);
  });

  it("DAY_OPTIONS does not include 2 (no 2-day ticket)", () => {
    expect(DAY_OPTIONS).not.toContain(2);
  });
});
