/**
 * Transform contract tests (P1 gap from audit).
 * Verifies the data contract between AdminMapEditorScreen (producer) and MapView (consumer).
 * The admin builds a MapTransformDoc; the MapView loads it and feeds it to geoToSvg/presencePins.
 * These tests ensure the doc shape stays valid through the save→load→render cycle.
 *
 * Import path: web/src/map/transform.ts (sibling test, complements transform.test.ts)
 */
import { describe, expect, it } from "vitest";
import {
  fitAffine,
  geoToSvg,
  svgToGeo,
  metersBetween,
  nearestStage,
  coarseLabel,
  type Affine,
  type StageGeo,
  type MapTransform,
} from "./transform";

// A realistic TML-like affine and stage set, mirroring what the admin editor produces.
const AFFINE: Affine = { a: 66789.5, b: 0, c: -292218.5, d: 2.79, e: -106339.4, f: 5433593.1 };

const TML_STAGES: StageGeo[] = [
  { name: "MAINSTAGE", lng: 4.3864793, lat: 51.0921683, matched: true },
  { name: "FREEDOM BY BUD", lng: 4.3789244, lat: 51.0870526, matched: true },
  { name: "CORE", lng: 4.3843939, lat: 51.0894224, matched: true },
  { name: "ATMOSPHERE", lng: 4.3835463, lat: 51.0899042, matched: true },
];

// ── Affine contract ───────────────────────────────────────────────────────

describe("affine contract — admin editor → MapView", () => {
  it("geoToSvg places all TML stages within the canvas bounds (1000×1291)", () => {
    for (const s of TML_STAGES) {
      const [x, y] = geoToSvg(AFFINE, s.lng, s.lat);
      expect(x, `${s.name} x`).toBeGreaterThan(0);
      expect(x, `${s.name} x`).toBeLessThan(1000);
      expect(y, `${s.name} y`).toBeGreaterThan(0);
      expect(y, `${s.name} y`).toBeLessThan(1291);
    }
  });

  it("stages are separated by meaningful pixel distances (not collapsed)", () => {
    const main = geoToSvg(AFFINE, TML_STAGES[0]!.lng, TML_STAGES[0]!.lat);
    const freedom = geoToSvg(AFFINE, TML_STAGES[1]!.lng, TML_STAGES[1]!.lat);
    const dist = Math.hypot(main[0] - freedom[0], main[1] - freedom[1]);
    expect(dist).toBeGreaterThan(50); // should be hundreds of pixels apart
  });

  it("svgToGeo round-trips every stage's coordinates", () => {
    for (const s of TML_STAGES) {
      const [x, y] = geoToSvg(AFFINE, s.lng, s.lat);
      const back = svgToGeo(AFFINE, x, y);
      expect(back).not.toBeNull();
      expect(back![0]).toBeCloseTo(s.lng, 5);
      expect(back![1]).toBeCloseTo(s.lat, 5);
    }
  });
});

// ── BBox contract ─────────────────────────────────────────────────────────

describe("bbox contract — admin save → out-of-venue detection", () => {
  it("computed bbox from placed stages covers all stages", () => {
    const lngs = TML_STAGES.map((s) => s.lng);
    const lats = TML_STAGES.map((s) => s.lat);
    const bbox = {
      west: Math.min(...lngs),
      east: Math.max(...lngs),
      south: Math.min(...lats),
      north: Math.max(...lats),
    };
    for (const s of TML_STAGES) {
      expect(s.lng).toBeGreaterThanOrEqual(bbox.west);
      expect(s.lng).toBeLessThanOrEqual(bbox.east);
      expect(s.lat).toBeGreaterThanOrEqual(bbox.south);
      expect(s.lat).toBeLessThanOrEqual(bbox.north);
    }
  });

  it("bbox is not degenerate (has non-zero area)", () => {
    const lngs = TML_STAGES.map((s) => s.lng);
    const lats = TML_STAGES.map((s) => s.lat);
    const bbox = {
      west: Math.min(...lngs),
      east: Math.max(...lngs),
      south: Math.min(...lats),
      north: Math.max(...lats),
    };
    expect(bbox.east - bbox.west).toBeGreaterThan(0.001);
    expect(bbox.north - bbox.south).toBeGreaterThan(0.001);
  });
});

// ── nearestStage / coarseLabel contract ───────────────────────────────────

describe("nearestStage / coarseLabel — coord→stage resolution", () => {
  it("resolves a point right at a stage as 'at <stage>'", () => {
    const label = coarseLabel(TML_STAGES, 4.3864793, 51.0921683);
    expect(label).toBe("at MAINSTAGE");
  });

  it("resolves a point close but not on a stage as 'near <stage>'", () => {
    // ~100m from MAINSTAGE
    const label = coarseLabel(TML_STAGES, 4.388, 51.092);
    expect(label).toMatch(/near/);
  });

  it("nearestStage returns the closest stage with correct distance", () => {
    const hit = nearestStage(TML_STAGES, 4.3864793, 51.0921683);
    expect(hit).not.toBeNull();
    expect(hit!.stage.name).toBe("MAINSTAGE");
    expect(hit!.meters).toBeLessThan(1); // exact same coordinate
  });

  it("returns 'somewhere' for an empty stage list", () => {
    expect(coarseLabel([], 4.0, 51.0)).toBe("somewhere");
  });

  it("metersBetween reports a sane distance between adjacent TML stages", () => {
    const main = TML_STAGES.find((s) => s.name === "MAINSTAGE")!;
    const core = TML_STAGES.find((s) => s.name === "CORE")!;
    const dist = metersBetween(main.lng, main.lat, core.lng, core.lat);
    expect(dist).toBeGreaterThan(100);
    expect(dist).toBeLessThan(600);
  });
});

// ── MapTransform shape integrity ──────────────────────────────────────────

describe("MapTransform shape integrity", () => {
  const doc: MapTransform = {
    festival: "tomorrowland-deschorre",
    venue: "De Schorre",
    canvas: { width: 1000, height: 1291 },
    bbox: { west: 4.3756, east: 4.3897, south: 51.0849, north: 51.0964 },
    affine: AFFINE,
    stages: TML_STAGES,
    source: "OpenStreetMap contributors (ODbL)",
  };

  it("has all required fields with correct types", () => {
    expect(typeof doc.festival).toBe("string");
    expect(typeof doc.venue).toBe("string");
    expect(doc.canvas.width).toBeGreaterThan(0);
    expect(doc.canvas.height).toBeGreaterThan(0);
    expect(doc.stages.length).toBeGreaterThan(0);
    expect(typeof doc.source).toBe("string");
  });

  it("every stage has name + matched + valid coordinates", () => {
    for (const s of doc.stages) {
      expect(s.name).toBeTruthy();
      expect(typeof s.matched).toBe("boolean");
      expect(Number.isFinite(s.lng)).toBe(true);
      expect(Number.isFinite(s.lat)).toBe(true);
    }
  });

  it("affine has all 6 coefficients as finite numbers", () => {
    for (const k of ["a", "b", "c", "d", "e", "f"] as const) {
      expect(Number.isFinite(doc.affine[k]), `affine.${k}`).toBe(true);
    }
  });
});
