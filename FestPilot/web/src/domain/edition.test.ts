import { describe, it, expect } from "vitest";
import type { FestivalDto } from "../data/types";
import {
  apiEditionKey,
  guideEditionKey,
  isApiEdition,
  guideSlugFromKey,
  editionFromApi,
  guideOnlyEdition,
  migrateGuideToApi,
  findSlugCollisions,
  resolveBySlug,
  resolveByApiId,
  resolveByKey,
  buildCatalog,
  type Edition,
} from "./edition";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const BELGIUM: FestivalDto = {
  id: "01KVVF5VERH4AB28NAM6NM65VD",
  name: "Tomorrowland Belgium 2026",
  slug: "tomorrowland-belgium-2026",
  timezone: "Europe/Brussels",
  revision: 3,
  withTimetable: true,
};

const BRAZIL: FestivalDto = {
  id: "01XYZF5VERH4AB28NAM6BRAZIL",
  name: "Tomorrowland Brasil 2027",
  slug: "tomorrowland-brasil-2027",
  timezone: "America/Sao_Paulo",
  revision: 1,
  withTimetable: false,
};

const BRAZIL_GUIDE = guideOnlyEdition(
  "tomorrowland-brasil-2027",
  "Tomorrowland Brasil 2027",
  "America/Sao_Paulo",
  ["en", "pt"],
);

// ---------------------------------------------------------------------------
// [FP01-CAT] Edition catalog — key helpers
// ---------------------------------------------------------------------------

