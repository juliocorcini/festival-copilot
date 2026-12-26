/* FestPilot service worker — release candidate 00-05.
 * STRICT ALLOWLIST: caches only the app shell, same-origin /assets|/icons|/maps,
 * and artist photos from known CDN hosts.
 * NO API caching, NO staged prime, NO cross-origin responses besides photos.
 * Online-first; offline shell fallback for navigations.
 *
 * VERSION from ?v= registration query so each release gets fresh caches.
 */
var SW_VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
var VERSION = "festpilot-" + SW_VERSION;
var SHELL_CACHE = VERSION + "-shell";
var ASSET_CACHE = VERSION + "-assets";
var PHOTO_CACHE = VERSION + "-photos";
var PHOTO_KEEP_CACHE = VERSION + "-photos-keep";
var MAX_PHOTOS = 300;

// Known, trusted photo CDN hosts (https only, exact hostname).
var PHOTO_HOSTS = new Set([
  "artist-lineup-cdn.tomorrowland.com",
  "images.tomorrowland.com",
  "media.resources.festicket.com",
]);

var SHELL = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/maps/tomorrowland-deschorre.webp",
  "/maps/tomorrowland-deschorre-day.webp",
  "/maps/tomorrowland-deschorre-transform.json",
];

// Deny-list: URLs that MUST NEVER be cached (privacy, admin preview, auth).
var DENY_CACHE_PATTERNS = [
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

// Serialize cache.put / delete to avoid concurrent corruption.
var _cacheLock = Promise.resolve();

function withCacheLock(fn) {
  var run = _cacheLock.then(fn);
  _cacheLock = run.catch(function () {});
  return run;
}

function isDenied(url) {
  var full = url.pathname + url.search;
  return DENY_CACHE_PATTERNS.some(function (p) { return p.test(full); });
}

function hasAuth(req) {
  return Boolean(req.headers && req.headers.get("authorization"));
}

function isPrivateResponse(res) {
  var cc = res.headers.get("cache-control") || "";
  return /private|no-store/i.test(cc);
}

/** True only for allowlisted same-origin static paths (no query string). */
function isAllowlistedSameOrigin(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.search) return false;
  var p = url.pathname;
  if (p === "/" || p === "/index.html" || p === "/manifest.webmanifest") return true;
  if (p.indexOf("/assets/") === 0) return true;
  if (p.indexOf("/icons/") === 0) return true;
  if (p.indexOf("/maps/") === 0) return true;
  return false;
}

function isCacheablePhotoUrl(url) {
  return url.protocol === "https:" && PHOTO_HOSTS.has(url.hostname);
}

function isCacheablePhoto(req, url) {
  if (!isCacheablePhotoUrl(url)) return false;
  if (url.search) return false;
  if (isDenied(url)) return false;
  if (hasAuth(req)) return false;
  return true;
}

function isCacheableAsset(req, url) {
  if (!isAllowlistedSameOrigin(url)) return false;
  if (isDenied(url)) return false;
  if (hasAuth(req)) return false;
  return true;
}

/**
 * All checks required before cache.put — allowlist, method, status, headers.
 * Cross-origin API and unknown hosts are never cacheable here.
 */
function canCacheResponse(req, res, url) {
  if (req.method !== "GET") return false;
  if (hasAuth(req)) return false;
  if (!res || res.status !== 200) return false;
  if (res.redirected) return false;
  if (isPrivateResponse(res)) return false;
  if (isDenied(url)) return false;

  if (isCacheablePhoto(req, url)) return true;
  if (url.origin === self.location.origin && isAllowlistedSameOrigin(url)) return true;
  return false;
}

