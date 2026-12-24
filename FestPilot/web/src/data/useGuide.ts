/**
 * Guide catalog data hook (Step 05 — LEIA).
 *
 * Fetches the full public guide catalog from the API and caches it in memory.
 * The search index is built once on fetch. Provides article lookup and search.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuideArticle, GuideCatalog } from "../domain/guide";
import { buildSearchIndex, searchGuide, type SearchIndex, type SearchResult } from "../domain/guideSearch";

const API_BASE = import.meta.env.VITE_API_URL || "";

// Admin token for preview (reads from localStorage, never written here).
function getAdminTokenForPreview(): string {
  try { return localStorage.getItem("fp.admin.token.v1") ?? ""; } catch { return ""; }
}

// In-memory catalog cache (shared across components, survives re-renders).
let cachedCatalog: GuideCatalog | null = null;
let cachedEdition: string | null = null;
let cachedIndex: SearchIndex | null = null;

export interface UseGuideResult {
  catalog: GuideCatalog | null;
  loading: boolean;
  error: string | null;
  search: (query: string) => SearchResult[];
  articleBySlug: (slug: string) => GuideArticle | undefined;
}

export function useGuide(editionSlug: string | null): UseGuideResult {
  const [catalog, setCatalog] = useState<GuideCatalog | null>(
    cachedEdition === editionSlug ? cachedCatalog : null,
  );
  const [loading, setLoading] = useState(!catalog);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!editionSlug) {
      setLoading(false);
      return;
    }

    // Use cache if available for this edition.
    if (cachedEdition === editionSlug && cachedCatalog) {
      setCatalog(cachedCatalog);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    // Try admin preview first (includes drafts), fall back to public API.
    const adminToken = getAdminTokenForPreview();
    const adminUrl = adminToken ? `${API_BASE}/admin/guides/${encodeURIComponent(editionSlug)}` : null;
    const publicUrl = `${API_BASE}/api/guides/${encodeURIComponent(editionSlug)}`;

    const fetchCatalog = async (): Promise<GuideCatalog> => {
      if (adminUrl && adminToken) {
        const adminRes = await fetch(adminUrl, {
          signal: controller.signal,
          headers: { "x-admin-token": adminToken },
        });
        if (adminRes.ok) return adminRes.json() as Promise<GuideCatalog>;
      }
      const res = await fetch(publicUrl, { signal: controller.signal });
      if (!res.ok) throw new Error(`Guide fetch failed: ${res.status}`);
      return res.json() as Promise<GuideCatalog>;
    };

    fetchCatalog()
      .then((data) => {
        cachedCatalog = data;
        cachedEdition = editionSlug;
        cachedIndex = buildSearchIndex(data.articles);
        setCatalog(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        console.error("[useGuide] fetch error:", err);
        setError(err.message ?? "Failed to load guide");
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [editionSlug]);

  const search = useCallback(
    (query: string): SearchResult[] => {
      if (!cachedIndex) return [];
      return searchGuide(cachedIndex, query);
    },
    [catalog],
  );

  const articleBySlug = useCallback(
    (slug: string): GuideArticle | undefined => {
      return catalog?.articles.find((a) => a.slug === slug);
    },
    [catalog],
  );

  return { catalog, loading, error, search, articleBySlug };
}

/** Reset cache (for tests). */
export function __resetGuideCache(): void {
  cachedCatalog = null;
  cachedEdition = null;
  cachedIndex = null;
}
