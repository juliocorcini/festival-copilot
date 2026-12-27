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
  updateManifestShellFlag,
  markManifestFailed,
} from "./offlineStore";
import type { OfflineManifest, SnapshotPayload } from "./types";
import type { GuideCatalog } from "../domain/guide";

export type PreparePhase =
  | "idle"
  | "fetching-lineup"
  | "fetching-guide"
  | "fetching-map"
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

const SW_PRIME_TIMEOUT_MS = 15_000;

type SwPrimeResult = "ok" | "failed" | "timeout" | "no_sw" | "aborted";

/**
 * Ask SW to prime the shell + asset cache and wait for PRIME_COMPLETE or PRIME_FAILED.
 * Returns a discriminated result — caller decides whether to activate or error out.
 *
 * Sends the full list of same-origin assets (from build manifest) so SW can verify
 * all required chunks are cached.
 */
function waitForSwPrime(
  manifestId: string,
  signal: AbortSignal,
  shellAssets?: string[],
): Promise<SwPrimeResult> {
  return new Promise((resolve) => {
    if (!navigator.serviceWorker?.controller) { resolve("no_sw"); return; }
    if (signal.aborted) { resolve("aborted"); return; }

    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      navigator.serviceWorker.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
    const onMessage = (evt: MessageEvent) => {
      if (!evt.data || evt.data.manifestId !== manifestId) return;
      if (evt.data.type === "PRIME_COMPLETE") {
        cleanup();
        resolve("ok");
      } else if (evt.data.type === "PRIME_FAILED") {
        cleanup();
        resolve("failed");
      }
    };
    const timer = setTimeout(() => { cleanup(); resolve("timeout"); }, SW_PRIME_TIMEOUT_MS);
    const onAbort = () => { cleanup(); resolve("aborted"); };
    signal.addEventListener("abort", onAbort, { once: true });

    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.controller.postMessage({
      type: "PRIME_OFFLINE_STAGED",
      manifestId,
      assets: shellAssets,
    });
  });
}

/**
 * Collect same-origin hashed asset URLs from the current document.
 *
 * Reads three kinds of tags:
 *   1. <script src>          — entry point (index-xxx.js)
 *   2. <link rel=stylesheet> — CSS chunks
 *   3. <link rel=modulepreload> — vendor + shared chunks (Vite emits these for
 *      manualChunks; they're essential for the app but NOT <script src> tags)
 *
 * This captures all initial chunks without needing the Vite build manifest
 * (which isn't served in production). Lazy chunks are cached on demand by
 * the SW's cacheFirstAsset handler.
 */
function collectBuildAssets(): string[] {
  const urls: string[] = [];
  const origin = globalThis.location?.origin;
  if (!origin) return urls;
  const seen = new Set<string>();

  const addUrl = (href: string): void => {
    try {
      const parsed = new URL(href);
      if (parsed.origin === origin && !seen.has(parsed.pathname)) {
        seen.add(parsed.pathname);
        urls.push(parsed.pathname);
      }
    } catch { /* skip malformed */ }
  };

  for (const el of document.querySelectorAll("script[src]")) {
    addUrl((el as HTMLScriptElement).src);
  }
  for (const el of document.querySelectorAll('link[rel="stylesheet"]')) {
    addUrl((el as HTMLLinkElement).href);
  }
  // Vite emits vendor/shared chunks as modulepreload links — essential for offline
  for (const el of document.querySelectorAll('link[rel="modulepreload"]')) {
    addUrl((el as HTMLLinkElement).href);
  }
  return urls;
}

/**
 * Warm critical lazy chunks by dynamic import — triggers SW fetch intercept which
 * caches each chunk. Without this, never-visited routes (GuideScreen, TemplateRenderer,
 * MapScreen) would fail offline.
 *
 * JS size: GuideScreen ~145KB + TemplateRenderer ~43KB + MapScreen ~80KB ≈ 268KB.
 * Errors are silently swallowed — missing chunks degrade to online-only for that route.
 */
async function warmCriticalChunks(): Promise<void> {
  await Promise.allSettled([
    import("../routes/guide/GuideScreen"),
    import("../routes/guide/visuals/TemplateRenderer"),
    import("../routes/MapScreen"),
  ]);
}


/**
 * Defense-in-depth: validate a raster URL before fetching.
 * Only same-origin relative paths and explicitly authorized hosts are allowed.
 * Blocks javascript:, data:, blob: and arbitrary external hosts.
 *
 * IMPORTANT: We do NOT use *.r2.dev or *.pages.dev wildcards because any
 * Cloudflare customer can create buckets/sites on those domains.
 * Only the exact FestPilot hosts are authorized.
 */
