import { describe, it, expect } from "vitest";
import {
  DEFAULT_PERSONA,
  PERSONA_QUESTIONS,
  badgeFor,
  shouldCollapseChapter,
  BADGE_COLORS,
  BADGE_LABELS,
  type JourneyPersona,
} from "./journeyPersona";

describe("journeyPersona", () => {
  describe("DEFAULT_PERSONA", () => {
    it("all answers are unsure/maybe", () => {
      expect(DEFAULT_PERSONA.accommodation).toBe("unsure");
      expect(DEFAULT_PERSONA.transport).toBe("unsure");
      expect(DEFAULT_PERSONA.otherCities).toBe("maybe");
      expect(DEFAULT_PERSONA.spPeriod).toBe("unsure");
    });
  });

  describe("PERSONA_QUESTIONS", () => {
    it("defines 4 questions", () => {
      expect(PERSONA_QUESTIONS).toHaveLength(4);
    });

    it("each question has at least 2 options", () => {
      for (const q of PERSONA_QUESTIONS) {
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(q.titleKey).toBeTruthy();
        expect(q.icon).toBeTruthy();
      }
    });

    it("every option has a unique value within its question", () => {
      for (const q of PERSONA_QUESTIONS) {
        const values = q.options.map((o) => o.value);
        expect(new Set(values).size).toBe(values.length);
      }
    });
  });

  describe("badgeFor", () => {
    it("returns dv for dreamville accommodation", () => {
      expect(badgeFor({ ...DEFAULT_PERSONA, accommodation: "dreamville" })).toBe("dv");
    });

    it("returns hotel for hotel accommodation", () => {
      expect(badgeFor({ ...DEFAULT_PERSONA, accommodation: "hotel" })).toBe("hotel");
    });

    it("returns undefined for other accommodation", () => {
      expect(badgeFor({ ...DEFAULT_PERSONA, accommodation: "other" })).toBe("undefined");
    });

    it("returns undefined for unsure", () => {
      expect(badgeFor(DEFAULT_PERSONA)).toBe("undefined");
    });
  });

  describe("BADGE_COLORS and BADGE_LABELS", () => {
    it("all 3 badges have colors", () => {
      expect(BADGE_COLORS.dv.bg).toBeTruthy();
      expect(BADGE_COLORS.hotel.bg).toBeTruthy();
      expect(BADGE_COLORS.undefined.bg).toBeTruthy();
    });

    it("all 3 badges have PT and EN labels", () => {
      expect(BADGE_LABELS.dv.pt).toBeTruthy();
      expect(BADGE_LABELS.hotel.en).toBeTruthy();
      expect(BADGE_LABELS.undefined.pt).toBeTruthy();
    });
  });

  describe("shouldCollapseChapter", () => {
    it("does not collapse when no collapseField", () => {
      expect(shouldCollapseChapter("prep", undefined, undefined, DEFAULT_PERSONA)).toBeNull();
    });

    it("collapses dreamville for hotel users", () => {
      const persona: JourneyPersona = { ...DEFAULT_PERSONA, accommodation: "hotel" };
      const result = shouldCollapseChapter("dreamville", "accommodation", "journey.collapse.dreamville", persona);
      expect(result).toBe("journey.collapse.dreamville");
    });

    it("does NOT collapse dreamville for DV users", () => {
      const persona: JourneyPersona = { ...DEFAULT_PERSONA, accommodation: "dreamville" };
      expect(shouldCollapseChapter("dreamville", "accommodation", "journey.collapse.dreamville", persona)).toBeNull();
    });

    it("collapses stay for DV users", () => {
      const persona: JourneyPersona = { ...DEFAULT_PERSONA, accommodation: "dreamville" };
      const result = shouldCollapseChapter("stay", "accommodation", "journey.collapse.accommodation", persona);
      expect(result).toBe("journey.collapse.accommodation");
    });

    it("does NOT collapse for unsure accommodation", () => {
      expect(shouldCollapseChapter("dreamville", "accommodation", "journey.collapse.dreamville", DEFAULT_PERSONA)).toBeNull();
    });

    it("collapses otherCities when answer is no", () => {
      const persona: JourneyPersona = { ...DEFAULT_PERSONA, otherCities: "no" };
      const result = shouldCollapseChapter("explore", "otherCities", "journey.collapse.otherCities", persona);
      expect(result).toBe("journey.collapse.otherCities");
    });

    it("does NOT collapse otherCities for maybe", () => {
      expect(shouldCollapseChapter("explore", "otherCities", "journey.collapse.otherCities", DEFAULT_PERSONA)).toBeNull();
    });

    it("collapses spPeriod for festival-only", () => {
      const persona: JourneyPersona = { ...DEFAULT_PERSONA, spPeriod: "festival-only" };
      const result = shouldCollapseChapter("explore", "spPeriod", "journey.collapse.spPeriod", persona);
      expect(result).toBe("journey.collapse.spPeriod");
    });

    it("does NOT collapse spPeriod for extra-days", () => {
      const persona: JourneyPersona = { ...DEFAULT_PERSONA, spPeriod: "extra-days" };
      expect(shouldCollapseChapter("explore", "spPeriod", "journey.collapse.spPeriod", persona)).toBeNull();
    });
  });
});
