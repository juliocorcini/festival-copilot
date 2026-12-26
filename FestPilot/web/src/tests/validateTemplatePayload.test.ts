/**
 * Exhaustive validation tests for validateTemplatePayload().
 * Tests all 12 data-driven types with real valid/invalid payloads.
 * Custom (code-only) tested separately.
 *
 * Run from FestPilot/: npx vitest run web/src/tests/validateTemplatePayload.test.ts
 * or: npx vitest run --root web validateTemplatePayload
 */
import { describe, it, expect } from "vitest";
import { validateTemplatePayload } from "../domain/guideTemplates";

// ═══════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════

const bi = (en: string, pt: string) => ({ en, pt });

function expectValid(type: string, payload: unknown): void {
  const result = validateTemplatePayload(type, JSON.stringify(payload));
  expect(result.ok, `Expected valid but got errors: ${result.errors.join(", ")}`).toBe(true);
  expect(result.errors).toHaveLength(0);
}

function expectInvalid(type: string, payload: unknown, errorSubstring?: string): void {
  const result = validateTemplatePayload(type, JSON.stringify(payload));
  expect(result.ok).toBe(false);
  expect(result.errors.length).toBeGreaterThan(0);
  if (errorSubstring) {
    expect(result.errors.some(e => e.includes(errorSubstring))).toBe(true);
  }
}

// ═══════════════════════════════════════════════════════════════
// P1: compare
// ═══════════════════════════════════════════════════════════════

describe("compare", () => {
  const validPayload = {
    options: [
      {
        name: bi("PIX", "PIX"),
        icon: "pix",
        headline: bi("Free instant transfer", "Transferência instantânea grátis"),
        features: [
          { text: bi("Zero fees", "Sem taxas"), included: true },
          { text: bi("Available 24/7", "Disponível 24h"), included: true },
          { text: bi("International", "Internacional"), included: false },
        ],
      },
      {
        name: bi("Credit Card", "Cartão de Crédito"),
        icon: "credit_card",
        features: [
          { text: bi("Zero fees", "Sem taxas"), included: false },
          { text: bi("Available 24/7", "Disponível 24h"), included: true },
          { text: bi("International", "Internacional"), included: true },
        ],
      },
    ],
    chips: [{ icon: "info", text: bi("Compare methods", "Compare métodos") }],
    note: bi("Rates may vary", "Taxas podem variar"),
  };

  it("accepts valid payload with 2 options, chips, and note", () => {
    expectValid("compare", validPayload);
  });

  it("accepts 4 options (max)", () => {
    const p = { options: Array.from({ length: 4 }, (_, i) => ({
      name: bi(`Option ${i}`, `Opção ${i}`),
      icon: "star",
      features: [{ text: bi("Feature", "Recurso"), included: true }],
    }))};
    expectValid("compare", p);
  });

  it("rejects 1 option (below min=2)", () => {
    expectInvalid("compare", { options: [{ name: bi("A", "A"), icon: "x", features: [] }] }, "at least 2");
  });

  it("rejects 5 options (above max=4)", () => {
    const p = { options: Array.from({ length: 5 }, (_, i) => ({
      name: bi(`O${i}`, `O${i}`), icon: "x", features: [{ text: bi("F", "F"), included: true }],
    }))};
    expectInvalid("compare", p, "max 4");
  });

  it("rejects option without name", () => {
    expectInvalid("compare", {
      options: [
        { icon: "x", features: [{ text: bi("F", "F"), included: true }] },
        { name: bi("B", "B"), icon: "x", features: [{ text: bi("F", "F"), included: true }] },
      ],
    }, "name");
  });

  it("rejects feature with non-boolean included", () => {
    expectInvalid("compare", {
      options: [
        { name: bi("A", "A"), icon: "x", features: [{ text: bi("F", "F"), included: "yes" }] },
        { name: bi("B", "B"), icon: "x", features: [{ text: bi("F", "F"), included: true }] },
      ],
    }, "included must be boolean");
  });

  it("rejects non-array options", () => {
    expectInvalid("compare", { options: "not-array" }, "must be an array");
  });
});

// ═══════════════════════════════════════════════════════════════
// P1: steps
// ═══════════════════════════════════════════════════════════════

