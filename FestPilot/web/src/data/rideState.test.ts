/**
 * [FP07-RIDE] Ride state persistence — unit tests with REAL imports.
 *
 * Tests import from the REAL integrated code (SHA 24f9877):
 * - coerceRide: src/data/useCompanion.ts (export at line 164)
 * - DEFAULT_RIDE: src/data/useCompanion.ts (export at line 154)
 * - RideState: src/data/useCompanion.ts (export at line 145)
 * - normalizeTrip: src/data/useCompanion.ts (export at line 188)
 * - emptyTripData: src/data/useCompanion.ts (export at line 104)
 *
 * Target path: web/src/data/rideState.test.ts (sibling to useCompanion.ts)
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";

// ═══════════════════════════════════════════════════════════════════════════
// REAL IMPORTS — sibling import, same pattern as checklist.test.ts
// ═══════════════════════════════════════════════════════════════════════════
import {
  coerceRide,
  DEFAULT_RIDE,
  emptyTripData,
  normalizeTrip,
  type RideState,
} from "./useCompanion";

// ═══════════════════════════════════════════════════════════════════════════
// TESTS — same assertions as QA-B, now with REAL imports
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-RIDE] default ride state (REAL import)", () => {
  it("matches LEIA example 1 defaults", () => {
    expect(DEFAULT_RIDE).toEqual({
      showStart: "23:45",
      showEnd: "00:20",
      deadline: "00:30",
      walkMin: "20",
      marginMin: "10",
      isPublished: true,
    });
  });

  it("contains NO location/credential data", () => {
    const keys = Object.keys(DEFAULT_RIDE);
    const forbidden = ["lat", "lng", "token", "password", "email", "username", "coordinate"];
    for (const k of keys) {
      for (const f of forbidden) {
        expect(k.toLowerCase()).not.toContain(f);
      }
    }
  });

  it("emptyTripData includes ride defaults", () => {
    const trip = emptyTripData("tomorrowland-brasil-2027");
    expect(trip.ride).toEqual(DEFAULT_RIDE);
  });
});

describe("[FP07-RIDE] coerceRide — valid data round-trip (REAL import)", () => {
  it("valid state passes through unchanged", () => {
    const state: RideState = {
      showStart: "22:00", showEnd: "23:30", deadline: "00:45",
      walkMin: "15", marginMin: "5", isPublished: false,
    };
    expect(coerceRide(state)).toEqual(state);
  });

  it("produces a fresh copy (not shared reference)", () => {
    const a = coerceRide(DEFAULT_RIDE);
    const b = coerceRide(DEFAULT_RIDE);
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });
});

describe("[FP07-RIDE] coerceRide — corrupted/invalid data (REAL import)", () => {
  it("null → defaults", () => expect(coerceRide(null)).toEqual(DEFAULT_RIDE));
  it("undefined → defaults", () => expect(coerceRide(undefined)).toEqual(DEFAULT_RIDE));
  it("string → defaults", () => expect(coerceRide("not an object")).toEqual(DEFAULT_RIDE));
  it("number → defaults", () => expect(coerceRide(42)).toEqual(DEFAULT_RIDE));
  it("empty object → defaults", () => expect(coerceRide({})).toEqual(DEFAULT_RIDE));
  it("array → defaults", () => expect(coerceRide([])).toEqual(DEFAULT_RIDE));
});

describe("[FP07-RIDE] coerceRide — partial state (REAL import)", () => {
  it("only showStart set → rest defaults", () => {
    expect(coerceRide({ showStart: "21:00" })).toEqual({ ...DEFAULT_RIDE, showStart: "21:00" });
  });

  it("only isPublished=false → rest defaults", () => {
    expect(coerceRide({ isPublished: false })).toEqual({ ...DEFAULT_RIDE, isPublished: false });
  });

  it("only walkMin set → rest defaults", () => {
    expect(coerceRide({ walkMin: "30" })).toEqual({ ...DEFAULT_RIDE, walkMin: "30" });
  });
});

describe("[FP07-RIDE] coerceRide — invalid field values (REAL import)", () => {
  it("invalid time 'abc' → default", () => expect(coerceRide({ showStart: "abc" }).showStart).toBe("23:45"));
  it("empty string → default", () => expect(coerceRide({ showStart: "" }).showStart).toBe("23:45"));
  it("time as number → default", () => expect(coerceRide({ showStart: 2345 }).showStart).toBe("23:45"));
  it("negative walkMin → default", () => expect(coerceRide({ walkMin: "-5" }).walkMin).toBe("20"));
  it("decimal walkMin → default", () => expect(coerceRide({ walkMin: "10.5" }).walkMin).toBe("20"));
  it("isPublished: 1 → default true", () => expect(coerceRide({ isPublished: 1 }).isPublished).toBe(true));
  it("isPublished: 'true' → default true", () => expect(coerceRide({ isPublished: "true" }).isPublished).toBe(true));
  it("isPublished: null → default true", () => expect(coerceRide({ isPublished: null }).isPublished).toBe(true));
});

describe("[FP07-RIDE] edition isolation (REAL import)", () => {
  it("two editions coerce independently", () => {
    const br = coerceRide({ showStart: "22:00", walkMin: "25" });
    const be = coerceRide({ showStart: "23:00", walkMin: "15" });
    expect(br.showStart).toBe("22:00");
    expect(be.showStart).toBe("23:00");
    br.showStart = "99:99";
    expect(be.showStart).toBe("23:00");
  });

  it("corrupted in one does not propagate", () => {
    expect(coerceRide("garbage")).toEqual(DEFAULT_RIDE);
    expect(coerceRide({ showStart: "21:00" }).showStart).toBe("21:00");
  });
});

describe("[FP07-RIDE] clearEditionData → fresh ride defaults (REAL import)", () => {
  it("coerceRide(undefined) produces defaults", () => {
    expect(coerceRide(undefined)).toEqual(DEFAULT_RIDE);
  });

  it("custom state then clear → back to defaults", () => {
    const custom = coerceRide({ showStart: "18:00", walkMin: "5", isPublished: false });
    expect(custom.showStart).toBe("18:00");
    const fresh = coerceRide(undefined);
    expect(fresh.showStart).toBe("23:45");
    expect(fresh.isPublished).toBe(true);
  });
});

describe("[FP07-RIDE] additive migration (REAL import)", () => {
  it("old TripData without ride → defaults via normalizeTrip", () => {
    const raw = { passType: "dreamville", checklist: [] };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.ride).toEqual(DEFAULT_RIDE);
  });

  it("old TripData with extra fields → ride still defaults", () => {
    const trip = normalizeTrip({ passType: "hotel", futureField: 42 }, "x");
    expect(trip.ride).toEqual(DEFAULT_RIDE);
  });

  it("existing TripData with ride → ride preserved", () => {
    const raw = {
      passType: "dreamville",
      ride: { showStart: "20:00", showEnd: "21:00", deadline: "22:00", walkMin: "10", marginMin: "5", isPublished: false },
    };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.ride?.showStart).toBe("20:00");
    expect(trip.ride?.isPublished).toBe(false);
  });
});
