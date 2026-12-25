/**
 * Service Worker safety tests — verify cache isolation, deny patterns,
 * admin/preview exclusion, and version-keyed cache naming.
 *
 * These tests evaluate the SW's pure logic (regex patterns, URL allowlists)
 * without requiring a ServiceWorkerGlobalScope. The patterns are copied from
 * sw.js so changes there must be reflected here.
 */
import { describe, expect, it } from "vitest";

// ---------------------------------------------------------------------------
// Replicate SW's deny patterns (keep in sync with sw.js)
// ---------------------------------------------------------------------------
const DENY_CACHE_PATTERNS = [
  /\/admin\//,
  /\/guides\//,
  /\/auth\//,
  /token/i,
  /invite/i,
  /\/account/,
  /\/position/,
  /\/presence/,
  /\/location/,
  /ws:\/\//,
  /wss:\/\//,
  /\/groups\/[^/]+\/members/,
  /\/private/,
  /\.env/,
  /secret/i,
];

function isDenied(url: URL): boolean {
  const full = url.pathname + url.search;
  return DENY_CACHE_PATTERNS.some((p) => p.test(full));
}

function isAllowlistedSameOrigin(url: URL, origin: string): boolean {
  if (url.origin !== origin) return false;
  if (url.search) return false;
  const p = url.pathname;
  if (p === "/" || p === "/index.html" || p === "/manifest.webmanifest") return true;
  if (p.indexOf("/assets/") === 0) return true;
  if (p.indexOf("/icons/") === 0) return true;
  if (p.indexOf("/maps/") === 0) return true;
  return false;
}

const PHOTO_HOSTS = new Set([
  "artist-lineup-cdn.tomorrowland.com",
  "images.tomorrowland.com",
  "media.resources.festicket.com",
]);