describe("steps", () => {
  const validPayload = {
    steps: [
      { icon: "flight", heading: bi("Book flight", "Reserve voo"), text: bi("Find cheapest", "Encontre barato") },
      { icon: "hotel", heading: bi("Book hotel", "Reserve hotel"), text: bi("Near venue", "Perto do local") },
      { icon: "ticket", heading: bi("Buy ticket", "Compre ingresso"), text: bi("Official site", "Site oficial") },
    ],
  };

  it("accepts valid 3-step payload", () => {
    expectValid("steps", validPayload);
  });

  it("accepts exactly 2 steps (min)", () => {
    expectValid("steps", { steps: validPayload.steps.slice(0, 2) });
  });

  it("accepts exactly 10 steps (max)", () => {
    const steps = Array.from({ length: 10 }, (_, i) => ({
      icon: "star", heading: bi(`Step ${i}`, `Passo ${i}`), text: bi("Do it", "Faça"),
    }));
    expectValid("steps", { steps });
  });

  it("rejects 1 step (below min=2)", () => {
    expectInvalid("steps", { steps: [validPayload.steps[0]] }, "at least 2");
  });

  it("rejects 11 steps (above max=10)", () => {
    const steps = Array.from({ length: 11 }, (_, i) => ({
      icon: "star", heading: bi(`S${i}`, `P${i}`), text: bi("T", "T"),
    }));
    expectInvalid("steps", { steps }, "max 10");
  });

  it("rejects step missing icon", () => {
    expectInvalid("steps", {
      steps: [
        { heading: bi("H", "H"), text: bi("T", "T") },
        { icon: "x", heading: bi("H", "H"), text: bi("T", "T") },
      ],
    }, "icon");
  });

  it("rejects step with partial bilingual text", () => {
    expectInvalid("steps", {
      steps: [
        { icon: "x", heading: { en: "Only English" }, text: bi("T", "T") },
        { icon: "x", heading: bi("H", "H"), text: bi("T", "T") },
      ],
    }, "heading");
  });
});

// ═══════════════════════════════════════════════════════════════
// P1: checklist
// ═══════════════════════════════════════════════════════════════

describe("checklist", () => {
  const validPayload = {
    storageKey: "packing-br2027",
    categories: [
      {
        heading: bi("Documents", "Documentos"),
        icon: "badge",
        items: [bi("Passport", "Passaporte"), bi("Visa confirmation", "Confirmação do visto")],
      },
      {
        heading: bi("Tech", "Tecnologia"),
        icon: "phone_android",
        items: [bi("Portable charger", "Carregador portátil")],
      },
    ],
  };

  it("accepts valid checklist with 2 categories", () => {
    expectValid("checklist", validPayload);
  });

  it("rejects missing storageKey", () => {
    const p = { ...validPayload, storageKey: undefined };
    expectInvalid("checklist", p, "storageKey");
  });

  it("rejects storageKey with uppercase", () => {
    expectInvalid("checklist", { ...validPayload, storageKey: "Packing" }, "lowercase");
  });

  it("rejects storageKey with spaces", () => {
    expectInvalid("checklist", { ...validPayload, storageKey: "my packing" }, "lowercase");
  });

  it("rejects empty items array in category", () => {
    expectInvalid("checklist", {
      storageKey: "test",
      categories: [{ heading: bi("H", "H"), icon: "x", items: [] }],
    }, "non-empty");
  });

  it("accepts 8 categories (max)", () => {
    const cats = Array.from({ length: 8 }, (_, i) => ({
      heading: bi(`Cat ${i}`, `Cat ${i}`), icon: "x", items: [bi("I", "I")],
    }));
    expectValid("checklist", { storageKey: "max-test", categories: cats });
  });
});

// ═══════════════════════════════════════════════════════════════
// P2: cards
// ═══════════════════════════════════════════════════════════════

