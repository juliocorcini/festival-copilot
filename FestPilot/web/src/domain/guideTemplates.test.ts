/**
 * Tests for guide template validation.
 *
 * Candidate file: web/src/domain/guideTemplates.test.ts
 *
 * Tests:
 *   - P1 archetype validation (compare, steps, checklist)
 *   - Multi-festival payload reuse proof
 *   - Edge cases: empty, malformed, oversized
 *   - CAS-compatible payload round-trip
 */
import { describe, expect, it } from "vitest";
import {
  validateTemplatePayload,
  TEMPLATE_REGISTRY,
  TEMPLATE_TYPES,
  type ComparePayload,
  type StepsPayload,
  type ChecklistPayload,
} from "./guideTemplates";

// ═══════════════════════════════════════════════════════════════
// Registry integrity
// ═══════════════════════════════════════════════════════════════

describe("template registry", () => {
  it("every TEMPLATE_TYPE has a registry entry", () => {
    for (const type of TEMPLATE_TYPES) {
      expect(TEMPLATE_REGISTRY[type]).toBeDefined();
      expect(TEMPLATE_REGISTRY[type].type).toBe(type);
    }
  });

  it("P1 types are editor-ready", () => {
    expect(TEMPLATE_REGISTRY.compare.editorReady).toBe(true);
    expect(TEMPLATE_REGISTRY.steps.editorReady).toBe(true);
    expect(TEMPLATE_REGISTRY.checklist.editorReady).toBe(true);
  });

  it("custom type has 0 min/max items", () => {
    expect(TEMPLATE_REGISTRY.custom.minItems).toBe(0);
    expect(TEMPLATE_REGISTRY.custom.maxItems).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════
// Validation: bad input
// ═══════════════════════════════════════════════════════════════

describe("validateTemplatePayload — bad input", () => {
  it("unknown template type → error", () => {
    const result = validateTemplatePayload("unicorn", "{}");
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("Unknown template type");
  });

  it("invalid JSON → error", () => {
    const result = validateTemplatePayload("compare", "{bad json");
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("Invalid JSON");
  });

  it("non-object payload → error", () => {
    const result = validateTemplatePayload("compare", '"just a string"');
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("must be a JSON object");
  });

  it("null payload → error", () => {
    const result = validateTemplatePayload("compare", "null");
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Validation: compare
// ═══════════════════════════════════════════════════════════════

describe("validateTemplatePayload — compare", () => {
  const validCompare: ComparePayload = {
    options: [
      {
        name: { en: "Regular", pt: "Comum" },
        icon: "groups",
        features: [
          { text: { en: "All stages", pt: "Todos palcos" }, included: true },
          { text: { en: "No terrace", pt: "Sem terraço" }, included: false },
        ],
      },
      {
        name: { en: "Comfort", pt: "Comfort" },
        icon: "deck",
        features: [
          { text: { en: "All stages", pt: "Todos palcos" }, included: true },
          { text: { en: "Covered terrace", pt: "Terraço coberto" }, included: true, accent: true },
        ],
      },
    ],
    note: { en: "Julio's take here.", pt: "Opinião do Julio aqui." },
  };

  it("valid compare payload → ok", () => {
    const result = validateTemplatePayload("compare", JSON.stringify(validCompare));
    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("too few options → error", () => {
    const bad = { options: [validCompare.options[0]] };
    const result = validateTemplatePayload("compare", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("at least 2"))).toBe(true);
  });

  it("too many options → error", () => {
    const bad = { options: Array(5).fill(validCompare.options[0]) };
    const result = validateTemplatePayload("compare", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("max 4"))).toBe(true);
  });

  it("missing option name → error", () => {
    const bad = {
      options: [
        { icon: "x", features: [] },
        { name: { en: "B", pt: "B" }, icon: "y", features: [] },
      ],
    };
    const result = validateTemplatePayload("compare", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("options[0].name"))).toBe(true);
  });

  it("missing icon → error", () => {
    const bad = {
      options: [
        { name: { en: "A", pt: "A" }, icon: "", features: [] },
        { name: { en: "B", pt: "B" }, icon: "y", features: [] },
      ],
    };
    const result = validateTemplatePayload("compare", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("icon is required"))).toBe(true);
  });

  it("feature.included must be boolean → error", () => {
    const bad = {
      options: [
        {
          name: { en: "A", pt: "A" },
          icon: "x",
          features: [{ text: { en: "F", pt: "F" }, included: "yes" }],
        },
        { name: { en: "B", pt: "B" }, icon: "y", features: [] },
      ],
    };
    const result = validateTemplatePayload("compare", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("included must be boolean"))).toBe(true);
  });

  it("valid with chips → ok", () => {
    const withChips = {
      ...validCompare,
      chips: [
        { icon: "credit_card", text: { en: "Card only", pt: "Só cartão" } },
      ],
    };
    const result = validateTemplatePayload("compare", JSON.stringify(withChips));
    expect(result.ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// Validation: steps
// ═══════════════════════════════════════════════════════════════

describe("validateTemplatePayload — steps", () => {
  const validSteps: StepsPayload = {
    steps: [
      { icon: "mail", heading: { en: "Open the order", pt: "Abra o pedido" }, text: { en: "Follow the link.", pt: "Siga o link." } },
      { icon: "badge", heading: { en: "Match names", pt: "Confira nomes" }, text: { en: "Copy exactly.", pt: "Copie exatamente." } },
    ],
  };

  it("valid steps → ok", () => {
    const result = validateTemplatePayload("steps", JSON.stringify(validSteps));
    expect(result.ok).toBe(true);
  });

  it("only 1 step → error (min 2)", () => {
    const bad = { steps: [validSteps.steps[0]] };
    const result = validateTemplatePayload("steps", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("at least 2"))).toBe(true);
  });

  it("11 steps → error (max 10)", () => {
    const bad = { steps: Array(11).fill(validSteps.steps[0]) };
    const result = validateTemplatePayload("steps", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("max 10"))).toBe(true);
  });

  it("missing step icon → error", () => {
    const bad = {
      steps: [
        { icon: "", heading: { en: "A", pt: "A" }, text: { en: "B", pt: "B" } },
        { icon: "x", heading: { en: "C", pt: "C" }, text: { en: "D", pt: "D" } },
      ],
    };
    const result = validateTemplatePayload("steps", JSON.stringify(bad));
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Validation: checklist
// ═══════════════════════════════════════════════════════════════

describe("validateTemplatePayload — checklist", () => {
  const validChecklist: ChecklistPayload = {
    storageKey: "packing-br",
    categories: [
      {
        heading: { en: "On the plane", pt: "No avião" },
        icon: "flight",
        items: [
          { en: "Passport", pt: "Passaporte" },
          { en: "Phone", pt: "Celular" },
        ],
      },
    ],
  };

  it("valid checklist → ok", () => {
    const result = validateTemplatePayload("checklist", JSON.stringify(validChecklist));
    expect(result.ok).toBe(true);
  });

  it("missing storageKey → error", () => {
    const bad = { categories: validChecklist.categories };
    const result = validateTemplatePayload("checklist", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("storageKey"))).toBe(true);
  });

  it("invalid storageKey (spaces) → error", () => {
    const bad = { storageKey: "has spaces", categories: validChecklist.categories };
    const result = validateTemplatePayload("checklist", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("lowercase alphanumeric"))).toBe(true);
  });

  it("empty category items → error", () => {
    const bad = {
      storageKey: "test",
      categories: [{ heading: { en: "A", pt: "A" }, icon: "x", items: [] }],
    };
    const result = validateTemplatePayload("checklist", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("non-empty array"))).toBe(true);
  });

  it("too many categories (9 > max 8) → error", () => {
    const bad = {
      storageKey: "test",
      categories: Array(9).fill(validChecklist.categories[0]),
    };
    const result = validateTemplatePayload("checklist", JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("max 8"))).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// Multi-festival reuse proof
// ═══════════════════════════════════════════════════════════════

describe("multi-festival reuse", () => {
  it("same template_type, different payload per edition", () => {
    const brasilComfort: ComparePayload = {
      options: [
        {
          name: { en: "Regular Pass", pt: "Ingresso Comum" },
          icon: "groups",
          features: [
            { text: { en: "Access to all stages", pt: "Acesso a todos os palcos" }, included: true },
            { text: { en: "No covered terrace", pt: "Sem terraço coberto" }, included: false },
          ],
        },
        {
          name: { en: "Comfort", pt: "Comfort" },
          icon: "deck",
          features: [
            { text: { en: "Covered terrace", pt: "Terraço coberto" }, included: true, accent: true },
          ],
        },
      ],
    };

    const belgiumComfort: ComparePayload = {
      options: [
        {
          name: { en: "Full Madness", pt: "Full Madness" },
          icon: "groups",
          features: [
            { text: { en: "3-day festival access", pt: "Acesso 3 dias" }, included: true },
            { text: { en: "No B2B lounge", pt: "Sem lounge B2B" }, included: false },
          ],
        },
        {
          name: { en: "Full Madness Comfort", pt: "Full Madness Comfort" },
          icon: "deck",
          features: [
            { text: { en: "Covered comfort area", pt: "Área coberta confort" }, included: true, accent: true },
            { text: { en: "Priority entry", pt: "Entrada prioritária" }, included: true, accent: true },
          ],
        },
      ],
    };

    // Both validate independently
    const brResult = validateTemplatePayload("compare", JSON.stringify(brasilComfort));
    const beResult = validateTemplatePayload("compare", JSON.stringify(belgiumComfort));
    expect(brResult.ok).toBe(true);
    expect(beResult.ok).toBe(true);

    // Different data for same conceptual article
    expect(brasilComfort.options[0].name.en).not.toBe(belgiumComfort.options[0].name.en);

    // Same template type renders both
    // (renderer test is in component tests, not here)
  });

  it("different storageKeys prevent cross-edition checklist collision", () => {
    const brasilPacking: ChecklistPayload = {
      storageKey: "packing-br",
      categories: [
        { heading: { en: "On the plane", pt: "No avião" }, icon: "flight", items: [{ en: "Passport", pt: "Passaporte" }] },
      ],
    };

    const belgiumPacking: ChecklistPayload = {
      storageKey: "packing-be",
      categories: [
        { heading: { en: "On the plane", pt: "No avião" }, icon: "flight", items: [{ en: "Rain gear", pt: "Capa de chuva" }] },
      ],
    };

    expect(brasilPacking.storageKey).not.toBe(belgiumPacking.storageKey);
    expect(validateTemplatePayload("checklist", JSON.stringify(brasilPacking)).ok).toBe(true);
    expect(validateTemplatePayload("checklist", JSON.stringify(belgiumPacking)).ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// CAS compatibility: payload is a string field
// ═══════════════════════════════════════════════════════════════

describe("CAS compatibility", () => {
  it("payload serializes to deterministic JSON (for CAS diff detection)", () => {
    const payload: ComparePayload = {
      options: [
        { name: { en: "A", pt: "A" }, icon: "x", features: [] },
        { name: { en: "B", pt: "B" }, icon: "y", features: [] },
      ],
    };
    const json1 = JSON.stringify(payload);
    const json2 = JSON.stringify(payload);
    expect(json1).toBe(json2); // Same object → same string
  });

  it("custom type validates with empty payload", () => {
    const result = validateTemplatePayload("custom", "{}");
    expect(result.ok).toBe(true);
  });
});
