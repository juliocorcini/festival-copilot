/**
 * Guide catalog data hook (Step 05 — LEIA) — v4 integrated.
 *
 * Key design decisions:
 *
 * 1. IDENTITY-BASED SYNCHRONOUS FILTER (render-time)
 *    Each committed result carries a FetchIdentity (edition + mode + tokenFp).
 *    At render time, if committed identity ≠ current identity, the returned
 *    catalog/isPreview/searchIndex are null/false. Zero stale data crosses
 *    identity boundaries.
 *
 * 2. CROSS-TAB + SAME-TAB TOKEN AWARENESS
 *    - Cross-tab: "storage" event on TOKEN_KEY triggers re-render.
 *    - Same-tab: custom ADMIN_TOKEN_CHANGE_EVENT (dispatched by adminApi).
 *    Both: only act when the token ACTUALLY changed (no-op guard).
 *
 * 3. FILTERED search() AND articleBySlug()
 *    Both use the identity-filtered catalog.
 *
 * 4. ABORT-CONTROLLER REF FOR IMMEDIATE ABORT
 *    controllerRef.current is aborted in the token-awareness listener.
 *
 * 5. 401 FALLBACK: PRESERVE ROTATED TOKEN; 404 → EMPTY CATALOG
 *    On 401: clear token ONLY if still the same as at request time.
 *    Do NOT dispatch token-change event from inside the fetch chain
 *    (would abort its own fallback). Let prevTokenRef effect handle it.
 *    Public fallback 404 → empty catalog (coming-soon), not error.
 *
 * 6. CACHE TTL + VISIBILITY REVALIDATION
 *    Public cache entries expire after CACHE_TTL_MS. On window focus,
 *    stale entries are cleared so the next render triggers a fresh fetch.
 *    Prevents perpetuating zero/stale content after publication.
 *
 * 7. NO COLLIDING HASH FOR PREVIEW CACHE
 *    Admin cache is keyed by literal token (truncated), not FNV hash.
 *    The identity filter is the security gate, not the cache key.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuideArticle, GuideCatalog } from "../domain/guide";
import { buildSearchIndex, searchGuide, type SearchIndex, type SearchResult } from "../domain/guideSearch";
import { API_BASE } from "./api";
import { getActiveManifest, openOfflineDB } from "../offline/offlineStore";
import { STORE_GUIDE_INDEX } from "../offline/types";
import type { OfflineManifest, GuideIndexRecord } from "../offline/types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const FETCH_TIMEOUT_MS = 15_000;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes for public entries
/** Maximum age of offline data before it's considered expired (7 days). */
const OFFLINE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_KEY = "fp.admin.token.v1";

/**
 * Custom event dispatched by adminApi on same-tab token mutations.
 * Cross-tab changes arrive via the native "storage" event.
 */
export const ADMIN_TOKEN_CHANGE_EVENT = "fp:admin-token-change";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getAdminToken(): string {
  try { return localStorage.getItem(TOKEN_KEY) ?? ""; } catch { return ""; }
}

/** Deterministic token fingerprint for cache key — truncated literal, not hash. */
function tokenFingerprint(token: string): string {
  if (!token) return "public";
  // Use first 12 chars — enough for cache disambiguation, no collision risk.
  return `t:${token.slice(0, 12)}`;
}

function cacheKey(edition: string, mode: "admin" | "public", token: string): string {
  const fp = mode === "admin" ? tokenFingerprint(token) : "public";
  return `${edition}\0${mode}\0${fp}`;
}

/** Identity of a committed fetch result. */
interface FetchIdentity {
  edition: string;
  mode: "admin" | "public";
  tokenFp: string;
}

interface CacheEntry {
  catalog: GuideCatalog;
  index: SearchIndex;
  edition: string;
  mode: "admin" | "public";
  tokenFp: string;
  createdAt: number;
}

const cache = new Map<string, CacheEntry>();

