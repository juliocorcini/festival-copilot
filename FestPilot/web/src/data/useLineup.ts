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
  ensureLineupLegacy,
  getLineupSnapshot,
  getLineupSnapshotLegacy,
  reloadLineup,
  reloadLineupLegacy,
  subscribeLineup,
  subscribeLineupLegacy,
  type LineupCacheQuery,
  type LineupStatus,
} from "./lineupCache";
import type { LineupDto } from "./types";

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
  }, [fid, weekend, day]);

  const reload = useCallback(
    () => reloadLineup({ festivalId: fid, weekend, day }),
    [fid, weekend, day],
  );

  return { status: snapshot.status, lineup: snapshot.lineup, error: snapshot.error, reload };
}

/**
 * Legacy hook: auto-resolves the first festival from the API (V1 behavior).
 * @deprecated Use `useLineup(festivalId)` with an explicit edition key.
 */
export function useLineupLegacy(query: { weekend?: string; day?: string } = {}): LineupState {
  const weekend = query.weekend;
  const day = query.day;

  const subscribe = useCallback(
    (cb: () => void) => subscribeLineupLegacy({ weekend, day }, cb),
    [weekend, day],
  );
  const snapshot = useSyncExternalStore(subscribe, () => getLineupSnapshotLegacy({ weekend, day }));

  useEffect(() => {
    ensureLineupLegacy({ weekend, day });
  }, [weekend, day]);

  const reload = useCallback(() => reloadLineupLegacy({ weekend, day }), [weekend, day]);

  return { status: snapshot.status, lineup: snapshot.lineup, error: snapshot.error, reload };
}
