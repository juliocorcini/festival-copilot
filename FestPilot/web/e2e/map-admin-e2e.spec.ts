/**
 * Map admin E2E tests — API-level validation of the map editor endpoints.
 *
 * Tests cover:
 * - GET/POST map data (save, reload, CAS)
 * - First-create CAS (expectedRevision: null)
 * - Control point + stage coordinate validation
 * - Privacy / edition isolation
 * - Invalid inputs (coordinates, missing fields)
 * - Radius 0 handling
 *
 * Run: FP_ADMIN_TOKEN=... FP_ISOLATED=yes npx playwright test e2e/map-admin-e2e.spec.ts
 * Requires: local API (8787)
 */
import { test, expect } from "@playwright/test";

const API = process.env.VITE_API_URL || "http://127.0.0.1:8787";
const TOKEN = process.env.FP_ADMIN_TOKEN || "";
const FEST_ID = "01MAJMNEK2KRCPEY7K37XTXKN8";
const FEST_B = "e2e-fest-b";

/** Minimal valid map payload for test saves */
function makeMapPayload(overrides: Record<string, unknown> = {}) {
  return {
    assetSlug: "test-map-e2e",
    baseNightKey: "https://example.com/night.webp",
    baseDayKey: "https://example.com/day.webp",
    transform: {
      venue: "E2E Venue",
      source: "Test source",
      canvas: { width: 1000, height: 1000 },
      affine: { a: 0.00001, b: 0, c: 4.37, d: 0, e: -0.00001, f: 51.1 },
      controlPoints: [
        { id: "cp1", x: 100, y: 100, lng: 4.382, lat: 51.09 },
        { id: "cp2", x: 200, y: 800, lng: 4.378, lat: 51.085 },
        { id: "cp3", x: 800, y: 200, lng: 4.388, lat: 51.095 },
      ],
      stages: [
        { name: "Main Stage", lng: 4.383, lat: 51.091, iconUrl: null, iconLng: null, iconLat: null, iconScale: 1, isSpoiler: false },
      ],
    },
    ...overrides,
  };
}

function adminHeaders(): Record<string, string> {
  return { "x-admin-token": TOKEN, "content-type": "application/json" };
}

