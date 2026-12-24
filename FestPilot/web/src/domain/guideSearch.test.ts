/**
 * Guide search engine tests (Step 05 — LEIA).
 *
 * Tests the LEIA challenge table: each query must return the expected slug(s)
 * among the top results. Also tests normalization, cross-language search,
 * empty queries, and unknown queries.
 *
 * Required gate tag: [FP05-SEARCH]
 */

// @vitest-environment node
import { describe, it, expect, beforeAll } from "vitest";
import { buildSearchIndex, normalize, searchGuide, type SearchIndex } from "./guideSearch";
import type { GuideArticle } from "./guide";

// ---------------------------------------------------------------------------
// Fixtures: minimal articles matching the LEIA slug table
// ---------------------------------------------------------------------------

function art(slug: string, overrides: Partial<GuideArticle> = {}): GuideArticle {
  return {
    slug,
    categoryId: "test",
    title: { en: slug, pt: slug },
    summary: { en: "", pt: "" },
    keywords: "",
    related: null,
    next: null,
    actionId: "check",
    sourcePage: 0,
    aliases: [],
    blocks: [],
    callout: null,
    pageContent: null,
    sourceIds: [],
    ...overrides,
  };
}

const articles: GuideArticle[] = [
  art("gru-shuttle", {
    title: { en: "Is there a shuttle from GRU?", pt: "Tem shuttle saindo de GRU?" },
    keywords: "gru shuttle guarulhos bus camping ônibus",
    summary: { en: "Yes, there is an official shuttle from Guarulhos airport to DreamVille.", pt: "Sim, existe shuttle oficial de Guarulhos ao DreamVille." },
  }),
  art("esim", {
    title: { en: "Which Claro eSIM do I pick?", pt: "Qual eSIM da Claro eu escolho?" },
    keywords: "esim chip claro cpf passport passaporte visitor visitante sim card",
    summary: { en: "Get the Flex Pass if you have a foreign passport.", pt: "Pegue o Flex Pass com passaporte estrangeiro." },
  }),
  art("lockers", {
    title: { en: "Does every locker have USB?", pt: "Todo armário tem USB?" },
    keywords: "locker usb stuff overnight armario guardar pertences",
    summary: { en: "All lockers at the festival had USB in the edition described.", pt: "Todos os armários tinham USB na edição descrita." },
  }),
  art("metro-night", {
    title: { en: "Does the metro run all night?", pt: "O metrô funciona a noite toda?" },
    keywords: "metro subway night saturday sabado 24h last ultimo horario",
    summary: { en: "Weekend metro extensions run until late.", pt: "Extensão de fim de semana funciona até tarde." },
  }),
  art("luz-transfer", {
    title: { en: "Where do I transfer at Luz?", pt: "Onde faço baldeação na Luz?" },
    keywords: "luz transfer pinheiros baldeação train trem station estação",
    summary: { en: "Transfer at Luz station between lines.", pt: "Baldeação na estação Luz entre linhas." },
  }),
  art("budget", {
    title: { en: "How many Pearls per day?", pt: "Quantas Pearls por dia?" },
    keywords: "budget pearls day dia carregar per quanto gastar",
    summary: { en: "Budget 40–60 Pearls per person per day.", pt: "Reserve 40–60 Pearls por pessoa por dia." },
  }),
  art("pearls", {
    title: { en: "How do I pay with Pearls?", pt: "Como pago com Pearls?" },
    keywords: "pearls pay pagamento pagar cashless pulseira bracelet carregar dia day",
    summary: { en: "Load Pearls on your bracelet and tap to pay.", pt: "Carregue Pearls na pulseira e aproxime para pagar." },
  }),
  art("meetup", {
    title: { en: "How to find the group without signal?", pt: "Como achar a turma sem internet?" },
    keywords: "meetup friends group turma signal internet sinal perdi lost",
    summary: { en: "Agree on a meeting point and backup time.", pt: "Combine ponto de encontro e horário alternativo." },
  }),
  art("help", {
    title: { en: "I lost something or need help", pt: "Perdi algo ou preciso de ajuda" },
    keywords: "help lost found perdi pulseira bracelet perdidos achados ajuda",
    summary: { en: "Go to the help desk or ask staff.", pt: "Vá ao balcão de atendimento." },
  }),
  art("phrases", {
    title: { en: "How do I say this in Portuguese?", pt: "Como peço isso em português?" },
    keywords: "phrases portuguese português falar dizer pedir perdi pulseira lost bracelet",
    summary: { en: "Key phrases for the festival.", pt: "Frases úteis para o festival." },
    blocks: [
      { text: { en: "I lost my bracelet. Can you help?", pt: "Perdi minha pulseira. Pode me ajudar?" } },
    ],
  }),
  art("plugs", {
    title: { en: "Will my plug work in Brazil?", pt: "Meu plugue serve no Brasil?" },
    keywords: "plug tomada uk power adapter outlet voltage",
    summary: { en: "Brazil uses Type N plugs.", pt: "O Brasil usa tomadas tipo N." },
  }),
  art("pitch", {
    title: { en: "Where do I pitch my tent?", pt: "Onde monto minha barraca?" },
    keywords: "pitch tent barraca montar camping dreamville onde",
    summary: { en: "Arrive early for a good spot.", pt: "Chegue cedo para um bom lugar." },
  }),
];

