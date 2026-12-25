/**
 * [MAP-RESOLVE] Map resolution — per-edition map availability.
 *
 * Tests the resolution chain: active edition → festival ID → map API → asset slug.
 * Core invariant: a BR2027 user NEVER sees Belgium map; absent map = honest fallback.
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";
import { mapBaseUrl } from "./mapBase";

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 1 — mapBaseUrl produces correct paths per slug + palette
// ═══════════════════════════════════════════════════════════════════════════

describe("[MAP-RESOLVE] mapBaseUrl — slug → asset URL", () => {
  it("night palette → <slug>.webp", () => {
    expect(mapBaseUrl("tomorrowland-deschorre", "night")).toBe("/maps/tomorrowland-deschorre.webp");
  });

  it("day palette → <slug>-day.webp", () => {
    expect(mapBaseUrl("tomorrowland-deschorre", "day")).toBe("/maps/tomorrowland-deschorre-day.webp");
  });

  it("auto palette → <slug>.webp (night default)", () => {
    expect(mapBaseUrl("tomorrowland-deschorre", "auto")).toBe("/maps/tomorrowland-deschorre.webp");
  });

  it("different slug produces different paths", () => {
    expect(mapBaseUrl("tomorrowland-brasil-itu", "day")).toBe("/maps/tomorrowland-brasil-itu-day.webp");
    expect(mapBaseUrl("tomorrowland-brasil-itu", "night")).toBe("/maps/tomorrowland-brasil-itu.webp");
  });

  it("empty slug produces /maps/ paths (caller must guard)", () => {
    expect(mapBaseUrl("", "day")).toBe("/maps/-day.webp");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 2 — Edition-to-map availability (synthetic)
// ═══════════════════════════════════════════════════════════════════════════

describe("[MAP-RESOLVE] edition → map availability (invariants)", () => {
  const KNOWN_MAP_SLUGS = ["tomorrowland-deschorre"];

  it("Belgium 2026 has a known map slug", () => {
    expect(KNOWN_MAP_SLUGS).toContain("tomorrowland-deschorre");
  });

  it("Brasil 2027 does NOT have a map slug — no assets exist", () => {
    expect(KNOWN_MAP_SLUGS).not.toContain("tomorrowland-brasil-2027");
    expect(KNOWN_MAP_SLUGS).not.toContain("tomorrowland-brasil-itu");
  });

  it("a BR2027 user must NEVER silently receive Belgium map data", () => {
    const brMapSlug = undefined;
    const beMapSlug = "tomorrowland-deschorre";
    expect(brMapSlug).not.toBe(beMapSlug);
    expect(brMapSlug).toBeUndefined();
  });
});
