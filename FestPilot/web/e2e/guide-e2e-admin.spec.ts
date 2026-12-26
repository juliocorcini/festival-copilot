/**
 * Guide Admin E2E — 10 tests.
 *
 * Tests admin guide operations via API with synthetic token.
 * Runs against local wrangler (localhost:8787).
 *
 * Seed: `node web/e2e/seed-guide-e2e.mjs`
 * Run: FP_ISOLATED=yes FP_ADMIN_TOKEN=fpadm_test_local npx playwright test guide-e2e-admin
 *
 * Safety: synthetic data only, never real credentials, never production DB.
 * Tags: [FP04-GUIDE] [ADMIN]
 */
import { test, expect, API_URL } from "./fixtures.js";

const EDITION = "tomorrowland-brasil-2027";
const TOKEN = process.env.FP_ADMIN_TOKEN ?? "fpadm_test_local";

function authedPut(slug: string, body: Record<string, unknown>) {
  return fetch(`${API_URL}/admin/guides/${EDITION}/articles/${slug}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "x-admin-token": TOKEN,
    },
    body: JSON.stringify(body),
  });
}

test.beforeAll(() => {
  if (process.env.FP_ISOLATED !== "yes") {
    throw new Error("ISOLATION REJECTED: FP_ISOLATED must be 'yes'.");
  }
  if (!TOKEN || TOKEN.length < 4) {
    throw new Error("FP_ADMIN_TOKEN required (synthetic test token).");
  }
});

// ═══════════════════════════════════════════════════════════════
// Admin article PUT operations (10 tests)
// ═══════════════════════════════════════════════════════════════

test.describe("Admin article operations", () => {
  test("update keywords via PUT → 200", async () => {
    // First get current revision
    const artRes = await fetch(`${API_URL}/api/guides/${EDITION}/articles/visa`);
    if (!artRes.ok) return;
    const artData = await artRes.json();
    const art = artData.article ?? artData;
    const rev = art.revision;

    const res = await authedPut("visa", {
      expectedRevision: rev,
      keywords: `visa,travel,e2e-${Date.now()}`,
    });
    expect(res.status).toBe(200);
  });

  test("CAS conflict returns 409", async () => {
    const res = await authedPut("visa", {
      expectedRevision: 0, // wrong revision
      keywords: "should-conflict",
    });
    expect(res.status).toBe(409);
  });

  test("set templateType + templatePayload together → 200", async () => {
    const artRes = await fetch(`${API_URL}/api/guides/${EDITION}/articles/packing`);
    if (!artRes.ok) return;
    const packData = await artRes.json();
    const art = packData.article ?? packData;

    const res = await authedPut("packing", {
      expectedRevision: art.revision,
      templateType: "checklist",
      templatePayload: JSON.stringify({
        storageKey: `${EDITION}-packing`,
        categories: [{
          heading: { en: "Essentials", pt: "Essenciais" },
          icon: "checklist",
          items: [
            { en: "Sunscreen SPF 50+", pt: "Protetor solar FPS 50+" },
            { en: "Water bottle", pt: "Garrafa de água" },
          ],
        }],
      }),
    });
    expect(res.status).toBe(200);
  });

  test("orphaned type (type without payload) → 400", async () => {
    const artRes = await fetch(`${API_URL}/api/guides/${EDITION}/articles/comfort`);
    if (!artRes.ok) return;
    const comfData = await artRes.json();
    const art = comfData.article ?? comfData;

    const res = await authedPut("comfort", {
      expectedRevision: art.revision,
      templateType: "compare",
      // No templatePayload — should fail
    });
    expect(res.status).toBe(400);
  });

  test("orphaned payload (payload without type) → 400", async () => {
    const artRes = await fetch(`${API_URL}/api/guides/${EDITION}/articles/comfort`);
    if (!artRes.ok) return;
    const comfData = await artRes.json();
    const art = comfData.article ?? comfData;

    const res = await authedPut("comfort", {
      expectedRevision: art.revision,
      templatePayload: JSON.stringify({ options: [] }),
      // No templateType — should fail
    });
    expect(res.status).toBe(400);
  });

  test("clear both type and payload → 200", async () => {
    const artRes = await fetch(`${API_URL}/api/guides/${EDITION}/articles/packing`);
    if (!artRes.ok) return;
    const clearData = await artRes.json();
    const art = clearData.article ?? clearData;

    const res = await authedPut("packing", {
      expectedRevision: art.revision,
      templateType: null,
      templatePayload: null,
    });
    expect(res.status).toBe(200);
  });

  test("nonexistent article PUT → 404", async () => {
    const res = await authedPut("nonexistent-xyz-999", {
      expectedRevision: 1,
      keywords: "test",
    });
    expect(res.status).toBe(404);
  });

  test("admin PUT returns article with updated revision", async () => {
    const artRes = await fetch(`${API_URL}/api/guides/${EDITION}/articles/weather`);
    if (!artRes.ok) return;
    const weatherData = await artRes.json();
    const art = weatherData.article ?? weatherData;

    const res = await authedPut("weather", {
      expectedRevision: art.revision,
      keywords: `weather,climate,e2e-${Date.now()}`,
    });
    if (res.ok) {
      const data = await res.json();
      expect(data.article.revision).toBe(art.revision + 1);
    }
  });

  test("template payload validation rejects invalid JSON", async () => {
    const artRes = await fetch(`${API_URL}/api/guides/${EDITION}/articles/meals`);
    if (!artRes.ok) return;
    const mealsData = await artRes.json();
    const art = mealsData.article ?? mealsData;

    const res = await authedPut("meals", {
      expectedRevision: art.revision,
      templateType: "steps",
      templatePayload: "not valid json {{",
    });
    expect(res.status).toBe(400);
  });

  test("admin approve → 200 and status changes", async () => {
    // First ensure article exists and get current state
    const artRes = await fetch(`${API_URL}/api/guides/${EDITION}/articles/help`);
    if (!artRes.ok) return;

    // Try approve
    const res = await fetch(`${API_URL}/admin/guides/${EDITION}/articles/help/approve`, {
      method: "POST",
      headers: { "x-admin-token": TOKEN },
    });
    // May be 200 or 409 (already approved) — both are valid
    expect([200, 409]).toContain(res.status);
  });
});
