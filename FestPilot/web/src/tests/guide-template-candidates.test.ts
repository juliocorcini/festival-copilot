/**
 * Template Candidate Parity Tests
 *
 * Verifies the 3 synthetic template candidates from template-candidates-synthetic.json:
 * 1. Structure matches the guide catalog schema
 * 2. Synthetic data is complete (no empty placeholders)
 * 3. Visual component references are real (exist in VISUAL_SLUGS)
 * 4. Bilingual content (PT/EN) in all required fields
 * 5. Each archetype has the minimum data for rendering
 *
 * Status: CANDIDATE — not in checkout.
 * Constraint: Tests the candidates JSON, not the render (renderers WIP).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { VISUAL_SLUGS } from "../routes/guide/visuals/index";

const CANDIDATES_PATH = "/tmp/festpilot-qa-editor/guide-templates/template-candidates-synthetic.json";

interface TemplateCandidate {
  archetype: string;
  reference_slug: string;
  reference_visual: string;
  portability_tier: string;
  why_best_model: string;
  template: {
    slug: string;
    categoryId: string;
    title: { en: string; pt: string };
    summary: { en: string; pt: string };
    keywords: string;
    actionId: string;
    blocks: Array<{ heading?: { en: string; pt: string }; text: { en: string; pt: string } }>;
    callout: { title: { en: string; pt: string }; text: { en: string; pt: string } } | null;
    visualData: Record<string, unknown>;
  };
  syntheticData: Record<string, unknown>;
}

interface CandidatesFile {
  _meta: {
    purpose: string;
    source_edition: string;
    generated: string;
    warning: string;
  };
  candidates: TemplateCandidate[];
}

let candidatesFile: CandidatesFile;

try {
  candidatesFile = JSON.parse(readFileSync(CANDIDATES_PATH, "utf-8"));
} catch {
  candidatesFile = { _meta: { purpose: "", source_edition: "", generated: "", warning: "" }, candidates: [] };
}

describe("Template Candidates Structural Parity", () => {
  it("file exists and has 3 candidates", () => {
    expect(candidatesFile.candidates.length).toBe(3);
  });

  it("meta has warning about fictional data", () => {
    expect(candidatesFile._meta.warning).toContain("FICTIONAL");
  });

  describe.each(candidatesFile.candidates)("Candidate: $archetype ($reference_slug)", (candidate) => {
    it("has a valid archetype", () => {
      expect(["COMPARE", "CHECKLIST", "DATA_TABLE", "STEP_GUIDE", "CARDS", "DIAGRAM"]).toContain(candidate.archetype);
    });

    it("references a real visual component slug", () => {
      expect(VISUAL_SLUGS.has(candidate.reference_slug)).toBe(true);
    });

    it("has a valid portability tier", () => {
      expect(["T1_FULLY_REUSABLE", "T2_VISUAL_REUSABLE", "T3_DATA_SWAP", "T4_EDITION_SPECIFIC"]).toContain(candidate.portability_tier);
    });

    it("template has bilingual title", () => {
      expect(candidate.template.title.en).toContain("{{");
      expect(candidate.template.title.pt).toContain("{{");
    });

    it("template has bilingual summary", () => {
      expect(candidate.template.summary.en).toContain("{{");
      expect(candidate.template.summary.pt).toContain("{{");
    });

    it("template has categoryId", () => {
      expect(candidate.template.categoryId).toBeTruthy();
    });

    it("template has actionId", () => {
      expect(candidate.template.actionId).toBeTruthy();
    });

    it("template has visualData with at least 1 key", () => {
      expect(Object.keys(candidate.template.visualData).length).toBeGreaterThan(0);
    });

    it("syntheticData has disclaimer about fictional content", () => {
      expect(candidate.syntheticData._disclaimer).toBeTruthy();
      expect(String(candidate.syntheticData._disclaimer)).toMatch(/FICTIONAL/i);
    });

    it("syntheticData has edition slug", () => {
      expect(candidate.syntheticData.edition).toBeTruthy();
      // Must NOT be a real edition
      expect(candidate.syntheticData.edition).not.toContain("tomorrowland-brasil");
      expect(candidate.syntheticData.edition).not.toContain("tomorrowland-belgium");
    });
  });
});

describe("Template Candidate Data Completeness", () => {
  const COMPARE = candidatesFile.candidates.find((c) => c.archetype === "COMPARE");
  const CHECKLIST = candidatesFile.candidates.find((c) => c.archetype === "CHECKLIST");
  const DATA_TABLE = candidatesFile.candidates.find((c) => c.archetype === "DATA_TABLE");

  describe("COMPARE (ComfortCompare model)", () => {
    it("has tiers in syntheticData", () => {
      expect(COMPARE?.syntheticData.tiers).toBeTruthy();
      expect(Array.isArray(COMPARE?.syntheticData.tiers)).toBe(true);
    });

    it("has at least 2 tiers for comparison", () => {
      const tiers = COMPARE?.syntheticData.tiers as Array<unknown>;
      expect(tiers?.length).toBeGreaterThanOrEqual(2);
    });

    it("each tier has name and features", () => {
      const tiers = COMPARE?.syntheticData.tiers as Array<{ name: string; features: string[] }>;
      for (const tier of tiers ?? []) {
        expect(tier.name).toBeTruthy();
        expect(tier.features.length).toBeGreaterThan(0);
      }
    });

    it("visualData template has tiers structure", () => {
      expect(COMPARE?.template.visualData.tiers).toBeTruthy();
    });
  });

  describe("CHECKLIST (PackingChecklist model)", () => {
    it("has groups in syntheticData", () => {
      expect(CHECKLIST?.syntheticData.groups).toBeTruthy();
      expect(Array.isArray(CHECKLIST?.syntheticData.groups)).toBe(true);
    });

    it("each group has id, label, and items", () => {
      const groups = CHECKLIST?.syntheticData.groups as Array<{ id: string; label: string; items: string[] }>;
      for (const group of groups ?? []) {
        expect(group.id).toBeTruthy();
        expect(group.label).toBeTruthy();
        expect(group.items.length).toBeGreaterThan(0);
      }
    });

    it("visualData template has groups and storageKey", () => {
      expect(CHECKLIST?.template.visualData.groups).toBeTruthy();
      expect(CHECKLIST?.template.visualData.storageKey).toBeTruthy();
    });
  });

  describe("DATA_TABLE (TemperatureTable model)", () => {
    it("has years in syntheticData", () => {
      expect(DATA_TABLE?.syntheticData.years).toBeTruthy();
      expect(Array.isArray(DATA_TABLE?.syntheticData.years)).toBe(true);
    });

    it("each year has temps array matching days count", () => {
      const days = DATA_TABLE?.syntheticData.days as string[];
      const years = DATA_TABLE?.syntheticData.years as Array<{ year: number; temps: Array<{ high: number; low: number }> }>;
      for (const yr of years ?? []) {
        expect(yr.year).toBeGreaterThan(2000);
        expect(yr.temps.length).toBe(days?.length ?? 3);
        for (const t of yr.temps) {
          expect(typeof t.high).toBe("number");
          expect(typeof t.low).toBe("number");
          expect(t.high).toBeGreaterThan(t.low);
        }
      }
    });

    it("visualData template has venue and disclaimer", () => {
      expect(DATA_TABLE?.template.visualData.venue).toBeTruthy();
      expect(DATA_TABLE?.template.visualData.disclaimer).toBeTruthy();
    });
  });
});

describe("No Legacy Impact — Template candidates are additive", () => {
  it("no candidate references a production edition slug", () => {
    for (const c of candidatesFile.candidates) {
      expect(String(c.syntheticData.edition)).not.toMatch(/tomorrowland-(brasil|belgium)-2027/);
    }
  });

  it("no candidate template overwrites a production slug pattern", () => {
    for (const c of candidatesFile.candidates) {
      // Template slugs use {{edition}} placeholder, never a hardcoded production slug
      expect(c.template.slug).toContain("{{edition}}");
    }
  });
});
