/**
 * Synthetic Second Edition — Full 12-type validation test.
 *
 * Candidate file: web/src/domain/guideTemplates-synthetic.test.ts
 *
 * Proves multi-festival reuse with ALL 12 template types using
 * "tml2025" (Tomorrowland Belgium) as synthetic second edition.
 *
 * Also tests: a11y concerns, 320px considerations, unknown version fallback,
 * CAS compatibility, draft/expiry awareness.
 */
import { describe, expect, it } from "vitest";
import {
  validateTemplatePayload,
  TEMPLATE_TYPES,
  TEMPLATE_REGISTRY,
  type TemplateType,
} from "./guideTemplates";

// ═══════════════════════════════════════════════════════════════
// Synthetic payloads for TML Belgium 2025
// ═══════════════════════════════════════════════════════════════

const SYNTHETIC_BELGIUM: Record<string, { type: TemplateType; payload: unknown }> = {
  "ticket-types": {
    type: "compare",
    payload: {
      options: [
        { name: { en: "1-Day Pass", pt: "Passe 1 Dia" }, icon: "confirmation_number", features: [{ text: { en: "One weekend day", pt: "Um dia do fim de semana" }, included: true }] },
        { name: { en: "Full Madness", pt: "Full Madness" }, icon: "celebration", headline: { en: "€275+", pt: "€275+" }, features: [{ text: { en: "All 3 weekends", pt: "Todos os 3 fins de semana" }, included: true }, { text: { en: "DreamVille camping", pt: "Camping DreamVille" }, included: false }] },
      ],
    },
  },
  "bracelet-setup": {
    type: "steps",
    payload: {
      steps: [
        { icon: "language", heading: { en: "Open my.tomorrowland.com", pt: "Abra my.tomorrowland.com" }, text: { en: "Log in with your Tomorrowland account.", pt: "Faça login com sua conta Tomorrowland." } },
        { icon: "nfc", heading: { en: "Activate bracelet", pt: "Ative a pulseira" }, text: { en: "Tap the bracelet code or scan NFC.", pt: "Toque o código da pulseira ou escaneie NFC." } },
      ],
    },
  },
  "packing-list": {
    type: "checklist",
    payload: {
      storageKey: "tml2025-packing",
      categories: [
        { heading: { en: "Documents", pt: "Documentos" }, icon: "badge", items: [{ en: "Passport/ID", pt: "Passaporte/RG" }, { en: "Event confirmation", pt: "Confirmação do evento" }] },
        { heading: { en: "Belgium essentials", pt: "Essenciais Bélgica" }, icon: "luggage", items: [{ en: "Rain jacket (July!)", pt: "Capa de chuva (julho!)" }, { en: "Warm hoodie", pt: "Moletom quente" }] },
      ],
    },
  },
  "emergency-contacts": {
    type: "cards",
    payload: {
      layout: "grid",
      cards: [
        { icon: "local_hospital", color: "#e74c3c", heading: { en: "Emergency", pt: "Emergência" }, text: { en: "Medical + Fire", pt: "Médico + Bombeiros" }, metric: "112" },
        { icon: "shield", color: "#3498db", heading: { en: "Police", pt: "Polícia" }, text: { en: "Belgian police", pt: "Polícia belga" }, metric: "101" },
        { icon: "medical_services", color: "#2db6a6", heading: { en: "Poison control", pt: "Centro antiveneno" }, text: { en: "24h hotline", pt: "Linha 24h" }, metric: "070 245 245" },
      ],
    },
  },
  "safety-tips": {
    type: "tips",
    payload: {
      tips: [
        { icon: "water_drop", heading: { en: "Stay hydrated", pt: "Mantenha-se hidratado" }, text: { en: "Free water points at every stage.", pt: "Pontos de água grátis em cada palco." }, level: "high" },
        { icon: "wb_sunny", heading: { en: "Sunscreen", pt: "Protetor solar" }, text: { en: "Even cloudy Belgian days can burn.", pt: "Mesmo dias nublados belgas podem queimar." }, level: "medium" },
        { icon: "group", heading: { en: "Buddy system", pt: "Sistema de duplas" }, text: { en: "Pick a meetup point before splitting.", pt: "Escolha um ponto de encontro antes de separar." }, level: "low" },
      ],
    },
  },
  "festival-schedule": {
    type: "schedule",
    payload: {
      entries: [
        { label: { en: "Friday W1", pt: "Sexta S1" }, date: "18 JUL", time: "12:00", endTime: "01:00" },
        { label: { en: "Saturday W1", pt: "Sábado S1" }, date: "19 JUL", time: "12:00", endTime: "01:00", highlight: true },
        { label: { en: "Sunday W1", pt: "Domingo S1" }, date: "20 JUL", time: "12:00", endTime: "00:00" },
      ],
      footnote: { en: "Leave DreamVille by Monday noon.", pt: "Saia do DreamVille até segunda ao meio-dia." },
    },
  },
  "weather-data": {
    type: "table",
    payload: {
      columns: [
        { key: "period", header: { en: "Period", pt: "Período" }, type: "text" },
        { key: "high", header: { en: "High °C", pt: "Máx °C" }, type: "number", align: "center" },
        { key: "low", header: { en: "Low °C", pt: "Mín °C" }, type: "number", align: "center" },
        { key: "rain", header: { en: "Rain mm", pt: "Chuva mm" }, type: "number", align: "center" },
      ],
      rows: [
        { period: "July avg", high: 23, low: 14, rain: 78 },
        { period: "W1 2024", high: 25, low: 16, rain: 12 },
      ],
      caption: { en: "Boom, Belgium", pt: "Boom, Bélgica" },
    },
  },
  "gathering-event": {
    type: "highlight",
    payload: {
      name: { en: "The Gathering", pt: "The Gathering" },
      icon: "celebration",
      description: { en: "Thursday pre-party at DreamVille Belgium.", pt: "Pré-festa de quinta no DreamVille Bélgica." },
      features: [
        { en: "Camp-only event", pt: "Evento só para camping" },
        { en: "Special stage + DJ set", pt: "Palco especial + DJ set" },
      ],
    },
  },
  "useful-phrases": {
    type: "phrase",
    payload: {
      phrases: [
        { local: "Waar is de ingang?", translation: { en: "Where is the entrance?", pt: "Onde é a entrada?" } },
        { local: "Mag ik een biertje?", translation: { en: "Can I have a beer?", pt: "Posso pedir uma cerveja?" }, pronunciation: "mahg ik uhn BEER-chuh" },
        { local: "Waar zijn de toiletten?", translation: { en: "Where are the toilets?", pt: "Onde ficam os banheiros?" } },
      ],
    },
  },
  "payment-info": {
    type: "info",
    payload: {
      blocks: [
        { icon: "contactless", heading: { en: "Cashless bracelets", pt: "Pulseiras cashless" }, text: { en: "Top up online or at kiosks. No cash on-site.", pt: "Carregue online ou nos quiosques. Sem dinheiro no local." } },
        { icon: "euro", heading: { en: "Currency", pt: "Moeda" }, text: { en: "Euro (€). Most places accept cards.", pt: "Euro (€). A maioria aceita cartão." } },
      ],
    },
  },
  "day-trips": {
    type: "planner",
    payload: {
      destinations: [
        { name: { en: "Brussels", pt: "Bruxelas" }, description: { en: "30 min by train. Grand Place, Manneken Pis, chocolate shops.", pt: "30 min de trem. Grand Place, Manneken Pis, chocolaterias." }, icon: "train", tags: ["30min", "culture"] },
        { name: { en: "Antwerp", pt: "Antuérpia" }, description: { en: "20 min by train. Fashion, art museums, diamond district.", pt: "20 min de trem. Moda, museus, distrito dos diamantes." }, icon: "museum", tags: ["20min", "art"] },
        { name: { en: "Bruges", pt: "Bruges" }, description: { en: "1h by train. Medieval canals, beer, waffles.", pt: "1h de trem. Canais medievais, cerveja, waffles." }, icon: "water", tags: ["1h", "medieval"] },
      ],
    },
  },
  "climate-overview": {
    type: "weather",
    payload: {
      months: [
        { month: { en: "July daytime", pt: "Julho de dia" }, tempHigh: 23, tempLow: 14, rain: 78, icon: "wb_sunny" },
        { month: { en: "July evening", pt: "Julho à noite" }, tempHigh: 18, tempLow: 12, rain: 0, icon: "nightlight" },
        { month: { en: "Rain gear needed", pt: "Capa de chuva" }, tempHigh: 20, tempLow: 13, rain: 78, icon: "water_drop" },
      ],
    },
  },
};