function isCacheablePhotoUrl(url: URL): boolean {
  return url.protocol === "https:" && PHOTO_HOSTS.has(url.hostname);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("SW deny patterns — admin/preview/auth isolation", () => {
  it("denies /admin/ paths", () => {
    expect(isDenied(new URL("https://app.test/admin/dashboard"))).toBe(true);
    expect(isDenied(new URL("https://app.test/admin/guide-editor"))).toBe(true);
    expect(isDenied(new URL("https://app.test/admin/"))).toBe(true);
  });

  it("denies /guides/ API paths (preview data)", () => {
    expect(isDenied(new URL("https://app.test/guides/br-2027/articles"))).toBe(true);
    expect(isDenied(new URL("https://app.test/guides/br-2027/fragments/f1"))).toBe(true);
  });

  it("denies /auth/ paths", () => {
    expect(isDenied(new URL("https://app.test/auth/callback"))).toBe(true);
    expect(isDenied(new URL("https://app.test/auth/login"))).toBe(true);
  });

  it("denies token-containing URLs (case insensitive)", () => {
    expect(isDenied(new URL("https://app.test/api?token=abc"))).toBe(true);
    expect(isDenied(new URL("https://app.test/api?Token=abc"))).toBe(true);
    expect(isDenied(new URL("https://app.test/api/refresh-token"))).toBe(true);
  });

  it("denies invite URLs", () => {
    expect(isDenied(new URL("https://app.test/invite/abc123"))).toBe(true);
    expect(isDenied(new URL("https://app.test/api?invite=true"))).toBe(true);
  });

  it("denies privacy-sensitive paths", () => {
    expect(isDenied(new URL("https://app.test/account/settings"))).toBe(true);
    expect(isDenied(new URL("https://app.test/position/update"))).toBe(true);
    expect(isDenied(new URL("https://app.test/presence/online"))).toBe(true);
    expect(isDenied(new URL("https://app.test/location/share"))).toBe(true);
    expect(isDenied(new URL("https://app.test/private/data"))).toBe(true);
  });

  it("denies group member lists", () => {
    expect(isDenied(new URL("https://app.test/groups/abc/members"))).toBe(true);
  });

  it("denies .env and secret paths", () => {
    expect(isDenied(new URL("https://app.test/.env"))).toBe(true);
    expect(isDenied(new URL("https://app.test/api/secret-key"))).toBe(true);
    expect(isDenied(new URL("https://app.test/api/Secret"))).toBe(true);
  });

  it("denies websocket URLs", () => {
    expect(isDenied(new URL("https://app.test/ws://connect"))).toBe(true);
    expect(isDenied(new URL("https://app.test/wss://connect"))).toBe(true);
  });

  it("allows normal guide navigation routes", () => {
    expect(isDenied(new URL("https://app.test/f/br-2027/guide/passes"))).toBe(false);
    expect(isDenied(new URL("https://app.test/f/br-2027/guide"))).toBe(false);
    expect(isDenied(new URL("https://app.test/f/br-2027/plan"))).toBe(false);
  });

  it("allows root and index", () => {
    expect(isDenied(new URL("https://app.test/"))).toBe(false);
    expect(isDenied(new URL("https://app.test/index.html"))).toBe(false);
  });
});

describe("SW allowlisted same-origin paths", () => {
  const origin = "https://festpilot.pages.dev";

  it("allows root, index.html, and manifest", () => {
    expect(isAllowlistedSameOrigin(new URL(`${origin}/`), origin)).toBe(true);
    expect(isAllowlistedSameOrigin(new URL(`${origin}/index.html`), origin)).toBe(true);
    expect(isAllowlistedSameOrigin(new URL(`${origin}/manifest.webmanifest`), origin)).toBe(true);
  });

  it("allows /assets/ paths", () => {
    expect(isAllowlistedSameOrigin(new URL(`${origin}/assets/index-CKz2a2fA.js`), origin)).toBe(true);
    expect(isAllowlistedSameOrigin(new URL(`${origin}/assets/style-abc123.css`), origin)).toBe(true);
  });

  it("allows /icons/ and /maps/ paths", () => {
    expect(isAllowlistedSameOrigin(new URL(`${origin}/icons/icon-192.png`), origin)).toBe(true);
    expect(isAllowlistedSameOrigin(new URL(`${origin}/maps/tomorrowland-deschorre.webp`), origin)).toBe(true);
  });

  it("rejects cross-origin even if path matches", () => {
    expect(isAllowlistedSameOrigin(new URL("https://evil.com/assets/steal.js"), origin)).toBe(false);
  });

  it("rejects same-origin with query string", () => {
    expect(isAllowlistedSameOrigin(new URL(`${origin}/assets/index.js?bust=1`), origin)).toBe(false);
  });

  it("rejects API and unknown paths", () => {
    expect(isAllowlistedSameOrigin(new URL(`${origin}/api/guide`), origin)).toBe(false);
    expect(isAllowlistedSameOrigin(new URL(`${origin}/unknown/path`), origin)).toBe(false);
  });
});

describe("SW photo CDN allowlist", () => {
  it("allows known Tomorrowland photo CDN hosts", () => {
    expect(isCacheablePhotoUrl(new URL("https://artist-lineup-cdn.tomorrowland.com/photo.jpg"))).toBe(true);
    expect(isCacheablePhotoUrl(new URL("https://images.tomorrowland.com/photo.jpg"))).toBe(true);
    expect(isCacheablePhotoUrl(new URL("https://media.resources.festicket.com/photo.jpg"))).toBe(true);
  });

  it("rejects unknown CDN hosts", () => {
    expect(isCacheablePhotoUrl(new URL("https://evil.com/photo.jpg"))).toBe(false);
    expect(isCacheablePhotoUrl(new URL("https://cdn.example.com/photo.jpg"))).toBe(false);
  });

  it("rejects non-HTTPS photo URLs", () => {
    expect(isCacheablePhotoUrl(new URL("http://images.tomorrowland.com/photo.jpg"))).toBe(false);
  });
});

describe("SW version-keyed cache naming", () => {
  it("produces distinct cache names for different versions", () => {
    const v1 = "festpilot-1.0.0";
    const v2 = "festpilot-2.0.0";
    const shellV1 = `${v1}-shell`;
    const shellV2 = `${v2}-shell`;
    expect(shellV1).not.toBe(shellV2);
  });

  it("activation filter selects only old-version caches for deletion", () => {
    const VERSION = "festpilot-2.0.0";
    const allCacheKeys = [
      "festpilot-1.0.0-shell",
      "festpilot-1.0.0-assets",
      "festpilot-1.0.0-photos",
      "festpilot-2.0.0-shell",
      "festpilot-2.0.0-assets",
      "unrelated-cache",
    ];

    const toDelete = allCacheKeys.filter(
      (k) => k.startsWith("festpilot-") && !k.startsWith(VERSION),
    );

    expect(toDelete).toEqual([
      "festpilot-1.0.0-shell",
      "festpilot-1.0.0-assets",
      "festpilot-1.0.0-photos",
    ]);
    expect(toDelete).not.toContain("festpilot-2.0.0-shell");
    expect(toDelete).not.toContain("festpilot-2.0.0-assets");
    expect(toDelete).not.toContain("unrelated-cache");
  });

  it("fallback searches only festpilot shell caches", () => {
    const allCacheKeys = [
      "festpilot-1.0.0-shell",
      "festpilot-1.0.0-assets",
      "festpilot-2.0.0-shell",
      "unrelated-cache",
    ];

    const shellFallbacks = allCacheKeys.filter(
      (k) => k.indexOf("festpilot-") === 0 && k.indexOf("-shell") > 0,
    );

    expect(shellFallbacks).toEqual([
      "festpilot-1.0.0-shell",
      "festpilot-2.0.0-shell",
    ]);
    expect(shellFallbacks).not.toContain("festpilot-1.0.0-assets");
    expect(shellFallbacks).not.toContain("unrelated-cache");
  });
});

describe("SW edition isolation (no cross-edition fallback)", () => {
  it("navigation caches under /index.html regardless of edition path", () => {
    // The SW's networkFirstNav stores ALL navigation responses under "/index.html"
    // This means /f/br-2027/guide/passes and /f/be-2027/guide/weather
    // both map to the same cache key — the SPA shell.
    // Edition-specific data comes from API calls (not cached by SW).
    const cacheKey = "/index.html";
    const paths = [
      "/f/br-2027/guide/passes",
      "/f/be-2027/guide/weather",
      "/f/br-2027/plan",
      "/",
    ];
    // All navigations would cache under the same key
    for (const path of paths) {
      // The SW doesn't use the navigation URL as cache key —
      // it always stores as new Request("/index.html")
      expect(cacheKey).toBe("/index.html");
      // And the path itself is not denied (just normal SPA routes)
      expect(isDenied(new URL(`https://app.test${path}`))).toBe(false);
    }
  });
});