describe("[FP01-CAT] edition keys", () => {
  it("apiEditionKey returns the festival ID verbatim", () => {
    expect(apiEditionKey("abc-123")).toBe("abc-123");
  });

  it("guideEditionKey prepends the guide: prefix", () => {
    expect(guideEditionKey("tomorrowland-brasil-2027")).toBe("guide:tomorrowland-brasil-2027");
  });

  it("isApiEdition distinguishes API from guide keys", () => {
    expect(isApiEdition("abc-123")).toBe(true);
    expect(isApiEdition("guide:some-slug")).toBe(false);
  });

  it("guideSlugFromKey extracts slug from guide key, null for API", () => {
    expect(guideSlugFromKey("guide:my-fest")).toBe("my-fest");
    expect(guideSlugFromKey("abc-123")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// [FP01-CAT] Edition catalog — factory
// ---------------------------------------------------------------------------

describe("[FP01-CAT] editionFromApi", () => {
  it("maps all FestivalDto fields to Edition", () => {
    const e = editionFromApi(BELGIUM);
    expect(e.editionKey).toBe(BELGIUM.id);
    expect(e.slug).toBe("tomorrowland-belgium-2026");
    expect(e.name).toBe("Tomorrowland Belgium 2026");
    expect(e.apiFestivalId).toBe(BELGIUM.id);
    expect(e.timezone).toBe("Europe/Brussels");
    expect(e.revision).toBe(3);
  });

  it("sets lineup=true, timetable from DTO, guide=false for API editions", () => {
    const withTT = editionFromApi(BELGIUM);
    expect(withTT.capabilities.lineup).toBe(true);
    expect(withTT.capabilities.timetable).toBe(true);
    expect(withTT.capabilities.guide).toBe(false);

    const noTT = editionFromApi(BRAZIL);
    expect(noTT.capabilities.lineup).toBe(true);
    expect(noTT.capabilities.timetable).toBe(false);
  });

  it("withTimetable=false does NOT mean zero artists — lineup remains true", () => {
    const e = editionFromApi({ ...BRAZIL, withTimetable: false });
    expect(e.capabilities.lineup).toBe(true);
    expect(e.capabilities.timetable).toBe(false);
  });
});

describe("[FP01-CAT] guideOnlyEdition", () => {
  it("creates an edition with guide capability and no API ID", () => {
    const e = guideOnlyEdition("my-fest", "My Festival", "UTC");
    expect(e.editionKey).toBe("guide:my-fest");
    expect(e.apiFestivalId).toBeNull();
    expect(e.capabilities.guide).toBe(true);
    expect(e.capabilities.lineup).toBe(false);
    expect(e.capabilities.groups).toBe(false);
  });

  it("supports custom languages", () => {
    const e = guideOnlyEdition("f", "F", "UTC", ["fr", "de"]);
    expect(e.languages).toEqual(["fr", "de"]);
  });
});

// ---------------------------------------------------------------------------
// [FP01-CAT] Edition catalog — migration
// ---------------------------------------------------------------------------

describe("[FP01-CAT] migrateGuideToApi", () => {
  it("preserves the API key and merges guide capability", () => {
    const apiEdition = editionFromApi(BRAZIL);
    const merged = migrateGuideToApi(BRAZIL_GUIDE, apiEdition);

    expect(merged.editionKey).toBe(BRAZIL.id);
    expect(merged.apiFestivalId).toBe(BRAZIL.id);
    expect(merged.capabilities.guide).toBe(true);
    expect(merged.capabilities.lineup).toBe(true);
  });

  it("merges languages without duplicates", () => {
    const apiEdition = editionFromApi(BRAZIL);
    const merged = migrateGuideToApi(BRAZIL_GUIDE, apiEdition);
    expect(merged.languages).toContain("en");
    expect(merged.languages).toContain("pt");
    expect(new Set(merged.languages).size).toBe(merged.languages.length);
  });
});

// ---------------------------------------------------------------------------
// [FP01-CAT] Edition catalog — slug resolution
// ---------------------------------------------------------------------------

describe("[FP01-CAT] slug resolution", () => {
  const editions: Edition[] = [editionFromApi(BELGIUM), editionFromApi(BRAZIL)];

  it("resolveBySlug finds a unique match", () => {
    const e = resolveBySlug(editions, "tomorrowland-belgium-2026");
    expect(e?.editionKey).toBe(BELGIUM.id);
  });

  it("resolveBySlug returns null for unknown slug", () => {
    expect(resolveBySlug(editions, "nonexistent")).toBeNull();
  });

  it("resolveBySlug throws on collision instead of silently picking", () => {
    const dup: Edition = { ...editionFromApi(BRAZIL), editionKey: "dup", apiFestivalId: "dup" };
    expect(() => resolveBySlug([...editions, dup], "tomorrowland-brasil-2027")).toThrow(/collision/i);
  });

  it("resolveByApiId finds by festival ID", () => {
    expect(resolveByApiId(editions, BELGIUM.id)?.slug).toBe("tomorrowland-belgium-2026");
    expect(resolveByApiId(editions, "unknown")).toBeNull();
  });

  it("resolveByKey finds by edition key", () => {
    expect(resolveByKey(editions, BELGIUM.id)?.name).toBe("Tomorrowland Belgium 2026");
    expect(resolveByKey(editions, "guide:tomorrowland-brasil-2027")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// [FP01-CAT] Edition catalog — collision detection
// ---------------------------------------------------------------------------

describe("[FP01-CAT] findSlugCollisions", () => {
  it("returns empty map when no collisions", () => {
    const editions = [editionFromApi(BELGIUM), editionFromApi(BRAZIL)];
    expect(findSlugCollisions(editions).size).toBe(0);
  });

  it("detects collisions between editions sharing the same slug", () => {
    const dup: Edition = { ...editionFromApi(BRAZIL), editionKey: "dup", apiFestivalId: "dup" };
    const collisions = findSlugCollisions([editionFromApi(BRAZIL), dup]);
    expect(collisions.size).toBe(1);
    expect(collisions.get("tomorrowland-brasil-2027")?.length).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// [FP01-CAT] Edition catalog — buildCatalog integration
// ---------------------------------------------------------------------------

describe("[FP01-CAT] buildCatalog", () => {
  it("empty API + empty guides → empty catalog", () => {
    expect(buildCatalog([], [])).toEqual([]);
  });

  it("one API festival, no guides → one API-backed edition", () => {
    const catalog = buildCatalog([BELGIUM], []);
    expect(catalog.length).toBe(1);
    expect(catalog[0].apiFestivalId).toBe(BELGIUM.id);
    expect(catalog[0].capabilities.guide).toBe(false);
  });

  it("guide-only edition exists without API match", () => {
    const unmatched = guideOnlyEdition("mega-fest-2028", "Mega", "UTC");
    const catalog = buildCatalog([BELGIUM], [unmatched]);
    expect(catalog.length).toBe(2);
    expect(catalog[1].editionKey).toBe("guide:mega-fest-2028");
    expect(catalog[1].apiFestivalId).toBeNull();
  });

  it("guide matching an API slug migrates: API key wins, guide cap transfers", () => {
    const catalog = buildCatalog([BRAZIL], [BRAZIL_GUIDE]);
    expect(catalog.length).toBe(1);
    expect(catalog[0].editionKey).toBe(BRAZIL.id);
    expect(catalog[0].capabilities.guide).toBe(true);
    expect(catalog[0].capabilities.lineup).toBe(true);
  });

  it("list reversed: order from API is preserved regardless of server sort", () => {
    const catalog = buildCatalog([BRAZIL, BELGIUM], []);
    expect(catalog[0].slug).toBe("tomorrowland-brasil-2027");
    expect(catalog[1].slug).toBe("tomorrowland-belgium-2026");
  });

  it("Brazil without music (timetable=false) still has lineup capability", () => {
    const catalog = buildCatalog([{ ...BRAZIL, withTimetable: false }], []);
    expect(catalog[0].capabilities.lineup).toBe(true);
    expect(catalog[0].capabilities.timetable).toBe(false);
  });

  it("music without guide: API edition has lineup but guide=false", () => {
    const catalog = buildCatalog([BELGIUM], []);
    expect(catalog[0].capabilities.lineup).toBe(true);
    expect(catalog[0].capabilities.guide).toBe(false);
  });

  it("artists without timetable: lineup=true, timetable=false", () => {
    const noTT: FestivalDto = { ...BRAZIL, withTimetable: false };
    const catalog = buildCatalog([noTT], []);
    expect(catalog[0].capabilities.lineup).toBe(true);
    expect(catalog[0].capabilities.timetable).toBe(false);
  });
});