const ALLOWED_ASSET_HOSTS = new Set([
  // sw.js PHOTO_HOSTS (artist/CDN images — kept for consistency)
  "artist-lineup-cdn.tomorrowland.com",
  "images.tomorrowland.com",
  "media.resources.festicket.com",
  // FestPilot production hosts (exact, not wildcard)
  "festpilot.pages.dev",
  "festpilot.trippilot.workers.dev",
]);

function isAllowedRasterUrl(url: string): boolean {
  if (!url) return false;
  // Block dangerous schemes
  if (/^(javascript|data|blob|vbscript):/i.test(url)) return false;
  // Same-origin relative paths are always OK (but not protocol-relative "//host/...")
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  // Absolute URLs: only allow known hosts (HTTPS only)
  try {
    const parsed = new URL(url, globalThis.location?.origin ?? "https://app.festpilot.com");
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_ASSET_HOSTS.has(host)) return true;
    // Same origin (covers dev and festpilot.pages.dev in prod)
    if (typeof globalThis.location !== "undefined" && parsed.origin === globalThis.location.origin) return true;
    return false;
  } catch {
    return false;
  }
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

    let manifest: { id: string } | null = null;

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

      // The public catalog already contains the complete bilingual articles,
      // approved blocks, templates and sources. One response avoids redundant
      // N+1 downloads and mixing article revisions while an editor publishes.
      const guideUrl = `${opts.apiUrl}/api/guides/${encodeURIComponent(opts.editionSlug)}`;
      const res = await fetch(guideUrl, { signal });
      if (res.ok) {
        const data = await res.json() as GuideCatalog;
        if (data.edition !== opts.editionSlug || !Number.isSafeInteger(data.revision)
          || !Array.isArray(data.articles) || !Array.isArray(data.categories)
          || !data.sources || typeof data.sources !== "object"
          || data.articles.some((a) => !a.slug || !a.title || !Array.isArray(a.blocks))) {
          throw new Error("guide_download_invalid");
        }
        if (data.articles.length > 0) {
          guideRevision = data.revision;
          guideEtag = res.headers.get("etag");
          for (const lang of langs) {
            byteEstimate += JSON.stringify(data).length;
            payload.guideIndex!.push({
              editionSlug: opts.editionSlug, lang, revision: data.revision, index: data,
            });
            // Keep the legacy per-article store compatible, but derive it
            // entirely from the same approved snapshot (no extra HTTP calls).
            for (const article of data.articles) {
              const detail = { article, sources: data.sources };
              byteEstimate += JSON.stringify(detail).length;
              payload.guideArticles!.push({
                editionSlug: opts.editionSlug, lang, articleSlug: article.slug,
                revision: data.revision, article: detail,
              });
            }
          }
        }
      } else if (res.status !== 404) {
        // A missing guide edition is normal; a transient failure is not.
        // Preserve the last successful download rather than silently replacing
        // it with an incomplete package.
        throw new Error("guide_download_failed");
      }
      if (signal.aborted) return;

      // 2b. Fetch map data for offline (DEC-030, map-cache IDB store).
      // Non-fatal: if map API fails or raster is invalid, we continue
      // without offline map — the user sees the online version.
      if (opts.festivalId) {
        setState((s) => ({ ...s, phase: "fetching-map", progress: 55 }));
        try {
          const mapUrl = `${opts.apiUrl}/api/festivals/${opts.festivalId}/map`;
          const mapRes = await fetch(mapUrl, { signal });
          if (mapRes.ok) {
            const mapDto = await mapRes.json();
            if (mapDto?.transform) {
              // Validate raster URLs: same-origin or known hosts only.
              const nightUrl: string = mapDto.baseNightUrl ?? "";
              const dayUrl: string = mapDto.baseDayUrl ?? "";
              let rasterValid = true;

              for (const url of [nightUrl, dayUrl].filter(Boolean)) {
                // Defense-in-depth: reject dangerous schemes and unknown hosts
                if (!isAllowedRasterUrl(url)) {
                  console.warn(
                    `[offline-prepare] raster ${url} rejected — not in URL allowlist`,
                  );
                  rasterValid = false;
                  break;
                }
                try {
                  const check = await fetch(url, { method: "HEAD", signal });
                  // Reject redirects to disallowed hosts
                  if (check.redirected) {
                    const finalUrl = check.url;
                    if (!isAllowedRasterUrl(finalUrl)) {
                      console.warn(
                        `[offline-prepare] raster ${url} redirected to disallowed ${finalUrl}`,
                      );
                      rasterValid = false;
                      break;
                    }
                  }
                  const ct = check.headers.get("content-type") ?? "";
                  if (!ct.startsWith("image/")) {
                    console.warn(
                      `[offline-prepare] raster ${url} → ${ct} (not image) — skip offline map`,
                    );
                    rasterValid = false;
                    break;
                  }
                } catch {
                  rasterValid = false;
                  break;
                }
              }

              if (rasterValid) {
                const mapJson = JSON.stringify(mapDto);
                byteEstimate += mapJson.length;
                payload.map = {
                  festivalId: opts.festivalId,
                  transform: mapDto.transform,
                  mapJson: mapDto,
                  assetSlug: mapDto.assetSlug,
                  baseNightUrl: nightUrl,
                  baseDayUrl: dayUrl,
                  revision: mapDto.revision,
                };
              }
            }
          }
        } catch {
          console.warn("[offline-prepare] map fetch failed — continuing without offline map");
        }
      }
      if (signal.aborted) return;
      setState((s) => ({ ...s, phase: "fetching-translations", progress: 60 }));

      // 3. Skip translations for now (coordinator will add i18n subset)
      // Translations are UI strings, not content — lower priority

      if (signal.aborted) return;
      setState((s) => ({ ...s, phase: "writing-idb", progress: 70 }));

      // 4. Create manifest and write to IDB
      manifest = await createManifest({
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
          map: !!payload.map, // set when map API + raster validation succeeded
          translations: false,
          guide: (payload.guideIndex?.length ?? 0) > 0,
        },
      });

      await saveSnapshotAtomic(manifest.id, payload);

      if (signal.aborted) return;
      setState((s) => ({ ...s, phase: "priming-sw", progress: 80 }));

      // 5a. Warm critical lazy chunks so SW caches them on fetch intercept.
      // Without this, routes never visited while online (e.g. GuideScreen) would
      // fail offline with "Couldn't load this section" error boundary.
      await warmCriticalChunks();

      // 5b. Collect build assets (scripts + stylesheets + modulepreload)
      const buildAssets = collectBuildAssets();

      // Fail-closed: refuse to prime if no build assets detected in production.
      // An empty list means the DOM has no recognizable chunks → offline would
      // have shell only, no app JS → useless.
      if (buildAssets.length === 0 && !import.meta.env.DEV) {
        throw new Error("no_build_assets");
      }

      const swResult = await waitForSwPrime(manifest.id, signal, buildAssets);

      if (signal.aborted || swResult === "aborted") return;

      if (swResult === "failed") {
        throw new Error("sw_prime_failed");
      }
      if (swResult === "timeout") {
        throw new Error("sw_prime_timeout");
      }
      // "no_sw": SW controller absent
      if (swResult === "no_sw" && !import.meta.env.DEV) {
        // Production: offline requires SW — fail, rollback preserves previous manifest
        throw new Error("sw_unavailable");
      }
      // "no_sw" in DEV only: acceptable (local dev without PWA)
      // "ok": SW confirmed all assets cached

      setState((s) => ({ ...s, phase: "verifying", progress: 95 }));

      // Verify manifest has usable content before activation
      const hasContent = payload.lineupEntries.length > 0
        || (payload.guideIndex?.length ?? 0) > 0;
      if (!hasContent) {
        throw new Error("empty_manifest");
      }

      // 6. Update shell flag in IDB if SW prime succeeded, then activate.
      // Map flag stays false: SW SHELL caches De Schorre (Belgium) map assets,
      // but that doesn't mean the ACTIVE EDITION's map is available. BR edition
      // has no offline map snapshot. Only set map=true when the edition's own
      // map data (transform, POIs, stage positions) is in the IDB snapshot.
      if (swResult === "ok") {
        await updateManifestShellFlag(manifest.id, true);
      }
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
      // Mark failed staging manifest so purge can clean it up (P1-ROOT-2).
      // Without this, each failed prepare leaves orphaned IDB records permanently.
      if (manifest?.id) {
        try { await markManifestFailed(manifest.id); } catch { /* best effort */ }
      }
      // Staging never changed the active pointer; rolling back here would
      // replace the latest successful package with an older one.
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
