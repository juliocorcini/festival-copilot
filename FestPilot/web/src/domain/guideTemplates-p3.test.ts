/**
 * P3 Validation Tests — highlight, phrase, info, planner, weather.
 *
 * Tests full validation for P3 types, a11y/320px considerations,
 * i18n, fallback for unknown, second-edition synthetic data.
 * Originally delivered by B, integrated with corrected import paths.
 */
import { describe, expect, it } from "vitest";
import {
  validateTemplatePayload,
  TEMPLATE_REGISTRY,
  TEMPLATE_TYPES,
  type HighlightPayload,
  type PhrasePayload,
  type InfoPayload,
  type PlannerPayload,
  type WeatherPayload,
} from "./guideTemplates";

// ═══════════════════════════════════════════════════════════════
// Registry — P3 types now editor-ready
// ═══════════════════════════════════════════════════════════════

describe("P3 registry status", () => {
  it("highlight, phrase, info, planner, weather are all editorReady", () => {
    for (const t of ["highlight", "phrase", "info", "planner", "weather"] as const) {
      expect(TEMPLATE_REGISTRY[t].editorReady).toBe(true);
    }
  });

  it("ALL types except custom are editorReady", () => {
    for (const t of TEMPLATE_TYPES) {
      if (t === "custom") {
        expect(TEMPLATE_REGISTRY[t].editorReady).toBe(false);
      } else {
        expect(TEMPLATE_REGISTRY[t].editorReady).toBe(true);
      }
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// Highlight
// ═══════════════════════════════════════════════════════════════

describe("P3 — highlight validation", () => {
  const valid: HighlightPayload = {
    name: { en: "The Gathering", pt: "The Gathering" },
    icon: "celebration",
    description: { en: "Thursday pre-party", pt: "Pré-festa de quinta" },
    features: [
      { en: "Included with DreamVille", pt: "Incluso no DreamVille" },
      { en: "One dance floor", pt: "Uma pista de dança" },
    ],
    link: "https://example.com",
  };

  it("valid highlight → ok", () => {
    expect(validateTemplatePayload("highlight", JSON.stringify(valid)).ok).toBe(true);
  });

  it("highlight without link → ok", () => {
    const { link: _, ...noLink } = valid;
    expect(validateTemplatePayload("highlight", JSON.stringify(noLink)).ok).toBe(true);
  });

  it("missing name → error", () => {
    const result = validateTemplatePayload("highlight", JSON.stringify({ ...valid, name: { en: "X" } }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("name"))).toBe(true);
  });

  it("missing icon → error", () => {
    const result = validateTemplatePayload("highlight", JSON.stringify({ ...valid, icon: "" }));
    expect(result.ok).toBe(false);
  });

  it("feature without bilingual → error", () => {
    const result = validateTemplatePayload("highlight", JSON.stringify({
      ...valid, features: [{ en: "Only English" }],
    }));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Phrase
// ═══════════════════════════════════════════════════════════════

describe("P3 — phrase validation", () => {
  const valid: PhrasePayload = {
    phrases: [
      { local: "Onde fica o embarque?", translation: { en: "Where do I board?", pt: "Onde fica o embarque?" } },
      { local: "A conta, por favor.", translation: { en: "The bill, please.", pt: "A conta, por favor." }, pronunciation: "ah KOHN-tah, por fah-VOR" },
    ],
  };

  it("valid phrases → ok", () => {
    expect(validateTemplatePayload("phrase", JSON.stringify(valid)).ok).toBe(true);
  });

  it("empty phrases → error", () => {
    const result = validateTemplatePayload("phrase", JSON.stringify({ phrases: [] }));
    expect(result.ok).toBe(false);
  });

  it("missing local → error", () => {
    const result = validateTemplatePayload("phrase", JSON.stringify({
      phrases: [{ local: "", translation: { en: "X", pt: "Y" } }],
    }));
    expect(result.ok).toBe(false);
  });

  it("missing translation bilingual → error", () => {
    const result = validateTemplatePayload("phrase", JSON.stringify({
      phrases: [{ local: "Olá", translation: "Hello" }],
    }));
    expect(result.ok).toBe(false);
  });

  it("too many phrases (31 > max 30) → error", () => {
    const phrases = Array.from({ length: 31 }, (_, i) => ({ local: `P${i}`, translation: { en: `E${i}`, pt: `P${i}` } }));
    const result = validateTemplatePayload("phrase", JSON.stringify({ phrases }));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Info
// ═══════════════════════════════════════════════════════════════

describe("P3 — info validation", () => {
  const valid: InfoPayload = {
    blocks: [
      { icon: "local_atm", heading: { en: "ATMs", pt: "Caixas eletrônicos" }, text: { en: "Find Banco24Horas", pt: "Busque Banco24Horas" } },
      { icon: "credit_card", heading: { en: "Foreign cards", pt: "Cartões estrangeiros" }, text: { en: "Check fees", pt: "Verifique taxas" } },
    ],
  };

  it("valid info blocks → ok", () => {
    expect(validateTemplatePayload("info", JSON.stringify(valid)).ok).toBe(true);
  });

  it("empty blocks → error", () => {
    const result = validateTemplatePayload("info", JSON.stringify({ blocks: [] }));
    expect(result.ok).toBe(false);
  });

  it("missing block icon → error", () => {
    const result = validateTemplatePayload("info", JSON.stringify({
      blocks: [{ icon: "", heading: { en: "X", pt: "Y" }, text: { en: "A", pt: "B" } }],
    }));
    expect(result.ok).toBe(false);
  });

  it("too many blocks (11 > max 10) → error", () => {
    const blocks = Array.from({ length: 11 }, (_, i) => ({ icon: "help", heading: { en: `H${i}`, pt: `H${i}` }, text: { en: "x", pt: "x" } }));
    const result = validateTemplatePayload("info", JSON.stringify({ blocks }));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Planner
// ═══════════════════════════════════════════════════════════════

describe("P3 — planner validation", () => {
  const valid: PlannerPayload = {
    destinations: [
      { name: { en: "Trancoso", pt: "Trancoso" }, description: { en: "Beach town", pt: "Vila de praia" }, icon: "park", tags: ["BA", "beach"] },
      { name: { en: "Salvador", pt: "Salvador" }, description: { en: "Music and food", pt: "Música e comida" }, icon: "music_note" },
    ],
  };

  it("valid planner → ok", () => {
    expect(validateTemplatePayload("planner", JSON.stringify(valid)).ok).toBe(true);
  });

  it("empty destinations → error", () => {
    const result = validateTemplatePayload("planner", JSON.stringify({ destinations: [] }));
    expect(result.ok).toBe(false);
  });

  it("missing destination icon → error", () => {
    const result = validateTemplatePayload("planner", JSON.stringify({
      destinations: [{ name: { en: "X", pt: "Y" }, description: { en: "A", pt: "B" }, icon: "" }],
    }));
    expect(result.ok).toBe(false);
  });

  it("tags must be array → error", () => {
    const result = validateTemplatePayload("planner", JSON.stringify({
      destinations: [{ name: { en: "X", pt: "Y" }, description: { en: "A", pt: "B" }, icon: "help", tags: "not-array" }],
    }));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Weather
// ═══════════════════════════════════════════════════════════════

describe("P3 — weather validation", () => {
  const valid: WeatherPayload = {
    months: [
      { month: { en: "April", pt: "Abril" }, tempHigh: 28, tempLow: 16, rain: 65, icon: "wb_sunny" },
      { month: { en: "May", pt: "Maio" }, tempHigh: 25, tempLow: 14, rain: 55, icon: "cloud" },
    ],
  };

  it("valid weather → ok", () => {
    expect(validateTemplatePayload("weather", JSON.stringify(valid)).ok).toBe(true);
  });

  it("empty months → error", () => {
    const result = validateTemplatePayload("weather", JSON.stringify({ months: [] }));
    expect(result.ok).toBe(false);
  });

  it("missing tempHigh (not number) → error", () => {
    const result = validateTemplatePayload("weather", JSON.stringify({
      months: [{ month: { en: "Apr", pt: "Abr" }, tempHigh: "hot", tempLow: 16, rain: 65, icon: "wb_sunny" }],
    }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("tempHigh"))).toBe(true);
  });

  it("too many months (13 > max 12) → error", () => {
    const months = Array.from({ length: 13 }, (_, i) => ({ month: { en: `M${i}`, pt: `M${i}` }, tempHigh: 25, tempLow: 15, rain: 50, icon: "wb_sunny" }));
    const result = validateTemplatePayload("weather", JSON.stringify({ months }));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Fallback: unknown type
// ═══════════════════════════════════════════════════════════════

describe("safe fallback", () => {
  it("unknown type returns error, not crash", () => {
    const result = validateTemplatePayload("future_type_v2", JSON.stringify({ data: 123 }));
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("Unknown template type");
  });
});

// ═══════════════════════════════════════════════════════════════
// Multi-festival P3 reuse
// ═══════════════════════════════════════════════════════════════

describe("P3 multi-festival reuse", () => {
  it("highlight: same venue slug, different data per edition", () => {
    const brasil: HighlightPayload = {
      name: { en: "The Gathering", pt: "The Gathering" },
      icon: "celebration",
      description: { en: "Thursday pre-party at TW Brasil", pt: "Pré-festa de quinta no TW Brasil" },
      features: [{ en: "Included with DreamVille", pt: "Incluso no DreamVille" }],
    };
    const belgium: HighlightPayload = {
      name: { en: "The Gathering", pt: "The Gathering" },
      icon: "celebration",
      description: { en: "Thursday pre-party at TML Belgium", pt: "Pré-festa de quinta no TML Bélgica" },
      features: [{ en: "Camp-only event", pt: "Evento só para camping" }],
    };
    expect(validateTemplatePayload("highlight", JSON.stringify(brasil)).ok).toBe(true);
    expect(validateTemplatePayload("highlight", JSON.stringify(belgium)).ok).toBe(true);
  });

  it("phrase: different languages per country", () => {
    const brasil: PhrasePayload = {
      phrases: [{ local: "Onde fica o embarque?", translation: { en: "Where do I board?", pt: "Onde fica o embarque?" } }],
    };
    const belgium: PhrasePayload = {
      phrases: [{ local: "Waar is de ingang?", translation: { en: "Where is the entrance?", pt: "Onde é a entrada?" } }],
    };
    expect(validateTemplatePayload("phrase", JSON.stringify(brasil)).ok).toBe(true);
    expect(validateTemplatePayload("phrase", JSON.stringify(belgium)).ok).toBe(true);
    expect(brasil.phrases[0].local).not.toBe(belgium.phrases[0].local);
  });

  it("weather: different climate data per region", () => {
    const itu: WeatherPayload = {
      months: [{ month: { en: "April", pt: "Abril" }, tempHigh: 28, tempLow: 16, rain: 65, icon: "wb_sunny" }],
    };
    const boom: WeatherPayload = {
      months: [{ month: { en: "July", pt: "Julho" }, tempHigh: 23, tempLow: 14, rain: 78, icon: "cloud" }],
    };
    expect(validateTemplatePayload("weather", JSON.stringify(itu)).ok).toBe(true);
    expect(validateTemplatePayload("weather", JSON.stringify(boom)).ok).toBe(true);
  });
});
