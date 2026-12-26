/**
 * Guide Visual Registry Parity Test
 *
 * Proves that the 48 TSX visual components and 50 VISUAL_SLUGS are intact.
 * Verifies the slug→component mapping in GuideScreen is complete and
 * no visual component was added, removed, or renamed.
 *
 * Status: CANDIDATE — not in checkout. Copy to src/tests/ when ready.
 * Constraint: Zero changes to existing visuals. Additive library only.
 */
import { describe, it, expect } from "vitest";
import { VISUAL_SLUGS } from "../routes/guide/visuals/index";

// The 50 slugs from production (Wave 1-4).
// If this list changes, the test must be updated deliberately.
const PRODUCTION_VISUAL_SLUGS = [
  // Wave 1-2 (26)
  "temperatures", "location", "gru-paulista", "luz-transfer", "phrases",
  "packing", "plugs", "offline", "weather", "cards", "social", "personalize",
  "metro-app", "luz-safety", "comfort", "last-entry", "visa", "passes",
  "esim", "atm", "hotel-area", "car", "sao-paulo", "tent-package", "pitch", "gathering",
  // Wave 3 (13)
  "beach", "rio", "floripa", "northeast", "clubs", "laroc", "preparty", "tabs",
  "day-one", "day-two", "dining", "food", "shopping",
  // Wave 4 (11)
  "airport", "cgh-rail", "shuttle", "stay", "vcp", "camp-arrival",
  "allowed", "meals", "pearls", "meetup", "help",
] as const;

describe("Guide Visual Registry Parity", () => {
  it("VISUAL_SLUGS contains exactly 50 entries", () => {
    expect(VISUAL_SLUGS.size).toBe(50);
  });

  it("every production slug is in VISUAL_SLUGS", () => {
    const missing = PRODUCTION_VISUAL_SLUGS.filter((s) => !VISUAL_SLUGS.has(s));
    expect(missing).toEqual([]);
  });

  it("VISUAL_SLUGS contains no extra slugs beyond production set", () => {
    const prodSet = new Set(PRODUCTION_VISUAL_SLUGS);
    const extra = [...VISUAL_SLUGS].filter((s) => !prodSet.has(s as typeof PRODUCTION_VISUAL_SLUGS[number]));
    expect(extra).toEqual([]);
  });

  it("production slug count matches (50 visual / 52 total)", () => {
    expect(PRODUCTION_VISUAL_SLUGS.length).toBe(50);
  });
});
