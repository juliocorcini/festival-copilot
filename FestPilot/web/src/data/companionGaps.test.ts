/**
 * [P1-gaps] New tests for identified P1 gaps — REAL imports only.
 *
 * These are NEW tests (not replacements). They fill gaps found in the audit:
 *   P1-2: defaultPearlRate — no direct test existed
 *   P1-3: coerceRide walkMin="0" — no test for zero walk time
 *   P1-4: normalizeTrip consumptionDays=2 — no test for invalid day count
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  defaultPearlRate,
  coerceRide,
  normalizeTrip,
  emptyTripData,
  DEFAULT_RIDE,
} from "./useCompanion";

// ═══════════════════════════════════════════════════════════════════════════
// P1-2: defaultPearlRate — currency inference per edition (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[P1-2] defaultPearlRate — edition → currency (REAL import)", () => {
  it("Brasil edition → BRL, rate null", () => {
    const { rate, currency } = defaultPearlRate("tomorrowland-brasil-2027");
    expect(currency).toBe("BRL");
    expect(rate).toBeNull();
  });

  it("'brazil' in slug → BRL", () => {
    const { currency } = defaultPearlRate("some-brazil-event");
    expect(currency).toBe("BRL");
  });

  it("Belgium edition → EUR, rate null", () => {
    const { rate, currency } = defaultPearlRate("tomorrowland-belgium-2026");
    expect(currency).toBe("EUR");
    expect(rate).toBeNull();
  });

  it("unknown edition → EUR (default), rate null", () => {
    const { rate, currency } = defaultPearlRate("ultra-miami-2027");
    expect(currency).toBe("EUR");
    expect(rate).toBeNull();
  });

  it("empty string → EUR, rate null", () => {
    const { rate, currency } = defaultPearlRate("");
    expect(currency).toBe("EUR");
    expect(rate).toBeNull();
  });

  it("rate is ALWAYS null — never assumes official rate", () => {
    for (const slug of ["tomorrowland-brasil-2027", "tomorrowland-belgium-2026", "unknown", ""]) {
      expect(defaultPearlRate(slug).rate).toBeNull();
    }
  });

  it("emptyTripData inherits currency from defaultPearlRate", () => {
    const br = emptyTripData("tomorrowland-brasil-2027");
    expect(br.pearls?.currency).toBe("BRL");
    const be = emptyTripData("tomorrowland-belgium-2026");
    expect(be.pearls?.currency).toBe("EUR");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// P1-3: coerceRide — walkMin edge cases (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[P1-3] coerceRide — walkMin edge cases (REAL import)", () => {
  it("walkMin='0' is accepted (same stage or shuttle scenario)", () => {
    const result = coerceRide({ walkMin: "0" });
    expect(result.walkMin).toBe("0");
  });

  it("walkMin='0' — rest of fields default", () => {
    const result = coerceRide({ walkMin: "0" });
    expect(result.showStart).toBe(DEFAULT_RIDE.showStart);
    expect(result.showEnd).toBe(DEFAULT_RIDE.showEnd);
    expect(result.isPublished).toBe(DEFAULT_RIDE.isPublished);
  });

  it("marginMin='0' is accepted (zero safety margin)", () => {
    const result = coerceRide({ marginMin: "0" });
    expect(result.marginMin).toBe("0");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// P1-4: normalizeTrip consumptionDays — invalid values (REAL import)
//
// DAY_OPTIONS = [1, 3, 4]. Only these are valid Tomorrowland pass durations:
//   1 = day pass (Saturday)
//   3 = Full Madness (Fri-Sat-Sun)
//   4 = Full Madness + Gathering (Thu-Fri-Sat-Sun)
// Any other value → falls back to default (3).
// ═══════════════════════════════════════════════════════════════════════════

describe("[P1-4] normalizeTrip — consumptionDays validation (REAL import)", () => {
  it("consumptionDays=2 is NOT valid → falls back to default (3)", () => {
    const raw = { pearls: { consumptionDays: 2 } };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.pearls?.consumptionDays).toBe(3);
  });

  it("consumptionDays=5 is NOT valid → falls back to 3", () => {
    const raw = { pearls: { consumptionDays: 5 } };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.pearls?.consumptionDays).toBe(3);
  });

  it("consumptionDays=0 is NOT valid → falls back to 3", () => {
    const raw = { pearls: { consumptionDays: 0 } };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.pearls?.consumptionDays).toBe(3);
  });

  it("consumptionDays=1 IS valid → preserved", () => {
    const raw = { pearls: { consumptionDays: 1 } };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.pearls?.consumptionDays).toBe(1);
  });

  it("consumptionDays=3 IS valid → preserved", () => {
    const raw = { pearls: { consumptionDays: 3 } };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.pearls?.consumptionDays).toBe(3);
  });

  it("consumptionDays=4 IS valid → preserved", () => {
    const raw = { pearls: { consumptionDays: 4 } };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.pearls?.consumptionDays).toBe(4);
  });

  it("consumptionDays as string '3' is NOT valid → falls back to 3", () => {
    const raw = { pearls: { consumptionDays: "3" } };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.pearls?.consumptionDays).toBe(3);
  });
});