function safeCachePut(cache, req, res) {
  var url = new URL(req.url);
  if (!canCacheResponse(req, res, url)) return Promise.resolve();
  return withCacheLock(function () {
    return cache.put(req, res.clone());
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(SHELL_CACHE).then(function (c) { return c.addAll(SHELL); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.filter(function (k) {
            return k.startsWith("festpilot-") && !k.startsWith(VERSION);
          }).map(function (k) { return caches.delete(k); })
        );
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("message", function (event) {
  if (!event.data) return;
  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (event.data.type === "KEEP_PHOTOS" && Array.isArray(event.data.urls)) {
    event.waitUntil(keepPhotos(event.data.urls));
    return;
  }
  if (event.data.type === "PRIME_OFFLINE_STAGED" && event.data.manifestId) {
    event.waitUntil(primeOfflineShell(event.data.manifestId, event.source, event.data.assets));
    return;
  }
  if (event.data.type === "CLEAR_OFFLINE_CACHES") {
    event.waitUntil(clearFestpilotCaches());
    return;
  }
});

/**
 * Prime the shell + asset caches for an offline snapshot.
 * Caches SHELL urls (core) + any extra build assets from the manifest.
 * Only same-origin, allowlisted paths. Replies PRIME_COMPLETE or PRIME_FAILED.
 */
async function primeOfflineShell(manifestId, source, extraAssets) {
  try {
    var shellCache = await caches.open(SHELL_CACHE);
    var assetCache = await caches.open(ASSET_CACHE);

    // 1. Core shell (index, icons, maps, manifest)
    await shellCache.addAll(SHELL);

    // 2. Build assets (hashed JS/CSS chunks from Vite manifest)
    if (Array.isArray(extraAssets) && extraAssets.length > 0) {
      var toCache = extraAssets.filter(function (url) {
        try {
          var parsed = new URL(url, self.location.origin);
          return isAllowlistedSameOrigin(parsed) && !isDenied(parsed);
        } catch (e) { return false; }
      });
      if (toCache.length > 0) {
        await assetCache.addAll(toCache);
      }
    }

    if (source && typeof source.postMessage === "function") {
      source.postMessage({ type: "PRIME_COMPLETE", manifestId: manifestId });
    }
  } catch (err) {
    if (source && typeof source.postMessage === "function") {
      source.postMessage({ type: "PRIME_FAILED", manifestId: manifestId, error: String(err) });
    }
  }
}

async function clearFestpilotCaches() {
  var keys = await caches.keys();
  await Promise.all(
    keys.filter(function (k) { return k.startsWith("festpilot-"); }).map(function (k) {
      return withCacheLock(function () { return caches.delete(k); });
    })
  );
}

async function keepPhotos(urls) {
  var cache = await caches.open(PHOTO_KEEP_CACHE);
  await Promise.all(
    urls.map(async function (url) {
      try {
        var parsed = new URL(url, self.location.origin);
        if (!isCacheablePhoto({ headers: new Headers() }, parsed)) return;
      } catch (e) { return; }
      if (await cache.match(url)) return;
      try {
        var res = await fetch(url, { mode: "no-cors", credentials: "omit", redirect: "error" });
        if (res && (res.ok || res.type === "opaque") && !isPrivateResponse(res)) {
          await safeCachePut(cache, new Request(url), res);
        }
      } catch (e) { /* offline or redirect — do not cache */ }
    })
  );
}

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clients) {
      for (var i = 0; i < clients.length; i++) {
        if ("focus" in clients[i]) {
          if (target !== "/" && "navigate" in clients[i]) clients[i].navigate(target).catch(function () {});
          return clients[i].focus();
        }
      }
      return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);

  if (isDenied(url)) return;
  if (hasAuth(req)) return;

  if (req.mode === "navigate") {
    event.respondWith(networkFirstNav(req));
    return;
  }

  if (isCacheablePhoto(req, url)) {
    event.respondWith(cacheFirstPhoto(req));
    return;
  }

  if (isCacheableAsset(req, url)) {
    event.respondWith(cacheFirstAsset(req));
    return;
  }

  // Cross-origin API, unknown hosts, /guides, etc. — network only, no cache.
});

async function networkFirstNav(req) {
  var cache = await caches.open(SHELL_CACHE);
  try {
    var controller = new AbortController();
    var timeoutId = setTimeout(function () { controller.abort(); }, 5000);
    var res = await fetch(req, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      safeCachePut(cache, new Request("/index.html"), res);
    }
    return res;
  } catch (err) {
    var cached = await cache.match(req);
    if (cached) return cached;
    var shell = await cache.match("/index.html");
    if (shell) return shell;
    // Last resort: check ALL festpilot shell caches for ANY index.html
    var allKeys = await caches.keys();
    for (var i = 0; i < allKeys.length; i++) {
      if (allKeys[i].indexOf("festpilot-") === 0 && allKeys[i].indexOf("-shell") > 0) {
        var oldCache = await caches.open(allKeys[i]);
        var old = await oldCache.match("/index.html");
        if (old) return old;
      }
    }
    return new Response(
      '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>FestPilot</title></head>'
      + '<body style="font-family:sans-serif;text-align:center;padding:40px;background:#0f0d09;color:#f5f0e6">'
      + '<h2>Offline</h2><p>Check your connection and reload.</p>'
      + '<button onclick="location.reload()" style="padding:12px 24px;border-radius:8px;background:#f5a623;color:#0f0d09;border:none;font-size:16px;cursor:pointer">Reload</button>'
      + '</body></html>',
      { status: 200, headers: { "Content-Type": "text/html;charset=utf-8" } }
    );
  }
}

async function cacheFirstAsset(req) {
  var url = new URL(req.url);
  if (!isCacheableAsset(req, url)) return fetch(req);

  var cache = await caches.open(ASSET_CACHE);
  var cached = await cache.match(req);
  if (cached) {
    fetch(req).then(function (res) {
      if (canCacheResponse(req, res, url)) safeCachePut(cache, req, res);
    }).catch(function () {});
    return cached;
  }
  var res = await fetch(req);
  if (canCacheResponse(req, res, url)) await safeCachePut(cache, req, res);
  return res;
}

async function cacheFirstPhoto(req) {
  var url = new URL(req.url);
  if (!isCacheablePhoto(req, url)) return fetch(req);

  var kept = await caches.open(PHOTO_KEEP_CACHE).then(function (c) { return c.match(req); });
  if (kept) return kept;
  var cache = await caches.open(PHOTO_CACHE);
  var cached = await cache.match(req);
  if (cached) return cached;
  try {
    var res = await fetch(req, { credentials: "omit", redirect: "error" });
    if (res && res.ok && canCacheResponse(req, res, url)) {
      await safeCachePut(cache, req, res);
      await withCacheLock(function () { return enforcePhotoCap(cache); });
    }
    return res;
  } catch (err) {
    throw err;
  }
}

async function enforcePhotoCap(cache) {
  var keys = await cache.keys();
  for (var i = 0; i < keys.length - MAX_PHOTOS; i++) await cache.delete(keys[i]);
}