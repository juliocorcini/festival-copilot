/**
 * P2 Validation Tests — cards, tips, schedule, table.
 *
 * Tests full validation for P2 types including error scenarios.
 * Originally delivered by B, integrated with corrected import paths.
 */
import { describe, expect, it } from "vitest";
import {
  validateTemplatePayload,
  TEMPLATE_REGISTRY,
  type CardsPayload,
  type TipsPayload,
  type SchedulePayload,
  type TablePayload,
} from "./guideTemplates";

// ═══════════════════════════════════════════════════════════════
// Registry — P2 types are now editor-ready
// ═══════════════════════════════════════════════════════════════

describe("P2 registry status", () => {
  it("cards, tips, schedule, table are all editorReady", () => {
    for (const t of ["cards", "tips", "schedule", "table"] as const) {
      expect(TEMPLATE_REGISTRY[t].editorReady).toBe(true);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// Cards
// ═══════════════════════════════════════════════════════════════

describe("P2 — cards validation", () => {
  const validCard: CardsPayload = {
    layout: "grid",
    cards: [
      {
        icon: "local_hospital",
        color: "#e74c3c",
        heading: { en: "SAMU / Medical", pt: "SAMU / Médico" },
        text: { en: "Emergency medical service", pt: "Serviço de emergência médica" },
        metric: "192",
      },
      {
        icon: "shield",
        color: "#3498db",
        heading: { en: "Police", pt: "Polícia" },
        text: { en: "Police emergency", pt: "Emergência policial" },
        metric: "190",
      },
    ],
  };

  it("valid cards payload → ok", () => {
    expect(validateTemplatePayload("cards", JSON.stringify(validCard)).ok).toBe(true);
  });

  it("cards with link → ok", () => {
    const payload: CardsPayload = {
      cards: [{ icon: "nightlife", heading: { en: "D-Edge", pt: "D-Edge" }, text: { en: "Club", pt: "Clube" }, link: "https://example.com" }],
    };
    expect(validateTemplatePayload("cards", JSON.stringify(payload)).ok).toBe(true);
  });

  it("cards with footnote → ok", () => {
    const payload: CardsPayload = {
      cards: [{ icon: "help", heading: { en: "X", pt: "Y" }, text: { en: "A", pt: "B" } }],
      footnote: { en: "Note", pt: "Nota" },
    };
    expect(validateTemplatePayload("cards", JSON.stringify(payload)).ok).toBe(true);
  });

  it("empty cards array → error", () => {
    const result = validateTemplatePayload("cards", JSON.stringify({ cards: [] }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("at least"))).toBe(true);
  });

  it("missing icon → error", () => {
    const payload = { cards: [{ icon: "", heading: { en: "X", pt: "Y" }, text: { en: "A", pt: "B" } }] };
    const result = validateTemplatePayload("cards", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("icon"))).toBe(true);
  });

  it("missing heading bilingual → error", () => {
    const payload = { cards: [{ icon: "help", heading: { en: "X" }, text: { en: "A", pt: "B" } }] };
    const result = validateTemplatePayload("cards", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("heading"))).toBe(true);
  });

  it("invalid layout → error", () => {
    const payload = { layout: "flex", cards: [{ icon: "help", heading: { en: "X", pt: "Y" }, text: { en: "A", pt: "B" } }] };
    const result = validateTemplatePayload("cards", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("layout"))).toBe(true);
  });

  it("too many cards (21 > max 20) → error", () => {
    const cards = Array.from({ length: 21 }, (_, i) => ({ icon: "help", heading: { en: `C${i}`, pt: `C${i}` }, text: { en: "x", pt: "x" } }));
    const result = validateTemplatePayload("cards", JSON.stringify({ cards }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("max"))).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// Tips
// ═══════════════════════════════════════════════════════════════

describe("P2 — tips validation", () => {
  it("valid tips with levels → ok", () => {
    const payload: TipsPayload = {
      tips: [
        { icon: "visibility", heading: { en: "Stay aware", pt: "Atenção" }, text: { en: "Be careful.", pt: "Tenha cuidado." }, level: "high" },
        { icon: "smartphone", heading: { en: "Phone", pt: "Celular" }, text: { en: "Don't show.", pt: "Não mostre." }, level: "medium" },
      ],
    };
    expect(validateTemplatePayload("tips", JSON.stringify(payload)).ok).toBe(true);
  });

  it("empty tips array → error", () => {
    const result = validateTemplatePayload("tips", JSON.stringify({ tips: [] }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("at least"))).toBe(true);
  });

  it("invalid level → error", () => {
    const payload = { tips: [{ icon: "help", heading: { en: "X", pt: "Y" }, text: { en: "A", pt: "B" }, level: "critical" }] };
    const result = validateTemplatePayload("tips", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("level"))).toBe(true);
  });

  it("missing tip heading bilingual → error", () => {
    const payload = { tips: [{ icon: "help", heading: "just a string", text: { en: "A", pt: "B" }, level: "high" }] };
    const result = validateTemplatePayload("tips", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("heading"))).toBe(true);
  });

  it("too many tips (11 > max 10) → error", () => {
    const tips = Array.from({ length: 11 }, (_, i) => ({ icon: "help", heading: { en: `T${i}`, pt: `T${i}` }, text: { en: "x", pt: "x" }, level: "low" }));
    const result = validateTemplatePayload("tips", JSON.stringify({ tips }));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Schedule
// ═══════════════════════════════════════════════════════════════

describe("P2 — schedule validation", () => {
  it("valid schedule with dates/times/highlights → ok", () => {
    const payload: SchedulePayload = {
      entries: [
        { label: { en: "Thursday", pt: "Quinta" }, date: "29 APR", time: "—", highlight: false },
        { label: { en: "Friday", pt: "Sexta" }, date: "30 APR", time: "13:00", endTime: "01:00" },
        { label: { en: "Sunday", pt: "Domingo" }, date: "02 MAY", time: "13:00", endTime: "00:00", highlight: true },
      ],
      footnote: { en: "Leave by noon.", pt: "Saia ao meio-dia." },
    };
    expect(validateTemplatePayload("schedule", JSON.stringify(payload)).ok).toBe(true);
  });

  it("empty entries array → error", () => {
    const result = validateTemplatePayload("schedule", JSON.stringify({ entries: [] }));
    expect(result.ok).toBe(false);
  });

  it("missing label bilingual → error", () => {
    const payload = { entries: [{ label: "not bilingual", date: "30 APR" }] };
    const result = validateTemplatePayload("schedule", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("label"))).toBe(true);
  });

  it("highlight must be boolean → error", () => {
    const payload = { entries: [{ label: { en: "X", pt: "Y" }, highlight: "yes" }] };
    const result = validateTemplatePayload("schedule", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("highlight"))).toBe(true);
  });

  it("too many entries (16 > max 15) → error", () => {
    const entries = Array.from({ length: 16 }, (_, i) => ({ label: { en: `E${i}`, pt: `E${i}` } }));
    const result = validateTemplatePayload("schedule", JSON.stringify({ entries }));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Table
// ═══════════════════════════════════════════════════════════════

describe("P2 — table validation", () => {
  it("valid table with columns and rows → ok", () => {
    const payload: TablePayload = {
      columns: [
        { key: "month", header: { en: "Month", pt: "Mês" }, type: "text" },
        { key: "high", header: { en: "High °C", pt: "Máx °C" }, type: "number", align: "center" },
      ],
      rows: [{ month: "April", high: 27 }, { month: "May", high: 24 }],
      caption: { en: "Average weather", pt: "Clima médio" },
    };
    expect(validateTemplatePayload("table", JSON.stringify(payload)).ok).toBe(true);
  });

  it("empty columns → error", () => {
    const result = validateTemplatePayload("table", JSON.stringify({ columns: [], rows: [] }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("at least 1 column"))).toBe(true);
  });

  it("duplicate column keys → error", () => {
    const payload = {
      columns: [
        { key: "name", header: { en: "Name", pt: "Nome" }, type: "text" },
        { key: "name", header: { en: "Name2", pt: "Nome2" }, type: "text" },
      ],
      rows: [{ name: "x" }],
    };
    const result = validateTemplatePayload("table", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("duplicated"))).toBe(true);
  });

  it("invalid column type → error", () => {
    const payload = {
      columns: [{ key: "x", header: { en: "X", pt: "X" }, type: "date" }],
      rows: [{ x: "2024-01-01" }],
    };
    const result = validateTemplatePayload("table", JSON.stringify(payload));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("type"))).toBe(true);
  });

  it("too many columns (11 > max 10) → error", () => {
    const columns = Array.from({ length: 11 }, (_, i) => ({ key: `c${i}`, header: { en: `C${i}`, pt: `C${i}` }, type: "text" }));
    const result = validateTemplatePayload("table", JSON.stringify({ columns, rows: [{}] }));
    expect(result.ok).toBe(false);
  });

  it("too many rows (51 > max 50) → error", () => {
    const rows = Array.from({ length: 51 }, () => ({ name: "x" }));
    const payload = { columns: [{ key: "name", header: { en: "Name", pt: "Nome" }, type: "text" }], rows };
    const result = validateTemplatePayload("table", JSON.stringify(payload));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Multi-festival P2 reuse proof
// ═══════════════════════════════════════════════════════════════

describe("P2 multi-festival reuse", () => {
  it("emergency cards: different numbers per country", () => {
    const brasil: CardsPayload = {
      cards: [
        { icon: "local_hospital", color: "#e74c3c", heading: { en: "SAMU", pt: "SAMU" }, text: { en: "Medical", pt: "Médico" }, metric: "192" },
        { icon: "shield", color: "#3498db", heading: { en: "Police", pt: "Polícia" }, text: { en: "Police", pt: "Polícia" }, metric: "190" },
      ],
    };
    const belgium: CardsPayload = {
      cards: [
        { icon: "local_hospital", color: "#e74c3c", heading: { en: "Emergency", pt: "Emergência" }, text: { en: "Medical + Fire", pt: "Médico + Bombeiros" }, metric: "112" },
        { icon: "shield", color: "#3498db", heading: { en: "Police", pt: "Polícia" }, text: { en: "Police", pt: "Polícia" }, metric: "101" },
      ],
    };

    expect(validateTemplatePayload("cards", JSON.stringify(brasil)).ok).toBe(true);
    expect(validateTemplatePayload("cards", JSON.stringify(belgium)).ok).toBe(true);
    expect(brasil.cards[0].metric).not.toBe(belgium.cards[0].metric);
  });

  it("schedule: different festival dates", () => {
    const brasil: SchedulePayload = {
      entries: [{ label: { en: "Friday", pt: "Sexta" }, date: "30 APR", time: "13:00" }],
    };
    const belgium: SchedulePayload = {
      entries: [{ label: { en: "Friday", pt: "Sexta" }, date: "18 JUL", time: "12:00" }],
    };

    expect(validateTemplatePayload("schedule", JSON.stringify(brasil)).ok).toBe(true);
    expect(validateTemplatePayload("schedule", JSON.stringify(belgium)).ok).toBe(true);
  });

  it("table: different weather data per region", () => {
    const saopaulo: TablePayload = {
      columns: [
        { key: "month", header: { en: "Month", pt: "Mês" }, type: "text" },
        { key: "high", header: { en: "High", pt: "Máx" }, type: "number" },
      ],
      rows: [{ month: "Apr", high: 27 }],
    };
    const belgium: TablePayload = {
      columns: [
        { key: "month", header: { en: "Month", pt: "Mês" }, type: "text" },
        { key: "high", header: { en: "High", pt: "Máx" }, type: "number" },
      ],
      rows: [{ month: "Jul", high: 23 }],
    };

    expect(validateTemplatePayload("table", JSON.stringify(saopaulo)).ok).toBe(true);
    expect(validateTemplatePayload("table", JSON.stringify(belgium)).ok).toBe(true);
  });
});
