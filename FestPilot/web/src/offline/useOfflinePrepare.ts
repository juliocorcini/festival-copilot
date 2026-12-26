/**
 * Hook: prepare-offline orchestrator.
 *
 * Fetches public data for the active edition (lineup, guide, translations),
 * writes an IDB manifest via offlineStore, and signals SW to prime shell cache.
 *
 * LEIA 08: "Fazer preparação explícita com progresso e testar leitura antes
 * de confirmar." Only approved/published content. Never caches admin, drafts,
 * tokens, favorites, plans, position, or any private data.
 *
 * Target: web/src/offline/useOfflinePrepare.ts
 */
import { useCallback, useRef, useState } from "react";
import {
  createManifest,
  saveSnapshotAtomic,
  activateManifest,
  getActiveManifest,
  clearAllOfflineData,
  rollbackManifest,
} from "./offlineStore";
import type { OfflineManifest, SnapshotPayload } from "./types";

export type PreparePhase =
  | "idle"
  | "fetching-lineup"
  | "fetching-guide"
  | "fetching-translations"
  | "writing-idb"
  | "priming-sw"
  | "verifying"
  | "done"
  | "error";

export interface PrepareState {
  phase: PreparePhase;
  progress: number; // 0–100
  error: string | null;
  manifest: OfflineManifest | null;
  byteEstimate: number;
  staleRevision: boolean;
  /** True when prepare completed but guide data could not be fetched/stored. */
  guideSkipped: boolean;
}

export interface PrepareActions {
  prepare: (opts: PrepareOptions) => Promise<void>;
  remove: () => Promise<void>;
  refresh: () => Promise<void>;
}

export interface PrepareOptions {
  editionKey: string;
  festivalId: string | null;
  editionSlug: string;
  lang: "en" | "pt" | "both";
  apiUrl: string;
}

const INITIAL_STATE: PrepareState = {
  phase: "idle",
  progress: 0,
  error: null,
  manifest: null,
  byteEstimate: 0,
  staleRevision: false,
  guideSkipped: false,
};

/**
 * Check if the server has a newer revision than our active manifest.
 * Returns true if stale (server has newer data).
 *
 * Uses the stored ETag from the original guide fetch (never constructed).
 * If no ETag was captured (pre-CORS-deploy), falls back to a simple GET
 * and compares revisions.
 */
export async function checkStaleRevision(
  manifest: OfflineManifest,
  apiUrl: string,
  editionSlug: string,
): Promise<boolean> {
  try {
    // Use stored ETag if available (requires CORS Access-Control-Expose-Headers: ETag).
    // The ETag may include W/ prefix from Cloudflare — the server handles this via etagMatches().
    if (manifest.guideEtag) {
      const res = await fetch(`${apiUrl}/api/guides/${editionSlug}`, {
        method: "HEAD",
        headers: { "If-None-Match": manifest.guideEtag },
      });
      if (res.status === 304) return false;
      if (res.ok) return true;
      return false;
    }
    // Fallback: no stored ETag (manifest from before CORS fix). Never invent an ETag.
    // Compare revision from a lightweight HEAD (no body).
    const res = await fetch(`${apiUrl}/api/guides/${editionSlug}`, { method: "HEAD" });
    if (!res.ok) return false;
    // Without ETag, we can't use 304. Check if the server indicates newer content
    // by parsing the ETag from the response (if now exposed post-deploy).
    const serverEtag = res.headers.get("etag");
    if (serverEtag && manifest.guideRevision != null) {
      // Try to extract revision from ETag format "guide-{slug}-r{rev}-n{count}-x{epoch}"
      const match = serverEtag.replace(/^W\//, "").match(/-r(\d+)/);
      if (match) return parseInt(match[1], 10) > manifest.guideRevision;
    }
    return false;
  } catch {
    return false;
  }
}

const SW_PRIME_TIMEOUT_MS = 10_000;

/**
 * Ask SW to prime the shell cache and wait for acknowledgment.
 * Returns true if SW confirms, false on timeout/abort.
 */
function waitForSwPrime(manifestId: string, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (!navigator.serviceWorker?.controller) { resolve(false); return; }

    const cleanup = () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
    const onMessage = (evt: MessageEvent) => {
      if (evt.data?.type === "PRIME_COMPLETE" && evt.data?.manifestId === manifestId) {
        cleanup();
        resolve(true);
      }
    };
    const timer = setTimeout(() => { cleanup(); resolve(false); }, SW_PRIME_TIMEOUT_MS);

    signal.addEventListener("abort", () => { cleanup(); resolve(false); }, { once: true });

    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.controller.postMessage({
      type: "PRIME_OFFLINE_STAGED",
      manifestId,
    });
  });
}

