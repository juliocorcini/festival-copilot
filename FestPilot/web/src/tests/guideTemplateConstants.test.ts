/**
 * Tests for shared/guideTemplateConstants — single source of truth.
 * Validates: type registry completeness, guard function, and
 * compatibility with server + web consumers.
 *
 * Run with: npx vitest run shared/guideTemplateConstants.test.ts
 */
import { describe, it, expect } from "vitest";
import {
  TEMPLATE_TYPES,
  TEMPLATE_TYPES_SET,
  isValidTemplateType,
  type TemplateType,
} from "../../../shared/guideTemplateConstants";

describe("shared/guideTemplateConstants", () => {
  // ── Registry completeness ──

  it("contains exactly 13 template types", () => {
    expect(TEMPLATE_TYPES).toHaveLength(13);
  });

  it("includes all P1 types", () => {
    expect(TEMPLATE_TYPES).toContain("compare");
    expect(TEMPLATE_TYPES).toContain("steps");
    expect(TEMPLATE_TYPES).toContain("checklist");
  });

  it("includes all P2 types", () => {
    expect(TEMPLATE_TYPES).toContain("cards");
    expect(TEMPLATE_TYPES).toContain("tips");
    expect(TEMPLATE_TYPES).toContain("schedule");
    expect(TEMPLATE_TYPES).toContain("table");
  });

  it("includes all P3 types", () => {
    expect(TEMPLATE_TYPES).toContain("highlight");
    expect(TEMPLATE_TYPES).toContain("phrase");
    expect(TEMPLATE_TYPES).toContain("info");
    expect(TEMPLATE_TYPES).toContain("planner");
    expect(TEMPLATE_TYPES).toContain("weather");
  });

  it("includes custom type", () => {
    expect(TEMPLATE_TYPES).toContain("custom");
  });

  it("has no duplicates", () => {
    const unique = new Set(TEMPLATE_TYPES);
    expect(unique.size).toBe(TEMPLATE_TYPES.length);
  });

  // ── Set parity ──

  it("TEMPLATE_TYPES_SET has same members as TEMPLATE_TYPES array", () => {
    expect(TEMPLATE_TYPES_SET.size).toBe(TEMPLATE_TYPES.length);
    for (const t of TEMPLATE_TYPES) {
      expect(TEMPLATE_TYPES_SET.has(t)).toBe(true);
    }
  });

  // ── Type guard: positive cases ──

  it("isValidTemplateType accepts all 13 types", () => {
    for (const t of TEMPLATE_TYPES) {
      expect(isValidTemplateType(t)).toBe(true);
    }
  });

  // ── Type guard: reject invalid ──

  it("rejects empty string", () => {
    expect(isValidTemplateType("")).toBe(false);
  });

  it("rejects unknown type name", () => {
    expect(isValidTemplateType("accordion")).toBe(false);
    expect(isValidTemplateType("gallery")).toBe(false);
    expect(isValidTemplateType("map")).toBe(false);
  });

  it("rejects case-sensitive variants", () => {
    expect(isValidTemplateType("Compare")).toBe(false);
    expect(isValidTemplateType("STEPS")).toBe(false);
    expect(isValidTemplateType("Checklist")).toBe(false);
  });

  it("rejects types with whitespace", () => {
    expect(isValidTemplateType(" compare")).toBe(false);
    expect(isValidTemplateType("compare ")).toBe(false);
    expect(isValidTemplateType(" ")).toBe(false);
  });

  it("rejects null-like strings", () => {
    expect(isValidTemplateType("null")).toBe(false);
    expect(isValidTemplateType("undefined")).toBe(false);
  });

  // ── Readonly guarantee ──

  it("TEMPLATE_TYPES is readonly (frozen-like)", () => {
    expect(() => {
      (TEMPLATE_TYPES as unknown as string[]).push("hacked");
    }).toThrow();
  });

  // ── Compatibility: simulates server consumer ──

  it("can be used as Set for server-style validation", () => {
    const serverValidate = (type: string): boolean => TEMPLATE_TYPES_SET.has(type);
    expect(serverValidate("compare")).toBe(true);
    expect(serverValidate("bogus")).toBe(false);
  });

  // ── Compatibility: simulates web consumer ──

  it("can be used in switch exhaustiveness (web renderer pattern)", () => {
    const renderType = (type: TemplateType): string => {
      switch (type) {
        case "compare": return "CompareTemplate";
        case "steps": return "StepsTemplate";
        case "checklist": return "ChecklistTemplate";
        case "cards": return "CardsTemplate";
        case "tips": return "TipsTemplate";
        case "schedule": return "ScheduleTemplate";
        case "table": return "TableTemplate";
        case "highlight": return "HighlightTemplate";
        case "phrase": return "PhraseTemplate";
        case "info": return "InfoTemplate";
        case "planner": return "PlannerTemplate";
        case "weather": return "WeatherTemplate";
        case "custom": return "CustomVisual";
        default: {
          const _exhaustive: never = type;
          return `Unknown: ${_exhaustive}`;
        }
      }
    };
    for (const t of TEMPLATE_TYPES) {
      expect(renderType(t)).not.toContain("Unknown");
    }
  });
});
