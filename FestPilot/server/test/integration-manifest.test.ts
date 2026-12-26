/**
 * Integration Manifest — full end-to-end simulation via Hono test client.
 *
 * Tests the complete integration workflow:
 * Phase 0: Insert 9 new evidence records (s110–s118)
 * Phase 1: POST new articles via admin PUT (create slug + flat fields)
 * Phase 2: ADD FRAGMENT to existing articles via admin POST fragments
 * Phase 3: CAS chain — personalize triple (sequential, revision-linked)
 * Phase 4: Idempotency — full replay produces no duplicates
 * Phase 5: Verification readback
 *
 * Uses real D1 schema (all migrations), real admin routes, real repo functions.
 * No wrangler, no network, no production data.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import { admin } from "../src/api/admin";
import {
  getArticle,
  listEvidence,
  listFragments,
  replaceCategories,
  replaceEvidence,
  replaceFragments,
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
const NOW = "2026-12-26T12:00:00.000Z";
const TOKEN = "fpadm_test_local_manifest";

function envWith(db: D1Database): Env {
  return { DB: db, ADMIN_TOKEN: TOKEN } as unknown as Env;
}

function authed(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };
}

function makeArticle(slug: string, cat: string): GuideArticle {
  return {
    slug,
    editionSlug: EDITION,
    revision: 1,
    categoryId: cat,
    titleEn: `Title ${slug}`,
    titlePt: `Título ${slug}`,
    summaryEn: `Summary EN for ${slug}.`,
    summaryPt: `Resumo PT para ${slug}.`,
    summaryKind: "practical",
    summaryStatus: "draft",
    keywords: slug.replace(/-/g, " "),
    relatedSlug: null,
    nextSlug: null,
    actionId: "check",
    sourcePage: 1,
    aliasesJson: "[]",
    sourceIdsJson: '["s002"]',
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
  };
}

const EXISTING_EVIDENCE = [
  { id: "s001", url: "https://tomorrowland.com/en/terms-and-conditions", titleEn: "Terms & Conditions 2027", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s002", url: "https://tomorrowland.com/en/terms-brazil", titleEn: "Terms Brazil 2027", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s003", url: "https://tomorrowland.com/en/dreamville", titleEn: "Dreamville", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s006", url: "https://tomorrowland.com/en/personalize", titleEn: "Personalize", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s010", url: "https://tomorrowland.com/en/stay", titleEn: "Stay", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s011", url: "https://tomorrowland.com/en/tickets", titleEn: "Tickets", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s012", url: "https://tomorrowland.com/en/tent-rental", titleEn: "Tent Rental", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s013", url: "https://tomorrowland.com/en/purchase", titleEn: "Purchase", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s020", url: "https://tomorrowland.com/en/cashless", titleEn: "Cashless", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s021", url: "https://tomorrowland.com/en/payments", titleEn: "Payments", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s034", url: "https://www.gru.com.br/en", titleEn: "GRU Airport", titlePt: null, publisher: "GRU", checkedAtUtc: NOW, validUntil: null },
  { id: "s038", url: "https://tomorrowland.com/en/safety", titleEn: "Safety", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s048", url: "https://tomorrowland.com/en/shuttle", titleEn: "Shuttle", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s053", url: "https://www.cidadedesaopaulo.com/", titleEn: "São Paulo Tourism", titlePt: null, publisher: "SPTuris", checkedAtUtc: NOW, validUntil: null },
  { id: "s060", url: "https://tomorrowland.com/en/global-journey", titleEn: "Global Journey", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s062", url: "https://tomorrowland.com/en/checkout", titleEn: "Checkout", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
  { id: "s063", url: "https://tomorrowland.com/en/pearls", titleEn: "Pearls", titlePt: null, publisher: "Tomorrowland", checkedAtUtc: NOW, validUntil: null },
];

const NEW_EVIDENCE = [
  { id: "s110", url: "https://ims.com.br/en/unidade/ims-paulista/", titleEn: "IMS Paulista", titlePt: "IMS Paulista", publisher: "IMS", checkedAtUtc: NOW, validUntil: null },
  { id: "s111", url: "https://japanhousesp.com.br/visite/", titleEn: "Japan House SP", titlePt: "Japan House SP", publisher: "Japan House SP", checkedAtUtc: NOW, validUntil: null },
  { id: "s112", url: "https://museudofutebol.org.br/horarios-e-ingressos/", titleEn: "Football Museum", titlePt: "Museu do Futebol", publisher: "Museu do Futebol", checkedAtUtc: NOW, validUntil: null },
  { id: "s113", url: "https://pinacoteca.org.br/visita/planeje-sua-visita/", titleEn: "Pinacoteca", titlePt: "Pinacoteca", publisher: "Pinacoteca de São Paulo", checkedAtUtc: NOW, validUntil: null },
  { id: "s114", url: "https://www.museudalinguaportuguesa.org.br/mlp/o-museu/", titleEn: "Museum Portuguese Language", titlePt: "Museu da Língua Portuguesa", publisher: "Museu da Língua", checkedAtUtc: NOW, validUntil: null },
  { id: "s115", url: "https://prefeitura.sp.gov.br/web/sesana/feiras_livres", titleEn: "SP Street Markets", titlePt: "Feiras Livres SP", publisher: "Prefeitura SP", checkedAtUtc: NOW, validUntil: null },
  { id: "s116", url: "https://prefeitura.sp.gov.br/w/servico/mercado-municipal-paulistano", titleEn: "Mercadão", titlePt: "Mercado Municipal", publisher: "Prefeitura SP", checkedAtUtc: NOW, validUntil: null },
  { id: "s117", url: "https://www.metro.sp.gov.br/sua-viagem/turismetro/", titleEn: "Turismêtro", titlePt: "Turismêtro", publisher: "Metrô SP", checkedAtUtc: NOW, validUntil: null },
  { id: "s118", url: "https://prefeitura.sp.gov.br/web/turismo/", titleEn: "SP Tourism Portal", titlePt: "Portal Turismo SP", publisher: "Prefeitura SP", checkedAtUtc: NOW, validUntil: null },
];

const TARGET_ARTICLES: Array<{ slug: string; cat: string }> = [
  { slug: "camp-arrival", cat: "arrival-entry" },
  { slug: "personalize", cat: "arrival-entry" },
  { slug: "passes", cat: "arrival-entry" },
  { slug: "shuttle", cat: "transport" },
  { slug: "allowed", cat: "rules-safety" },
  { slug: "cards", cat: "money-payments" },
  { slug: "stay", cat: "accommodation" },
  { slug: "help", cat: "help-accessibility" },
  { slug: "car", cat: "transport" },
  { slug: "tent-rental", cat: "accommodation" },
];

let d1: D1Database;
let env: Env;

beforeAll(async () => {
  const db = await createSqliteDb(allMigrations);
  d1 = makeD1(db);
  env = envWith(d1);

  await upsertGuideEdition(d1, { slug: EDITION, origin: "manifest-test", sourceHash: null }, NOW);
  await replaceCategories(d1, EDITION, [
    { id: "arrival-entry", nameEn: "Arrival & Entry", namePt: "Chegada", sortOrder: 0 },
    { id: "accommodation", nameEn: "Accommodation", namePt: "Hospedagem", sortOrder: 1 },
    { id: "transport", nameEn: "Transport", namePt: "Transporte", sortOrder: 2 },
    { id: "rules-safety", nameEn: "Rules & Safety", namePt: "Regras", sortOrder: 3 },
    { id: "money-payments", nameEn: "Money", namePt: "Dinheiro", sortOrder: 4 },
    { id: "help-accessibility", nameEn: "Help", namePt: "Ajuda", sortOrder: 5 },
    { id: "sao-paulo", nameEn: "São Paulo", namePt: "São Paulo", sortOrder: 6 },
    { id: "departure", nameEn: "Departure", namePt: "Retorno", sortOrder: 7 },
  ]);

  await replaceEvidence(d1, EDITION, EXISTING_EVIDENCE);

  for (const { slug, cat } of TARGET_ARTICLES) {
    await upsertArticle(d1, makeArticle(slug, cat));
    await replaceFragments(d1, EDITION, slug, [
      { sortOrder: 0, kind: "official", status: "draft", headingEn: "Overview", headingPt: "Visão Geral", textEn: `Existing content for ${slug}.`, textPt: `Conteúdo para ${slug}.`, sourceIdsJson: '["s002"]', verifiedAtUtc: NOW, validUntil: null },
    ]);
  }
});

// ============================================================
// PHASE 0 — Evidence
// ============================================================

describe("Phase 0 — Insert new evidence (s110–s118)", () => {
  it("inserts all 9 evidence records", async () => {
    for (const ev of NEW_EVIDENCE) {
      const res = await admin.request(`/guides/${EDITION}/evidence`, authed("POST", ev), env);
      expect(res.status, `insert ${ev.id}`).toBe(201);
      const body = await res.json() as { evidence: { id: string } };
      expect(body.evidence.id).toBe(ev.id);
    }
  });

  it("evidence count = existing + new", async () => {
    const all = await listEvidence(d1, EDITION);
    expect(all).toHaveLength(EXISTING_EVIDENCE.length + NEW_EVIDENCE.length);
  });

  it("idempotent replay returns 200", async () => {
    for (const ev of NEW_EVIDENCE) {
      const res = await admin.request(`/guides/${EDITION}/evidence`, authed("POST", ev), env);
      expect(res.status, `replay ${ev.id}`).toBe(200);
    }
  });

  it("different content on same id returns 409", async () => {
    const res = await admin.request(
      `/guides/${EDITION}/evidence`,
      authed("POST", { ...NEW_EVIDENCE[0], url: "https://changed.example.com/" }),
      env,
    );
    expect(res.status).toBe(409);
  });
});

// ============================================================
// PHASE 1 — New articles
// ============================================================

describe("Phase 1 — POST new articles", () => {
  const NEW_SLUGS = [
    { slug: "bracelet-delivery", cat: "arrival-entry" },
    { slug: "ticket-change-refund", cat: "arrival-entry" },
    { slug: "access-reentry", cat: "rules-safety" },
    { slug: "accessible-festival", cat: "help-accessibility" },
    { slug: "departure-checklist", cat: "departure" },
    { slug: "sp-art-nature", cat: "sao-paulo" },
    { slug: "sp-rainy-day", cat: "sao-paulo" },
    { slug: "sp-pinacoteca-luz", cat: "sao-paulo" },
    { slug: "sp-arrival-return", cat: "sao-paulo" },
    { slug: "sp-food-markets", cat: "sao-paulo" },
  ];

  it("creates all 10 articles via POST", async () => {
    for (const spec of NEW_SLUGS) {
      const res = await admin.request(
        `/guides/${EDITION}/articles`,
        authed("POST", {
          slug: spec.slug,
          titleEn: `Title ${spec.slug}`,
          titlePt: `Título ${spec.slug}`,
          summaryEn: `Summary ${spec.slug}.`,
          summaryPt: `Resumo ${spec.slug}.`,
          categoryId: spec.cat,
          summaryKind: "practical",
          actionId: "read",
        }),
        env,
      );
      expect(res.status, `create ${spec.slug}`).toBe(201);
    }
  });

  it("articles exist in DB with revision 1", async () => {
    for (const spec of NEW_SLUGS) {
      const art = await getArticle(d1, EDITION, spec.slug);
      expect(art, `${spec.slug} exists`).not.toBeNull();
      expect(art!.revision).toBe(1);
    }
  });

  it("no slug collision with pre-seeded articles", () => {
    const preSeeded = new Set(TARGET_ARTICLES.map((a) => a.slug));
    for (const spec of NEW_SLUGS) {
      expect(preSeeded.has(spec.slug), `collision: ${spec.slug}`).toBe(false);
    }
  });
});

// ============================================================
// PHASE 2 — ADD FRAGMENT (non-chain)
// ============================================================

describe("Phase 2 — ADD FRAGMENT to existing articles", () => {
  const FRAG_OPS = [
    { slug: "camp-arrival", id: "append_p0_02a_checkin_times", src: ["s002", "s003"] },
    { slug: "passes", id: "append_p0_07_id_age", src: ["s002", "s011"] },
    { slug: "shuttle", id: "append_p0_10_missed_shuttle", src: ["s002", "s048"] },
    { slug: "allowed", id: "append_p0_12_medication", src: ["s002", "s001"] },
    { slug: "cards", id: "append_p1_06_payment_compare", src: ["s020", "s021"] },
    { slug: "stay", id: "append_p1_07_global_journey", src: ["s060", "s010"] },
    { slug: "passes", id: "append_p1_01_purchase_process", src: ["s002", "s013"] },
    { slug: "tent-rental", id: "append_p1_02_tent_compare", src: ["s002", "s012", "s003"] },
    { slug: "help", id: "append_p1_05a_lost_items", src: ["s002", "s048"] },
    { slug: "car", id: "append_p1_05b_rideshare", src: ["s002"] },
  ];

  it("appends all 10 fragments via POST with CAS", async () => {
    for (const op of FRAG_OPS) {
      const art = await getArticle(d1, EDITION, op.slug);
      expect(art, `${op.slug} must exist`).not.toBeNull();

      const res = await admin.request(
        `/guides/${EDITION}/articles/${op.slug}/fragments`,
        authed("POST", {
          id: op.id,
          expectedRevision: art!.revision,
          kind: "official",
          textEn: `Content about ${op.id}.`,
          textPt: `Conteúdo sobre ${op.id}.`,
          headingEn: `Heading ${op.id}`,
          headingPt: `Título ${op.id}`,
          sourceIdsJson: JSON.stringify(op.src),
          verifiedAtUtc: NOW,
        }),
        env,
      );
      expect(res.status, `append ${op.id} to ${op.slug}: got ${res.status} body=${await res.clone().text()}`).toBe(201);
    }
  });

  it("all fragments exist in DB", async () => {
    for (const op of FRAG_OPS) {
      const frags = await listFragments(d1, EDITION, op.slug);
      const found = frags.find((f) => f.id === op.id);
      expect(found, `${op.id} in ${op.slug}`).toBeDefined();
    }
  });

  it("articles with appended fragments have >1 fragment", async () => {
    const slugs = [...new Set(FRAG_OPS.map((o) => o.slug))];
    for (const slug of slugs) {
      const frags = await listFragments(d1, EDITION, slug);
      expect(frags.length, `${slug}`).toBeGreaterThan(1);
    }
  });

  it("replay of same fragment id returns 200 or 201 (idempotent)", async () => {
    const op = FRAG_OPS[0];
    const art = await getArticle(d1, EDITION, op.slug);
    const res = await admin.request(
      `/guides/${EDITION}/articles/${op.slug}/fragments`,
      authed("POST", {
        id: op.id,
        expectedRevision: art!.revision,
        kind: "official",
        textEn: `Content about ${op.id}.`,
        textPt: `Conteúdo sobre ${op.id}.`,
        headingEn: `Heading ${op.id}`,
        headingPt: `Título ${op.id}`,
        sourceIdsJson: JSON.stringify(op.src),
        verifiedAtUtc: NOW,
      }),
      env,
    );
    expect([200, 201]).toContain(res.status);
  });
});

// ============================================================
// PHASE 3 — CAS chain: personalize triple
// ============================================================

describe("Phase 3 — CAS chain: personalize triple", () => {
  const CHAIN = [
    { id: "append_p0_03_treasure_case", src: ["s002"] },
    { id: "append_p0_02b_bracelet_deadline", src: ["s002"] },
    { id: "append_p0_06_personalisation_deadline", src: ["s002", "s006"] },
  ];

  it("appends 3 fragments sequentially with chained revisions", async () => {
    let art = await getArticle(d1, EDITION, "personalize");
    let currentRev = art!.revision;

    for (const frag of CHAIN) {
      const res = await admin.request(
        `/guides/${EDITION}/articles/personalize/fragments`,
        authed("POST", {
          id: frag.id,
          expectedRevision: currentRev,
          kind: "official",
          textEn: `${frag.id} verified content.`,
          textPt: `${frag.id} conteúdo verificado.`,
          headingEn: `Heading ${frag.id}`,
          headingPt: `Título ${frag.id}`,
          sourceIdsJson: JSON.stringify(frag.src),
          verifiedAtUtc: NOW,
        }),
        env,
      );
      expect(res.status, `chain ${frag.id}`).toBe(201);
      const body = await res.json() as { revision: number };
      expect(body.revision, `rev after ${frag.id}`).toBe(currentRev + 1);
      currentRev = body.revision;
    }
  });

  it("wrong CAS revision is rejected", async () => {
    const res = await admin.request(
      `/guides/${EDITION}/articles/personalize/fragments`,
      authed("POST", {
        id: "append_bad_cas_test",
        expectedRevision: 1,
        kind: "official",
        textEn: "Should fail.",
        textPt: "Deveria falhar.",
        sourceIdsJson: '["s002"]',
      }),
      env,
    );
    expect(res.status).toBe(409);
  });

  it("personalize has 4 fragments (1 original + 3 chain)", async () => {
    const frags = await listFragments(d1, EDITION, "personalize");
    expect(frags).toHaveLength(4);
    for (const frag of CHAIN) {
      expect(frags.map((f) => f.id)).toContain(frag.id);
    }
  });
});

// ============================================================
// PHASE 4 — Readback
// ============================================================

describe("Phase 4 — Verification readback", () => {
  it("all 20 article slugs are in DB (10 target + 10 new)", async () => {
    const all = [...TARGET_ARTICLES.map((a) => a.slug),
      "bracelet-delivery", "ticket-change-refund", "access-reentry",
      "accessible-festival", "departure-checklist",
      "sp-art-nature", "sp-rainy-day", "sp-pinacoteca-luz",
      "sp-arrival-return", "sp-food-markets",
    ];
    for (const slug of all) {
      const art = await getArticle(d1, EDITION, slug);
      expect(art, `${slug} readable`).not.toBeNull();
    }
  });

  it("total evidence = 26 (17 existing + 9 new)", async () => {
    const all = await listEvidence(d1, EDITION);
    expect(all).toHaveLength(26);
  });

  it("total unique fragment ids across appended articles", async () => {
    const appendedSlugs = [...new Set([
      "camp-arrival", "passes", "shuttle", "allowed", "cards",
      "stay", "help", "car", "tent-rental", "personalize",
    ])];
    let totalAppended = 0;
    for (const slug of appendedSlugs) {
      const frags = await listFragments(d1, EDITION, slug);
      const appended = frags.filter((f) => f.id?.startsWith("append_"));
      totalAppended += appended.length;
    }
    expect(totalAppended).toBe(13);
  });
});