describe("cards", () => {
  const validPayload = {
    layout: "grid" as const,
    cards: [
      { icon: "atm", heading: bi("ATMs", "Caixas"), text: bi("Find nearest", "Encontre"), color: "#FFD700" },
      { icon: "store", heading: bi("Shops", "Lojas"), text: bi("Open 24h", "Aberto 24h"), metric: "50+" },
    ],
    footnote: bi("Prices in EUR", "Preços em EUR"),
  };

  it("accepts valid grid layout with 2 cards", () => {
    expectValid("cards", validPayload);
  });

  it("accepts list layout", () => {
    expectValid("cards", { ...validPayload, layout: "list" });
  });

  it("accepts without layout (optional)", () => {
    const { layout: _, ...noLayout } = validPayload;
    expectValid("cards", noLayout);
  });

  it("rejects invalid layout", () => {
    expectInvalid("cards", { ...validPayload, layout: "carousel" }, "layout must be");
  });

  it("rejects card without heading", () => {
    expectInvalid("cards", {
      cards: [{ icon: "x", text: bi("T", "T") }],
    }, "heading");
  });

  it("accepts 20 cards (max)", () => {
    const cards = Array.from({ length: 20 }, (_, i) => ({
      icon: "star", heading: bi(`C${i}`, `C${i}`), text: bi("T", "T"),
    }));
    expectValid("cards", { cards });
  });

  it("rejects 21 cards (above max)", () => {
    const cards = Array.from({ length: 21 }, (_, i) => ({
      icon: "star", heading: bi(`C${i}`, `C${i}`), text: bi("T", "T"),
    }));
    expectInvalid("cards", { cards }, "max 20");
  });
});

// ═══════════════════════════════════════════════════════════════
// P2: tips
// ═══════════════════════════════════════════════════════════════

describe("tips", () => {
  const validPayload = {
    tips: [
      { icon: "water_drop", heading: bi("Stay hydrated", "Hidrate-se"), text: bi("Drink water", "Beba água"), level: "high" as const },
      { icon: "volume_off", heading: bi("Ear protection", "Proteção"), text: bi("Bring earplugs", "Traga tampões"), level: "medium" as const },
      { icon: "sunny", heading: bi("Sunscreen", "Protetor"), text: bi("Apply often", "Reaplique"), level: "low" as const },
    ],
  };

  it("accepts valid tips with all 3 levels", () => {
    expectValid("tips", validPayload);
  });

  it("rejects invalid level", () => {
    expectInvalid("tips", {
      tips: [{ icon: "x", heading: bi("H", "H"), text: bi("T", "T"), level: "critical" }],
    }, "level must be");
  });

  it("rejects missing icon", () => {
    expectInvalid("tips", {
      tips: [{ heading: bi("H", "H"), text: bi("T", "T"), level: "high" }],
    }, "icon");
  });
});

// ═══════════════════════════════════════════════════════════════
// P2: schedule
// ═══════════════════════════════════════════════════════════════

describe("schedule", () => {
  const validPayload = {
    entries: [
      { label: bi("Gates open", "Portões abrem"), date: "2027-10-01", time: "12:00", highlight: true },
      { label: bi("Main stage", "Palco principal"), date: "2027-10-01", time: "14:00", endTime: "23:00" },
      { label: bi("Closing ceremony", "Encerramento"), date: "2027-10-03", time: "22:00", description: bi("Don't miss", "Não perca") },
    ],
    footnote: bi("Times are local", "Horários locais"),
  };

  it("accepts valid schedule with 3 entries", () => {
    expectValid("schedule", validPayload);
  });

  it("accepts entry with only label (all others optional)", () => {
    expectValid("schedule", { entries: [{ label: bi("Event", "Evento") }] });
  });

  it("rejects non-string date", () => {
    expectInvalid("schedule", {
      entries: [{ label: bi("E", "E"), date: 20271001 }],
    }, "date must be a string");
  });

  it("rejects 16 entries (above max=15)", () => {
    const entries = Array.from({ length: 16 }, (_, i) => ({ label: bi(`E${i}`, `E${i}`) }));
    expectInvalid("schedule", { entries }, "max 15");
  });
});

// ═══════════════════════════════════════════════════════════════
// P2: table
// ═══════════════════════════════════════════════════════════════

