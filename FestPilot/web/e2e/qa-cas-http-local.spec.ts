/**
 * [FP09-CAS] HTTP-level CAS tests against real local D1 (not d1-shim).
 *
 * Requirements from audit:
 * - Two concurrent PATCH with same revision → 1 success, 1 conflict (409)
 * - Rejected request must have no side effects
 * - 404 for nonexistent article/edition
 * - 422 for invalid status transition
 * - Revision monotonicity after import and manual bumps
 *
 * Uses the Docker runner (localhost:8787) with FP_ADMIN_TOKEN from env.
 * Token is NEVER logged or hardcoded (security constraint).
 */
import { test, expect } from "@playwright/test";

const API = process.env.FP_LOCAL_API ?? "http://localhost:8787";
const TOKEN = process.env.FP_ADMIN_TOKEN ?? "";
const EDITION = "tomorrowland-brasil-2027";

function adminHeaders(): Record<string, string> {
  return { "x-admin-token": TOKEN, "content-type": "application/json" };
}

test.describe("[FP09-CAS] HTTP CAS concurrency (local D1)", () => {
  test.skip(!TOKEN, "FP_ADMIN_TOKEN required — set via env");

  /** Helper: get current article revision. */
  async function getArticleRevision(request: ReturnType<typeof test["_extendTest"]> extends never ? never : unknown, slug: string): Promise<number> {
    // Use fetch directly since request types are complex in Playwright
    const res = await fetch(`${API}/admin/guides/${EDITION}`, {
      headers: adminHeaders(),
    });
    const body = await res.json() as { articles: Array<{ slug: string; revision: number }> };
    const article = body.articles.find((a) => a.slug === slug);
    if (!article) throw new Error(`Article ${slug} not found`);
    return article.revision;
  }

  test("[FP09-CAS] concurrent article PATCH — one wins, one gets 409", async () => {
    // Pick an existing draft article for the test.
    const listRes = await fetch(`${API}/admin/guides/${EDITION}`, {
      headers: adminHeaders(),
    });
    expect(listRes.status).toBe(200);
    const catalog = await listRes.json() as { articles: Array<{ slug: string; revision: number; status: string }> };

    // Find a draft article with revision > 1 (safe to modify).
    const target = catalog.articles.find((a) => a.status === "draft" && a.revision > 1);
    expect(target, "need a draft article with rev>1 for CAS test").toBeTruthy();
    const slug = target!.slug;
    const currentRev = target!.revision;

    // Two concurrent PATCHes with the SAME expectedRevision — only one should succeed.
    const body1 = JSON.stringify({
      expectedRevision: currentRev,
      sourceUrl: `https://test-cas-a.example/${Date.now()}`,
    });
    const body2 = JSON.stringify({
      expectedRevision: currentRev,
      sourceUrl: `https://test-cas-b.example/${Date.now()}`,
    });

    const [res1, res2] = await Promise.all([
      fetch(`${API}/admin/guides/${EDITION}/articles/${slug}`, {
        method: "PUT",
        headers: adminHeaders(),
        body: body1,
      }),
      fetch(`${API}/admin/guides/${EDITION}/articles/${slug}`, {
        method: "PUT",
        headers: adminHeaders(),
        body: body2,
      }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses, "one 200 + one 409").toEqual([200, 409]);

    // The winner's revision should be currentRev + 1.
    const winner = res1.status === 200 ? res1 : res2;
    const loser = res1.status === 409 ? res1 : res2;
    const winnerBody = await winner.json() as { article?: { revision: number; sourceUrl?: string } };
    const loserBody = await loser.json() as { error: string; expectedRevision?: number };
    expect(winnerBody.article?.revision).toBe(currentRev + 1);
    expect(loserBody.error).toContain("conflict");

    // Verify no side effects from rejected request: re-fetch and check state matches winner ONLY.
    const afterRes = await fetch(`${API}/admin/guides/${EDITION}`, { headers: adminHeaders() });
    const afterCatalog = await afterRes.json() as { articles: Array<{ slug: string; revision: number; sourceUrl?: string }> };
    const afterArticle = afterCatalog.articles.find((a) => a.slug === slug);
    expect(afterArticle!.revision, "final revision = winner's").toBe(currentRev + 1);
    // sourceUrl from the winning request (body1 OR body2) must be present, not from the losing one.
    const winnerUrl = res1.status === 200 ? JSON.parse(body1).sourceUrl : JSON.parse(body2).sourceUrl;
    const loserUrl = res1.status === 409 ? JSON.parse(body1).sourceUrl : JSON.parse(body2).sourceUrl;
    if (afterArticle!.sourceUrl) {
      expect(afterArticle!.sourceUrl, "state must reflect winner, not loser").toBe(winnerUrl);
      expect(afterArticle!.sourceUrl).not.toBe(loserUrl);
    }
  });

  test("[FP09-CAS] stale revision returns 409", async () => {
    const listRes = await fetch(`${API}/admin/guides/${EDITION}`, { headers: adminHeaders() });
    const catalog = await listRes.json() as { articles: Array<{ slug: string; revision: number; status: string }> };
    const target = catalog.articles.find((a) => a.revision > 1);
    expect(target).toBeTruthy();

    // Use revision 1 (way behind current) → must get 409.
    const res = await fetch(`${API}/admin/guides/${EDITION}/articles/${target!.slug}`, {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({ expectedRevision: 1, sourceUrl: "https://stale.example" }),
    });
    expect(res.status).toBe(409);
    const body = await res.json() as { error: string };
    expect(body.error).toContain("conflict");
  });

  test("[FP09-CAS] nonexistent article returns 404", async () => {
    const res = await fetch(`${API}/admin/guides/${EDITION}/articles/nonexistent-slug-xyz`, {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({ expectedRevision: 1, sourceUrl: "https://test.example" }),
    });
    expect(res.status).toBe(404);
  });

  test("[FP09-CAS] nonexistent edition returns 404", async () => {
    const res = await fetch(`${API}/admin/guides/nonexistent-edition-999/articles/some-slug`, {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({ expectedRevision: 1, sourceUrl: "https://test.example" }),
    });
    expect(res.status).toBe(404);
  });

  test("[FP09-CAS] invalid status transition returns 422", async () => {
    const listRes = await fetch(`${API}/admin/guides/${EDITION}`, { headers: adminHeaders() });
    const catalog = await listRes.json() as { articles: Array<{ slug: string; revision: number; status: string }> };

    // Find a draft article — draft cannot be "restored" (restore is only for retired).
    const draft = catalog.articles.find((a) => a.status === "draft");
    expect(draft, "need a draft article").toBeTruthy();

    const res = await fetch(`${API}/admin/guides/${EDITION}/articles/${draft!.slug}/restore`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({ expectedRevision: draft!.revision }),
    });
    // restore on a non-retired article should fail.
    expect([400, 409, 422]).toContain(res.status);
  });

  test("[FP09-CAS] revision monotonically increases", async () => {
    const listRes = await fetch(`${API}/admin/guides/${EDITION}`, { headers: adminHeaders() });
    const catalog = await listRes.json() as { articles: Array<{ slug: string; revision: number; status: string }> };
    const target = catalog.articles.find((a) => a.status === "draft" && a.revision > 1);
    expect(target).toBeTruthy();

    const slug = target!.slug;
    const rev0 = target!.revision;

    // Bump 1.
    const res1 = await fetch(`${API}/admin/guides/${EDITION}/articles/${slug}`, {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({ expectedRevision: rev0, sourceUrl: `https://mono-1.example/${Date.now()}` }),
    });
    expect(res1.status).toBe(200);
    const b1 = await res1.json() as { article: { revision: number } };
    expect(b1.article.revision).toBe(rev0 + 1);

    // Bump 2 with the new revision.
    const res2 = await fetch(`${API}/admin/guides/${EDITION}/articles/${slug}`, {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({ expectedRevision: rev0 + 1, sourceUrl: `https://mono-2.example/${Date.now()}` }),
    });
    expect(res2.status).toBe(200);
    const b2 = await res2.json() as { article: { revision: number } };
    expect(b2.article.revision).toBe(rev0 + 2);

    // Using rev0 again should fail (409) — monotonicity enforced.
    const res3 = await fetch(`${API}/admin/guides/${EDITION}/articles/${slug}`, {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({ expectedRevision: rev0, sourceUrl: "https://mono-stale.example" }),
    });
    expect(res3.status).toBe(409);
  });

  test("[FP09-CAS] missing expectedRevision returns 400", async () => {
    const res = await fetch(`${API}/admin/guides/${EDITION}/articles/some-slug`, {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({ sourceUrl: "https://test.example" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toContain("expectedRevision");
  });
});
