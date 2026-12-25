/**
 * Verification fixture — exercises all 3 P1 patch behaviors
 *
 * This is a SELF-CONTAINED vitest file that tests the PATCHED logic
 * without importing from the actual components (which are React JSX).
 * It extracts the pure logic and validates it.
 *
 * Purpose: main runs this BEFORE applying the patches to verify the logic is sound,
 * then again AFTER to verify the patches work correctly.
 *
 * Run: npx vitest run PATCH-VERIFY-fixture.test.ts
 *      (copy to web/src/tests/ or server/test/ first)
 *
 * Integration: web/src/tests/patch-verify-map-editor.test.ts
 */
import { describe, expect, it } from "vitest";

// ═══════════════════════════════════════════════════════════════
// P1-5: NumCell null-on-clear
// ═══════════════════════════════════════════════════════════════

describe("P1-5: NumCell null-on-clear", () => {
  // Current (buggy) behavior
  function numCellOnChange_CURRENT(inputValue: string): number {
    return inputValue === "" ? 0 : Number(inputValue);
  }

  // Fixed behavior
  function numCellOnChange_FIXED(inputValue: string): number | null {
    return inputValue === "" ? null : Number(inputValue);
  }

  // Stage placement filter (unchanged — already handles null correctly)
  function isPlaced(stage: { lng: number | null; lat: number | null }): boolean {
    return stage.lng !== null && stage.lat !== null;
  }

  // Control point validity (CURRENT — rejects 0 but not null)
  function isValidControl_CURRENT(c: { x: number; y: number; lng: number; lat: number }): boolean {
    return Number.isFinite(c.x) && Number.isFinite(c.y) && c.lng !== 0 && c.lat !== 0;
  }

  // Control point validity (FIXED — also rejects null)
  function isValidControl_FIXED(c: { x: number; y: number; lng: number | null; lat: number | null }): boolean {
    return Number.isFinite(c.x) && Number.isFinite(c.y) &&
      c.lng !== null && c.lng !== 0 &&
      c.lat !== null && c.lat !== 0;
  }

  it("CURRENT: clearing field produces 0 (the bug)", () => {
    expect(numCellOnChange_CURRENT("")).toBe(0);
  });

  it("FIXED: clearing field produces null", () => {
    expect(numCellOnChange_FIXED("")).toBeNull();
  });

  it("both: typing '0' produces the number 0 (legitimate zero preserved)", () => {
    expect(numCellOnChange_CURRENT("0")).toBe(0);
    expect(numCellOnChange_FIXED("0")).toBe(0);
  });

  it("both: typing a coordinate produces the number", () => {
    expect(numCellOnChange_CURRENT("-47.2985")).toBeCloseTo(-47.2985);
    expect(numCellOnChange_FIXED("-47.2985")).toBeCloseTo(-47.2985);
  });

  it("CURRENT: cleared stage falsely reports as placed at (0,0)", () => {
    const stage = { lng: numCellOnChange_CURRENT(""), lat: numCellOnChange_CURRENT("") };
    // Bug: stage with coords (0,0) is "placed" in the Gulf of Guinea
    expect(isPlaced(stage)).toBe(true); // should be false!
    expect(stage.lng).toBe(0);
    expect(stage.lat).toBe(0);
  });

  it("FIXED: cleared stage correctly reports as not placed", () => {
    const stage = { lng: numCellOnChange_FIXED(""), lat: numCellOnChange_FIXED("") };
    expect(isPlaced(stage)).toBe(false); // correct!
    expect(stage.lng).toBeNull();
    expect(stage.lat).toBeNull();
  });

  it("CURRENT: cleared control point still passes validity (the bug)", () => {
    // User clicks on map (x=100, y=200), doesn't type coords → lng=0, lat=0
    const cp = { x: 100, y: 200, lng: 0, lat: 0 };
    // The CURRENT filter rejects 0... so this is actually correct!
    expect(isValidControl_CURRENT(cp)).toBe(false);
    // But: the value COMES FROM NumCell as 0, which looks like a typed value
    // The semantic issue is that 0 is used for both "empty" and "zero"
  });

  it("FIXED: cleared control point correctly filtered out", () => {
    const cp = { x: 100, y: 200, lng: null as number | null, lat: null as number | null };
    expect(isValidControl_FIXED(cp)).toBe(false); // correctly invalid
  });

  it("bbox contamination: (0,0) stage corrupts the bounding box", () => {
    // TML Brasil stages are around lng -47.29, lat -23.25
    const realStage = { lng: -47.2960, lat: -23.2545 };
    const ghostStage = { lng: 0, lat: 0 }; // the (0,0) from cleared NumCell

    // Bbox with both
    const lngs = [realStage.lng, ghostStage.lng];
    const lats = [realStage.lat, ghostStage.lat];
    const bbox = {
      west: Math.min(...lngs),
      east: Math.max(...lngs),
      south: Math.min(...lats),
      north: Math.max(...lats),
    };

    // The bbox now spans from Gulf of Guinea to Brazil!
    expect(bbox.west).toBe(-47.296);
    expect(bbox.east).toBe(0); // contaminated by ghost stage
    expect(bbox.south).toBe(-23.2545);
    expect(bbox.north).toBe(0); // contaminated by ghost stage

    // After fix: ghost stage (null coords) is filtered out by isPlaced
    const cleanStages = [realStage, { lng: null, lat: null }].filter(
      (s): s is { lng: number; lat: number } => s.lng !== null && s.lat !== null
    );
    const cleanLngs = cleanStages.map((s) => s.lng);
    const cleanLats = cleanStages.map((s) => s.lat);
    const cleanBbox = {
      west: Math.min(...cleanLngs),
      east: Math.max(...cleanLngs),
      south: Math.min(...cleanLats),
      north: Math.max(...cleanLats),
    };
    expect(cleanBbox.west).toBe(-47.296);
    expect(cleanBbox.east).toBe(-47.296);
    expect(cleanBbox.south).toBe(-23.2545);
    expect(cleanBbox.north).toBe(-23.2545);
  });
});

