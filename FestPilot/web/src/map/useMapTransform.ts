/**
 * Shared hook: resolve the active edition's map transform from the API.
 *
 * Returns `{ transform, assetSlug, loading, unavailable, error, retry }`.
 * - `unavailable` = the edition has no map (API 404 or no festivalId)
 * - `error` = network/server error (retriable)
 * - `transform` = the D1-authoritative MapTransform (13 stages for Belgium rev5)
 *
 * Consumers: MapView, MeetSpotScreen, SafetyScreen, MeetConvergenceMap, CoarsePresenceMap.
 * Replaces every hardcoded `MAP_FID = "tomorrowland-deschorre"` + static fetch.
 */
import { useEffect, useState, useCallback } from "react";
import { useActiveEdition } from "../data/companionStore";
import { isApiEdition } from "../domain/edition";
import type { MapTransform } from "./transform";

export interface MapConfig {
  transform: MapTransform;
  assetSlug: string;
  baseNightUrl: string;
  baseDayUrl: string;
}

export interface UseMapTransformResult {
  config: MapConfig | null;
  loading: boolean;
  unavailable: boolean;
  error: string | null;
  retry: () => void;
}

export function useMapTransform(festivalIdOverride?: string): UseMapTransformResult {
  const { activeEditionKey } = useActiveEdition();
  const editionFestivalId = activeEditionKey && isApiEdition(activeEditionKey) ? activeEditionKey : undefined;
  // P0-02: accept an explicit override so callers that already know the festival ID
  // (e.g. from the lineup legacy resolver) can bypass the activeEditionKey dependency.
  const festivalId = festivalIdOverride ?? editionFestivalId;

  const [config, setConfig] = useState<MapConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const retry = useCallback(() => {
    setError(null);
    setConfig(null);
    setRetryKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!festivalId) {
      setConfig(null);
      setUnavailable(true);
      setLoading(false);
      setError(null);
      return;
    }

    const ac = new AbortController();
    setConfig(null);
    setUnavailable(false);
    setError(null);
    setLoading(true);

    const API_BASE = import.meta.env.VITE_API_URL ?? "";
    fetch(`${API_BASE}/api/festivals/${festivalId}/map`, { signal: ac.signal })
      .then((r) => {
        if (r.status === 404) {
          if (!ac.signal.aborted) {
            setUnavailable(true);
            setLoading(false);
          }
          return null;
        }
        if (!r.ok) return Promise.reject(new Error(`map API ${r.status}`));
        return r.json();
      })
      .then((dto) => {
        if (!dto || ac.signal.aborted) return;
        const transform: MapTransform = dto.transform;
        const assetSlug: string = dto.assetSlug ?? transform.festival ?? festivalId;
        const baseNightUrl: string = dto.baseNightUrl ?? "";
        const baseDayUrl: string = dto.baseDayUrl ?? "";
        setConfig({ transform, assetSlug, baseNightUrl, baseDayUrl });
        setLoading(false);
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        tryOfflineMapCache(festivalId!).then((cached) => {
          if (ac.signal.aborted) return;
          if (cached) {
            setConfig(cached);
            setLoading(false);
          } else {
            setError(String(err.message ?? err));
            setLoading(false);
          }
        });
      });

    return () => ac.abort();
  }, [festivalId, retryKey]);

  return { config, loading, unavailable, error, retry };
}

/** Try to load map config from IDB offline cache when the API fetch fails. */
async function tryOfflineMapCache(festivalId: string): Promise<MapConfig | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    return new Promise((resolve) => {
      const req = indexedDB.open("festpilot-offline", 1);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("map_cache")) { db.close(); resolve(null); return; }
        const tx = db.transaction("map_cache", "readonly");
        const store = tx.objectStore("map_cache");
        const all = store.getAll();
        all.onsuccess = () => {
          db.close();
          const match = (all.result as Array<Record<string, unknown>>).find(
            (r) => r.festivalId === festivalId
          );
          if (!match?.transform) { resolve(null); return; }
          resolve({
            transform: match.transform as MapTransform,
            assetSlug: (match.assetSlug as string) ?? "",
            baseNightUrl: (match.baseNightUrl as string) ?? "",
            baseDayUrl: (match.baseDayUrl as string) ?? "",
          });
        };
        all.onerror = () => { db.close(); resolve(null); };
      };
      req.onerror = () => resolve(null);
    });
  } catch { return null; }
}
