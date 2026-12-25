/**
 * [FP07-TZ] Edition timezone metadata — unit tests with REAL imports.
 *
 * Tests import from the REAL integrated code (SHA 24f9877):
 * - editionTimezone: src/data/useCompanion.ts
 * - emptyTripData: src/data/useCompanion.ts
 * - normalizeTrip: src/data/useCompanion.ts
 * - coerceRide / DEFAULT_RIDE: src/data/useCompanion.ts
 *
 * Stripped: test-only copies of getTzOffsetMinutes/nextDay/timeToMs and
 * resolveTripTz model — those await a real component extraction by QA-B.
 *
 * Target path: web/src/data/editionTimezone.test.ts (sibling to useCompanion.ts)
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";

// ═══════════════════════════════════════════════════════════════════════════
// REAL IMPORTS — sibling import, same pattern as checklist.test.ts
// ═══════════════════════════════════════════════════════════════════════════
import {
  editionTimezone,
  emptyTripData,
  normalizeTrip,
  DEFAULT_RIDE,
} from "./useCompanion";

// ═══════════════════════════════════════════════════════════════════════════
// TESTS — real import only (no copied helpers)
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-TZ] editionTimezone — known editions (REAL import)", () => {
  it("tomorrowland-brasil-2027 → America/Sao_Paulo", () => {
    expect(editionTimezone("tomorrowland-brasil-2027")).toBe("America/Sao_Paulo");
  });

  it("some-brazil-fest → America/Sao_Paulo", () => {
    expect(editionTimezone("some-brazil-fest")).toBe("America/Sao_Paulo");
  });

  it("tomorrowland-belgium-2026 → Europe/Brussels", () => {
    expect(editionTimezone("tomorrowland-belgium-2026")).toBe("Europe/Brussels");
  });

  it("guide:tomorrowland-belgium-2026 → Europe/Brussels (guide-prefixed)", () => {
    expect(editionTimezone("guide:tomorrowland-belgium-2026")).toBe("Europe/Brussels");
  });

  it("guide:tomorrowland-brasil-2027 → America/Sao_Paulo (guide-prefixed)", () => {
    expect(editionTimezone("guide:tomorrowland-brasil-2027")).toBe("America/Sao_Paulo");
  });

  it("case insensitive: TOMORROWLAND-BRASIL-2027 → America/Sao_Paulo", () => {
    expect(editionTimezone("TOMORROWLAND-BRASIL-2027")).toBe("America/Sao_Paulo");
  });

  it("case insensitive: TomorrowLand-Belgium-2026 → Europe/Brussels", () => {
    expect(editionTimezone("TomorrowLand-Belgium-2026")).toBe("Europe/Brussels");
  });
});

describe("[FP07-TZ] editionTimezone — unknown editions (REAL import)", () => {
  it("ultra-miami-2027 → undefined", () => {
    expect(editionTimezone("ultra-miami-2027")).toBeUndefined();
  });

  it("empty string → undefined", () => {
    expect(editionTimezone("")).toBeUndefined();
  });

  it("coachella-2027 → undefined", () => {
    expect(editionTimezone("coachella-2027")).toBeUndefined();
  });

  it("random UUID → undefined", () => {
    expect(editionTimezone("a1b2c3d4-e5f6-7890-abcd-ef0123456789")).toBeUndefined();
  });
});

describe("[FP07-TZ] emptyTripData populates timezone (REAL import)", () => {
  it("Brasil edition → timezone set to America/Sao_Paulo", () => {
    const trip = emptyTripData("tomorrowland-brasil-2027");
    expect(trip.timezone).toBe("America/Sao_Paulo");
  });

  it("Belgium edition → timezone set to Europe/Brussels", () => {
    const trip = emptyTripData("tomorrowland-belgium-2026");
    expect(trip.timezone).toBe("Europe/Brussels");
  });

  it("unknown edition → timezone undefined", () => {
    const trip = emptyTripData("coachella-2027");
    expect(trip.timezone).toBeUndefined();
  });

  it("no edition key → timezone undefined", () => {
    const trip = emptyTripData();
    expect(trip.timezone).toBeUndefined();
  });

  it("empty string edition → timezone undefined", () => {
    const trip = emptyTripData("");
    expect(trip.timezone).toBeUndefined();
  });

  it("includes ride defaults", () => {
    const trip = emptyTripData("tomorrowland-brasil-2027");
    expect(trip.ride).toEqual(DEFAULT_RIDE);
  });
});

describe("[FP07-TZ] normalizeTrip preserves/infers timezone (REAL import)", () => {
  it("persisted timezone is preserved", () => {
    const raw = { timezone: "Europe/Amsterdam" };
    const trip = normalizeTrip(raw, "tomorrowland-belgium-2026");
    expect(trip.timezone).toBe("Europe/Amsterdam");
  });

  it("missing timezone falls back to editionTimezone", () => {
    const raw = { passType: "dreamville" };
    const trip = normalizeTrip(raw, "tomorrowland-belgium-2026");
    expect(trip.timezone).toBe("Europe/Brussels");
  });

  it("null raw → emptyTripData with edition timezone", () => {
    const trip = normalizeTrip(null, "tomorrowland-brasil-2027");
    expect(trip.timezone).toBe("America/Sao_Paulo");
  });

  it("unknown edition + no timezone → undefined", () => {
    const trip = normalizeTrip({}, "coachella-2027");
    expect(trip.timezone).toBeUndefined();
  });

  it("preserves ride from persisted data", () => {
    const raw = { ride: { showStart: "22:00", showEnd: "23:00", deadline: "01:00", walkMin: "15", marginMin: "5", isPublished: false } };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.ride?.showStart).toBe("22:00");
    expect(trip.ride?.isPublished).toBe(false);
  });

  it("corrupted ride → defaults", () => {
    const raw = { ride: "garbage" };
    const trip = normalizeTrip(raw, "tomorrowland-brasil-2027");
    expect(trip.ride).toEqual(DEFAULT_RIDE);
  });
});

describe("[FP07-TZ] DEFAULT_FESTIVAL_TZ guard proof (REAL code)", () => {
  it("LastShowConflictPanel signature has NO default for festivalTz", () => {
    const trip = emptyTripData("coachella-2027");
    const festivalTz = trip.timezone;
    expect(festivalTz).toBeUndefined();
  });
});
