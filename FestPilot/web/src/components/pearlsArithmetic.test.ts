/**
 * [FP07-BUDGET] Pearls arithmetic — unit tests for LEIA Gate 07 P0/P1 gaps.
 *
 * Tests the pure presetTotal function and verifies the LEIA reference table.
 * Also tests edge cases: NaN, negative, empty → zero, decimal precision.
 *
 * Target path: web/src/components/pearlsArithmetic.test.ts (new file)
 *
 * NOTE: presetTotal and presetTable are private in PearlsCalculator.tsx.
 * To test them directly, either:
 *   (a) Extract them into a separate domain module (recommended), or
 *   (b) Export them from PearlsCalculator.tsx for testing.
 * This file assumes option (a) with the extracted functions.
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";

// ---------------------------------------------------------------------------
// Extracted pure functions (from PearlsCalculator.tsx lines 39–47)
// These should be moved to a domain module for testability.
// ---------------------------------------------------------------------------

type DayOption = 1 | 3 | 4;
const QUICK_PRESETS = [40, 50, 60] as const;
const DAY_OPTIONS: DayOption[] = [1, 3, 4];

function presetTotal(perDay: number, days: number): number {
  return perDay * days;
}

function presetTable(): { perDay: number; totals: Record<DayOption, number> }[] {
  return QUICK_PRESETS.map((perDay) => ({
    perDay,
    totals: Object.fromEntries(DAY_OPTIONS.map((d) => [d, presetTotal(perDay, d)])) as Record<DayOption, number>,
  }));
}

// ---------------------------------------------------------------------------
// [FP07-BUDGET] LEIA reference table (exact values)
// ---------------------------------------------------------------------------

describe("[FP07-BUDGET] LEIA Pearls reference table", () => {
  const table = presetTable();

  it("40 Pearls/day × 1 day = 40", () => {
    expect(presetTotal(40, 1)).toBe(40);
  });

  it("40 Pearls/day × 3 days = 120", () => {
    expect(presetTotal(40, 3)).toBe(120);
  });

  it("40 Pearls/day × 4 days = 160", () => {
    expect(presetTotal(40, 4)).toBe(160);
  });

  it("50 Pearls/day × 1 day = 50", () => {
    expect(presetTotal(50, 1)).toBe(50);
  });

  it("50 Pearls/day × 3 days = 150", () => {
    expect(presetTotal(50, 3)).toBe(150);
  });

  it("50 Pearls/day × 4 days = 200", () => {
    expect(presetTotal(50, 4)).toBe(200);
  });

  it("60 Pearls/day × 1 day = 60", () => {
    expect(presetTotal(60, 1)).toBe(60);
  });

  it("60 Pearls/day × 3 days = 180", () => {
    expect(presetTotal(60, 3)).toBe(180);
  });

  it("60 Pearls/day × 4 days = 240", () => {
    expect(presetTotal(60, 4)).toBe(240);
  });

  it("presetTable produces all 9 entries matching LEIA table", () => {
    const expected: Record<number, Record<DayOption, number>> = {
      40: { 1: 40, 3: 120, 4: 160 },
      50: { 1: 50, 3: 150, 4: 200 },
      60: { 1: 60, 3: 180, 4: 240 },
    };

    expect(table).toHaveLength(3);
    for (const row of table) {
      const exp = expected[row.perDay];
      expect(exp).toBeDefined();
      for (const d of DAY_OPTIONS) {
        expect(row.totals[d]).toBe(exp![d]);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// [FP07-BUDGET] Edge cases
// ---------------------------------------------------------------------------

describe("[FP07-BUDGET] Pearls edge cases", () => {
  it("0 Pearls/day × any days = 0", () => {
    expect(presetTotal(0, 3)).toBe(0);
  });

  it("any Pearls × 0 days = 0", () => {
    expect(presetTotal(50, 0)).toBe(0);
  });

  it("decimal precision: 33.33 × 3 = 99.99", () => {
    expect(presetTotal(33.33, 3)).toBeCloseTo(99.99, 2);
  });

  it("NaN × 3 = NaN (caller must guard)", () => {
    expect(presetTotal(NaN, 3)).toBeNaN();
  });

  it("50 × NaN = NaN (caller must guard)", () => {
    expect(presetTotal(50, NaN)).toBeNaN();
  });

  it("negative input: -40 × 3 = -120 (caller must guard)", () => {
    expect(presetTotal(-40, 3)).toBe(-120);
  });
});

// ---------------------------------------------------------------------------
// [FP07-BUDGET] Currency converter arithmetic (from PearlsCalculator.tsx:130-136)
// ---------------------------------------------------------------------------

describe("[FP07-BUDGET] currency converter", () => {
  const PEARL_RATE = 9.60; // R$ per Pearl — historical estimate, NOT official 2027 rate

  function pearlsToMoney(pearls: number, rate: number): number {
    return Math.round(pearls * rate * 100) / 100;
  }

  function moneyToPearls(money: number, rate: number): number {
    return Math.round((money / rate) * 100) / 100;
  }

  it("40 Pearls × R$9.60 = R$384.00", () => {
    expect(pearlsToMoney(40, PEARL_RATE)).toBe(384);
  });

  it("120 Pearls × R$9.60 = R$1152.00", () => {
    expect(pearlsToMoney(120, PEARL_RATE)).toBe(1152);
  });

  it("R$96.00 ÷ R$9.60 = 10 Pearls", () => {
    expect(moneyToPearls(96, PEARL_RATE)).toBe(10);
  });

  it("R$100.00 ÷ R$9.60 = 10.42 Pearls (rounded)", () => {
    expect(moneyToPearls(100, PEARL_RATE)).toBe(10.42);
  });

  it("0 Pearls → R$0.00", () => {
    expect(pearlsToMoney(0, PEARL_RATE)).toBe(0);
  });

  it("NaN input → NaN (caller guards)", () => {
    expect(pearlsToMoney(NaN, PEARL_RATE)).toBeNaN();
  });

  it("division by zero rate → Infinity (caller guards)", () => {
    expect(moneyToPearls(100, 0)).toBe(Infinity);
  });
});
