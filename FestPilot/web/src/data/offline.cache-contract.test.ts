/**
 * Map cache + raster contract tests (QA-SW adapted for new ArtUrls API).
 *
 * Tests the REAL offline.ts functions with edge cases:
 * - SPA 200 guard (HTML returned for missing .webp → fetchImage rejects)
 * - Edition-aware cache isolation
 * - Guide-only manifest (no URLs = no art)
 * - DTO canonical URLs vs reconstructed
 */

import { describe, expect, it, vi, afterEach } from "vitest";
import { getOfflineStatus, primeOffline, type ArtUrls } from "./offline";
import { mapBaseUrl } from "../map/mapBase";
import { API_BASE } from "./api";

const FID_BE = "fest_tl_be";
const FID_BR = "fest_tl_br";
const SLUG_BE = "tomorrowland-deschorre";
const BE_ART_URLS: ArtUrls = {
  night: `/maps/${SLUG_BE}.webp`,
  day: `/maps/${SLUG_BE}-day.webp`,
};

function mockCaches(present: string[]): void {
  (globalThis as unknown as { caches: { match: (url: string) => Promise<Response | undefined> } }).caches = {
    match: async (url: string) =>
      present.some((p) => url === p) ? new Response("ok") : undefined,
  };
}

function resetCaches(): void {
  delete (globalThis as unknown as Record<string, unknown>).caches;
}

afterEach(() => {
  vi.restoreAllMocks();
  resetCaches();
});

// ---------------------------------------------------------------------------
// mapBaseUrl — the utility still exists but should NOT be the primary path
// ---------------------------------------------------------------------------
describe("mapBaseUrl — reconstructed path (utility only)", () => {
  it("night palette: /maps/<slug>.webp", () => {
    expect(mapBaseUrl(SLUG_BE, "night")).toBe(`/maps/${SLUG_BE}.webp`);
  });

  it("day palette: /maps/<slug>-day.webp", () => {
    expect(mapBaseUrl(SLUG_BE, "day")).toBe(`/maps/${SLUG_BE}-day.webp`);
  });

  it("ULID produces wrong path (SPA 200 risk — why DTO URLs are used instead)", () => {
    const ulid = "01HWABCDEF123456789GHIJK";
    expect(mapBaseUrl(ulid, "night")).toBe(`/maps/${ulid}.webp`);
  });
});

// ---------------------------------------------------------------------------
// getOfflineStatus — edition-aware cache check
// ---------------------------------------------------------------------------
describe("getOfflineStatus — edition-aware with ArtUrls", () => {
  it("Belgium with artUrls: all cached → full status", async () => {
    mockCaches([
      `${API_BASE}/api/festivals`,
      `${API_BASE}/api/festivals/${FID_BE}/lineup`,
      `${API_BASE}/api/festivals/${FID_BE}/map`,
      BE_ART_URLS.night,
    ]);
    const status = await getOfflineStatus(FID_BE, BE_ART_URLS);
    expect(status.supported).toBe(true);
    expect(status.lineup).toBe(true);
    expect(status.map).toBe(true);
    expect(status.art).toBe(true);
  });

  it("without artUrls: art always false (guide-only safe)", async () => {
    mockCaches([
      `${API_BASE}/api/festivals`,
      `${API_BASE}/api/festivals/${FID_BE}/lineup`,
      `${API_BASE}/api/festivals/${FID_BE}/map`,
      BE_ART_URLS.night,
    ]);
    const status = await getOfflineStatus(FID_BE);
    expect(status.art).toBe(false);
    expect(status.lineup).toBe(true);
  });

  it("Brasil guide-only: all false except supported", async () => {
    mockCaches([
      `${API_BASE}/api/festivals`,
      `${API_BASE}/api/festivals/${FID_BR}/lineup`,
    ]);
    const status = await getOfflineStatus(FID_BR);
    expect(status.supported).toBe(true);
    expect(status.lineup).toBe(true);
    expect(status.map).toBe(false);
    expect(status.art).toBe(false);
  });

  it("cross-edition: BE cache doesn't affect BR status", async () => {
    mockCaches([
      `${API_BASE}/api/festivals`,
      `${API_BASE}/api/festivals/${FID_BE}/map`,
      BE_ART_URLS.night,
    ]);
    const brStatus = await getOfflineStatus(FID_BR);
    expect(brStatus.map).toBe(false);
    const beStatus = await getOfflineStatus(FID_BE, BE_ART_URLS);
    expect(beStatus.map).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// primeOffline — raster fetch + content-type safety
// ---------------------------------------------------------------------------
describe("primeOffline — raster fetch safety with ArtUrls", () => {
  it("with artUrls: fetches night + day rasters", async () => {
    const seen: string[] = [];
    mockCaches([
      `${API_BASE}/api/festivals`,
      `${API_BASE}/api/festivals/${FID_BE}/map`,
      `/maps/${SLUG_BE}.webp`,
    ]);
    vi.stubGlobal("fetch", (url: string) => {
      seen.push(url);
      return Promise.resolve(new Response("x", { headers: { "content-type": "image/webp" } }));
    });
    await primeOffline(FID_BE, BE_ART_URLS);
    expect(seen).toContain(`/maps/${SLUG_BE}.webp`);
    expect(seen).toContain(`/maps/${SLUG_BE}-day.webp`);
    expect(seen).toContain(`${API_BASE}/api/festivals/${FID_BE}/map`);
  });

  it("without artUrls: does NOT fetch rasters", async () => {
    const seen: string[] = [];
    mockCaches([`${API_BASE}/api/festivals`]);
    vi.stubGlobal("fetch", (url: string) => {
      seen.push(url);
      return Promise.resolve(new Response("x", { headers: { "content-type": "application/json" } }));
    });
    await primeOffline(FID_BR);
    expect(seen.filter((u) => u.includes("/maps/"))).toHaveLength(0);
    expect(seen).toContain(`${API_BASE}/api/festivals/${FID_BR}/lineup`);
  });

  it("SPA 200 fallback: fetchImage rejects HTML content-type (P1-7 fix)", async () => {
    mockCaches([`${API_BASE}/api/festivals`]);
    vi.stubGlobal("fetch", (url: string) => {
      if (url.endsWith(".webp")) {
        return Promise.resolve(new Response(
          "<!DOCTYPE html><html><body>SPA</body></html>",
          { headers: { "content-type": "text/html; charset=utf-8" }, status: 200 },
        ));
      }
      return Promise.resolve(new Response("{}", { headers: { "content-type": "application/json" } }));
    });
    const status = await primeOffline(FID_BE, BE_ART_URLS);
    expect(status.art).toBe(false);
  });
});

describe("exact offline cache match",()=>{
  it("does not claim a full lineup download when only a day-filtered response exists",async()=>{
    const full = `${API_BASE}/api/festivals/${FID_BE}/lineup`;
    const cached = [`${API_BASE}/api/festivals`, full+"?day=FRIDAY"];
    vi.stubGlobal("caches",{match:async (url:string,opts?:{ignoreSearch?:boolean})=>{
      const normalize=(value:string)=>opts?.ignoreSearch?value.split("?")[0]:value;
      return cached.some(p=>normalize(p)===normalize(url))?new Response("{}"):undefined;
    }});
    const status=await getOfflineStatus(FID_BE);
    expect(status.lineup).toBe(false);
  });
});
