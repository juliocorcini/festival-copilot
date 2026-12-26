/**
 * E2E tests for Create Article + Clone Template admin endpoints.
 *
 * Run:
 *   FP_ISOLATED=yes FP_ADMIN_TOKEN=<token> \
 *   npx playwright test e2e/create-clone-article-e2e.spec.ts
 */
import { test, expect, type APIRequestContext } from "@playwright/test";

const API = "http://localhost:8787";
const TOKEN = process.env.FP_ADMIN_TOKEN ?? "";
const EDITION = "tomorrowland-brasil-2028";
const UNIQUE = Date.now().toString(36);

function headers() {
  return { "x-admin-token": TOKEN, "Content-Type": "application/json" };
}

async function deleteArticle(req: APIRequestContext, edition: string, slug: string, rev: number) {
  await req.post(`${API}/admin/guides/${edition}/articles/${slug}/retire`, {
    headers: headers(),
    data: JSON.stringify({ expectedRevision: rev }),
  });
}

test.describe.configure({ mode: "serial" });

test.describe("Create Article API", () => {
  const SLUG = `e2e-create-${UNIQUE}`;

  test.afterAll(async ({ request }) => {
    // Clean up: try to get and retire the test article
    const res = await request.get(`${API}/admin/guides/${EDITION}?includeAll=true`, {
      headers: headers(),
    });
    if (res.ok()) {
      const data = await res.json() as { articles?: { slug: string; revision: number }[] };
      const article = data.articles?.find((a) => a.slug === SLUG);
      if (article) {
        await deleteArticle(request, EDITION, SLUG, article.revision);
      }
    }
  });

  test("create article with valid data → 201", async ({ request }) => {
    const res = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: SLUG,
        titleEn: "E2E Test Article",
        titlePt: "Artigo de Teste E2E",
        categoryId: "getting-there",
        summaryEn: "Test summary EN",
        summaryPt: "Resumo de teste PT",
        summaryKind: "practical",
      }),
    });
    expect(res.status()).toBe(201);
    const body = await res.json() as { article: { slug: string; revision: number; summaryKind: string } };
    expect(body.article.slug).toBe(SLUG);
    expect(body.article.revision).toBe(1);
    expect(body.article.summaryKind).toBe("practical");
  });

  test("duplicate slug → 409", async ({ request }) => {
    const res = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: SLUG,
        titleEn: "Duplicate",
        titlePt: "Duplicado",
        categoryId: "getting-there",
      }),
    });
    expect(res.status()).toBe(409);
  });

  test("missing slug → 400", async ({ request }) => {
    const res = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        titleEn: "No Slug",
        titlePt: "Sem Slug",
        categoryId: "getting-there",
      }),
    });
    expect(res.status()).toBe(400);
  });

  test("missing titleEn → 400", async ({ request }) => {
    const res = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: `e2e-no-title-${UNIQUE}`,
        titlePt: "Sem Título EN",
        categoryId: "getting-there",
      }),
    });
    expect(res.status()).toBe(400);
  });

  test("invalid slug format → 400", async ({ request }) => {
    const res = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: "INVALID SLUG!",
        titleEn: "Bad Slug",
        titlePt: "Slug Ruim",
        categoryId: "getting-there",
      }),
    });
    expect(res.status()).toBe(400);
  });

  test("invalid summaryKind → 400", async ({ request }) => {
    const res = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: `e2e-bad-kind-${UNIQUE}`,
        titleEn: "Bad Kind",
        titlePt: "Tipo Ruim",
        categoryId: "getting-there",
        summaryKind: "nonexistent-kind",
      }),
    });
    expect(res.status()).toBe(400);
  });

  test("requires auth token", async ({ request }) => {
    const res = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: { "Content-Type": "application/json" },
      data: JSON.stringify({ slug: "no-auth", titleEn: "X", titlePt: "X", categoryId: "x" }),
    });
    expect(res.status()).toBe(401);
  });

  test("article starts as draft (not approved)", async ({ request }) => {
    const res = await request.get(`${API}/admin/guides/${EDITION}?includeAll=true`, {
      headers: headers(),
    });
    expect(res.ok()).toBeTruthy();
    const data = await res.json() as { articles: { slug: string; status: string }[] };
    const article = data.articles.find((a) => a.slug === SLUG);
    expect(article).toBeTruthy();
    expect(article!.status).toBe("draft");
  });
});

