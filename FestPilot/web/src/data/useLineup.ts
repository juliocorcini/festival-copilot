/**
 * Loads the lineup for a resolved festival, served from the shared in-memory cache (R3)
 * so every screen reads the same data without refetching on each mount.
 *
 * Step 01: now takes an explicit `festivalId`. Without one, returns a stable "idle" state
 * with no network call. The legacy single-festival behavior is preserved via the
 * `useLineupLegacy` export (deprecated — screens will migrate to explicit edition).
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  ensureLineup,
  getLineupSnapshot,
  reloadLineup,
  subscribeLineup,
  resolvePersistedFestivalId,
  type LineupCacheQuery,
  type LineupStatus,
} from "./lineupCache";
import type { LineupDto } from "./types";
import { useActiveEdition } from "./companionStore";
import { useOnboarding } from "./localStore";

export type { LineupStatus };

export interface LineupState {
  status: LineupStatus;
  lineup: LineupDto | null;
  error: string | null;
  reload: () => void;
}

/**
 * Edition-aware lineup hook. Pass the resolved `festivalId` from the edition catalog.
 * When `festivalId` is null/undefined, returns a stable idle state with no network call.
 */
export function useLineup(festivalId: string | null | undefined, query: { weekend?: string; day?: string } = {}): LineupState {
  const fid = festivalId ?? null;
  const weekend = query.weekend;
  const day = query.day;

  const cacheQuery: LineupCacheQuery = { festivalId: fid, weekend, day };

  const subscribe = useCallback(
    (cb: () => void) => subscribeLineup({ festivalId: fid, weekend, day }, cb),
    [fid, weekend, day],
  );
  const snapshot = useSyncExternalStore(subscribe, () => getLineupSnapshot(cacheQuery));

  useEffect(() => {
    ensureLineup({ festivalId: fid, weekend, day });
    if (!fid) return;
    // Network-first service worker fallback can supply an older cached lineup.
    // Refresh this active edition after connectivity returns. Shared-cache
    // in-flight dedup ensures multiple mounted consumers cost one request.
    const reconnect = (): void => reloadLineup({ festivalId: fid, weekend, day });
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [fid, weekend, day]);

  const reload = useCallback(
    () => reloadLineup({ festivalId: fid, weekend, day }),
    [fid, weekend, day],
  );

  return { status: snapshot.status, lineup: snapshot.lineup, error: snapshot.error, reload };
}

/** Subscribe to both persisted selection stores, then resolve the current edition synchronously. */
export function useResolvedFestivalId(): string | null {
  useActiveEdition();
  useOnboarding();
  return resolvePersistedFestivalId();
}

/**
 * Legacy hook: resolves the explicitly selected edition and reacts to same-session switches.
 * @deprecated Use `useLineup(festivalId)` with an explicit edition key.
 */
export function useLineupLegacy(query: { weekend?: string; day?: string } = {}): LineupState {
  return useLineup(useResolvedFestivalId(), query);
}
