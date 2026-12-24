/**
 * Edition domain model (Step 01 — resolve the festival before requesting music).
 *
 * An "edition" is a single instance of a festival (e.g. Tomorrowland Belgium 2026 W1).
 * API-backed editions carry a real `apiFestivalId`; guide-only editions use a stable
 * local key `guide:{slug}` until an API match appears. When it does, the guide migrates
 * to the API key without losing data.
 */
import type { FestivalDto } from "../data/types";

/** Stable identifier. API editions use the UUID; guide-only use "guide:{slug}". */
export type EditionKey = string;

/** What data/features an edition supports. */
export interface EditionCapabilities {
  guide: boolean;
  lineup: boolean;
  timetable: boolean;
  map: boolean;
  groups: boolean;
  routes: boolean;
}

/**
 * Availability state for a specific data dimension. Consumers must distinguish all six
 * and never conflate "absent" (confirmed: no data) with "loading" (unknown: fetching).
 */
export type DataAvailability =
  | "announced"         // Known to exist but not yet fetchable
  | "available"         // Data is published and fetchable
  | "absent"            // No data exists for this dimension
  | "loading"           // Currently being fetched
  | "errorUnavailable"  // Failed to load
  | "outdated";         // Available but known stale

/** A festival edition in the catalog. */
export interface Edition {
  editionKey: EditionKey;
  slug: string;
  name: string;
  apiFestivalId: string | null;
  timezone: string;
  capabilities: EditionCapabilities;
  calendarStart: string | null;
  calendarEnd: string | null;
  languages: string[];
  revision: number;
}

// ---------------------------------------------------------------------------
// Key helpers
// ---------------------------------------------------------------------------

export function apiEditionKey(festivalId: string): EditionKey {
  return festivalId;
}

export function guideEditionKey(slug: string): EditionKey {
  return `guide:${slug}`;
}

export function isApiEdition(key: EditionKey): boolean {
  return !key.startsWith("guide:");
}

export function guideSlugFromKey(key: EditionKey): string | null {
  return key.startsWith("guide:") ? key.slice(6) : null;
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

const DEFAULT_CAPS: EditionCapabilities = {
  guide: false,
  lineup: false,
  timetable: false,
  map: false,
  groups: false,
  routes: false,
};

/** Build an Edition from a FestivalDto (API response). */
export function editionFromApi(dto: FestivalDto): Edition {
  return {
    editionKey: apiEditionKey(dto.id),
    slug: dto.slug,
    name: dto.name,
    apiFestivalId: dto.id,
    timezone: dto.timezone,
    capabilities: {
      ...DEFAULT_CAPS,
      lineup: true,
      timetable: dto.withTimetable,
      map: true,
      groups: true,
      routes: true,
    },
    calendarStart: null,
    calendarEnd: null,
    languages: ["en"],
    revision: dto.revision,
  };
}

/** Build a guide-only Edition (no API festival yet). */
export function guideOnlyEdition(slug: string, name: string, timezone: string, languages: string[] = ["en", "pt"]): Edition {
  return {
    editionKey: guideEditionKey(slug),
    slug,
    name,
    apiFestivalId: null,
    timezone,
    capabilities: { ...DEFAULT_CAPS, guide: true },
    calendarStart: null,
    calendarEnd: null,
    languages,
    revision: 0,
  };
}

// ---------------------------------------------------------------------------
// Catalog operations
// ---------------------------------------------------------------------------

/**
 * Merge a guide-only edition with a real API edition. The API key becomes the new
 * `editionKey` and all API capabilities are preserved. The guide capability transfers.
 * This is a one-way migration — the guide key becomes an alias only.
 */
export function migrateGuideToApi(guide: Edition, apiEdition: Edition): Edition {
  return {
    ...apiEdition,
    capabilities: {
      ...apiEdition.capabilities,
      guide: guide.capabilities.guide,
    },
    languages: [...new Set([...apiEdition.languages, ...guide.languages])],
  };
}

/**
 * Detect slug collisions in a list of editions. Returns a map of slug → editions[]
 * for every slug that appears more than once. An empty map means no collisions.
 */
export function findSlugCollisions(editions: readonly Edition[]): Map<string, Edition[]> {
  const bySlug = new Map<string, Edition[]>();
  for (const e of editions) {
    const list = bySlug.get(e.slug) ?? [];
    list.push(e);
    bySlug.set(e.slug, list);
  }
  const collisions = new Map<string, Edition[]>();
  for (const [slug, list] of bySlug) {
    if (list.length > 1) collisions.set(slug, list);
  }
  return collisions;
}

/**
 * Resolve an edition by slug. Returns null if not found. Throws on collision so the
 * caller can present a disambiguation instead of silently picking one.
 */
export function resolveBySlug(editions: readonly Edition[], slug: string): Edition | null {
  const matches = editions.filter((e) => e.slug === slug);
  if (matches.length === 0) return null;
  if (matches.length > 1) {
    throw new Error(`Slug collision: "${slug}" matches ${matches.length} editions`);
  }
  return matches[0];
}

/** Resolve an edition by its API festival ID. */
export function resolveByApiId(editions: readonly Edition[], festivalId: string): Edition | null {
  return editions.find((e) => e.apiFestivalId === festivalId) ?? null;
}

/** Resolve an edition by its key (exact match). */
export function resolveByKey(editions: readonly Edition[], key: EditionKey): Edition | null {
  return editions.find((e) => e.editionKey === key) ?? null;
}

/**
 * Build a merged catalog from API festivals and local guide definitions.
 * Guide-only editions that share a slug with an API edition are migrated automatically.
 * On slug collision between two API editions, the collision is preserved (not merged)
 * and can be detected via `findSlugCollisions`.
 */
export function buildCatalog(apiFestivals: FestivalDto[], guideEditions: Edition[]): Edition[] {
  const apiEditions = apiFestivals.map(editionFromApi);
  const slugToApi = new Map<string, Edition>();
  for (const e of apiEditions) slugToApi.set(e.slug, e);

  const result: Edition[] = [...apiEditions];

  for (const guide of guideEditions) {
    const match = slugToApi.get(guide.slug);
    if (match) {
      const idx = result.findIndex((e) => e.editionKey === match.editionKey);
      result[idx] = migrateGuideToApi(guide, match);
    } else {
      result.push(guide);
    }
  }

  return result;
}