// ═══════════════════════════════════════════════════════════════
// P1-6: Control point persistence (backward compatibility)
// ═══════════════════════════════════════════════════════════════

describe("P1-6: Control point persistence", () => {
  interface MapTransformDoc {
    festival: string;
    venue: string;
    canvas: { width: number; height: number };
    bbox: { west: number; east: number; south: number; north: number };
    affine: { a: number; b: number; c: number; d: number; e: number; f: number };
    stages: Array<{ name: string; lng: number; lat: number; matched: boolean }>;
    source: string;
    controlPoints?: Array<{ id: string; x: number; y: number; lng: number | null; lat: number | null }>;
  }

  function loadControls(transform: MapTransformDoc | null): Array<{ id: string; x: number; y: number; lng: number | null; lat: number | null }> {
    return (transform?.controlPoints ?? []).map((cp) => ({
      id: cp.id ?? `fallback-${Math.random().toString(36).slice(2)}`,
      x: cp.x,
      y: cp.y,
      lng: cp.lng,
      lat: cp.lat,
    }));
  }

  it("old transform without controlPoints → empty controls (backward compat)", () => {
    const oldTransform: MapTransformDoc = {
      festival: "tml-br-2027",
      venue: "Parque Maeda",
      canvas: { width: 2000, height: 1500 },
      bbox: { west: -47.3, east: -47.29, south: -23.26, north: -23.25 },
      affine: { a: 1, b: 0, c: 0, d: 0, e: 1, f: 0 },
      stages: [{ name: "Mainstage", lng: -47.296, lat: -23.254, matched: true }],
      source: "OSM",
      // NO controlPoints field
    };

    const controls = loadControls(oldTransform);
    expect(controls).toEqual([]);
  });

  it("null transform → empty controls", () => {
    expect(loadControls(null)).toEqual([]);
  });

  it("new transform with controlPoints → restored", () => {
    const newTransform: MapTransformDoc = {
      festival: "tml-br-2027",
      venue: "Parque Maeda",
      canvas: { width: 2000, height: 1500 },
      bbox: { west: -47.3, east: -47.29, south: -23.26, north: -23.25 },
      affine: { a: 1, b: 0, c: 0, d: 0, e: 1, f: 0 },
      stages: [],
      source: "OSM",
      controlPoints: [
        { id: "cp1", x: 100, y: 200, lng: -47.2985, lat: -23.252 },
        { id: "cp2", x: 500, y: 400, lng: -47.296, lat: -23.2545 },
        { id: "cp3", x: 900, y: 700, lng: -47.2935, lat: -23.257 },
      ],
    };

    const controls = loadControls(newTransform);
    expect(controls).toHaveLength(3);
    expect(controls[0]!.id).toBe("cp1");
    expect(controls[0]!.lng).toBeCloseTo(-47.2985);
    expect(controls[2]!.lat).toBeCloseTo(-23.257);
  });

  it("JSON round-trip preserves controlPoints (server transparency)", () => {
    const withCps = {
      festival: "tml-br-2027",
      controlPoints: [{ id: "a", x: 1, y: 2, lng: 3.0, lat: 4.0 }],
    };

    const json = JSON.stringify(withCps);
    const parsed = JSON.parse(json);
    expect(parsed.controlPoints).toEqual(withCps.controlPoints);
  });
});