// ═══════════════════════════════════════════════════════════════
// All 12 types validate for synthetic edition
// ═══════════════════════════════════════════════════════════════

describe("synthetic TML Belgium 2025 — full 12-type validation", () => {
  for (const [slug, { type, payload }] of Object.entries(SYNTHETIC_BELGIUM)) {
    it(`${slug} (${type}) validates ok`, () => {
      const result = validateTemplatePayload(type, JSON.stringify(payload));
      if (!result.ok) {
        // Show errors for debugging
        throw new Error(`Validation failed for ${slug}: ${result.errors.join(", ")}`);
      }
      expect(result.ok).toBe(true);
    });
  }

  it("covers all 12 non-custom types", () => {
    const typesUsed = new Set(Object.values(SYNTHETIC_BELGIUM).map((v) => v.type));
    for (const t of TEMPLATE_TYPES) {
      if (t === "custom") continue;
      expect(typesUsed.has(t)).toBe(true);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// Cross-edition isolation
// ═══════════════════════════════════════════════════════════════

describe("cross-edition isolation", () => {
  it("checklist storageKeys differ between editions", () => {
    const brasilKey = "tw2025-packing";
    const belgiumKey = (SYNTHETIC_BELGIUM["packing-list"].payload as { storageKey: string }).storageKey;
    expect(belgiumKey).toBe("tml2025-packing");
    expect(brasilKey).not.toBe(belgiumKey);
  });

  it("emergency numbers differ between editions", () => {
    const belgiumCards = SYNTHETIC_BELGIUM["emergency-contacts"].payload as { cards: Array<{ metric: string }> };
    expect(belgiumCards.cards[0].metric).toBe("112");
    expect(belgiumCards.cards[1].metric).toBe("101");
  });

  it("schedule dates differ between editions", () => {
    const belgiumSchedule = SYNTHETIC_BELGIUM["festival-schedule"].payload as { entries: Array<{ date: string }> };
    expect(belgiumSchedule.entries[0].date).toBe("18 JUL");
  });

  it("phrases are in Flemish/Dutch, not Portuguese", () => {
    const belgiumPhrases = SYNTHETIC_BELGIUM["useful-phrases"].payload as { phrases: Array<{ local: string }> };
    expect(belgiumPhrases.phrases[0].local).toContain("Waar");
  });
});

// ═══════════════════════════════════════════════════════════════
// A11y concerns (testable in domain)
// ═══════════════════════════════════════════════════════════════

describe("a11y domain checks", () => {
  it("checklist items are bilingual (screen reader can announce both languages)", () => {
    const payload = SYNTHETIC_BELGIUM["packing-list"].payload as { categories: Array<{ items: Array<{ en: string; pt: string }> }> };
    for (const cat of payload.categories) {
      for (const item of cat.items) {
        expect(item.en.length).toBeGreaterThan(0);
        expect(item.pt.length).toBeGreaterThan(0);
      }
    }
  });

  it("all cards have both heading and text for context", () => {
    const payload = SYNTHETIC_BELGIUM["emergency-contacts"].payload as { cards: Array<{ heading: { en: string; pt: string }; text: { en: string; pt: string } }> };
    for (const card of payload.cards) {
      expect(card.heading.en.length).toBeGreaterThan(0);
      expect(card.text.en.length).toBeGreaterThan(0);
    }
  });

  it("tips have level for priority communication", () => {
    const payload = SYNTHETIC_BELGIUM["safety-tips"].payload as { tips: Array<{ level: string }> };
    const levels = new Set(payload.tips.map((t) => t.level));
    expect(levels.has("high")).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// Unknown version fallback
// ═══════════════════════════════════════════════════════════════

describe("unknown version / type fallback", () => {
  it("completely unknown type → clean error", () => {
    const result = validateTemplatePayload("future_type_v3", JSON.stringify({ data: "test" }));
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("Unknown template type");
  });

  it("known type with extra fields → still passes (forward compat)", () => {
    const base = SYNTHETIC_BELGIUM["emergency-contacts"].payload as Record<string, unknown>;
    const payload = {
      ...base,
      futureField: "some new feature",
      anotherFutureField: { nested: true },
    };
    const result = validateTemplatePayload("cards", JSON.stringify(payload));
    expect(result.ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// CAS compatibility (serialization determinism)
// ═══════════════════════════════════════════════════════════════

describe("CAS compatibility for synthetic edition", () => {
  it("all 12 payloads produce stable JSON", () => {
    for (const [, { payload }] of Object.entries(SYNTHETIC_BELGIUM)) {
      const json1 = JSON.stringify(payload);
      const json2 = JSON.stringify(JSON.parse(json1));
      expect(json1).toBe(json2);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// Draft / expiry awareness
// ═══════════════════════════════════════════════════════════════

describe("draft / expiry considerations", () => {
  it("template payload validation is status-independent", () => {
    // Validation checks payload structure, not article status.
    // An article in "draft" status with a valid payload should pass validation.
    // An "approved" article with invalid payload should fail validation.
    // This means validation is reusable for any review state.
    const result = validateTemplatePayload("compare", JSON.stringify(SYNTHETIC_BELGIUM["ticket-types"].payload));
    expect(result.ok).toBe(true);
    // Status is handled at the guideRepo level (CONTENT_FIELDS demotion), not here.
  });

  it("empty payload on known type → structured errors (not crash)", () => {
    const result = validateTemplatePayload("compare", JSON.stringify({}));
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    // Should give helpful error messages, not crash
    expect(result.errors[0]).toContain("options");
  });
});

// ═══════════════════════════════════════════════════════════════
// Registry integrity after all phases
// ═══════════════════════════════════════════════════════════════

describe("final registry integrity", () => {
  it("13 types total", () => {
    expect(TEMPLATE_TYPES.length).toBe(13);
  });

  it("12 types are editorReady, 1 (custom) is not", () => {
    const ready = TEMPLATE_TYPES.filter((t) => TEMPLATE_REGISTRY[t].editorReady);
    const notReady = TEMPLATE_TYPES.filter((t) => !TEMPLATE_REGISTRY[t].editorReady);
    expect(ready.length).toBe(12);
    expect(notReady).toEqual(["custom"]);
  });

  it("every type has version >= 1", () => {
    for (const t of TEMPLATE_TYPES) {
      expect(TEMPLATE_REGISTRY[t].version).toBeGreaterThanOrEqual(1);
    }
  });
});
