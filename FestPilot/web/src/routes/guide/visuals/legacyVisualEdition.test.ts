/**
 * Legacy visual edition qualification tests.
 *
 * Verifies that VISUAL_SLUGS only render for Tomorrowland Brasil editions,
 * not for other festivals with coincidentally matching article slugs.
 */

import { describe, expect, it } from "vitest";
import { isLegacyVisualEdition, VISUAL_SLUGS } from "./index";

describe("isLegacyVisualEdition", () => {
  it("returns true for BR 2027 edition", () => {
    expect(isLegacyVisualEdition("tomorrowland-brasil-2027")).toBe(true);
  });

  it("returns true for BR 2028 future edition", () => {
    expect(isLegacyVisualEdition("tomorrowland-brasil-2028")).toBe(true);
  });

  it("returns false for Belgium edition", () => {
    expect(isLegacyVisualEdition("tomorrowland-belgium-2026")).toBe(false);
  });

  it("returns false for a generic festival", () => {
    expect(isLegacyVisualEdition("rock-in-rio-2027")).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(isLegacyVisualEdition("")).toBe(false);
  });

  it("returns false for partial match (tomorrowland-br without suffix)", () => {
    // "tomorrowland-br" does not start with "tomorrowland-brasil"
    expect(isLegacyVisualEdition("tomorrowland-br")).toBe(false);
  });
});

describe("VISUAL_SLUGS sanity", () => {
  it("contains 50 legacy visual slugs", () => {
    expect(VISUAL_SLUGS.size).toBe(50);
  });

  it("contains known BR-specific slugs", () => {
    expect(VISUAL_SLUGS.has("location")).toBe(true);       // BrazilSchematicMap
    expect(VISUAL_SLUGS.has("gru-paulista")).toBe(true);    // MetroDiagram
    expect(VISUAL_SLUGS.has("temperatures")).toBe(true);    // TemperatureTable
    expect(VISUAL_SLUGS.has("packing")).toBe(true);         // PackingChecklist
  });

  it("does not contain non-visual slugs", () => {
    expect(VISUAL_SLUGS.has("some-random-slug")).toBe(false);
  });
});