describe("table", () => {
  const validPayload = {
    columns: [
      { key: "currency", header: bi("Currency", "Moeda"), type: "text" as const },
      { key: "rate", header: bi("Rate", "Taxa"), type: "number" as const, align: "right" as const },
      { key: "available", header: bi("Available", "Disponível"), type: "boolean" as const },
    ],
    rows: [
      { currency: "BRL", rate: 1.0, available: true },
      { currency: "USD", rate: 5.2, available: true },
      { currency: "EUR", rate: 5.8, available: false },
    ],
    caption: bi("Exchange rates", "Taxas de câmbio"),
  };

  it("accepts valid table with 3 columns and 3 rows", () => {
    expectValid("table", validPayload);
  });

  it("rejects duplicate column keys", () => {
    expectInvalid("table", {
      columns: [
        { key: "name", header: bi("N", "N"), type: "text" },
        { key: "name", header: bi("N2", "N2"), type: "text" },
      ],
      rows: [{ name: "A" }],
    }, "duplicated");
  });

  it("rejects invalid column type", () => {
    expectInvalid("table", {
      columns: [{ key: "x", header: bi("X", "X"), type: "currency" }],
      rows: [{ x: "A" }],
    }, "type must be text/number/boolean/icon");
  });

  it("rejects 51 rows (above max=50)", () => {
    const rows = Array.from({ length: 51 }, (_, i) => ({ x: i }));
    expectInvalid("table", {
      columns: [{ key: "x", header: bi("X", "X"), type: "number" }],
      rows,
    }, "max 50");
  });

  it("rejects empty columns", () => {
    expectInvalid("table", { columns: [], rows: [{ x: 1 }] }, "at least 1 column");
  });
});

// ═══════════════════════════════════════════════════════════════
// P3: highlight
// ═══════════════════════════════════════════════════════════════

describe("highlight", () => {
  const validPayload = {
    name: bi("Dreamville Camp", "Acampamento Dreamville"),
    icon: "camping",
    description: bi("Premium camping experience", "Experiência premium"),
    features: [bi("Private showers", "Chuveiros privativos"), bi("24h security", "Segurança 24h")],
    link: "https://tomorrowland.com/dreamville",
  };

  it("accepts valid highlight", () => {
    expectValid("highlight", validPayload);
  });

  it("accepts without link (optional)", () => {
    const { link: _, ...noLink } = validPayload;
    expectValid("highlight", noLink);
  });

  it("rejects missing name", () => {
    const { name: _, ...noName } = validPayload;
    expectInvalid("highlight", noName, "name");
  });

  it("rejects non-array features", () => {
    expectInvalid("highlight", { ...validPayload, features: "not-array" }, "features must be an array");
  });

  it("rejects non-string link", () => {
    expectInvalid("highlight", { ...validPayload, link: 123 }, "link must be a string");
  });
});

// ═══════════════════════════════════════════════════════════════
// P3: phrase
// ═══════════════════════════════════════════════════════════════

describe("phrase", () => {
  const validPayload = {
    phrases: [
      { local: "Onde fica o embarque?", translation: bi("Where do I board?", "Onde fica o embarque?"), pronunciation: "ON-jee FEE-ka" },
      { local: "Posso pagar por aproximação?", translation: bi("Can I tap my card?", "Posso pagar por aproximação?") },
      { local: "A conta, por favor.", translation: bi("The bill, please.", "A conta, por favor.") },
    ],
  };

  it("accepts valid phrases with and without pronunciation", () => {
    expectValid("phrase", validPayload);
  });

  it("rejects empty local string", () => {
    expectInvalid("phrase", {
      phrases: [{ local: "", translation: bi("T", "T") }],
    }, "local is required");
  });

  it("rejects missing translation", () => {
    expectInvalid("phrase", {
      phrases: [{ local: "Hello" }],
    }, "translation");
  });

  it("rejects 31 phrases (above max=30)", () => {
    const phrases = Array.from({ length: 31 }, (_, i) => ({
      local: `Phrase ${i}`, translation: bi(`T${i}`, `T${i}`),
    }));
    expectInvalid("phrase", { phrases }, "max 30");
  });
});

// ═══════════════════════════════════════════════════════════════
// P3: info
// ═══════════════════════════════════════════════════════════════

describe("info", () => {
  const validPayload = {
    blocks: [
      { icon: "emergency", heading: bi("Emergency", "Emergência"), text: bi("Call 192", "Ligue 192") },
      { icon: "local_hospital", heading: bi("Medical", "Médico"), text: bi("First aid tent", "Tenda de primeiros socorros") },
    ],
  };

  it("accepts valid info blocks", () => {
    expectValid("info", validPayload);
  });

  it("rejects block without icon", () => {
    expectInvalid("info", {
      blocks: [{ heading: bi("H", "H"), text: bi("T", "T") }],
    }, "icon");
  });

  it("rejects 11 blocks (above max=10)", () => {
    const blocks = Array.from({ length: 11 }, (_, i) => ({
      icon: "x", heading: bi(`B${i}`, `B${i}`), text: bi("T", "T"),
    }));
    expectInvalid("info", { blocks }, "max 10");
  });
});