let index: SearchIndex;

beforeAll(() => {
  index = buildSearchIndex(articles);
});

// ---------------------------------------------------------------------------
// [FP05-SEARCH] — LEIA challenge table
// ---------------------------------------------------------------------------

describe("[FP05-SEARCH] guide search challenge table", () => {
  it("'GRU shuttle' → gru-shuttle first", () => {
    const r = searchGuide(index, "GRU shuttle");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("gru-shuttle");
  });

  it("'ônibus de guarulhos pro camping' → gru-shuttle first", () => {
    const r = searchGuide(index, "ônibus de guarulhos pro camping");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("gru-shuttle");
  });

  it("'chip sem cpf' → esim", () => {
    const r = searchGuide(index, "chip sem cpf");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("esim");
  });

  it("'esim with passport' → esim", () => {
    const r = searchGuide(index, "esim with passport");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("esim");
  });

  it("'can I leave my stuff overnight' → lockers", () => {
    const r = searchGuide(index, "can I leave my stuff overnight");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("lockers");
  });

  it("'armario usb' → lockers", () => {
    const r = searchGuide(index, "armario usb");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("lockers");
  });

  it("'metro sabado 24h' → metro-night", () => {
    const r = searchGuide(index, "metro sabado 24h");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("metro-night");
  });

  it("'last metro' → metro-night", () => {
    const r = searchGuide(index, "last metro");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("metro-night");
  });

  it("'pinheiros from luz' → luz-transfer", () => {
    const r = searchGuide(index, "pinheiros from luz");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("luz-transfer");
  });

  it("'quanto carregar por dia' → budget first, then pearls", () => {
    const r = searchGuide(index, "quanto carregar por dia");
    expect(r.length).toBeGreaterThanOrEqual(2);
    expect(r[0].slug).toBe("budget");
    expect(r.some((x) => x.slug === "pearls")).toBe(true);
  });

  it("'pearls per day' → budget first", () => {
    const r = searchGuide(index, "pearls per day");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("budget");
  });

  it("'perdi minha turma' → meetup", () => {
    const r = searchGuide(index, "perdi minha turma");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("meetup");
  });

  it("'no signal friends' → meetup", () => {
    const r = searchGuide(index, "no signal friends");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("meetup");
  });

  it("'perdi a pulseira' → help and phrases in results", () => {
    const r = searchGuide(index, "perdi a pulseira");
    expect(r.length).toBeGreaterThanOrEqual(2);
    const slugs = r.map((x) => x.slug);
    expect(slugs).toContain("help");
    expect(slugs).toContain("phrases");
  });

  it("'lost and found' → help in results", () => {
    const r = searchGuide(index, "lost and found");
    expect(r.length).toBeGreaterThan(0);
    const slugs = r.map((x) => x.slug);
    expect(slugs).toContain("help");
  });

  it("'tomada' → plugs", () => {
    const r = searchGuide(index, "tomada");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("plugs");
  });

  it("'uk plug' → plugs", () => {
    const r = searchGuide(index, "uk plug");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("plugs");
  });

  it("'where to pitch' → pitch", () => {
    const r = searchGuide(index, "where to pitch");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("pitch");
  });

  it("'onde monto a barraca' → pitch", () => {
    const r = searchGuide(index, "onde monto a barraca");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("pitch");
  });

  it("random unrelated text → no results", () => {
    const r = searchGuide(index, "quantum physics entanglement theorem");
    expect(r).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Normalization and edge cases
// ---------------------------------------------------------------------------

describe("[FP05-SEARCH] normalization", () => {
  it("strips diacritics", () => {
    expect(normalize("ônibus")).toBe("onibus");
    expect(normalize("São Paulo")).toBe("sao paulo");
    expect(normalize("baldeação")).toBe("baldeacao");
  });

  it("collapses hyphens and underscores to spaces", () => {
    expect(normalize("gru-shuttle")).toBe("gru shuttle");
    expect(normalize("metro_night")).toBe("metro night");
  });

  it("lowercases", () => {
    expect(normalize("GRU Shuttle")).toBe("gru shuttle");
  });

  it("empty query returns no results", () => {
    expect(searchGuide(index, "")).toHaveLength(0);
    expect(searchGuide(index, "   ")).toHaveLength(0);
  });

  it("cross-language: PT query finds EN article", () => {
    const r = searchGuide(index, "baldeação");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("luz-transfer");
  });

  it("cross-language: EN query finds PT content", () => {
    const r = searchGuide(index, "pulseira");
    expect(r.length).toBeGreaterThan(0);
    // "pulseira" is in help and pearls keywords
    const slugs = r.map((x) => x.slug);
    expect(slugs.some((s) => s === "help" || s === "pearls")).toBe(true);
  });
});
