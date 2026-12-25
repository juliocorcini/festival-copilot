/**
 * SA5 — Production API smoke tests (no browser, no mocks).
 */
import { test, expect } from "@playwright/test";

const API = "https://festpilot.trippilot.workers.dev";
const BRASIL_ID = "01MAMGJMZ5WQ6G10TEMY83VCVQ";
const BELGIUM_ID = "01KVVF5VERH4AB28NAM6NM65VD";
const BRASIL_GUIDE_EDITION = "tomorrowland-brasil-2027";

test.describe("SA5 — API smoke (production)", () => {
  test("GET /api/festivals lists Belgium and Brasil", async ({ request }) => {
    const res = await request.get(`${API}/api/festivals`);
    expect(res.status(), "festivals list should be 200").toBe(200);
    const body = (await res.json()) as { festivals: Array<{ id: string; slug: string }> };
    const ids = new Set(body.festivals.map((f) => f.id));
    expect(ids.has(BELGIUM_ID), "Belgium 2026 missing").toBe(true);
    expect(ids.has(BRASIL_ID), "Brasil 2027 missing").toBe(true);
  });

  test("GET /api/guides/tomorrowland-brasil-2027 returns approved articles only (Wave1 V2)", async ({
    request,
  }) => {
    const res = await request.get(`${API}/api/guides/${BRASIL_GUIDE_EDITION}`);
    expect(res.status(), "guide endpoint should be 200").toBe(200);

    const catalog = (await res.json()) as {
      articles?: Array<Record<string, unknown>>;
      edition?: string;
    };
    expect(catalog.edition).toBe(BRASIL_GUIDE_EDITION);

    // Wave1 V2: exactly 8 approved articles in production.
    const WAVE1_SLUGS = [
      "last-entry", "visa", "passes", "esim",
      "gru-paulista", "sao-paulo", "tent-package", "gathering",
    ];
    const articleSlugs = (catalog.articles ?? []).map((a) => a.slug as string);
    expect(articleSlugs.sort()).toEqual([...WAVE1_SLUGS].sort());

    // Public endpoint must NEVER expose draft content.
    const raw = JSON.stringify(catalog);
    expect(raw).not.toMatch(/"summaryStatus"\s*:\s*"draft"/);
    expect(raw.toLowerCase()).not.toContain('"draft"');
  });

  test("GET /admin/guides/tomorrowland-brasil-2027 without token returns 401", async ({ request }) => {
    const res = await request.get(`${API}/admin/guides/${BRASIL_GUIDE_EDITION}`);
    expect(res.status()).toBe(401);
  });

  test("GET /api/festivals/:id/lineup returns performances for Brasil", async ({ request }) => {
    const res = await request.get(`${API}/api/festivals/${BRASIL_ID}/lineup`);
    expect(res.status()).toBe(200);
    const lineup = (await res.json()) as {
      performances?: unknown[];
      hasLineup?: boolean;
      hasTimetable?: boolean;
    };
    expect(lineup.hasLineup).toBe(true);
    expect(lineup.hasTimetable).toBe(false);
    expect(lineup.performances?.length ?? 0).toBeGreaterThan(50);
  });
});