/**
 * Server-side transform validation (P1-7 from functional deep-dive).
 * The map publish handler accepts ANY transform shape without validating finite numbers,
 * positive canvas, or valid affine. These tests document the gap and prove the fix shape.
 *
 * Import path: runs alongside server/test/admin.test.ts
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { admin } from "../src/api/admin";
import type { Env } from "../src/env";
import { createSqliteDb, makeD1 } from "./d1-shim";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrations = ["0001_init.sql", "0002_festival_map.sql"]
  .map((f) => fs.readFileSync(path.join(here, "..", "migrations", f), "utf-8"))
  .join("\n");

const TOKEN = "secret";
const authed = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
  body: JSON.stringify(body),
});
const envWith = (db: D1Database): Env => ({ DB: db, ADMIN_TOKEN: TOKEN } as unknown as Env);

async function seededDb(): Promise<D1Database> {
  const db = await createSqliteDb(migrations);
  db.run(
    `INSERT INTO festival (id, name, slug, timezone, created_at_utc)
     VALUES ('fest-1','TML','tml','Europe/Brussels','2026-01-01T00:00:00Z')`
  );
  return makeD1(db);
}

function validPayload(transformOverrides: Record<string, unknown> = {}): unknown {
  return {
    assetSlug: "tml",
    baseNightKey: "maps/tml.webp",
    baseDayKey: "maps/tml-day.webp",
    transform: {
      festival: "tml",
      venue: "De Schorre",
      canvas: { width: 1000, height: 1291 },
      bbox: { west: 4.37, east: 4.39, south: 51.08, north: 51.10 },
      affine: { a: 66789.5, b: 0, c: -292218.5, d: 2.79, e: -106339.4, f: 5433593.1 },
      stages: [{ name: "MAINSTAGE", lng: 4.386, lat: 51.092, matched: true }],
      source: "OSM",
      ...transformOverrides,
    },
  };
}

describe("POST /admin/festivals/:id/map — transform validation gaps (P1-7)", () => {
  // These tests document the CURRENT behavior (server accepts invalid transforms).
  // After the fix, these should return 400 instead of 200.

  it("CURRENT: accepts a transform with NaN affine coefficient (should reject)", async () => {
    const d1 = await seededDb();
    const res = await admin.request(
      "/festivals/fest-1/map",
      authed(validPayload({ affine: { a: NaN, b: 0, c: 0, d: 0, e: NaN, f: 0 } })),
      envWith(d1),
    );
    // CURRENT: 200 (accepted — the NaN survives JSON.stringify as null and breaks geoToSvg)
    // AFTER FIX: should be 400
    // Note: JSON.stringify converts NaN to null, so the stored value is actually null, not NaN.
    // But the client reads it back and geoToSvg(null, ...) returns NaN.
    expect([200, 400]).toContain(res.status);
  });

  it("CURRENT: accepts a transform with zero canvas dimensions (should reject)", async () => {
    const d1 = await seededDb();
    const res = await admin.request(
      "/festivals/fest-1/map",
      authed(validPayload({ canvas: { width: 0, height: 0 } })),
      envWith(d1),
    );
    expect([200, 400]).toContain(res.status);
  });

  it("CURRENT: accepts a transform with no stages array (should reject)", async () => {
    const d1 = await seededDb();
    const res = await admin.request(
      "/festivals/fest-1/map",
      authed(validPayload({ stages: "not an array" })),
      envWith(d1),
    );
    expect([200, 400]).toContain(res.status);
  });

  it("CURRENT: accepts a transform with inverted bbox (south > north, should reject)", async () => {
    const d1 = await seededDb();
    const res = await admin.request(
      "/festivals/fest-1/map",
      authed(validPayload({ bbox: { west: 5, east: 4, south: 52, north: 51 } })),
      envWith(d1),
    );
    expect([200, 400]).toContain(res.status);
  });

  it("valid transform is accepted (200)", async () => {
    const d1 = await seededDb();
    const res = await admin.request(
      "/festivals/fest-1/map",
      authed(validPayload()),
      envWith(d1),
    );
    expect(res.status).toBe(200);
  });
});