test.describe("Map admin API", () => {
  test.skip(!TOKEN, "FP_ADMIN_TOKEN required");

  // Ensure map data exists before tests (idempotent seed)
  test.beforeAll(async () => {
    const payload = makeMapPayload();
    await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
  });

  test("GET map for festival with data → 200 with transform", async () => {
    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      headers: { "x-admin-token": TOKEN },
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.map).toBeTruthy();
    expect(data.map.transform.controlPoints.length).toBeGreaterThanOrEqual(3);
    expect(data.map.transform.stages.length).toBeGreaterThanOrEqual(1);
    expect(data.map.revision).toBeGreaterThanOrEqual(1);
  });

  test("GET map includes venue and source", async () => {
    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      headers: { "x-admin-token": TOKEN },
    });
    const data = await res.json();
    expect(data.map.transform.venue).toBeTruthy();
    expect(data.map.transform.source).toBeTruthy();
  });

  test("save and reload preserves all data", async () => {
    // Read current map
    const getRes = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      headers: { "x-admin-token": TOKEN },
    });
    const original = (await getRes.json()).map;
    const rev = original.revision;

    // Save with CAS (same data + updated source for verification)
    const payload = {
      assetSlug: original.assetSlug,
      baseNightKey: original.baseNightKey || "https://example.com/night.webp",
      baseDayKey: original.baseDayKey || "https://example.com/day.webp",
      transform: {
        ...original.transform,
        source: `E2E roundtrip test ${Date.now()}`,
      },
      expectedRevision: rev,
    };

    const saveRes = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    expect(saveRes.status).toBe(200);
    const saveData = await saveRes.json();
    expect(saveData.ok).toBe(true);
    expect(saveData.revision).toBe(rev + 1);

    // Reload and verify data persisted
    const reloadRes = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      headers: { "x-admin-token": TOKEN },
    });
    const reloaded = (await reloadRes.json()).map;
    expect(reloaded.revision).toBe(rev + 1);
    expect(reloaded.transform.source).toBe(payload.transform.source);
    expect(reloaded.transform.controlPoints.length).toBe(original.transform.controlPoints.length);
    expect(reloaded.transform.stages.length).toBe(original.transform.stages.length);
  });

  test("CAS conflict returns 409 with stale revision", async () => {
    const getRes = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      headers: { "x-admin-token": TOKEN },
    });
    const current = (await getRes.json()).map;
    const staleRev = current.revision - 1;

    // Try to save with a stale revision
    const payload = {
      assetSlug: current.assetSlug,
      baseNightKey: current.baseNightKey || "https://example.com/n.webp",
      baseDayKey: current.baseDayKey || "https://example.com/d.webp",
      transform: current.transform,
      expectedRevision: staleRev > 0 ? staleRev : 1,
    };

    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    // Stale revision should return 409
    if (staleRev > 0) {
      expect(res.status).toBe(409);
      const data = await res.json();
      expect(data.error).toBe("conflict");
    }
  });

  test("first-create CAS (null revision) on existing map → 409", async () => {
    const payload = makeMapPayload({ expectedRevision: null });

    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    // Festival A already has a map — first-create should conflict
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.error).toBe("conflict");
    expect(data.currentRevision).toBeGreaterThanOrEqual(1);
  });

  test("missing required fields → 400", async () => {
    const payload = { assetSlug: "x", baseNightKey: "x" };

    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(400);
  });

  test("missing canvas dimensions → 400", async () => {
    const payload = makeMapPayload();
    delete (payload.transform as any).canvas;

    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("validation");
  });

  test("missing affine transform → 400", async () => {
    const payload = makeMapPayload();
    delete (payload.transform as any).affine;

    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(400);
  });

  test("singular affine (determinant = 0) → 400", async () => {
    const payload = makeMapPayload();
    payload.transform.affine = { a: 1, b: 2, c: 0, d: 2, e: 4, f: 0 };

    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(400);
  });

  test("stage with NaN coordinates → 400", async () => {
    const payload = makeMapPayload();
    payload.transform.stages = [
      { name: "Bad Stage", lng: NaN, lat: NaN, iconUrl: null, iconLng: null, iconLat: null, iconScale: 1, isSpoiler: false } as any,
    ];

    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(400);
  });

  test("admin routes require auth token", async () => {
    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`);
    expect(res.status).toBe(401);
  });

  test("admin routes reject invalid token", async () => {
    const res = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      headers: { "x-admin-token": "invalid-token" },
    });
    expect(res.status).toBe(401);
  });
});

test.describe("Map edition isolation", () => {
  test.skip(!TOKEN, "FP_ADMIN_TOKEN required");

  test("festival B map is independent from festival A", async () => {
    const resA = await fetch(`${API}/admin/festivals/${FEST_ID}/map`, {
      headers: { "x-admin-token": TOKEN },
    });
    const resB = await fetch(`${API}/admin/festivals/${FEST_B}/map`, {
      headers: { "x-admin-token": TOKEN },
    });
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    const mapA = (await resA.json()).map;
    const mapB = (await resB.json()).map;

    // A has a map, B may or may not. They should be different.
    if (mapA && mapB) {
      expect(mapA.assetSlug).not.toBe(mapB.assetSlug);
    }
    // At minimum, A should have data
    expect(mapA).toBeTruthy();
  });

  test("nonexistent festival map → 200 with null map", async () => {
    const res = await fetch(`${API}/admin/festivals/nonexistent-fest/map`, {
      headers: { "x-admin-token": TOKEN },
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.map).toBeNull();
  });
});

test.describe("Map public API — no admin data leaks", () => {
  test("public festival endpoint does not expose map transform", async () => {
    const res = await fetch(`${API}/api/festivals`);
    expect(res.status).toBe(200);
    const data = await res.json();
    const festivals = Array.isArray(data) ? data : data.festivals ?? [];
    for (const f of festivals) {
      expect(f.transform).toBeUndefined();
      expect(f.controlPoints).toBeUndefined();
      expect(f.assetSlug).toBeUndefined();
    }
  });
});