function isFetchAborted(err: unknown): boolean {
  if (typeof DOMException !== "undefined" && err instanceof DOMException && err.name === "AbortError") {
    return true;
  }
  if (err instanceof Error && err.name === "AbortError") return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /abort/i.test(msg) || msg.includes("ERR_ABORTED");
}

/** Check if a public cache entry is stale (older than TTL). */
function isCacheStale(entry: CacheEntry): boolean {
  if (entry.mode === "admin") return false; // Admin cache cleared on token change
  return Date.now() - entry.createdAt > CACHE_TTL_MS;
}

/**
 * Attempt to read guide catalog from IDB offline data.
 * Returns null if no valid offline data is available.
 *
 * Privacy: only reads public data stored by useOfflinePrepare.
 * Never returns admin/draft content.
 */
async function readGuideFromIDB(
  editionSlug: string,
): Promise<{ catalog: GuideCatalog; manifest: OfflineManifest } | null> {
  try {
    const manifest = await getActiveManifest();
    if (!manifest) return null;
    if (!manifest.contentFlags.guide) return null;
    if (manifest.formatVersion !== 1) return null;
    if (manifest.status !== "active") return null;

    // Reject expired data (>7 days old)
    if (manifest.activatedAt && Date.now() - manifest.activatedAt > OFFLINE_MAX_AGE_MS) {
      return null;
    }

    const db = await openOfflineDB();

    // Try browser language first, fall back to the other
    const browserLang = (navigator.language?.startsWith("pt") ? "pt" : "en") as "en" | "pt";
    const fallbackLang = browserLang === "en" ? "pt" : "en";

    let indexRecord: GuideIndexRecord | null = null;

    for (const lang of [browserLang, fallbackLang]) {
      const record = await new Promise<GuideIndexRecord | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_GUIDE_INDEX, "readonly");
        const req = tx.objectStore(STORE_GUIDE_INDEX).get([manifest.id, editionSlug, lang]);
        req.onsuccess = () => resolve(req.result as GuideIndexRecord | undefined);
        req.onerror = () => reject(req.error);
      });
      if (record?.index) {
        indexRecord = record;
        break;
      }
    }

    if (!indexRecord) return null;

    const raw = indexRecord.index;
    if (!raw || typeof raw !== "object") return null;
    const catalog = raw as GuideCatalog;
    if (!catalog.articles || !Array.isArray(catalog.articles)) return null;
    if (catalog.edition !== editionSlug) return null;

    // Privacy defense-in-depth: filter out any draft articles
    const safeArticles = catalog.articles.filter((a) => {
      const status = (a as unknown as Record<string, unknown>).summary_status;
      return status !== "draft" && status !== "review";
    });

    return {
      catalog: { ...catalog, articles: safeArticles },
      manifest,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Visibility revalidation — clear stale public cache on window focus
// ---------------------------------------------------------------------------

let focusListenerAttached = false;

function attachFocusListener(): void {
  if (focusListenerAttached || typeof window === "undefined") return;
  focusListenerAttached = true;
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      for (const [k, entry] of [...cache.entries()]) {
        if (isCacheStale(entry)) cache.delete(k);
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export interface UseGuideResult {
  catalog: GuideCatalog | null;
  loading: boolean;
  error: string | null;
  isPreview: boolean;
  /** True when catalog is served from IDB offline data (no network). */
  isOffline: boolean;
  search: (query: string) => SearchResult[];
  articleBySlug: (slug: string) => GuideArticle | undefined;
}

export function useGuide(editionSlug: string | null): UseGuideResult {
  attachFocusListener();

  const adminToken = getAdminToken();
  const mode: "admin" | "public" = adminToken ? "admin" : "public";
  const tokenFp = mode === "admin" ? tokenFingerprint(adminToken) : "public";
  const key = editionSlug ? cacheKey(editionSlug, mode, adminToken) : null;
  const hit = key ? cache.get(key) ?? null : null;
  const cacheHit = hit && !isCacheStale(hit) ? hit : null;

  // --- Internal state (may carry stale data during transitions) ---
  const [catalog, setCatalog] = useState<GuideCatalog | null>(cacheHit?.catalog ?? null);
  const [searchIndex, setSearchIndex] = useState<SearchIndex | null>(cacheHit?.index ?? null);
  const [loading, setLoading] = useState(!cacheHit);
  const [error, setError] = useState<string | null>(null);
  const [isPreview, setIsPreview] = useState(cacheHit?.mode === "admin");
  const [isOffline, setIsOffline] = useState(false);

  // --- Identity of the last committed result ---
  const committedIdRef = useRef<FetchIdentity | null>(
    cacheHit ? { edition: cacheHit.edition, mode: cacheHit.mode, tokenFp: cacheHit.tokenFp } : null,
  );

  // --- SYNCHRONOUS IDENTITY FILTER (render-time) ---
  const currentId: FetchIdentity | null = editionSlug
    ? { edition: editionSlug, mode, tokenFp }
    : null;

  const identityMatch = !!(
    currentId
    && committedIdRef.current
    && currentId.edition === committedIdRef.current.edition
    && currentId.mode === committedIdRef.current.mode
    && currentId.tokenFp === committedIdRef.current.tokenFp
  );

  const effectiveCatalog = identityMatch ? catalog : null;
  const effectiveIsPreview = identityMatch && isPreview;
  const effectiveSearchIndex = identityMatch ? searchIndex : null;

  // --- Generation guard + AbortController ref ---
  const generationRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  // --- Token-awareness: cross-tab (storage) + same-tab (custom event) ---
  // NO-OP GUARD: only abort + re-render when the token ACTUALLY changed.
  const [, setTokenTick] = useState(0);
  const lastKnownTokenRef = useRef(adminToken);

  useEffect(() => {
    const onTokenChange = (): void => {
      const currentToken = getAdminToken();
      // No-op guard: if the token hasn't actually changed, do nothing.
      // Prevents freeze when dispatch fires without real mutation.
      if (currentToken === lastKnownTokenRef.current) return;
      lastKnownTokenRef.current = currentToken;
      // Abort pending fetch + invalidate generation.
      controllerRef.current?.abort();
      generationRef.current++;
      // Force re-render: getAdminToken() will return the new value.
      setTokenTick((v) => v + 1);
    };
    const onStorage = (e: StorageEvent): void => {
      if (e.key === TOKEN_KEY || e.key === null) onTokenChange();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(ADMIN_TOKEN_CHANGE_EVENT, onTokenChange);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(ADMIN_TOKEN_CHANGE_EVENT, onTokenChange);
    };
  }, []);

  // --- Cache invalidation on token change ---
  const prevTokenRef = useRef(adminToken);
  useEffect(() => {
    if (prevTokenRef.current !== adminToken) {
      clearGuideCache();
      controllerRef.current?.abort();
      generationRef.current++;
      prevTokenRef.current = adminToken;
      lastKnownTokenRef.current = adminToken;
    }
  }, [adminToken]);

  // --- Cache invalidation on edition change ---
  const prevEditionRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevEditionRef.current;
    if (prev && editionSlug && prev !== editionSlug) {
      clearGuideCacheForEdition(prev);
      setIsOffline(false);
    }
    if (editionSlug) prevEditionRef.current = editionSlug;
  }, [editionSlug]);

  // --- Main fetch effect ---
  useEffect(() => {
    const gen = ++generationRef.current;

    if (!editionSlug) {
      setLoading(false);
      return;
    }

    const existing = cache.get(cacheKey(editionSlug, mode, adminToken));
    if (existing && !isCacheStale(existing)) {
      committedIdRef.current = { edition: existing.edition, mode: existing.mode, tokenFp: existing.tokenFp };
      setCatalog(existing.catalog);
      setSearchIndex(existing.index);
      setIsPreview(existing.mode === "admin");
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, FETCH_TIMEOUT_MS);
    setLoading(true);
    setError(null);

    const tokenAtRequest = adminToken;

    const headers: Record<string, string> = {};
    let url: string;

    if (mode === "admin" && adminToken) {
      url = `${API_BASE}/admin/guides/${encodeURIComponent(editionSlug)}`;
      headers["x-admin-token"] = adminToken;
    } else {
      url = `${API_BASE}/api/guides/${encodeURIComponent(editionSlug)}`;
    }

    // Public: "default" respects max-age=60 + ETag/304 → browser serves from HTTP cache
    // within the freshness window, reducing server hits. Admin: "no-store" always hits server
    // (but server can 304 with ETag, saving the response body transfer).
    const cacheMode: RequestCache = mode === "admin" ? "no-store" : "default";

    fetch(url, { signal: controller.signal, headers, cache: cacheMode })
      .then(async (res) => {
        if (!res.ok) {
          if (mode === "admin" && res.status === 401) {
            // Clear ONLY if same token (preserve rotated token).
            try {
              const current = localStorage.getItem(TOKEN_KEY) ?? "";
              if (current === tokenAtRequest) {
                localStorage.removeItem(TOKEN_KEY);
              }
              // Do NOT dispatch ADMIN_TOKEN_CHANGE_EVENT here — it would
              // abort our own fallback fetch via the listener. The token
              // change is detected by prevTokenRef effect on next render.
            } catch { /* noop */ }
            // Fallback to public endpoint — use "default" (server has Cache-Control).
            const pubRes = await fetch(
              `${API_BASE}/api/guides/${encodeURIComponent(editionSlug)}`,
              { signal: controller.signal, cache: "default" },
            );
            if (!pubRes.ok) {
              if (pubRes.status === 404) {
                return {
                  data: { edition: editionSlug, revision: 0, categories: [], articles: [], sources: {} } as GuideCatalog,
                  actualMode: "public" as const,
                };
              }
              throw new Error(`Guide fetch failed: ${pubRes.status}`);
            }
            return { data: await pubRes.json() as GuideCatalog, actualMode: "public" as const };
          }
          if (res.status === 404) {
            return {
              data: { edition: editionSlug, revision: 0, categories: [], articles: [], sources: {} } as GuideCatalog,
              actualMode: "public" as const,
            };
          }
          throw new Error(`Guide fetch failed: ${res.status}`);
        }
        return { data: await res.json() as GuideCatalog, actualMode: mode };
      })
      .then(({ data, actualMode }) => {
        clearTimeout(timeout);
        // Generation guard: ignore stale responses. Do NOT setLoading —
        // the new effect (gen+1) owns loading state.
        if (gen !== generationRef.current || controller.signal.aborted) return;

        const fp = actualMode === "admin" ? tokenFingerprint(adminToken) : "public";
        const entry: CacheEntry = {
          catalog: data,
          index: buildSearchIndex(data.articles),
          edition: editionSlug,
          mode: actualMode,
          tokenFp: fp,
          createdAt: Date.now(),
        };
        cache.set(cacheKey(editionSlug, actualMode, adminToken), entry);

        // Commit result + identity atomically.
        committedIdRef.current = { edition: editionSlug, mode: actualMode, tokenFp: fp };
        setCatalog(data);
        setSearchIndex(entry.index);
        setIsPreview(actualMode === "admin");
        setIsOffline(false);
        setLoading(false);
        setError(null);
      })
      .catch(async (err) => {
        clearTimeout(timeout);
        if (gen !== generationRef.current) return;

        // Helper: attempt IDB fallback and commit if successful.
        // F-04: re-check gen AFTER async IDB read to prevent stale data commit.
        // F-05: re-check abort signal AFTER async IDB read.
        const tryIDBFallback = async (): Promise<boolean> => {
          if (!editionSlug) return false;
          const offline = await readGuideFromIDB(editionSlug);
          if (!offline) return false;
          // F-04: edition/token may have changed during async IDB read
          if (gen !== generationRef.current) return false;
          // F-05: cleanup may have fired during IDB read
          if (controller.signal.aborted && !timedOut) return false;
          committedIdRef.current = { edition: editionSlug, mode: "public", tokenFp: "public" };
          setCatalog(offline.catalog);
          setSearchIndex(buildSearchIndex(offline.catalog.articles));
          setIsPreview(false);
          setIsOffline(true);
          setLoading(false);
          setError(null);
          return true;
        };

        if (isFetchAborted(err) || controller.signal.aborted) {
          if (timedOut) {
            if (await tryIDBFallback()) return;
            setError("Guide loading timed out — check your connection and try again.");
          }
          setLoading(false);
          return;
        }

        // Network error: try IDB fallback
        if (await tryIDBFallback()) return;

        console.error("[useGuide] fetch error:", err);
        setError(err instanceof Error ? err.message : "Failed to load guide");
        setLoading(false);
      });

    return () => { clearTimeout(timeout); controller.abort(); };
  }, [editionSlug, mode, adminToken, tokenFp]);

  // --- Exposed search/articleBySlug use FILTERED catalog ---
  const search = useCallback(
    (query: string): SearchResult[] => {
      if (!effectiveSearchIndex) return [];
      return searchGuide(effectiveSearchIndex, query);
    },
    [effectiveSearchIndex],
  );

  const articleBySlug = useCallback(
    (slug: string): GuideArticle | undefined => {
      return effectiveCatalog?.articles.find((a) => a.slug === slug);
    },
    [effectiveCatalog],
  );

  return {
    catalog: effectiveCatalog,
    loading,
    error,
    isPreview: effectiveIsPreview,
    isOffline,
    search,
    articleBySlug,
  };
}

// ---------------------------------------------------------------------------
// Cache management
// ---------------------------------------------------------------------------

export function clearGuideCache(): void {
  cache.clear();
}

export function clearGuideCacheForEdition(edition: string): void {
  for (const k of [...cache.keys()]) {
    if (k.startsWith(`${edition}\0`)) cache.delete(k);
  }
}

export function __resetGuideCache(): void {
  cache.clear();
}

// ---------------------------------------------------------------------------
// Prefetch — fire-and-forget for perceived performance
// ---------------------------------------------------------------------------

const prefetchControllers = new Map<string, AbortController>();

/**
 * Fire-and-forget prefetch for a guide edition catalog.
 * Populates the in-memory cache so useGuide() can render immediately.
 *
 * Safe to call multiple times — deduplicates by edition slug.
 * Respects Save-Data and slow connections.
 */
export function prefetchGuide(editionSlug: string): void {
  if (!editionSlug || typeof window === "undefined") return;

  // Respect Save-Data / 2g
  const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "")) return;

  // Already cached and fresh? Skip.
  const key = cacheKey(editionSlug, "public", "");
  const existing = cache.get(key);
  if (existing && !isCacheStale(existing)) return;

  // Already fetching this edition? Skip.
  if (prefetchControllers.has(editionSlug)) return;

  const controller = new AbortController();
  prefetchControllers.set(editionSlug, controller);

  const url = `${API_BASE}/api/guides/${encodeURIComponent(editionSlug)}`;

  // Prefetch uses "default" — browser HTTP cache serves within max-age=60 without a server hit.
  fetch(url, { signal: controller.signal, cache: "default" })
    .then(async (res) => {
      if (!res.ok) return;
      const data = await res.json() as GuideCatalog;

      const entry: CacheEntry = {
        catalog: data,
        index: buildSearchIndex(data.articles),
        edition: editionSlug,
        mode: "public",
        tokenFp: "public",
        createdAt: Date.now(),
      };
      cache.set(key, entry);
    })
    .catch(() => {
      // Silently ignore — prefetch is best-effort
    })
    .finally(() => {
      prefetchControllers.delete(editionSlug);
    });
}

/** Cancel an in-flight prefetch (e.g., when the component unmounts). */
export function cancelPrefetchGuide(editionSlug: string): void {
  const controller = prefetchControllers.get(editionSlug);
  if (controller) {
    controller.abort();
    prefetchControllers.delete(editionSlug);
  }
}