test.describe("Clone Template API", () => {
  const SOURCE_SLUG = `e2e-src-${UNIQUE}`;
  const TARGET_SLUG = `e2e-tgt-${UNIQUE}`;
  let sourceRev = 1;
  let targetRev = 1;

  test.beforeAll(async ({ request }) => {
    // Create source with template (checklist requires storageKey + categories)
    const srcRes = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: SOURCE_SLUG,
        titleEn: "Source Article",
        titlePt: "Artigo Fonte",
        categoryId: "getting-there",
        templateType: "checklist",
        templatePayload: JSON.stringify({
          storageKey: `${EDITION}-${SOURCE_SLUG}`,
          categories: [{
            heading: { en: "Essentials", pt: "Essenciais" },
            icon: "checklist",
            items: [{ en: "Item 1", pt: "Item 1" }, { en: "Item 2", pt: "Item 2" }],
          }],
        }),
      }),
    });
    expect(srcRes.status()).toBe(201);
    const srcBody = await srcRes.json() as { article: { revision: number } };
    sourceRev = srcBody.article.revision;

    // Create target without template
    const tgtRes = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: TARGET_SLUG,
        titleEn: "Target Article",
        titlePt: "Artigo Destino",
        categoryId: "getting-there",
      }),
    });
    expect(tgtRes.status()).toBe(201);
    const tgtBody = await tgtRes.json() as { article: { revision: number } };
    targetRev = tgtBody.article.revision;
  });

  test.afterAll(async ({ request }) => {
    // Clean up both articles
    const res = await request.get(`${API}/admin/guides/${EDITION}?includeAll=true`, {
      headers: headers(),
    });
    if (res.ok()) {
      const data = await res.json() as { articles?: { slug: string; revision: number }[] };
      for (const slug of [SOURCE_SLUG, TARGET_SLUG]) {
        const a = data.articles?.find((x) => x.slug === slug);
        if (a) await deleteArticle(request, EDITION, slug, a.revision);
      }
    }
  });

  test("clone template from source → 200", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${EDITION}/articles/${TARGET_SLUG}/clone-template`,
      {
        headers: headers(),
        data: JSON.stringify({
          sourceEdition: EDITION,
          sourceSlug: SOURCE_SLUG,
          expectedRevision: targetRev,
        }),
      },
    );
    expect(res.status()).toBe(200);
    const body = await res.json() as {
      article: { templateType: string; revision: number };
      clonedFrom: { edition: string; slug: string; type: string };
    };
    expect(body.article.templateType).toBe("checklist");
    expect(body.clonedFrom.slug).toBe(SOURCE_SLUG);
    targetRev = body.article.revision;
  });

  test("CAS conflict with stale revision → 409", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${EDITION}/articles/${TARGET_SLUG}/clone-template`,
      {
        headers: headers(),
        data: JSON.stringify({
          sourceEdition: EDITION,
          sourceSlug: SOURCE_SLUG,
          expectedRevision: 999,
        }),
      },
    );
    expect(res.status()).toBe(409);
  });

  test("nonexistent source → 404", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${EDITION}/articles/${TARGET_SLUG}/clone-template`,
      {
        headers: headers(),
        data: JSON.stringify({
          sourceEdition: EDITION,
          sourceSlug: "nonexistent-article-slug",
          expectedRevision: targetRev,
        }),
      },
    );
    expect(res.status()).toBe(404);
  });

  test("missing sourceEdition → 400", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${EDITION}/articles/${TARGET_SLUG}/clone-template`,
      {
        headers: headers(),
        data: JSON.stringify({
          sourceSlug: SOURCE_SLUG,
          expectedRevision: targetRev,
        }),
      },
    );
    expect(res.status()).toBe(400);
  });

  test("target keeps its own title after clone", async ({ request }) => {
    const res = await request.get(`${API}/admin/guides/${EDITION}?includeAll=true`, {
      headers: headers(),
    });
    const data = await res.json() as { articles: { slug: string; titleEn: string; templateType: string | null }[] };
    const target = data.articles.find((a: Record<string, unknown>) => a.slug === TARGET_SLUG) as
      { slug: string; title: { en: string; pt: string }; templateType: string | null } | undefined;
    expect(target).toBeTruthy();
    expect(target!.title.en).toBe("Target Article");
    expect(target!.templateType).toBe("checklist");
  });

  test("requires auth token", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${EDITION}/articles/${TARGET_SLUG}/clone-template`,
      {
        headers: { "Content-Type": "application/json" },
        data: JSON.stringify({
          sourceEdition: EDITION,
          sourceSlug: SOURCE_SLUG,
          expectedRevision: targetRev,
        }),
      },
    );
    expect(res.status()).toBe(401);
  });
});
