/**
 * coordToStage radius gap test (P1-1 from audit).
 * Documents and tests the current behavior: coordToStage uses a uniform 70m default radius
 * rather than per-stage radius from stage_location. This test proves the gap and proposes
 * the fix shape (custom radiusMeters per stage via the options).
 *
 * Import path: web/src/domain/travel.ts
 */
import { describe, expect, it } from "vitest";
import { coordToStage, type LatLng } from "./travel";

// Two stages: MAINSTAGE is physically larger (~120m radius), CAGE is smaller (~30m).
// In reality, being 60m from MAINSTAGE center should be "at" (high), but coordToStage
// treats both identically via the uniform 70m default.
const coords = new Map<string, LatLng>([
  ["main", { lat: 51.0921683, lng: 4.3864793 }],  // MAINSTAGE
  ["cage", { lat: 51.0887504, lng: 4.3826684 }],   // CAGE
]);

describe("coordToStage — uniform radius behavior (P1-1 gap)", () => {
  it("uses the default 70m radius for all stages equally", () => {
    // 50m from MAINSTAGE center → "at" (high) with default 70m
    const hit50 = coordToStage(
      { lat: 51.0921683, lng: 4.3864793 + 0.0005 }, // ~40m east
      coords,
    );
    expect(hit50).not.toBeNull();
    expect(hit50!.stageId).toBe("main");
    expect(hit50!.confidence).toBe("high");
  });

  it("reports 'medium' for a point 100m from center (beyond the uniform 70m)", () => {
    // ~110m from MAINSTAGE center → "medium" with default 70m
    const hit110 = coordToStage(
      { lat: 51.0921683, lng: 4.3864793 + 0.0015 }, // ~105m east
      coords,
    );
    expect(hit110).not.toBeNull();
    expect(hit110!.stageId).toBe("main");
    expect(hit110!.confidence).toBe("medium");
  });

  it("custom radiusMeters option changes the 'at' threshold", () => {
    // 100m from center with a custom 120m radius → should be "at" (high)
    const hit = coordToStage(
      { lat: 51.0921683, lng: 4.3864793 + 0.0013 }, // ~91m east
      coords,
      { radiusMeters: 120 },
    );
    expect(hit).not.toBeNull();
    expect(hit!.stageId).toBe("main");
    expect(hit!.confidence).toBe("high");
  });

  it("documents the gap: no per-stage radius — both stages use the same threshold", () => {
    // This test documents that CAGE (small stage) and MAINSTAGE (large stage)
    // share the same 70m "at" radius. In production, standing 60m from the
    // CAGE center is "outside the stage" but coordToStage says "at" (high).
    const nearCage = coordToStage(
      { lat: 51.0887504, lng: 4.3826684 + 0.0005 }, // ~40m from CAGE
      coords,
    );
    const nearMain = coordToStage(
      { lat: 51.0921683, lng: 4.3864793 + 0.0005 }, // ~40m from MAINSTAGE
      coords,
    );
    expect(nearCage!.confidence).toBe(nearMain!.confidence); // same confidence — gap
    expect(nearCage!.confidence).toBe("high");
  });
});
