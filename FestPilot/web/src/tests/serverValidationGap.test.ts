/**
 * Server-side template validation gap tests.
 *
 * Verifies that validateTemplatePayload() correctly accepts
 * all existing D1 payloads and rejects known-invalid payloads.
 * Ensures the server patch won't break backward compatibility.
 *
 * Run: npx vitest run serverValidationGap
 */
import { describe, it, expect } from "vitest";
import { validateTemplatePayload } from "../domain/guideTemplates";
import {
  validatePayloadSize,
  safeHref,
} from "../../../server/src/api/guidePayloadSecurity";

const bi = (en: string, pt: string) => ({ en, pt });

// ═══════════════════════════════════════════════════════════════
// 1. Backward Compatibility — Existing D1 Payloads
// ═══════════════════════════════════════════════════════════════

describe("Backward compatibility — existing D1 payloads", () => {
  const EXISTING_PAYLOADS: [string, string, string][] = [
    // [edition, templateType, payloadJson]
    [
      "belgium/location",
      "planner",
      '{"destinations":[{"name":{"en":"Destination","pt":"Destino"},"description":{"en":"How to arrive","pt":"Como chegar"},"icon":"place"}]}',
    ],
    [
      "belgium/packing",
      "checklist",
      '{"storageKey":"tomorrowland-belgium-2026-packing","categories":[{"heading":{"en":"Essential","pt":"Essencial"},"icon":"checklist","items":[{"en":"Item 1","pt":"Item 1"},{"en":"Item 2","pt":"Item 2"}]}]}',
    ],
    [
      "belgium/weather",
      "weather",
      '{"months":[{"month":{"en":"Month","pt":"Mês"},"tempHigh":25,"tempLow":15,"rain":50,"icon":"thermostat"}]}',
    ],
    [
      "br2028/location",
      "planner",
      '{"destinations":[{"name":{"en":"Venue 2028","pt":"Local 2028"},"description":{"en":"Updated directions","pt":"Instruções atualizadas"},"icon":"directions"}]}',
    ],
  ];

  for (const [label, type, payload] of EXISTING_PAYLOADS) {
    it(`accepts existing ${label} (${type}) — no retroactive rejection`, () => {
      const result = validateTemplatePayload(type, payload);
      expect(result.ok, `Existing D1 payload ${label} would be rejected: ${result.errors.join(", ")}`).toBe(true);
    });

    it(`size-validates existing ${label} (${type})`, () => {
      const result = validatePayloadSize(payload);
      expect(result.ok).toBe(true);
    });
  }
});

// ═══════════════════════════════════════════════════════════════
// 2. Server Should Reject — Invalid Payloads
// ═══════════════════════════════════════════════════════════════

