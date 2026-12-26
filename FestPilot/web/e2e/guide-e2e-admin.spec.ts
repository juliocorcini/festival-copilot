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

/** Fetch revision from admin catalog (public DTO omits revision). */
async function getRevision(slug: string): Promise<number> {
  const res = await fetch(`${API_URL}/admin/guides/${EDITION}`, {
    headers: { "x-admin-token": TOKEN },
  });
  if (!res.ok) throw new Error(`Admin catalog ${res.status}`);
  const data = await res.json();
  const articles: { slug: string; revision: number }[] = data.articles ?? [];
  const art = articles.find((a) => a.slug === slug);
  if (!art) throw new Error(`Article "${slug}" not in admin catalog`);
  return art.revision;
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
    const rev = await getRevision("visa");
    const res = await authedPut("visa", {
      expectedRevision: rev,
      keywords: `visa,travel,e2e-${Date.now()}`,
    });
    expect(res.status).toBe(200);
  });

  test("CAS conflict returns 409", async () => {
    // expectedRevision must be positive integer; 1 is valid but stale
    const res = await authedPut("visa", {
      expectedRevision: 1,
      keywords: "should-conflict",
    });
    expect(res.status).toBe(409);
  });

  test("set templateType + templatePayload together → 200", async () => {
    const rev = await getRevision("packing");
    const res = await authedPut("packing", {
      expectedRevision: rev,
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
    const rev = await getRevision("comfort");
    const res = await authedPut("comfort", {
      expectedRevision: rev,
      templateType: "compare",
      // No templatePayload — should fail
    });
    expect(res.status).toBe(400);
  });

  test("orphaned payload (payload without type) → 400", async () => {
    const rev = await getRevision("comfort");
    const res = await authedPut("comfort", {
      expectedRevision: rev,
      templatePayload: JSON.stringify({ options: [] }),
      // No templateType — should fail
    });
    expect(res.status).toBe(400);
  });

  test("clear both type and payload → 200", async () => {
    const rev = await getRevision("packing");
    const res = await authedPut("packing", {
      expectedRevision: rev,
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
    const rev = await getRevision("weather");
    const res = await authedPut("weather", {
      expectedRevision: rev,
      keywords: `weather,climate,e2e-${Date.now()}`,
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.article.revision).toBe(rev + 1);
  });

  test("template payload validation rejects invalid JSON", async () => {
    const rev = await getRevision("meals");
    const res = await authedPut("meals", {
      expectedRevision: rev,
      templateType: "steps",
      templatePayload: "not valid json {{",
    });
    expect(res.status).toBe(400);
  });

  test("admin approve → 200 (or 400 if already approved)", async () => {
    // Find a draft article from admin catalog to approve
    const catRes = await fetch(`${API_URL}/admin/guides/${EDITION}`, {
      headers: { "x-admin-token": TOKEN },
    });
    expect(catRes.ok).toBe(true);
    const catData = await catRes.json();
    const articles: { slug: string; status: string; revision: number }[] = catData.articles ?? [];
    // Exclude the 6 original production drafts that must never be approved in tests
    const PROTECTED_DRAFTS = new Set(["budget", "gru-shuttle", "lineup", "lockers", "metro-night", "tent-rental"]);
    const draft = articles.find((a) => a.status === "draft" && !PROTECTED_DRAFTS.has(a.slug));

    if (draft) {
      // Approve a draft article
      const res = await fetch(`${API_URL}/admin/guides/${EDITION}/articles/${draft.slug}/approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": TOKEN,
        },
        body: JSON.stringify({ expectedRevision: draft.revision }),
      });
      expect(res.status).toBe(200);
    } else {
      // All already approved — verify approve on approved returns 400
      const rev = await getRevision("help");
      const res = await fetch(`${API_URL}/admin/guides/${EDITION}/articles/help/approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": TOKEN,
        },
        body: JSON.stringify({ expectedRevision: rev }),
      });
      expect(res.status).toBe(400);
    }
  });
});