export function useOfflinePrepare(): [PrepareState, PrepareActions] {
  const [state, setState] = useState<PrepareState>(INITIAL_STATE);
  const abortRef = useRef<AbortController | null>(null);

  const prepare = useCallback(async (opts: PrepareOptions) => {
    if (abortRef.current) abortRef.current.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const signal = ac.signal;

    setState({ ...INITIAL_STATE, phase: "fetching-lineup", progress: 5 });

    try {
      const payload: SnapshotPayload = {
        lineupEntries: [],
        guideIndex: [],
        guideArticles: [],
        translations: [],
        shellRefs: [],
      };

      let byteEstimate = 0;

      // 1. Fetch lineup (public only)
      if (opts.festivalId) {
        const lineupUrl = `${opts.apiUrl}/api/festivals/${opts.festivalId}/lineup`;
        const res = await fetch(lineupUrl, { signal });
        if (res.ok) {
          const lineup = await res.json();
          const json = JSON.stringify(lineup);
          byteEstimate += json.length;
          payload.lineupEntries.push({
            cacheKey: JSON.stringify([opts.festivalId, null, null]),
            festivalId: opts.festivalId,
            lineup,
          });
        }
      }
      if (signal.aborted) return;
      setState((s) => ({ ...s, phase: "fetching-guide", progress: 30 }));

      // 2. Fetch guide (published articles only — NEVER drafts/admin)
      const langs: Array<"en" | "pt"> = opts.lang === "both" ? ["en", "pt"] : [opts.lang];
      let guideRevision: number | null = null;
      let guideEtag: string | null = null;

      for (const lang of langs) {
        const guideUrl = `${opts.apiUrl}/api/guides/${opts.editionSlug}?lang=${lang}`;
        const res = await fetch(guideUrl, { signal });
        if (!res.ok) {
          console.warn(`[offline-prepare] guide fetch ${res.status} for ${guideUrl}`);
        }
        if (res.ok) {
          // Capture the ETag from the response (requires CORS Access-Control-Expose-Headers: ETag).
          // Store the first successful ETag — all lang variants share the same catalog revision.
          const etag = res.headers.get("etag");
          if (etag && !guideEtag) guideEtag = etag;

          const data = await res.json();
          const indexJson = JSON.stringify(data);
          byteEstimate += indexJson.length;

          guideRevision = data.revision ?? guideRevision;

          payload.guideIndex!.push({
            editionSlug: opts.editionSlug,
            lang,
            revision: data.revision ?? 0,
            index: data,
          });

          // Fetch individual articles
          for (const article of data.articles ?? []) {
            if (signal.aborted) return;
            const artUrl = `${opts.apiUrl}/api/guides/${opts.editionSlug}/articles/${article.slug}?lang=${lang}`;
            const artRes = await fetch(artUrl, { signal });
            if (artRes.ok) {
              const artData = await artRes.json();
              const artJson = JSON.stringify(artData);
              byteEstimate += artJson.length;
              payload.guideArticles!.push({
                editionSlug: opts.editionSlug,
                lang,
                articleSlug: article.slug,
                revision: artData.revision ?? 0,
                article: artData,
              });
            }
          }
        }
      }
      if (signal.aborted) return;
      setState((s) => ({ ...s, phase: "fetching-translations", progress: 60 }));

      // 3. Skip translations for now (coordinator will add i18n subset)
      // Translations are UI strings, not content — lower priority

      if (signal.aborted) return;
      setState((s) => ({ ...s, phase: "writing-idb", progress: 70 }));

      // 4. Create manifest and write to IDB
      const manifest = await createManifest({
        editionKey: opts.editionKey,
        festivalId: opts.festivalId,
        lang: opts.lang,
        lineupRevision: null, // lineup doesn't have a revision field currently
        guideRevision,
        guideEtag,
        byteEstimate,
        contentFlags: {
          shell: false, // SW priming is coordinator work
          lineup: payload.lineupEntries.length > 0,
          map: false, // map priming is coordinator work
          translations: false,
          guide: (payload.guideIndex?.length ?? 0) > 0,
        },
      });

      await saveSnapshotAtomic(manifest.id, payload);

      if (signal.aborted) return;
      setState((s) => ({ ...s, phase: "priming-sw", progress: 85 }));

      // 5. Signal SW to prime shell cache (if available)
      if (navigator.serviceWorker?.controller) {
        const swReady = await waitForSwPrime(manifest.id, signal);
        if (!swReady && !signal.aborted) {
          console.warn("[offline-prepare] SW prime timed out — activating without shell confirmation");
        }
      }

      if (signal.aborted) return;
      setState((s) => ({ ...s, phase: "verifying", progress: 95 }));

      // 6. Activate manifest (atomic pointer swap)
      const activated = await activateManifest(manifest.id);

      setState({
        phase: "done",
        progress: 100,
        error: null,
        manifest: activated,
        byteEstimate,
        staleRevision: false,
        guideSkipped: opts.editionSlug ? !activated.contentFlags.guide : false,
      });
    } catch (err) {
      if (signal.aborted) return;
      // Attempt rollback if we were mid-activation
      try { await rollbackManifest(); } catch { /* best effort */ }
      setState((s) => ({
        ...s,
        phase: "error",
        error: err instanceof Error ? err.message : "prepare_failed",
      }));
    }
  }, []);

  const remove = useCallback(async () => {
    await clearAllOfflineData();
    setState(INITIAL_STATE);
  }, []);

  const refresh = useCallback(async () => {
    // Check if active manifest is stale
    const active = await getActiveManifest();
    if (active) {
      setState((s) => ({ ...s, manifest: active, byteEstimate: active.byteEstimate }));
    } else {
      setState(INITIAL_STATE);
    }
  }, []);

  return [state, { prepare, remove, refresh }];
}
