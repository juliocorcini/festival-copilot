/**
 * Guide catalog data hook (Step 05 — LEIA).
 *
 * Fetches the guide catalog from the API. When an admin token is present in
 * localStorage, fetches from the admin preview endpoint (includes drafts).
 * Otherwise, fetches from the public endpoint (approved only).
 *
 * Cache is keyed by (edition + mode + admin token fingerprint) so preview data
 * never leaks across tokens or editions after logout/switch.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuideArticle, GuideCatalog } from "../domain/guide";
import { buildSearchIndex, searchGuide, type SearchIndex, type SearchResult } from "../domain/guideSearch";

import { API_BASE } from "./api";

/** Hard timeout for guide catalog fetch — prevents indefinite "Loading the guide…" hang. */
const FETCH_TIMEOUT_MS = 15_000;

function getAdminToken(): string {
  try { return localStorage.getItem("fp.admin.token.v1") ?? ""; } catch { return ""; }
}

/** Non-cryptographic fingerprint so cache keys change when the token changes (token not stored in key). */
function adminTokenFingerprint(token: string): string {
  if (!token) return "";
  let h = 2166136261;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `t${h >>> 0}`;
}

function cacheKey(edition: string, mode: "admin" | "public", token: string): string {
  const fp = mode === "admin" ? adminTokenFingerprint(token) : "public";
  return `${edition}\0${mode}\0${fp}`;
}

interface CacheEntry {
  catalog: GuideCatalog;
  index: SearchIndex;
  edition: string;
  mode: "admin" | "public";
  tokenFp: string;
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

export interface UseGuideResult {
  catalog: GuideCatalog | null;
  loading: boolean;
  error: string | null;
  /** True when viewing admin preview (draft articles included). */
  isPreview: boolean;
  search: (query: string) => SearchResult[];
  articleBySlug: (slug: string) => GuideArticle | undefined;
}

export function useGuide(editionSlug: string | null): UseGuideResult {
  const adminToken = getAdminToken();
  const mode: "admin" | "public" = adminToken ? "admin" : "public";
  const tokenFp = mode === "admin" ? adminTokenFingerprint(adminToken) : "public";
  const key = editionSlug ? cacheKey(editionSlug, mode, adminToken) : null;
  const cacheHit = key ? cache.get(key) ?? null : null;

  const [catalog, setCatalog] = useState<GuideCatalog | null>(cacheHit?.catalog ?? null);
  const [searchIndex, setSearchIndex] = useState<SearchIndex | null>(cacheHit?.index ?? null);
  const [loading, setLoading] = useState(!cacheHit);
  const [error, setError] = useState<string | null>(null);
  const [isPreview, setIsPreview] = useState(cacheHit?.mode === "admin");

  // Generation guard: only the latest effect writes state.
  const generationRef = useRef(0);

  const prevTokenRef = useRef(adminToken);
  useEffect(() => {
    if (prevTokenRef.current !== adminToken) {
      clearGuideCache();
      prevTokenRef.current = adminToken;
    }
  }, [adminToken]);

  const prevEditionRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevEditionRef.current;
    if (prev && editionSlug && prev !== editionSlug) {
      clearGuideCacheForEdition(prev);
    }
    if (editionSlug) prevEditionRef.current = editionSlug;
  }, [editionSlug]);

  useEffect(() => {
    const gen = ++generationRef.current;

    if (!editionSlug) {
      setLoading(false);
      return;
    }

    const hit = cache.get(cacheKey(editionSlug, mode, adminToken));
    if (hit) {
      setCatalog(hit.catalog);
      setSearchIndex(hit.index);
      setIsPreview(hit.mode === "admin");
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, FETCH_TIMEOUT_MS);
    setLoading(true);
    setError(null);

    // Snapshot the token at request time — only clear THIS token on 401, not a newer one.
    const tokenAtRequest = adminToken;

    const headers: Record<string, string> = {};
    let url: string;

    if (mode === "admin" && adminToken) {
      url = `${API_BASE}/admin/guides/${encodeURIComponent(editionSlug)}`;
      headers["x-admin-token"] = adminToken;
    } else {
      url = `${API_BASE}/api/guides/${encodeURIComponent(editionSlug)}`;
    }

    fetch(url, { signal: controller.signal, headers, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          if (mode === "admin" && res.status === 401) {
            // Admin token rejected — clear ONLY if it's still the same token.
            try {
              const current = localStorage.getItem("fp.admin.token.v1") ?? "";
              if (current === tokenAtRequest) {
                localStorage.removeItem("fp.admin.token.v1");
              }
            } catch { /* noop */ }
            // Fallback to public endpoint (also under the same timeout/signal).
            const pubRes = await fetch(
              `${API_BASE}/api/guides/${encodeURIComponent(editionSlug)}`,
              { signal: controller.signal, cache: "no-store" },
            );
            if (!pubRes.ok) throw new Error(`Guide fetch failed: ${pubRes.status}`);
            return { data: await pubRes.json() as GuideCatalog, actualMode: "public" as const };
          }
          if (res.status === 404) {
            return { data: { edition: editionSlug, revision: 0, categories: [], articles: [], sources: {} } as GuideCatalog, actualMode: "public" as const };
          }
          throw new Error(`Guide fetch failed: ${res.status}`);
        }
        return { data: await res.json() as GuideCatalog, actualMode: mode };
      })
      .then(({ data, actualMode }) => {
        clearTimeout(timeout);
        // Generation guard: ignore stale responses.
        if (gen !== generationRef.current || controller.signal.aborted) return;
        const fp = actualMode === "admin" ? adminTokenFingerprint(adminToken) : "public";
        const entry: CacheEntry = {
          catalog: data,
          index: buildSearchIndex(data.articles),
          edition: editionSlug,
          mode: actualMode,
          tokenFp: fp,
        };
        cache.set(cacheKey(editionSlug, actualMode, adminToken), entry);
        setCatalog(data);
        setSearchIndex(entry.index);
        setIsPreview(actualMode === "admin");
        setLoading(false);
      })
      .catch((err) => {
        clearTimeout(timeout);
        // Generation guard: ignore stale errors.
        if (gen !== generationRef.current) return;
        if (isFetchAborted(err) || controller.signal.aborted) {
          // Timeout abort → show user-visible error. Cleanup abort → silent.
          if (timedOut) {
            setError("Guide loading timed out — check your connection and try again.");
          }
          setLoading(false);
          return;
        }
        console.error("[useGuide] fetch error:", err);
        setError(err instanceof Error ? err.message : "Failed to load guide");
        setLoading(false);
      });

    return () => { clearTimeout(timeout); controller.abort(); };
  }, [editionSlug, mode, adminToken, tokenFp]);

  const search = useCallback(
    (query: string): SearchResult[] => {
      if (!searchIndex) return [];
      return searchGuide(searchIndex, query);
    },
    [searchIndex],
  );

  const articleBySlug = useCallback(
    (slug: string): GuideArticle | undefined => {
      return catalog?.articles.find((a) => a.slug === slug);
    },
    [catalog],
  );

  return { catalog, loading, error, isPreview, search, articleBySlug };
}

/** Clear all guide catalog entries (admin logout or token change). */
export function clearGuideCache(): void {
  cache.clear();
}

/** Drop cached catalogs for one edition (edition switch). */
export function clearGuideCacheForEdition(edition: string): void {
  for (const k of [...cache.keys()]) {
    if (k.startsWith(`${edition}\0`)) cache.delete(k);
  }
}

/** Reset cache (for tests). */
export function __resetGuideCache(): void {
  cache.clear();
}