describe("Server should reject — invalid payloads", () => {
  it("rejects compare with 0 options (min=2)", () => {
    const r = validateTemplatePayload("compare", '{"options":[]}');
    expect(r.ok).toBe(false);
    expect(r.errors.some(e => e.includes("at least 2"))).toBe(true);
  });

  it("rejects steps with missing heading (non-bilingual)", () => {
    const r = validateTemplatePayload("steps", JSON.stringify({
      steps: [
        { icon: "x", heading: "just english", text: bi("T", "T") },
        { icon: "x", heading: bi("H", "H"), text: bi("T", "T") },
      ],
    }));
    expect(r.ok).toBe(false);
    expect(r.errors.some(e => e.includes("heading"))).toBe(true);
  });

  it("rejects checklist with invalid storageKey (uppercase)", () => {
    const r = validateTemplatePayload("checklist", JSON.stringify({
      storageKey: "INVALID-KEY",
      categories: [{ heading: bi("H", "H"), icon: "x", items: [bi("I", "I")] }],
    }));
    expect(r.ok).toBe(false);
    expect(r.errors.some(e => e.includes("lowercase"))).toBe(true);
  });

  it("rejects weather with string tempHigh", () => {
    const r = validateTemplatePayload("weather", JSON.stringify({
      months: [{ month: bi("M", "M"), tempHigh: "hot", tempLow: 15, rain: 50, icon: "x" }],
    }));
    expect(r.ok).toBe(false);
    expect(r.errors.some(e => e.includes("tempHigh"))).toBe(true);
  });

  it("rejects unknown template type", () => {
    const r = validateTemplatePayload("unknown_type", '{"data":true}');
    expect(r.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 3. Server Size + Domain Validation Interaction
// ═══════════════════════════════════════════════════════════════

describe("Size + domain validation interaction", () => {
  it("valid payload passes both size and domain checks", () => {
    const payload = JSON.stringify({
      tips: [
        { icon: "water", heading: bi("Drink water", "Beba água"), text: bi("Stay hydrated", "Hidrate-se"), level: "high" },
      ],
    });
    expect(validatePayloadSize(payload).ok).toBe(true);
    expect(validateTemplatePayload("tips", payload).ok).toBe(true);
  });

  it("oversized but structurally valid payload fails size first (413)", () => {
    const bigPayload = JSON.stringify({
      tips: [
        { icon: "x", heading: bi("H", "H"), text: bi("x".repeat(100_000), "T"), level: "high" },
      ],
    });
    const sizeResult = validatePayloadSize(bigPayload);
    expect(sizeResult.ok).toBe(false);
    expect(sizeResult.suggestedStatus).toBe(413);
    // Domain validation is not reached when size fails
  });

  it("structurally invalid but size-ok payload fails domain (400)", () => {
    const badPayload = JSON.stringify({ tips: [{ icon: "x", level: "critical" }] });
    expect(validatePayloadSize(badPayload).ok).toBe(true); // Size OK
    expect(validateTemplatePayload("tips", badPayload).ok).toBe(false); // Domain rejects
  });
});

// ═══════════════════════════════════════════════════════════════
// 4. Custom Type — Server Skips Domain Validation
// ═══════════════════════════════════════════════════════════════

describe("Custom type handling", () => {
  it("custom type passes domain validation for any payload", () => {
    expect(validateTemplatePayload("custom", '{}').ok).toBe(true);
    expect(validateTemplatePayload("custom", '{"anything":"goes"}').ok).toBe(true);
  });

  it("custom still subject to size validation", () => {
    const big = JSON.stringify({ data: "x".repeat(100_001) });
    expect(validatePayloadSize(big).ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 5. Error Code Mapping
// ═══════════════════════════════════════════════════════════════

describe("Error code mapping", () => {
  it("invalid JSON → suggestedStatus 400", () => {
    const r = validatePayloadSize("{not valid}");
    expect(r.suggestedStatus).toBe(400);
  });

  it("too large → suggestedStatus 413", () => {
    const r = validatePayloadSize(JSON.stringify({ data: "x".repeat(100_001) }));
    expect(r.suggestedStatus).toBe(413);
  });

  it("deep nesting → suggestedStatus 400", () => {
    let obj: Record<string, unknown> = { leaf: true };
    for (let i = 0; i < 12; i++) obj = { nested: obj };
    const r = validatePayloadSize(JSON.stringify(obj));
    expect(r.suggestedStatus).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════════
// 6. XSS Prevention in Stored Payloads
// ═══════════════════════════════════════════════════════════════

describe("XSS prevention in stored payloads", () => {
  it("safeHref blocks javascript: in link fields", () => {
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
  });

  it("highlight with XSS link passes domain validation but safeHref blocks render", () => {
    const payload = JSON.stringify({
      name: bi("Venue", "Local"),
      icon: "star",
      description: bi("Description", "Descrição"),
      features: [bi("Feature", "Recurso")],
      link: "javascript:alert('xss')",
    });
    // Domain validation passes (link is a valid string)
    expect(validateTemplatePayload("highlight", payload).ok).toBe(true);
    // But safeHref blocks the XSS at render time
    expect(safeHref("javascript:alert('xss')")).toBeUndefined();
  });

  it("cards with data: URL in link field passes domain but safeHref blocks", () => {
    const payload = JSON.stringify({
      cards: [{ icon: "x", heading: bi("H", "H"), text: bi("T", "T"), link: "data:text/html,<script>alert(1)</script>" }],
    });
    expect(validateTemplatePayload("cards", payload).ok).toBe(true);
    expect(safeHref("data:text/html,<script>alert(1)</script>")).toBeUndefined();
  });
});
