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
        categoryId: "practical",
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
        categoryId: "practical",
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
        categoryId: "practical",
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
        categoryId: "practical",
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
        categoryId: "practical",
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
        categoryId: "practical",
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
        categoryId: "practical",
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
        categoryId: "practical",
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

// ---------------------------------------------------------------------------
// Safety fixes: TOCTOU, category validation, virgin edition, clone rekey
// ---------------------------------------------------------------------------

test.describe("Create Article Safety (TOCTOU + category)", () => {
  test.describe.configure({ mode: "serial" });
  const SAFETY_SLUG = `e2e-safety-${UNIQUE}`;

  test.afterAll(async ({ request }) => {
    const res = await request.get(`${API}/admin/guides/${EDITION}?includeAll=true`, {
      headers: headers(),
    });
    if (res.ok()) {
      const data = await res.json() as { articles?: { slug: string; revision: number }[] };
      const a = data.articles?.find((x) => x.slug === SAFETY_SLUG);
      if (a) await deleteArticle(request, EDITION, SAFETY_SLUG, a.revision);
    }
  });

  test("invalid category for edition → 400", async ({ request }) => {
    const res = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: `e2e-badcat-${UNIQUE}`,
        titleEn: "Bad Category",
        titlePt: "Categoria Inválida",
        categoryId: "nonexistent-category-xyz",
      }),
    });
    expect(res.status()).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toContain("does not exist");
  });

  test("concurrent duplicate creation → one 201 + one 409", async ({ request }) => {
    const payload = JSON.stringify({
      slug: SAFETY_SLUG,
      titleEn: "Concurrent Test",
      titlePt: "Teste Concorrente",
      categoryId: "practical",
    });

    const [r1, r2] = await Promise.all([
      request.post(`${API}/admin/guides/${EDITION}/articles`, {
        headers: headers(),
        data: payload,
      }),
      request.post(`${API}/admin/guides/${EDITION}/articles`, {
        headers: headers(),
        data: payload,
      }),
    ]);

    const statuses = [r1.status(), r2.status()].sort();
    expect(statuses).toEqual([201, 409]);
  });

  test("virgin edition auto-creates 'general' category", async ({ request }) => {
    const virginEdition = `virgin-${UNIQUE}`;
    const virginSlug = `virgin-art-${UNIQUE}`;

    const res = await request.post(`${API}/admin/guides/${virginEdition}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: virginSlug,
        titleEn: "Virgin Edition Article",
        titlePt: "Artigo Edição Virgem",
        categoryId: "general",
      }),
    });
    expect(res.status()).toBe(201);
    const body = await res.json() as { article: { slug: string; categoryId: string } };
    expect(body.article.categoryId).toBe("general");

    // Clean up: retire the article
    await deleteArticle(request, virginEdition, virginSlug, 1);
  });
});

test.describe("Clone Template Safety (rekey + cross-edition)", () => {
  test.describe.configure({ mode: "serial" });
  const REKEY_SRC = `e2e-rekey-src-${UNIQUE}`;
  const REKEY_TGT = `e2e-rekey-tgt-${UNIQUE}`;
  let tgtRev = 1;

  test.beforeAll(async ({ request }) => {
    // Create source with checklist template (approved for cross-edition test)
    const srcRes = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: REKEY_SRC,
        titleEn: "Rekey Source",
        titlePt: "Fonte Rekey",
        categoryId: "practical",
        templateType: "checklist",
        templatePayload: JSON.stringify({
          storageKey: `${EDITION}-${REKEY_SRC}`,
          categories: [{
            heading: { en: "Items", pt: "Itens" },
            icon: "checklist",
            items: [{ en: "One", pt: "Um" }],
          }],
        }),
      }),
    });
    expect(srcRes.status()).toBe(201);

    // Create target
    const tgtRes = await request.post(`${API}/admin/guides/${EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: REKEY_TGT,
        titleEn: "Rekey Target",
        titlePt: "Destino Rekey",
        categoryId: "practical",
      }),
    });
    expect(tgtRes.status()).toBe(201);
    const tgtBody = await tgtRes.json() as { article: { revision: number } };
    tgtRev = tgtBody.article.revision;
  });

  test.afterAll(async ({ request }) => {
    const res = await request.get(`${API}/admin/guides/${EDITION}?includeAll=true`, {
      headers: headers(),
    });
    if (res.ok()) {
      const data = await res.json() as { articles?: { slug: string; revision: number }[] };
      for (const slug of [REKEY_SRC, REKEY_TGT]) {
        const a = data.articles?.find((x) => x.slug === slug);
        if (a) await deleteArticle(request, EDITION, slug, a.revision);
      }
    }
  });

  test("same-edition clone rekeys storageKey to target", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${EDITION}/articles/${REKEY_TGT}/clone-template`,
      {
        headers: headers(),
        data: JSON.stringify({
          sourceEdition: EDITION,
          sourceSlug: REKEY_SRC,
          expectedRevision: tgtRev,
        }),
      },
    );
    expect(res.status()).toBe(200);

    // Verify the target's templatePayload has the rekeyed storageKey
    const catalogRes = await request.get(`${API}/admin/guides/${EDITION}?includeAll=true`, {
      headers: headers(),
    });
    const catalog = await catalogRes.json() as {
      articles: { slug: string; templatePayload: string | null }[];
    };
    const target = catalog.articles.find((a) => a.slug === REKEY_TGT);
    expect(target).toBeTruthy();
    expect(target!.templatePayload).toBeTruthy();

    const payload = JSON.parse(target!.templatePayload!) as { storageKey: string };
    expect(payload.storageKey).toBe(`${EDITION}-${REKEY_TGT}`);
    // Must NOT be the source's storageKey
    expect(payload.storageKey).not.toBe(`${EDITION}-${REKEY_SRC}`);
  });
});

test.describe("Cross-Edition Clone (2 real editions)", () => {
  test.describe.configure({ mode: "serial" });
  const SRC_EDITION = "tomorrowland-brasil-2027";
  const TGT_EDITION = "tomorrowland-brasil-2028";
  const SRC_SLUG = `e2e-xed-src-${UNIQUE}`;
  const TGT_SLUG = `e2e-xed-tgt-${UNIQUE}`;
  const DRAFT_SLUG = `e2e-xed-draft-${UNIQUE}`;
  let tgtRev = 1;
  let srcRev = 1;

  test.beforeAll(async ({ request }) => {
    // Create source with checklist template in edition 2027
    const srcRes = await request.post(`${API}/admin/guides/${SRC_EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: SRC_SLUG,
        titleEn: "Cross-Edition Source",
        titlePt: "Fonte Cross-Edição",
        categoryId: "arrival-entry",
        templateType: "checklist",
        templatePayload: JSON.stringify({
          storageKey: `${SRC_EDITION}-${SRC_SLUG}`,
          categories: [{
            heading: { en: "Essentials", pt: "Essenciais" },
            icon: "checklist",
            items: [{ en: "Passport", pt: "Passaporte" }],
          }],
        }),
      }),
    });
    expect(srcRes.status()).toBe(201);

    // Approve source (required for cross-edition clone)
    const approveRes = await request.post(
      `${API}/admin/guides/${SRC_EDITION}/articles/${SRC_SLUG}/approve`,
      { headers: headers(), data: JSON.stringify({ expectedRevision: 1 }) },
    );
    expect(approveRes.status()).toBe(200);
    srcRev = 2;

    // Create target in edition 2028
    const tgtRes = await request.post(`${API}/admin/guides/${TGT_EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: TGT_SLUG,
        titleEn: "Cross-Edition Target",
        titlePt: "Destino Cross-Edição",
        categoryId: "arrival-entry",
      }),
    });
    expect(tgtRes.status()).toBe(201);
    const tgtBody = await tgtRes.json() as { article: { revision: number } };
    tgtRev = tgtBody.article.revision;

    // Create a DRAFT source (for the blocked clone test)
    const draftRes = await request.post(`${API}/admin/guides/${SRC_EDITION}/articles`, {
      headers: headers(),
      data: JSON.stringify({
        slug: DRAFT_SLUG,
        titleEn: "Draft Source",
        titlePt: "Fonte Draft",
        categoryId: "arrival-entry",
        templateType: "checklist",
        templatePayload: JSON.stringify({
          storageKey: "draft-key",
          categories: [{
            heading: { en: "C", pt: "C" },
            icon: "c",
            items: [{ en: "I", pt: "I" }],
          }],
        }),
      }),
    });
    expect(draftRes.status()).toBe(201);
  });

  test.afterAll(async ({ request }) => {
    for (const [ed, slug, rev] of [
      [SRC_EDITION, SRC_SLUG, srcRev],
      [TGT_EDITION, TGT_SLUG, tgtRev],
      [SRC_EDITION, DRAFT_SLUG, 1],
    ] as const) {
      await request.post(`${API}/admin/guides/${ed}/articles/${slug}/retire`, {
        headers: headers(),
        data: JSON.stringify({ expectedRevision: rev }),
      }).catch(() => {});
    }
  });

  test("cross-edition clone from approved source → 200 + rekeyed storageKey", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${TGT_EDITION}/articles/${TGT_SLUG}/clone-template`,
      {
        headers: headers(),
        data: JSON.stringify({
          sourceEdition: SRC_EDITION,
          sourceSlug: SRC_SLUG,
          expectedRevision: tgtRev,
        }),
      },
    );
    expect(res.status()).toBe(200);
    const body = await res.json() as {
      article: { templateType: string; revision: number };
      clonedFrom: { edition: string; slug: string; type: string };
    };
    expect(body.article.templateType).toBe("checklist");
    expect(body.clonedFrom.edition).toBe(SRC_EDITION);
    tgtRev = body.article.revision;

    // Verify rekeyed storageKey in target
    const catalogRes = await request.get(`${API}/admin/guides/${TGT_EDITION}?includeAll=true`, {
      headers: headers(),
    });
    const catalog = await catalogRes.json() as {
      articles: { slug: string; templatePayload: string | null }[];
    };
    const target = catalog.articles.find((a) => a.slug === TGT_SLUG);
    expect(target).toBeTruthy();
    const payload = JSON.parse(target!.templatePayload!) as { storageKey: string };
    expect(payload.storageKey).toBe(`${TGT_EDITION}-${TGT_SLUG}`);
    expect(payload.storageKey).not.toContain(SRC_EDITION);
  });

  test("cross-edition clone from DRAFT source → 400 blocked", async ({ request }) => {
    const res = await request.post(
      `${API}/admin/guides/${TGT_EDITION}/articles/${TGT_SLUG}/clone-template`,
      {
        headers: headers(),
        data: JSON.stringify({
          sourceEdition: SRC_EDITION,
          sourceSlug: DRAFT_SLUG,
          expectedRevision: tgtRev,
        }),
      },
    );
    expect(res.status()).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toContain("approved source");
  });
});
