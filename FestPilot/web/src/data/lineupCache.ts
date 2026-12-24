/**
 * Shared lineup cache (R3 — review §18.1, Step 01 — edition-aware keying).
 *
 * The festival + lineup are fetched ONCE and served from memory across every screen
 * (Now / Timetable / My Plan / Lineup / Onboarding / Map / Squad), so switching tabs
 * is instant instead of refetching + reparsing the whole lineup each mount.
 *
 * Step 01 changes:
 * - Cache key is now `JSON.stringify([festivalId, weekend, day])` — never collides
 *   across editions, weekends, or days.
 * - Each entry carries a generation counter. On switch A→B→A, a stale B-response
 *   arriving late is ignored because B's generation was superseded.
 * - Response verification: the returned festival ID must match the requested one.
 * - Without a festival ID, the cache is inactive (no fetch, no error — stable "idle").
 */
import { api, ApiError, type LineupQuery } from "./api";
import type { LineupDto } from "./types";

export type LineupStatus = "idle" | "loading" | "ready" | "error";

export interface LineupSnapshot {
  status: LineupStatus;
  lineup: LineupDto | null;
  error: string | null;
}

/** Parameters for cache operations. `festivalId` is required; without it, state is "idle". */
export interface LineupCacheQuery {
  festivalId: string | null;
  weekend?: string;
  day?: string;
}

interface Entry {
  snapshot: LineupSnapshot;
  promise: Promise<void> | null;
  generation: number;
  fetchedAt: number;
  subs: Set<() => void>;
}

const REVALIDATE_MS = 5 * 60_000;
const IDLE: LineupSnapshot = { status: "idle", lineup: null, error: null };
const LOADING: LineupSnapshot = { status: "loading", lineup: null, error: null };

const cache = new Map<string, Entry>();

/** Monotonically increasing generation counter per cache entry. */
let globalGen = 0;

export function cacheKeyOf(q: LineupCacheQuery): string {
  if (!q.festivalId) return "__idle__";
  return JSON.stringify([q.festivalId, q.weekend ?? null, q.day ?? null]);
}

function entryFor(key: string): Entry {
  let e = cache.get(key);
  if (!e) {
    e = { snapshot: key === "__idle__" ? IDLE : LOADING, promise: null, generation: 0, fetchedAt: 0, subs: new Set() };
    cache.set(key, e);
  }
  return e;
}

function emit(e: Entry, next: LineupSnapshot): void {
  e.snapshot = next;
  for (const fn of e.subs) fn();
}

function fetchInto(e: Entry, festivalId: string, query: LineupQuery): void {
  const gen = ++globalGen;
  e.generation = gen;

  if (e.snapshot.status !== "ready") {
    emit(e, { status: "loading", lineup: e.snapshot.lineup, error: null });
  }

  e.promise = (async () => {
    try {
      const lineup = await api.getLineup(festivalId, { weekend: query.weekend, day: query.day });

      // Generation check: if the entry has been superseded (A→B→A), discard this response.
      if (e.generation !== gen) return;

      // Response verification: the returned festival must match what we asked for.
      if (lineup.festival.id !== festivalId) {
        throw new ApiError(
          `Festival ID mismatch: requested ${festivalId}, got ${lineup.festival.id}`,
          0,
          `/api/festivals/${festivalId}/lineup`,
        );
      }

      e.fetchedAt = Date.now();
      emit(e, { status: "ready", lineup, error: null });
    } catch (err) {
      if (e.generation !== gen) return;
      const message = err instanceof Error ? err.message : String(err);
      if (e.snapshot.lineup) {
        emit(e, { status: "ready", lineup: e.snapshot.lineup, error: message });
      } else {
        emit(e, { status: "error", lineup: null, error: message });
      }
    } finally {
      if (e.generation === gen) e.promise = null;
    }
  })();
}