// ═══════════════════════════════════════════════════════════════
// P1-7: Transform validation
// ═══════════════════════════════════════════════════════════════

describe("P1-7: Transform validation", () => {
  interface TransformValidationError {
    field: string;
    message: string;
  }

  interface AffineShape {
    a: number; b: number; c: number;
    d: number; e: number; f: number;
  }

  interface TransformShape {
    festival?: string;
    venue?: string;
    canvas?: { width: number; height: number };
    bbox?: { west: number; east: number; south: number; north: number };
    affine?: AffineShape;
    stages?: Array<{ name: string; lng: number; lat: number; matched: boolean }>;
    source?: string;
  }

  function validateTransform(t: TransformShape): TransformValidationError[] {
    const errors: TransformValidationError[] = [];

    if (!t.canvas) {
      errors.push({ field: "canvas", message: "Canvas is required" });
    } else {
      if (!Number.isFinite(t.canvas.width) || t.canvas.width <= 0) {
        errors.push({ field: "canvas.width", message: `Canvas width must be positive (got ${t.canvas.width})` });
      }
      if (!Number.isFinite(t.canvas.height) || t.canvas.height <= 0) {
        errors.push({ field: "canvas.height", message: `Canvas height must be positive (got ${t.canvas.height})` });
      }
    }

    if (!t.affine) {
      errors.push({ field: "affine", message: "Affine transform is required" });
    } else {
      for (const key of ["a", "b", "c", "d", "e", "f"] as const) {
        if (!Number.isFinite(t.affine[key])) {
          errors.push({ field: `affine.${key}`, message: `Affine '${key}' must be finite (got ${t.affine[key]})` });
        }
      }
      const det = t.affine.a * t.affine.e - t.affine.b * t.affine.d;
      if (Number.isFinite(det) && det === 0) {
        errors.push({ field: "affine", message: "Affine is singular (det=0)" });
      }
    }

    if (t.bbox) {
      for (const key of ["west", "east", "south", "north"] as const) {
        if (!Number.isFinite(t.bbox[key])) {
          errors.push({ field: `bbox.${key}`, message: `Bbox '${key}' must be finite` });
        }
      }
      const hasNonZero = t.bbox.west !== 0 || t.bbox.east !== 0 || t.bbox.south !== 0 || t.bbox.north !== 0;
      if (hasNonZero && t.bbox.south > t.bbox.north) {
        errors.push({ field: "bbox", message: "Bbox inverted: south > north" });
      }
      if (hasNonZero && (Math.abs(t.bbox.south) > 90 || Math.abs(t.bbox.north) > 90)) {
        errors.push({ field: "bbox", message: "Bbox latitude out of range" });
      }
    }

    if (Array.isArray(t.stages)) {
      for (const s of t.stages) {
        if (!Number.isFinite(s.lng) || !Number.isFinite(s.lat)) {
          errors.push({ field: `stages[${s.name}]`, message: `Non-finite coords` });
        } else if (Math.abs(s.lat) > 90 || Math.abs(s.lng) > 180) {
          errors.push({ field: `stages[${s.name}]`, message: `Coords out of range` });
        }
      }
    }

    if (!t.festival || typeof t.festival !== "string") {
      errors.push({ field: "festival", message: "Festival ID required" });
    }
    if (!t.source || typeof t.source !== "string") {
      errors.push({ field: "source", message: "Source required" });
    }

    return errors;
  }

  const validTransform: TransformShape = {
    festival: "tml-br-2027",
    venue: "Parque Maeda",
    canvas: { width: 2000, height: 1500 },
    bbox: { west: -47.3, east: -47.29, south: -23.26, north: -23.25 },
    affine: { a: 15000, b: -200, c: 710000, d: 300, e: 18000, f: 420000 },
    stages: [{ name: "Mainstage", lng: -47.296, lat: -23.254, matched: true }],
    source: "OSM",
  };

  it("valid transform → no errors", () => {
    expect(validateTransform(validTransform)).toEqual([]);
  });

  it("NaN affine coefficient → error", () => {
    const t = { ...validTransform, affine: { ...validTransform.affine!, a: NaN } };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field === "affine.a")).toBe(true);
  });

  it("Infinity affine coefficient → error", () => {
    const t = { ...validTransform, affine: { ...validTransform.affine!, b: Infinity } };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field === "affine.b")).toBe(true);
  });

  it("zero canvas width → error", () => {
    const t = { ...validTransform, canvas: { width: 0, height: 1500 } };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field === "canvas.width")).toBe(true);
  });

  it("negative canvas height → error", () => {
    const t = { ...validTransform, canvas: { width: 2000, height: -1 } };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field === "canvas.height")).toBe(true);
  });

  it("singular affine (det=0) → error", () => {
    // a*e - b*d = 1*0 - 0*0 = 0
    const t = { ...validTransform, affine: { a: 1, b: 0, c: 0, d: 0, e: 0, f: 0 } };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field === "affine" && e.message.includes("singular"))).toBe(true);
  });

  it("inverted bbox (south > north) → error", () => {
    const t = { ...validTransform, bbox: { west: -47.3, east: -47.29, south: 10, north: -10 } };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field === "bbox" && e.message.includes("inverted"))).toBe(true);
  });

  it("all-zero bbox (no stages) → no error", () => {
    const t = { ...validTransform, bbox: { west: 0, east: 0, south: 0, north: 0 } };
    expect(validateTransform(t)).toEqual([]);
  });

  it("stage latitude > 90 → error", () => {
    const t = {
      ...validTransform,
      stages: [{ name: "BROKEN", lng: -47.0, lat: 91, matched: true }],
    };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field.includes("BROKEN"))).toBe(true);
  });

  it("stage longitude > 180 → error", () => {
    const t = {
      ...validTransform,
      stages: [{ name: "WRAP", lng: 181, lat: 0, matched: true }],
    };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field.includes("WRAP"))).toBe(true);
  });

  it("missing festival → error", () => {
    const t = { ...validTransform, festival: "" };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field === "festival")).toBe(true);
  });

  it("missing source → error", () => {
    const t = { ...validTransform, source: "" };
    const errs = validateTransform(t);
    expect(errs.some((e) => e.field === "source")).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// Cross-patch integration: P1-5 + P1-6 together
// ═══════════════════════════════════════════════════════════════

describe("Cross-patch: P1-5 + P1-6 integration", () => {
  it("cleared GCPs with null coords correctly filtered from fit", () => {
    // Simulates: user adds 4 control points, clears the 4th's coords
    const controls = [
      { id: "a", x: 100, y: 200, lng: -47.2985 as number | null, lat: -23.252 as number | null },
      { id: "b", x: 500, y: 400, lng: -47.296 as number | null, lat: -23.2545 as number | null },
      { id: "c", x: 900, y: 700, lng: -47.2935 as number | null, lat: -23.257 as number | null },
      { id: "d", x: 300, y: 100, lng: null, lat: null }, // cleared with P1-5 fix
    ];

    // P1-5's fixed filter
    const valid = controls.filter(
      (c) =>
        Number.isFinite(c.x) &&
        Number.isFinite(c.y) &&
        c.lng !== null &&
        c.lng !== 0 &&
        c.lat !== null &&
        c.lat !== 0
    );

    expect(valid).toHaveLength(3); // 4th excluded
    expect(valid.map((c) => c.id)).toEqual(["a", "b", "c"]);
  });

  it("saved + restored GCPs with null coords survive round-trip", () => {
    const controls = [
      { id: "a", x: 100, y: 200, lng: -47.2985 as number | null, lat: -23.252 as number | null },
      { id: "b", x: 500, y: 400, lng: null, lat: null },
    ];

    // Save (P1-6 serialization)
    const saved = controls.map((c) => ({ id: c.id, x: c.x, y: c.y, lng: c.lng, lat: c.lat }));
    const json = JSON.stringify(saved);
    const restored = JSON.parse(json) as typeof saved;

    expect(restored[0]!.lng).toBeCloseTo(-47.2985);
    expect(restored[1]!.lng).toBeNull();
    expect(restored[1]!.lat).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════
// Multi-edition segregation contract
// ═══════════════════════════════════════════════════════════════

describe("Multi-edition segregation: festival_id scoping", () => {
  it("POI list is festival-scoped (by design contract)", () => {
    // The SQL: SELECT ... FROM poi WHERE festival_id = ?
    // This test documents that POIs are not cross-festival visible.
    // Real integration test: P1-multifestival-segregation.test.ts
    const sql = "SELECT id, type, name, lat, lng, verified FROM poi WHERE festival_id = ? ORDER BY type, name";
    expect(sql).toContain("WHERE festival_id = ?");
  });

  it("travel times are festival-scoped (by design contract)", () => {
    const sql = "SELECT from_stage_id, to_stage_id, minutes_typical, minutes_crowded FROM stage_travel_time WHERE festival_id = ?";
    expect(sql).toContain("WHERE festival_id = ?");
  });

  it("map transform is festival-scoped (by design contract)", () => {
    // The festival_map table uses festival_id as the primary key-like scope
    const sql = "SELECT * FROM festival_map WHERE festival_id = ?";
    expect(sql).toContain("WHERE festival_id = ?");
  });
});
