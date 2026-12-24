/**
 * Guide catalog data hook (Step 05 — LEIA).
 *
 * Fetches the guide catalog from the API. When an admin token is present in
 * localStorage, fetches from the admin preview endpoint (includes drafts).
 * Otherwise, fetches from the public endpoint (approved only).
 *
 * Cache is keyed by (edition + mode) so admin/public never mix. Clearing the
 * admin token invalidates the preview cache on next render.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuideArticle, GuideCatalog } from "../domain/guide";
import { buildSearchIndex, searchGuide, type SearchIndex, type SearchResult } from "../domain/guideSearch";

const API_BASE = import.meta.env.VITE_API_URL || "";

function getAdminToken(): string {
  try { return localStorage.getItem("fp.admin.token.v1") ?? ""; } catch { return ""; }
}

// Separate caches for admin preview and public modes.
interface CacheEntry {
  catalog: GuideCatalog;
  index: SearchIndex;
  edition: string;
  mode: "admin" | "public";
}

let cache: CacheEntry | null = null;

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

  const cacheHit = cache && cache.edition === editionSlug && cache.mode === mode ? cache : null;

  const [catalog, setCatalog] = useState<GuideCatalog | null>(cacheHit?.catalog ?? null);
  const [loading, setLoading] = useState(!cacheHit);
  const [error, setError] = useState<string | null>(null);
  const [isPreview, setIsPreview] = useState(cacheHit?.mode === "admin");
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!editionSlug) {
      setLoading(false);
      return;
    }

    // Cache hit for the same edition + mode.
    if (cache && cache.edition === editionSlug && cache.mode === mode) {
      setCatalog(cache.catalog);
      setIsPreview(cache.mode === "admin");
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    const headers: Record<string, string> = {};
    let url: string;

    if (mode === "admin" && adminToken) {
      url = `${API_BASE}/admin/guides/${encodeURIComponent(editionSlug)}`;
      headers["x-admin-token"] = adminToken;
      headers["cache-control"] = "no-store";
    } else {
      url = `${API_BASE}/api/guides/${encodeURIComponent(editionSlug)}`;
    }

    fetch(url, { signal: controller.signal, headers, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          // Admin 401 — fall back to public.
          if (mode === "admin" && res.status === 401) {
            const pubRes = await fetch(
              `${API_BASE}/api/guides/${encodeURIComponent(editionSlug)}`,
              { signal: controller.signal },
            );
            if (!pubRes.ok) throw new Error(`Guide fetch failed: ${pubRes.status}`);
            return { data: await pubRes.json() as GuideCatalog, actualMode: "public" as const };
          }
          throw new Error(`Guide fetch failed: ${res.status}`);
        }
        return { data: await res.json() as GuideCatalog, actualMode: mode };
      })
      .then(({ data, actualMode }) => {
        const entry: CacheEntry = {
          catalog: data,
          index: buildSearchIndex(data.articles),
          edition: editionSlug,
          mode: actualMode,
        };
        cache = entry;
        setCatalog(data);
        setIsPreview(actualMode === "admin");
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        console.error("[useGuide] fetch error:", err);
        setError(err.message ?? "Failed to load guide");
        setLoading(false);
      });

    return () => { controller.abort(); };
  }, [editionSlug, mode, adminToken]);

  const search = useCallback(
    (query: string): SearchResult[] => {
      if (!cache?.index) return [];
      return searchGuide(cache.index, query);
    },
    [catalog],
  );

  const articleBySlug = useCallback(
    (slug: string): GuideArticle | undefined => {
      return catalog?.articles.find((a) => a.slug === slug);
    },
    [catalog],
  );

  return { catalog, loading, error, isPreview, search, articleBySlug };
}

/** Clear guide cache (call on admin logout or token change). */
export function clearGuideCache(): void {
  cache = null;
}

/** Reset cache (for tests). */
export function __resetGuideCache(): void {
  cache = null;
}