/** Kick a fetch if needed. Without festivalId, returns idle immediately. */
export function ensureLineup(query: LineupCacheQuery): void {
  if (!query.festivalId) return;
  const e = entryFor(cacheKeyOf(query));
  if (e.promise) return;
  const stale = Date.now() - e.fetchedAt > REVALIDATE_MS;
  if (e.snapshot.status !== "ready" || stale) {
    fetchInto(e, query.festivalId, { weekend: query.weekend, day: query.day });
  }
}

/** Force a refetch (the screens' "reload" / retry control). */
export function reloadLineup(query: LineupCacheQuery): void {
  if (!query.festivalId) return;
  const e = entryFor(cacheKeyOf(query));
  if (!e.promise) fetchInto(e, query.festivalId, { weekend: query.weekend, day: query.day });
}

export function subscribeLineup(query: LineupCacheQuery, cb: () => void): () => void {
  const e = entryFor(cacheKeyOf(query));
  e.subs.add(cb);
  return () => { e.subs.delete(cb); };
}

export function getLineupSnapshot(query: LineupCacheQuery): LineupSnapshot {
  return entryFor(cacheKeyOf(query)).snapshot;
}

/** Test-only: drop all cached entries so each test starts cold. */
export function __resetLineupCache(): void {
  cache.clear();
  globalGen = 0;
}

// ---------------------------------------------------------------------------
// Legacy compatibility shim (V1 single-festival)
// ---------------------------------------------------------------------------

/**
 * Legacy wrapper: resolves the first festival from the API, then delegates to the
 * edition-aware cache. Used by screens that haven't migrated to explicit edition
 * selection yet. Will be removed when step 05 completes.
 *
 * @deprecated Use `ensureLineup({ festivalId, ... })` with an explicit edition key.
 */
let legacyFestivalId: string | null = null;
let legacyResolvePromise: Promise<string | null> | null = null;

function resolveLegacyFestival(): Promise<string | null> {
  if (legacyFestivalId) return Promise.resolve(legacyFestivalId);
  if (legacyResolvePromise) return legacyResolvePromise;
  legacyResolvePromise = (async () => {
    try {
      const festivals = await api.listFestivals();
      if (festivals.length > 0) legacyFestivalId = festivals[0].id;
    } catch {
      // Swallow — the lineup fetch will surface its own error
    }
    legacyResolvePromise = null;
    return legacyFestivalId;
  })();
  return legacyResolvePromise;
}

/** @deprecated */
export function ensureLineupLegacy(query: { weekend?: string; day?: string }): void {
  if (legacyFestivalId) {
    ensureLineup({ festivalId: legacyFestivalId, ...query });
    return;
  }
  resolveLegacyFestival().then((id) => {
    if (id) ensureLineup({ festivalId: id, ...query });
  });
}

/** @deprecated */
export function reloadLineupLegacy(query: { weekend?: string; day?: string }): void {
  if (legacyFestivalId) {
    reloadLineup({ festivalId: legacyFestivalId, ...query });
    return;
  }
  resolveLegacyFestival().then((id) => {
    if (id) reloadLineup({ festivalId: id, ...query });
  });
}

/** @deprecated */
export function subscribeLineupLegacy(query: { weekend?: string; day?: string }, cb: () => void): () => void {
  if (legacyFestivalId) return subscribeLineup({ festivalId: legacyFestivalId, ...query }, cb);
  // Before the legacy ID is resolved, subscribe to the idle entry and re-subscribe once resolved.
  const idle = entryFor("__idle__");
  idle.subs.add(cb);
  resolveLegacyFestival().then((id) => {
    idle.subs.delete(cb);
    if (id) {
      const real = entryFor(cacheKeyOf({ festivalId: id, ...query }));
      real.subs.add(cb);
      cb(); // Notify of the transition
    }
  });
  return () => { idle.subs.delete(cb); };
}

/** @deprecated */
export function getLineupSnapshotLegacy(query: { weekend?: string; day?: string }): LineupSnapshot {
  if (legacyFestivalId) return getLineupSnapshot({ festivalId: legacyFestivalId, ...query });
  return IDLE;
}

/** Test-only: also reset the legacy shim. */
export function __resetLegacyShim(): void {
  legacyFestivalId = null;
  legacyResolvePromise = null;
}