// ═══════════════════════════════════════════════════════════════
// P3: planner
// ═══════════════════════════════════════════════════════════════

describe("planner", () => {
  const validPayload = {
    destinations: [
      { name: bi("Itu", "Itu"), description: bi("Festival site", "Local do festival"), icon: "festival", tags: ["main", "camping"] },
      { name: bi("GRU Airport", "Aeroporto GRU"), description: bi("Main airport", "Aeroporto principal"), icon: "flight_land" },
    ],
  };

  it("accepts valid planner with destinations", () => {
    expectValid("planner", validPayload);
  });

  it("accepts without tags (optional)", () => {
    expectValid("planner", {
      destinations: [{ name: bi("A", "A"), description: bi("D", "D"), icon: "x" }],
    });
  });

  it("rejects non-array tags", () => {
    expectInvalid("planner", {
      destinations: [{ name: bi("A", "A"), description: bi("D", "D"), icon: "x", tags: "camping" }],
    }, "tags must be an array");
  });

  it("rejects 11 destinations (above max=10)", () => {
    const destinations = Array.from({ length: 11 }, (_, i) => ({
      name: bi(`D${i}`, `D${i}`), description: bi("D", "D"), icon: "x",
    }));
    expectInvalid("planner", { destinations }, "max 10");
  });
});

// ═══════════════════════════════════════════════════════════════
// P3: weather
// ═══════════════════════════════════════════════════════════════

describe("weather", () => {
  const validPayload = {
    months: [
      { month: bi("October", "Outubro"), tempHigh: 28, tempLow: 18, rain: 120, icon: "wb_sunny" },
      { month: bi("November", "Novembro"), tempHigh: 30, tempLow: 20, rain: 150, icon: "thunderstorm" },
    ],
  };

  it("accepts valid weather with 2 months", () => {
    expectValid("weather", validPayload);
  });

  it("accepts 12 months (max)", () => {
    const months = Array.from({ length: 12 }, (_, i) => ({
      month: bi(`Month ${i}`, `Mês ${i}`), tempHigh: 25 + i, tempLow: 15 + i, rain: 50 + i * 10, icon: "cloud",
    }));
    expectValid("weather", { months });
  });

  it("rejects non-number tempHigh", () => {
    expectInvalid("weather", {
      months: [{ month: bi("M", "M"), tempHigh: "hot", tempLow: 15, rain: 50, icon: "x" }],
    }, "tempHigh must be a number");
  });

  it("rejects non-number rain", () => {
    expectInvalid("weather", {
      months: [{ month: bi("M", "M"), tempHigh: 25, tempLow: 15, rain: "heavy", icon: "x" }],
    }, "rain must be a number");
  });

  it("rejects 13 months (above max=12)", () => {
    const months = Array.from({ length: 13 }, (_, i) => ({
      month: bi(`M${i}`, `M${i}`), tempHigh: 25, tempLow: 15, rain: 50, icon: "x",
    }));
    expectInvalid("weather", { months }, "max 12");
  });
});

// ═══════════════════════════════════════════════════════════════
// Custom (code-only) — no payload validation
// ═══════════════════════════════════════════════════════════════

describe("custom", () => {
  it("accepts empty object (no validation)", () => {
    expectValid("custom", {});
  });

  it("accepts any arbitrary payload (no validation)", () => {
    expectValid("custom", { anything: "goes", nested: { deep: true } });
  });

  it("accepts null-like payload (no validation)", () => {
    expectValid("custom", { data: null });
  });
});

// ═══════════════════════════════════════════════════════════════
// Cross-cutting
// ═══════════════════════════════════════════════════════════════

describe("cross-cutting", () => {
  it("rejects unknown template type", () => {
    expectInvalid("accordion", { data: [] }, "Unknown template type");
  });

  it("rejects invalid JSON string", () => {
    const result = validateTemplatePayload("compare", "not-json{");
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("Invalid JSON");
  });

  it("rejects non-object payload", () => {
    const result = validateTemplatePayload("compare", '"just a string"');
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("must be a JSON object");
  });

  it("rejects array payload", () => {
    const result = validateTemplatePayload("steps", "[1,2,3]");
    expect(result.ok).toBe(false);
  });
});
