/**
 * Offline cache/sync contract (G3.3, DEC-022). The service worker already caches the shell, the map
 * art and /api reads opportunistically (network-first). This module lets the user *guarantee* a
 * festival is usable with no signal: `primeOffline` fetches the lineup + map (through the SW, so its
 * handlers populate the caches), and `getOfflineStatus` reports what is actually cached. The personal
 * plan/favorites live in localStorage (DEC-041) and are always offline, so they're not tracked here.
 */
import { API_BASE } from "./api";
import { mapBaseUrl } from "../map/mapBase";

export interface OfflineStatus {
  /** The Cache Storage API is available (PWA context, https/localhost). */
  supported: boolean;
  /** The festivals list + the lineup response are cached. */
  lineup: boolean;
  /** The map document (affine + stage coords) is cached. */
  map: boolean;
  /** The illustrated base map raster is cached. */
  art: boolean;
}

const EMPTY: OfflineStatus = { supported: false, lineup: false, map: false, art: false };

function cacheSupported(): boolean {
  return typeof caches !== "undefined";
}

async function isCached(url: string): Promise<boolean> {
  if (!cacheSupported()) return false;
  try {
    const hit = await caches.match(url, { ignoreSearch: true, ignoreVary: true });
    return Boolean(hit);
  } catch {
    return false;
  }
}

const festivalsUrl = (): string => `${API_BASE}/api/festivals`;
const lineupUrl = (id: string): string => `${API_BASE}/api/festivals/${id}/lineup`;
const mapUrl = (id: string): string => `${API_BASE}/api/festivals/${id}/map`;

/** Report what the current festival has cached for offline use.
 * @param assetSlug - venue slug for the map art (e.g. "tomorrowland-deschorre"); if absent, art is uncached. */
export async function getOfflineStatus(festivalId: string | null | undefined, assetSlug?: string | null): Promise<OfflineStatus> {
  if (!cacheSupported() || !festivalId) return { ...EMPTY, supported: cacheSupported() };
  const artUrl = assetSlug ? mapBaseUrl(assetSlug, "night") : null;
  const [festivals, lineup, map, art] = await Promise.all([
    isCached(festivalsUrl()),
    isCached(lineupUrl(festivalId)),
    isCached(mapUrl(festivalId)),
    artUrl ? isCached(artUrl) : Promise.resolve(false),
  ]);
  return { supported: true, lineup: festivals && lineup, map, art };
}

/** Proactively fetch the festival's lineup + map + art so the SW caches them; returns fresh status.
 * @param assetSlug - venue slug for the map art; if absent, art is not fetched. */
export async function primeOffline(festivalId: string, assetSlug?: string | null): Promise<OfflineStatus> {
  const fetches: Promise<Response>[] = [
    fetch(festivalsUrl()),
    fetch(lineupUrl(festivalId)),
    fetch(mapUrl(festivalId)),
  ];
  if (assetSlug) {
    fetches.push(fetch(mapBaseUrl(assetSlug, "night")));
    fetches.push(fetch(mapBaseUrl(assetSlug, "day")));
  }
  await Promise.allSettled(fetches);
  return getOfflineStatus(festivalId, assetSlug);
}
