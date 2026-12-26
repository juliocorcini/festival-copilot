/**
 * Admin map/POI/travel-time integration tests (D1-local via sql.js).
 *
 * Tests the REAL repo functions against a local SQLite database:
 * - Map transform save/load round-trip + revision auto-bump
 * - POI replace-set + festival scoping + validation
 * - Travel time replace-set + directed pairs + dedup
 * - Cross-festival isolation (Belgium ≠ Brasil)
 *
 * NO production mutation. NO remote D1 calls.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import { getFestivalMap, upsertFestivalMap, type FestivalMapInput } from "../src/api/repo";
import { listPois, readPoiInputs, replacePois } from "../src/api/poiRepo";
import { listTravelTimes, readTravelTimeInputs, replaceTravelTimes } from "../src/api/travelTimeRepo";
import { validateMapTransform } from "../src/api/admin";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_SQL = fs.readdirSync(path.join(__dirname, "../migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => fs.readFileSync(path.join(__dirname, "../migrations", f), "utf-8"))
  .join("\n");

const FEST_BE = "fest_tl_be";
const FEST_BR = "fest_tl_br";
const T0 = "2026-07-18T14:00:00Z";

let d1: D1Database;
let seq = 0;
const nextId = () => `test-${++seq}`;

async function freshDb(): Promise<D1Database> {
  const db = await createSqliteDb(SCHEMA_SQL);
  const local = makeD1(db);
  // Create both festivals
  await local.prepare(`INSERT INTO festival (id, name, slug, timezone, created_at_utc)
    VALUES (?, 'TML BE', 'tml-be', 'Europe/Brussels', ?)`).bind(FEST_BE, T0).run();
  await local.prepare(`INSERT INTO festival (id, name, slug, timezone, created_at_utc)
    VALUES (?, 'TML BR', 'tml-br', 'America/Sao_Paulo', ?)`).bind(FEST_BR, T0).run();
  // Create stages for Belgium (needed for travel-time FK)
  for (const name of ["MAINSTAGE", "FREEDOM", "CAGE"]) {
    await local.prepare(`INSERT INTO stage (id, festival_id, source_stage_id, name, sort_order)
      VALUES (?, ?, ?, ?, 0)`).bind(`stage-${name.toLowerCase()}`, FEST_BE, `src-${name.toLowerCase()}`, name).run();
  }
  return local;
}

beforeEach(async () => {
  seq = 0;
  d1 = await freshDb();
});

// ═══════════════════════════════════════════════════════════════
// Map transform save/load
// ═══════════════════════════════════════════════════════════════

const validTransform: FestivalMapInput = {
  assetSlug: "tomorrowland-deschorre",
  baseNightKey: "/maps/tomorrowland-deschorre.webp",
  baseDayKey: "/maps/tomorrowland-deschorre-day.webp",
  transform: {
    festival: "tomorrowland-belgium-2026",
    venue: "De Schorre",
    canvas: { width: 1000, height: 1291 },
    bbox: { west: 4.3789, east: 4.3856, south: 51.0871, north: 51.0944 },
    affine: { a: 66789, b: 0, c: -292218, d: 2.8, e: -106339, f: 5433593 },
    stages: [{ name: "MAINSTAGE", lng: 4.3856, lat: 51.0918, matched: true }],
    source: "OSM",
  } as any,
  revision: 1,
};

describe("Map transform — save/load round-trip", () => {
  it("saves and retrieves a map transform", async () => {
    await upsertFestivalMap(d1, FEST_BE, validTransform, T0);
    const map = await getFestivalMap(d1, FEST_BE);
    expect(map).not.toBeNull();
    expect(map!.festivalId).toBe(FEST_BE);
    expect(map!.assetSlug).toBe("tomorrowland-deschorre");
    // baseNightUrl/baseDayUrl are derived from stored keys via assetUrl()
    expect(map!.baseNightUrl).toContain("tomorrowland-deschorre");
    expect(map!.baseDayUrl).toContain("tomorrowland-deschorre-day");
    expect(map!.revision).toBe(1);
    expect(map!.transform.stages).toHaveLength(1);
    expect(map!.transform.stages[0].name).toBe("MAINSTAGE");
  });

  it("upsert overwrites existing map (revision bump)", async () => {
    await upsertFestivalMap(d1, FEST_BE, validTransform, T0);
    const updated = { ...validTransform, revision: 5 };
    await upsertFestivalMap(d1, FEST_BE, updated, T0);
    const map = await getFestivalMap(d1, FEST_BE);
    expect(map!.revision).toBe(5);
  });

  it("returns null for festival without map", async () => {
    const map = await getFestivalMap(d1, FEST_BR);
    expect(map).toBeNull();
  });

  it("controlPoints survive round-trip", async () => {
    const withCps = {
      ...validTransform,
      transform: {
        ...validTransform.transform,
        controlPoints: [
          { id: "cp1", x: 100, y: 200, lng: 4.385, lat: 51.091 },
          { id: "cp2", x: 500, y: 400, lng: 4.383, lat: 51.089 },
        ],
      },
    };
    await upsertFestivalMap(d1, FEST_BE, withCps, T0);
    const map = await getFestivalMap(d1, FEST_BE);
    expect(map!.transform.controlPoints).toHaveLength(2);
    expect(map!.transform.controlPoints![0].id).toBe("cp1");
  });
});

// ═══════════════════════════════════════════════════════════════
// Transform validation
// ═══════════════════════════════════════════════════════════════

describe("Map transform — server-side validation", () => {
  it("valid transform passes", () => {
    const errors = validateMapTransform(validTransform.transform as any);
    expect(errors).toEqual([]);
  });

  it("NaN affine rejected", () => {
    const bad = { ...validTransform.transform, affine: { ...validTransform.transform.affine, a: NaN } } as any;
    const errors = validateMapTransform(bad);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some(e => e.field.includes("affine"))).toBe(true);
  });

  it("singular affine rejected (det = 0)", () => {
    // a*e - b*d = 1*0 - 0*0 = 0
    const bad = { ...validTransform.transform, affine: { a: 1, b: 0, c: 0, d: 0, e: 0, f: 0 } } as any;
    const errors = validateMapTransform(bad);
    expect(errors.some(e => e.message.toLowerCase().includes("singular"))).toBe(true);
  });

  it("inverted bbox rejected (south > north)", () => {
    const bad = { ...validTransform.transform, bbox: { west: 4.37, east: 4.39, south: 52, north: 51 } } as any;
    const errors = validateMapTransform(bad);
    expect(errors.some(e => e.message.toLowerCase().includes("invert"))).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// POI CRUD
// ═══════════════════════════════════════════════════════════════

describe("POI — replace-set + scoping", () => {
  it("saves and retrieves POIs", async () => {
    const inputs = readPoiInputs({
      pois: [
        { type: "toilet", name: "Main toilet", lng: 4.385, lat: 51.091, verified: true },
        { type: "water", name: null, lng: 4.383, lat: 51.089, verified: false },
      ],
    });
    expect(inputs).toHaveLength(2);
    const count = await replacePois(d1, FEST_BE, inputs, nextId);
    expect(count).toBe(2);
    const pois = await listPois(d1, FEST_BE);
    expect(pois).toHaveLength(2);
    expect(pois.find(p => p.type === "toilet")!.name).toBe("Main toilet");
  });

  it("replace-set deletes old POIs", async () => {
    const first = readPoiInputs({ pois: [{ type: "toilet", lng: 4.385, lat: 51.091, verified: false }] });
    await replacePois(d1, FEST_BE, first, nextId);
    const second = readPoiInputs({ pois: [{ type: "food", lng: 4.384, lat: 51.090, verified: true }] });
    await replacePois(d1, FEST_BE, second, nextId);
    const pois = await listPois(d1, FEST_BE);
    expect(pois).toHaveLength(1);
    expect(pois[0].type).toBe("food");
  });

  it("POIs are festival-scoped (Belgium ≠ Brasil)", async () => {
    const bePois = readPoiInputs({ pois: [{ type: "toilet", lng: 4.385, lat: 51.091, verified: false }] });
    await replacePois(d1, FEST_BE, bePois, nextId);
    const brPois = readPoiInputs({ pois: [{ type: "medical", lng: -47.29, lat: -23.25, verified: true }] });
    await replacePois(d1, FEST_BR, brPois, nextId);

    expect(await listPois(d1, FEST_BE)).toHaveLength(1);
    expect(await listPois(d1, FEST_BR)).toHaveLength(1);
    expect((await listPois(d1, FEST_BE))[0].type).toBe("toilet");
    expect((await listPois(d1, FEST_BR))[0].type).toBe("medical");
  });

  it("readPoiInputs drops invalid entries", () => {
    const inputs = readPoiInputs({
      pois: [
        { type: "toilet", lng: 4.385, lat: 51.091, verified: false },   // valid
        { type: "invalid_type", lng: 4.385, lat: 51.091, verified: false }, // bad type
        { type: "food", lng: NaN, lat: 51.091, verified: false },        // bad lng
        { type: "water", lng: 4.385, lat: Infinity, verified: false },   // bad lat
      ],
    });
    expect(inputs).toHaveLength(1);
    expect(inputs[0].type).toBe("toilet");
  });

  it("empty pois array clears all POIs", async () => {
    await replacePois(d1, FEST_BE, readPoiInputs({ pois: [{ type: "toilet", lng: 4.385, lat: 51.091, verified: false }] }), nextId);
    expect(await listPois(d1, FEST_BE)).toHaveLength(1);
    await replacePois(d1, FEST_BE, [], nextId);
    expect(await listPois(d1, FEST_BE)).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════
// Travel time CRUD
// ═══════════════════════════════════════════════════════════════

describe("Travel time — replace-set + directed pairs", () => {
  it("saves and retrieves travel times", async () => {
    const inputs = readTravelTimeInputs({
      times: [
        { fromStageId: "stage-mainstage", toStageId: "stage-freedom", minutesTypical: 12, minutesCrowded: 18 },
        { fromStageId: "stage-freedom", toStageId: "stage-mainstage", minutesTypical: 10, minutesCrowded: null },
      ],
    });
    expect(inputs).toHaveLength(2);
    const count = await replaceTravelTimes(d1, FEST_BE, inputs, nextId);
    expect(count).toBe(2);
    const times = await listTravelTimes(d1, FEST_BE);
    expect(times).toHaveLength(2);

    const ab = times.find(t => t.fromStageId === "stage-mainstage" && t.toStageId === "stage-freedom");
    expect(ab!.minutesTypical).toBe(12);
    expect(ab!.minutesCrowded).toBe(18);

    const ba = times.find(t => t.fromStageId === "stage-freedom" && t.toStageId === "stage-mainstage");
    expect(ba!.minutesTypical).toBe(10);
    expect(ba!.minutesCrowded).toBeNull();
  });

  it("directed pairs preserved (A→B ≠ B→A)", async () => {
    const inputs = readTravelTimeInputs({
      times: [
        { fromStageId: "stage-mainstage", toStageId: "stage-cage", minutesTypical: 8 },
        { fromStageId: "stage-cage", toStageId: "stage-mainstage", minutesTypical: 15 },
      ],
    });
    const count = await replaceTravelTimes(d1, FEST_BE, inputs, nextId);
    expect(count).toBe(2);
    const times = await listTravelTimes(d1, FEST_BE);
    const ab = times.find(t => t.fromStageId === "stage-mainstage" && t.toStageId === "stage-cage");
    const ba = times.find(t => t.fromStageId === "stage-cage" && t.toStageId === "stage-mainstage");
    expect(ab!.minutesTypical).toBe(8);
    expect(ba!.minutesTypical).toBe(15);
  });

  it("readTravelTimeInputs dedupes same-direction pair (last wins)", () => {
    const inputs = readTravelTimeInputs({
      times: [
        { fromStageId: "stage-mainstage", toStageId: "stage-freedom", minutesTypical: 10 },
        { fromStageId: "stage-mainstage", toStageId: "stage-freedom", minutesTypical: 15 },
      ],
    });
    expect(inputs).toHaveLength(1);
    expect(inputs[0].minutesTypical).toBe(15);
  });

  it("readTravelTimeInputs rejects self-loop and invalid values", () => {
    const inputs = readTravelTimeInputs({
      times: [
        { fromStageId: "stage-mainstage", toStageId: "stage-mainstage", minutesTypical: 0 }, // self-loop
        { fromStageId: "stage-mainstage", toStageId: "stage-freedom", minutesTypical: -5 },  // negative
        { fromStageId: "stage-mainstage", toStageId: "stage-cage", minutesTypical: 999 },    // > 240
        { fromStageId: "stage-mainstage", toStageId: "stage-freedom", minutesTypical: NaN },  // NaN
      ],
    });
    expect(inputs).toHaveLength(0);
  });

  it("travel times are festival-scoped", async () => {
    await replaceTravelTimes(d1, FEST_BE, readTravelTimeInputs({
      times: [{ fromStageId: "stage-mainstage", toStageId: "stage-freedom", minutesTypical: 10 }],
    }), nextId);
    expect(await listTravelTimes(d1, FEST_BE)).toHaveLength(1);
    expect(await listTravelTimes(d1, FEST_BR)).toHaveLength(0);
  });

  it("replace-set clears old travel times", async () => {
    await replaceTravelTimes(d1, FEST_BE, readTravelTimeInputs({
      times: [{ fromStageId: "stage-mainstage", toStageId: "stage-freedom", minutesTypical: 10 }],
    }), nextId);
    await replaceTravelTimes(d1, FEST_BE, [], nextId);
    expect(await listTravelTimes(d1, FEST_BE)).toHaveLength(0);
  });
});
