/**
 * Guide admin gap fixes — B reported gaps:
 *
 * GAP-1: readArticleRevisionPatch must extract templateType / templatePayload
 * GAP-2: invalid_transition returns 400 (not 409) in article PUT
 * GAP-3: Real request body byte limit (chunked-safe, not just Content-Length)
 * GAP-4: templateType change demotes approved article (CONTENT_FIELDS)
 * GAP-5: Fragment and status ops enforce body size limit
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import { admin } from "../src/api/admin";
import {
  getArticle,
  getGuideEdition,
  listFragments,
  buildPublicCatalog,
  replaceCategories,
  replaceFragments,
  updateArticleRevision,
  upsertArticle,
  upsertGuideEdition,
  type GuideArticle,
} from "../src/api/guideRepo";
import type { Env } from "../src/env";

const here = path.dirname(fileURLToPath(import.meta.url));
const allMigrations = fs
  .readdirSync(path.join(here, "..", "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => fs.readFileSync(path.join(here, "..", "migrations", f), "utf-8"))
  .join("\n");

const EDITION = "tomorrowland-brasil-2027";
const NOW = "2026-12-25T12:00:00Z";
const TOKEN = "test-admin-token";

function envWith(db: D1Database): Env {
  return { DB: db, ADMIN_TOKEN: TOKEN } as unknown as Env;
}

function authed(method: string, body?: unknown): RequestInit {
  const init: RequestInit = {
    method,
    headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return init;
}

function makeArticle(slug: string, overrides?: Partial<GuideArticle>): GuideArticle {
  return {
    slug,
    editionSlug: EDITION,
    revision: 1,
    categoryId: "cat-general",
    titleEn: `Title ${slug}`,
    titlePt: `Título ${slug}`,
    summaryEn: `Summary ${slug}`,
    summaryPt: `Resumo ${slug}`,
    summaryKind: "practical",
    summaryStatus: "draft",
    keywords: slug,
    relatedSlug: null,
    nextSlug: null,
    actionId: "check",
    sourcePage: 1,
    aliasesJson: "[]",
    sourceIdsJson: "[]",
    calloutKind: null,
    calloutTitleEn: null,
    calloutTitlePt: null,
    calloutTextEn: null,
    calloutTextPt: null,
    pageContentEn: null,
    pageContentPt: null,
    createdAtUtc: NOW,
    updatedAtUtc: NOW,
    validUntil: null,
    templateType: null,
    templatePayload: null,
    ...overrides,
  };
}

let d1: D1Database;

beforeEach(async () => {
  const db = await createSqliteDb(allMigrations);
  d1 = makeD1(db);
  await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
  await replaceCategories(d1, EDITION, [
    { id: "cat-general", nameEn: "General", namePt: "Geral", sortOrder: 0 },
  ]);
});

// ---------------------------------------------------------------------------
// GAP-1: readArticleRevisionPatch extracts templateType / templatePayload
// ---------------------------------------------------------------------------

describe("GAP-1: templateType/templatePayload extraction via PATCH", () => {
  it("sets templateType via admin PUT article", async () => {
    await upsertArticle(d1, makeArticle("tpl-test"));
    const res = await admin.request(
      `/guides/${EDITION}/articles/tpl-test`,
      authed("PUT", {
        expectedRevision: 1,
        templateType: "compare",
        templatePayload: JSON.stringify({ options: [
          { name: { en: "A", pt: "A" }, icon: "star", features: [{ text: { en: "F1", pt: "F1" }, included: true }] },
          { name: { en: "B", pt: "B" }, icon: "flag", features: [{ text: { en: "F2", pt: "F2" }, included: false }] },
        ] }),
      }),
      envWith(d1),
    );
    expect(res.status).toBe(200);
    const art = await getArticle(d1, EDITION, "tpl-test");
    expect(art!.templateType).toBe("compare");
    expect(art!.templatePayload).not.toBeNull();
  });

  it("clears templateType by sending null", async () => {
    await upsertArticle(d1, makeArticle("tpl-clear", {
      templateType: "steps",
      templatePayload: JSON.stringify({ steps: [{ label: "Step 1" }] }),
    }));
    const res = await admin.request(
      `/guides/${EDITION}/articles/tpl-clear`,
      authed("PUT", {
        expectedRevision: 1,
        templateType: null,
        templatePayload: null,
      }),
      envWith(d1),
    );
    expect(res.status).toBe(200);
    const art = await getArticle(d1, EDITION, "tpl-clear");
    expect(art!.templateType).toBeNull();
    expect(art!.templatePayload).toBeNull();
  });

  it("rejects invalid templateType with 400", async () => {
    await upsertArticle(d1, makeArticle("tpl-bad-type"));
    const res = await admin.request(
      `/guides/${EDITION}/articles/tpl-bad-type`,
      authed("PUT", { expectedRevision: 1, templateType: "nonexistent-type" }),
      envWith(d1),
    );
    expect(res.status).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toBe("invalid field value");
  });
});

// ---------------------------------------------------------------------------
// GAP-2: invalid_transition returns 400, CAS conflict remains 409
// ---------------------------------------------------------------------------

describe("GAP-2: invalid_transition → 400, conflict → 409", () => {
  it("bad enum value returns 400 not 409", async () => {
    await upsertArticle(d1, makeArticle("gap2-enum"));
    const res = await admin.request(
      `/guides/${EDITION}/articles/gap2-enum`,
      authed("PUT", { expectedRevision: 1, summaryKind: "bogus_kind" }),
      envWith(d1),
    );
    expect(res.status).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toBe("invalid field value");
  });

  it("CAS conflict still returns 409", async () => {
    await upsertArticle(d1, makeArticle("gap2-cas", { revision: 5 }));
    const res = await admin.request(
      `/guides/${EDITION}/articles/gap2-cas`,
      authed("PUT", { expectedRevision: 3, titleEn: "Changed" }),
      envWith(d1),
    );
    expect(res.status).toBe(409);
    const body = await res.json() as { error: string };
    expect(body.error).toBe("revision conflict");
  });

  it("not found still returns 404", async () => {
    const res = await admin.request(
      `/guides/${EDITION}/articles/nonexistent`,
      authed("PUT", { expectedRevision: 1, titleEn: "X" }),
      envWith(d1),
    );
    expect(res.status).toBe(404);
  });

  it("invalid aliasesJson returns 400", async () => {
    await upsertArticle(d1, makeArticle("gap2-aliases"));
    const res = await admin.request(
      `/guides/${EDITION}/articles/gap2-aliases`,
      authed("PUT", { expectedRevision: 1, aliasesJson: "not-json{" }),
      envWith(d1),
    );
    expect(res.status).toBe(400);
    expect((await res.json() as { error: string }).error).toBe("invalid field value");
  });
});

// ---------------------------------------------------------------------------
// GAP-3: Body size limit (chunked-safe)
// ---------------------------------------------------------------------------

describe("GAP-3: request body byte limit", () => {
  it("rejects article PUT body > 200KB with 413", async () => {
    await upsertArticle(d1, makeArticle("gap3-big"));
    const hugePayload = "x".repeat(250_000);
    const res = await admin.request(
      `/guides/${EDITION}/articles/gap3-big`,
      {
        method: "PUT",
        headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
        body: JSON.stringify({ expectedRevision: 1, titleEn: hugePayload }),
      },
      envWith(d1),
    );
    expect(res.status).toBe(413);
    const body = await res.json() as { error: string };
    expect(body.error).toContain("too large");
  });

  it("accepts article PUT body under limit", async () => {
    await upsertArticle(d1, makeArticle("gap3-ok"));
    const res = await admin.request(
      `/guides/${EDITION}/articles/gap3-ok`,
      authed("PUT", { expectedRevision: 1, titleEn: "Normal size" }),
      envWith(d1),
    );
    expect(res.status).toBe(200);
  });

  it("rejects fragment PUT body > 50KB with 413", async () => {
    await upsertArticle(d1, makeArticle("gap3-frag"));
    await replaceFragments(d1, EDITION, "gap3-frag", [
      { sortOrder: 0, kind: "practical", status: "draft", headingEn: "H", headingPt: "H", textEn: "T", textPt: "T", sourceIdsJson: "[]", verifiedAtUtc: null, validUntil: null },
    ]);
    const hugeText = "y".repeat(60_000);
    const res = await admin.request(
      `/guides/${EDITION}/articles/gap3-frag/fragments/0`,
      {
        method: "PUT",
        headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
        body: JSON.stringify({ expectedRevision: 1, textEn: hugeText }),
      },
      envWith(d1),
    );
    expect(res.status).toBe(413);
  });

  it("rejects status op body > 50KB with 413", async () => {
    await upsertArticle(d1, makeArticle("gap3-status", { summaryStatus: "draft" }));
    const hugeBody = JSON.stringify({ expectedRevision: 1, padding: "z".repeat(60_000) });
    const res = await admin.request(
      `/guides/${EDITION}/articles/gap3-status/approve`,
      {
        method: "POST",
        headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
        body: hugeBody,
      },
      envWith(d1),
    );
    expect(res.status).toBe(413);
  });
});

// ---------------------------------------------------------------------------
// GAP-4: templateType in CONTENT_FIELDS → demotes approved to review
// ---------------------------------------------------------------------------

describe("GAP-4: templateType change demotes approved article", () => {
  it("changing templateType on approved article demotes to review", async () => {
    await upsertArticle(d1, makeArticle("gap4-demote", { summaryStatus: "approved" }));
    const result = await updateArticleRevision(
      d1, EDITION, "gap4-demote",
      {
        templateType: "compare",
        templatePayload: JSON.stringify({ options: [
          { name: { en: "A", pt: "A" }, icon: "star", features: [{ text: { en: "F", pt: "F" }, included: true }] },
          { name: { en: "B", pt: "B" }, icon: "flag", features: [{ text: { en: "G", pt: "G" }, included: false }] },
        ] }),
      },
      1, NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.summaryStatus).toBe("review");
    }
  });

  it("changing templatePayload on approved article demotes to review", async () => {
    await upsertArticle(d1, makeArticle("gap4-payload", {
      summaryStatus: "approved",
      templateType: "compare",
      templatePayload: JSON.stringify({ options: [
        { name: { en: "X", pt: "X" }, icon: "star", features: [{ text: { en: "F", pt: "F" }, included: true }] },
        { name: { en: "Y", pt: "Y" }, icon: "flag", features: [{ text: { en: "G", pt: "G" }, included: false }] },
      ] }),
    }));
    const result = await updateArticleRevision(
      d1, EDITION, "gap4-payload",
      { templatePayload: JSON.stringify({ options: [
        { name: { en: "X", pt: "X" }, icon: "star", features: [{ text: { en: "F", pt: "F" }, included: true }] },
        { name: { en: "Y", pt: "Y" }, icon: "flag", features: [{ text: { en: "G", pt: "G" }, included: false }] },
        { name: { en: "Z", pt: "Z" }, icon: "bolt", features: [{ text: { en: "H", pt: "H" }, included: true }] },
      ] }) },
      1, NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.summaryStatus).toBe("review");
    }
  });

  it("metadata-only change (keywords) does NOT demote approved article", async () => {
    await upsertArticle(d1, makeArticle("gap4-meta", { summaryStatus: "approved" }));
    const result = await updateArticleRevision(
      d1, EDITION, "gap4-meta",
      { keywords: "new-keywords" },
      1, NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.summaryStatus).toBe("approved");
    }
  });

  it("clearing template (both null) on approved article demotes to review", async () => {
    await upsertArticle(d1, makeArticle("gap4-clear", {
      summaryStatus: "approved",
      templateType: "steps",
      templatePayload: JSON.stringify({ steps: [{ label: "Step" }] }),
    }));
    const result = await updateArticleRevision(
      d1, EDITION, "gap4-clear",
      { templateType: null, templatePayload: null },
      1, NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.article.summaryStatus).toBe("review");
    }
  });
});

// ---------------------------------------------------------------------------
// GAP-5: Fragment PATCH invalid_transition remains 422
// ---------------------------------------------------------------------------

describe("GAP-5: fragment PATCH invalid_transition → 422", () => {
  it("invalid status transition on fragment returns 422", async () => {
    await upsertArticle(d1, makeArticle("gap5-frag", { summaryStatus: "approved" }));
    await replaceFragments(d1, EDITION, "gap5-frag", [
      { sortOrder: 0, kind: "practical", status: "approved", headingEn: "H", headingPt: "H", textEn: "T", textPt: "T", sourceIdsJson: "[]", verifiedAtUtc: null, validUntil: null },
    ]);
    await admin.request(
      `/guides/${EDITION}/articles/gap5-frag/fragments/0`,
      authed("PUT", { expectedRevision: 1, status: "retired", textEn: "changed" }),
      envWith(d1),
    );
    // Content edit + approve is rejected; retired from approved is valid but
    // content + approved is the specific rejection. Test content + status=approved:
    const res2 = await admin.request(
      `/guides/${EDITION}/articles/gap5-frag/fragments/0`,
      authed("PUT", { expectedRevision: 1, textEn: "edited", status: "approved" }),
      envWith(d1),
    );
    expect(res2.status).toBe(422);
  });
});

// ---------------------------------------------------------------------------
// GAP-6: Merged type/payload validation
// ---------------------------------------------------------------------------

describe("GAP-6: merged templateType/templatePayload consistency", () => {
  it("rejects setting templateType without payload (orphaned type)", async () => {
    await upsertArticle(d1, makeArticle("gap6-orphan-type"));
    const result = await updateArticleRevision(
      d1, EDITION, "gap6-orphan-type",
      { templateType: "compare" },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("rejects setting templatePayload without type (orphaned payload)", async () => {
    await upsertArticle(d1, makeArticle("gap6-orphan-payload"));
    const result = await updateArticleRevision(
      d1, EDITION, "gap6-orphan-payload",
      { templatePayload: JSON.stringify({ items: [] }) },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });

  it("accepts setting both type and payload together", async () => {
    await upsertArticle(d1, makeArticle("gap6-both"));
    const result = await updateArticleRevision(
      d1, EDITION, "gap6-both",
      {
        templateType: "compare",
        templatePayload: JSON.stringify({ options: [
          { name: { en: "A", pt: "A" }, icon: "star", features: [{ text: { en: "F1", pt: "F1" }, included: true }] },
          { name: { en: "B", pt: "B" }, icon: "star", features: [{ text: { en: "F2", pt: "F2" }, included: false }] },
        ] }),
      },
      1, NOW,
    );
    expect(result.ok).toBe(true);
  });

  it("accepts clearing both type and payload together (null + null)", async () => {
    await upsertArticle(d1, makeArticle("gap6-clear", {
      templateType: "steps",
      templatePayload: JSON.stringify({ steps: [{ icon: "1", heading: { en: "H", pt: "H" }, text: { en: "T", pt: "T" } }] }),
    }));
    const result = await updateArticleRevision(
      d1, EDITION, "gap6-clear",
      { templateType: null, templatePayload: null },
      1, NOW,
    );
    expect(result.ok).toBe(true);
  });

  it("accepts changing payload when type already set (partial update)", async () => {
    await upsertArticle(d1, makeArticle("gap6-partial", {
      templateType: "info",
      templatePayload: JSON.stringify({ blocks: [{ icon: "i", heading: { en: "H", pt: "H" }, text: { en: "T", pt: "T" } }] }),
    }));
    const result = await updateArticleRevision(
      d1, EDITION, "gap6-partial",
      { templatePayload: JSON.stringify({ blocks: [{ icon: "edit", heading: { en: "New", pt: "Novo" }, text: { en: "Updated", pt: "Atualizado" } }] }) },
      1, NOW,
    );
    expect(result.ok).toBe(true);
  });

  it("rejects clearing only type while payload remains (type null, payload untouched)", async () => {
    await upsertArticle(d1, makeArticle("gap6-half-clear", {
      templateType: "tips",
      templatePayload: JSON.stringify({ tips: [{ icon: "i", text: { en: "T", pt: "T" }, priority: "high" }] }),
    }));
    const result = await updateArticleRevision(
      d1, EDITION, "gap6-half-clear",
      { templateType: null },
      1, NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_transition");
  });
});

// ---------------------------------------------------------------------------
// PUT500 reproduction: type+payload together via HTTP admin route (B scenario)
// ---------------------------------------------------------------------------

describe("PUT500 reproduction: type+payload via admin HTTP", () => {
  it("sets type+payload together on existing article via HTTP (rev=1)", async () => {
    await upsertArticle(d1, makeArticle("put500-fresh"));
    const res = await admin.request(
      `/guides/${EDITION}/articles/put500-fresh`,
      authed("PUT", {
        expectedRevision: 1,
        templateType: "compare",
        templatePayload: JSON.stringify({
          options: [
            { name: { en: "A", pt: "A" }, icon: "star", features: [{ text: { en: "F1", pt: "F1" }, included: true }] },
            { name: { en: "B", pt: "B" }, icon: "star", features: [{ text: { en: "F2", pt: "F2" }, included: false }] },
          ],
        }),
      }),
      envWith(d1),
    );
    expect(res.status).toBe(200);
    const art = await getArticle(d1, EDITION, "put500-fresh");
    expect(art!.templateType).toBe("compare");
    expect(art!.templatePayload).toBeTruthy();
    expect(art!.revision).toBe(2);
  });

  it("sets type+payload on article at high revision (rev=11 scenario)", async () => {
    await upsertArticle(d1, makeArticle("put500-high-rev", { revision: 11, summaryStatus: "approved" }));
    const res = await admin.request(
      `/guides/${EDITION}/articles/put500-high-rev`,
      authed("PUT", {
        expectedRevision: 11,
        templateType: "steps",
        templatePayload: JSON.stringify({
          steps: [
            { icon: "looks_one", heading: { en: "First", pt: "Primeiro" }, text: { en: "Do this", pt: "Faça isso" } },
            { icon: "looks_two", heading: { en: "Second", pt: "Segundo" }, text: { en: "Then this", pt: "Depois" } },
          ],
        }),
      }),
      envWith(d1),
    );
    expect(res.status).toBe(200);
    const data = await res.json() as { article: { revision: number; summaryStatus: string; templateType: string } };
    expect(data.article.revision).toBe(12);
    expect(data.article.summaryStatus).toBe("review");
    expect(data.article.templateType).toBe("steps");
  });

  it("non-template PUT still works (200 on rev=11 without template fields)", async () => {
    await upsertArticle(d1, makeArticle("put500-no-tpl", { revision: 11 }));
    const res = await admin.request(
      `/guides/${EDITION}/articles/put500-no-tpl`,
      authed("PUT", {
        expectedRevision: 11,
        keywords: "updated-keywords",
      }),
      envWith(d1),
    );
    expect(res.status).toBe(200);
  });

  it("returns structured error (not bare 500) on exception", async () => {
    // Test with non-existent article to verify error handling
    const res = await admin.request(
      `/guides/${EDITION}/articles/nonexistent-article-xyz`,
      authed("PUT", {
        expectedRevision: 1,
        templateType: "compare",
        templatePayload: JSON.stringify({ options: [] }),
      }),
      envWith(d1),
    );
    // Should be 404 (not found), not 500
    expect(res.status).toBe(404);
  });
});


describe("append fragment: authenticated CAS staging and explicit publication", () => {
  const ARTICLE="append-target";
  const PATH=`/guides/${EDITION}/articles/${ARTICLE}/fragments`;
  const sample = {id:"append_fixture_c1ab123456",expectedRevision:1,kind:"official",textEn:"New EN text",textPt:"Novo texto PT",headingEn:"English",headingPt:"Português",sourceIdsJson:'["s001"]'};
  async function seed() {
    await upsertArticle(d1,makeArticle(ARTICLE,{summaryStatus:"approved"}));
    await d1.prepare("INSERT INTO guide_evidence (id,edition_slug,url) VALUES (?,?,?)").bind("s001",EDITION,"https://example.com/source").run();
    await replaceFragments(d1,EDITION,ARTICLE,[{sortOrder:0,kind:"practical",status:"approved",headingEn:null,headingPt:null,textEn:"Existing EN",textPt:"Existing PT",sourceIdsJson:"[]",verifiedAtUtc:null,validUntil:null}]);
  }
  async function request(body:unknown) {
    return admin.request(PATH,authed("POST",body),envWith(d1));
  }
  it("stages review only, demotes parent, bumps edition and replays without duplicate",async()=>{
    await seed();
    const editionRev=(await getGuideEdition(d1,EDITION))!.revision;
    const response=await request(sample);
    expect(response.status).toBe(201);
    const article=await getArticle(d1,EDITION,ARTICLE);
    expect(article!.revision).toBe(2);
    expect(article!.summaryStatus).toBe("review");
    expect((await getGuideEdition(d1,EDITION))!.revision).toBe(editionRev+1);
    const fragments=await listFragments(d1,EDITION,ARTICLE);
    expect(fragments).toHaveLength(2);
    expect(fragments[0].status).toBe("approved");
    expect(fragments[1]).toMatchObject({id:sample.id,sortOrder:1,status:"review",textEn:sample.textEn,textPt:sample.textPt,sourceIdsJson:sample.sourceIdsJson});
    expect((await buildPublicCatalog(d1,EDITION))!.articles).toHaveLength(0);
    expect((await request(sample)).status).toBe(200);
    expect((await request({...sample,textEn:"different"})).status).toBe(409);
    expect((await getArticle(d1,EDITION,ARTICLE))!.revision).toBe(2);
    expect((await listFragments(d1,EDITION,ARTICLE))).toHaveLength(2);
    const approvedFragment=await admin.request(PATH+"/1",authed("PUT",{expectedRevision:2,status:"approved"}),envWith(d1));
    expect(approvedFragment.status).toBe(200);
    expect((await buildPublicCatalog(d1,EDITION))!.articles).toHaveLength(0);
    const approvedArticle=await admin.request(PATH.replace("/fragments","/approve"),authed("POST",{expectedRevision:3}),envWith(d1));
    expect(approvedArticle.status).toBe(200);
    expect((await buildPublicCatalog(d1,EDITION))!.articles[0].blocks).toHaveLength(2);
    const publicCatalog=(await buildPublicCatalog(d1,EDITION))!;
    expect(publicCatalog.sources.s001.url).toBe("https://example.com/source");
    expect(publicCatalog.articles[0].blocks[1].id).toBeUndefined();
    const adminCatalog=(await buildPublicCatalog(d1,EDITION,{includeAll:true}))!;
    expect(adminCatalog.articles[0].blocks[1]).toMatchObject({id:sample.id,sortOrder:1});

    expect((await getGuideEdition(d1,EDITION))!.revision).toBe(editionRev+3);
  });
  it("rejects unauthenticated, missing/wrong-edition evidence, status injection, bad bilingual, stale CAS",async()=>{
    await seed();
    expect((await admin.request(PATH,{method:"POST",body:JSON.stringify(sample)},envWith(d1))).status).toBe(401);
    expect((await request({...sample,sourceIdsJson:'["wrong"]'})).status).toBe(422);
    expect((await request({...sample,sourceIdsJson:"[]"})).status).toBe(422);
    expect((await request({...sample,status:"approved"})).status).toBe(400);
    expect((await request({...sample,textPt:"   "})).status).toBe(422);
    expect((await request({...sample,expectedRevision:99})).status).toBe(409);
    expect((await listFragments(d1,EDITION,ARTICLE))).toHaveLength(1);
    expect((await getArticle(d1,EDITION,ARTICLE))!.revision).toBe(1);
  });
  it("serializes concurrent distinct appends and safely retires with tombstone",async()=>{
    await seed();
    const result=await Promise.all([request(sample),request({...sample,id:"append_fixture_d2ef654321"})]);
    expect(result.map(x=>x.status).sort()).toEqual([201,409]);
    const fragments=await listFragments(d1,EDITION,ARTICLE);
    expect(fragments).toHaveLength(2);
    const id=fragments[1].id;
    const path=PATH+"/"+id+"/rollback";
    expect((await admin.request(path,authed("POST",{expectedRevision:1}),envWith(d1))).status).toBe(409);
    expect((await admin.request(path,authed("POST",{expectedRevision:2}),envWith(d1))).status).toBe(200);
    expect((await listFragments(d1,EDITION,ARTICLE))[1].status).toBe("retired");
    expect((await request({...sample,id,expectedRevision:3})).status).toBe(409);
    expect((await getArticle(d1,EDITION,ARTICLE))!.revision).toBe(3);
    expect((await listFragments(d1,EDITION,ARTICLE))).toHaveLength(2);
  });
});
