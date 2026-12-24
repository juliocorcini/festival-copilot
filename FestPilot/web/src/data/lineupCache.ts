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
 * Synchronously resolve the festival ID from explicit persisted storage.
 * Priority: companion store → V1 onboarding. Never fetches from the API and never
 * picks by array order (LEIA 01: "sem recorrer ao primeiro da lista").
 *
 * Returns null when no explicit selection exists (pre-onboarding), producing a
 * stable "idle" state with zero network calls.
 */
export function resolvePersistedFestivalId(): string | null {
  try {
    const companionRaw = localStorage.getItem("fp.companion.v1");
    if (companionRaw) {
      const parsed = JSON.parse(companionRaw);
      const key = parsed?.activeEditionKey;
      if (key && typeof key === "string") {
        // Guide-only context: do NOT fall through to V1 musical lineup.
        // The guide module operates independently — loading an old lineup
        // would violate LEIA 01/03 isolation.
        if (key.startsWith("guide:")) return null;
        return key;
      }
    }
  } catch { /* corrupt companion store — fall through */ }

  try {
    const v1Raw = localStorage.getItem("fp.store.v1");
    if (v1Raw) {
      const parsed = JSON.parse(v1Raw);
      const id = parsed?.onboarding?.festivalId;
      if (id && typeof id === "string") return id;
    }
  } catch { /* corrupt v1 store — fall through */ }

  return null;
}

/**
 * Legacy lineup access — delegates to edition-aware cache using the persisted festival ID.
 * Screens behind RequireOnboarding always have a persisted ID; pre-onboarding screens
 * (OnboardingScreen) manage their own festival discovery and use `useLineup(id)` directly.
 *
 * @deprecated Use `ensureLineup({ festivalId, ... })` with an explicit edition key.
 */
export function ensureLineupLegacy(query: { weekend?: string; day?: string }): void {
  const id = resolvePersistedFestivalId();
  if (id) ensureLineup({ festivalId: id, ...query });
}

/** @deprecated */
export function reloadLineupLegacy(query: { weekend?: string; day?: string }): void {
  const id = resolvePersistedFestivalId();
  if (id) reloadLineup({ festivalId: id, ...query });
}

/**
 * Subscribe to lineup updates for the persisted festival. Cleanup is deterministic
 * (synchronous resolve, no leaked async subscriptions).
 * @deprecated
 */
export function subscribeLineupLegacy(query: { weekend?: string; day?: string }, cb: () => void): () => void {
  const id = resolvePersistedFestivalId();
  if (id) return subscribeLineup({ festivalId: id, ...query }, cb);
  const idle = entryFor("__idle__");
  idle.subs.add(cb);
  return () => { idle.subs.delete(cb); };
}

/** @deprecated */
export function getLineupSnapshotLegacy(query: { weekend?: string; day?: string }): LineupSnapshot {
  const id = resolvePersistedFestivalId();
  if (id) return getLineupSnapshot({ festivalId: id, ...query });
  return IDLE;
}

/** Test-only: reset legacy shim (clear is now a no-op since state is localStorage-driven). */
export function __resetLegacyShim(): void {
  // Legacy resolution reads directly from localStorage — no module-level state to reset.
  // Retained for test interface compatibility.
}
