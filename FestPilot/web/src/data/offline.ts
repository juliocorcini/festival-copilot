/**
 * Offline cache/sync contract (G3.3, DEC-022). The service worker already caches the shell, the map
 * art and /api reads opportunistically (network-first). This module lets the user *guarantee* a
 * festival is usable with no signal: `primeOffline` fetches the lineup + map (through the SW, so its
 * handlers populate the caches), and `getOfflineStatus` reports what is actually cached. The personal
 * plan/favorites live in localStorage (DEC-041) and are always offline, so they're not tracked here.
 */
import { API_BASE } from "./api";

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
    // The service worker uses exact request URLs; a filtered day/weekend
    // response cannot satisfy the unfiltered lineup used by these views.
    const hit = await caches.match(url, { ignoreSearch: false, ignoreVary: true });
    return Boolean(hit);
  } catch {
    return false;
  }
}

const festivalsUrl = (): string => `${API_BASE}/api/festivals`;
const lineupUrl = (id: string): string => `${API_BASE}/api/festivals/${id}/lineup`;
const mapUrl = (id: string): string => `${API_BASE}/api/festivals/${id}/map`;

/** Canonical raster URLs from the DTO (D1-authoritative). Never derived from slug. */
export interface ArtUrls {
  night: string;
  day: string;
}

/** Report what the current festival has cached for offline use.
 * @param artUrls - canonical raster base URLs from the DTO; if absent, art is not checked. */
export async function getOfflineStatus(festivalId: string | null | undefined, artUrls?: ArtUrls | null): Promise<OfflineStatus> {
  if (!cacheSupported() || !festivalId) return { ...EMPTY, supported: cacheSupported() };
  const nightUrl = artUrls?.night ?? null;
  const [festivals, lineup, map, art] = await Promise.all([
    isCached(festivalsUrl()),
    isCached(lineupUrl(festivalId)),
    isCached(mapUrl(festivalId)),
    nightUrl ? isCached(nightUrl) : Promise.resolve(false),
  ]);
  return { supported: true, lineup: festivals && lineup, map, art };
}

/** Proactively fetch the festival's lineup + map + art so the SW caches them; returns fresh status.
 * @param artUrls - canonical raster URLs from the DTO; if absent, art is not fetched.
 *
 * Pages returns HTML (SPA fallback) for missing WebP files — always validate content-type
 * before trusting a raster response (MAP-STAGE-SOURCES §B.2). */
export async function primeOffline(festivalId: string, artUrls?: ArtUrls | null): Promise<OfflineStatus> {
  const fetches: Promise<Response>[] = [
    fetch(festivalsUrl()),
    fetch(lineupUrl(festivalId)),
    fetch(mapUrl(festivalId)),
  ];
  if (artUrls) {
    fetches.push(fetchImage(artUrls.night));
    fetches.push(fetchImage(artUrls.day));
  }
  await Promise.allSettled(fetches);
  return getOfflineStatus(festivalId, artUrls);
}

/** Fetch and validate the response is an actual image, not an HTML SPA fallback.
 * Pages' `/* /index.html 200` redirect returns HTML with status 200 for any missing file. */
async function fetchImage(url: string): Promise<Response> {
  const res = await fetch(url);
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.startsWith("image/")) {
    throw new Error(`Expected image but got ${ct} for ${url}`);
  }
  return res;
}
