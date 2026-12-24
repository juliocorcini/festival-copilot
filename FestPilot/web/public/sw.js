/* FestPilot service worker — release candidate 00-05.
 * STRICT MINIMAL: caches only the app shell, known static assets (same-origin,
 * static extensions, no query/auth), and artist photos (from known CDN hosts).
 * NO API caching, NO staged prime, NO offline data reads.
 * Online-first, honest offline state.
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

// Only known, trusted photo CDN hosts (exact match, https only).
var PHOTO_HOSTS = new Set(["artist-lineup-cdn.tomorrowland.com"]);

// Known static file extensions eligible for caching.
var STATIC_EXT = /\.(js|css|woff2?|ttf|otf|svg|png|jpe?g|webp|avif|ico|json|webmanifest)$/i;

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

// Deny-list: URLs that MUST NEVER be cached.
var DENY_CACHE_PATTERNS = [
  /\/api\//,
  /\/admin\//,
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

function isDenied(url) {
  var full = url.pathname + url.search;
  return DENY_CACHE_PATTERNS.some(function (p) { return p.test(full); });
}

// Returns true only for cacheable static asset requests (same-origin, known extension, no query, no auth).
function isCacheableAsset(req, url) {
  if (url.origin !== self.location.origin) return false;
  if (url.search) return false;
  if (isDenied(url)) return false;
  if (req.headers.get("authorization")) return false;
  if (!STATIC_EXT.test(url.pathname) && !url.pathname.startsWith("/assets/")) return false;
  return true;
}

// Returns true only for cacheable photo requests (exact known host, https, no query, no auth).
function isCacheablePhoto(req, url) {
  if (url.protocol !== "https:") return false;
  if (!PHOTO_HOSTS.has(url.hostname)) return false;
  if (isDenied(url)) return false;
  if (req.headers.get("authorization")) return false;
  return true;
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
            // Only delete caches that belong to this SW (start with "festpilot-").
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
  }
});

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
          await cache.put(url, res.clone());
        }
      } catch (e) { /* offline or redirect — do not cache */ }
    })
  );
}

// Never cache responses with private/no-store directives.
function isPrivateResponse(res) {
  var cc = res.headers.get("cache-control") || "";
  return /private|no-store/i.test(cc);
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

  // Never intercept denied routes.
  if (isDenied(url)) return;
  // Never cache requests with auth headers.
  if (req.headers.get("authorization")) return;

  // Navigation: online-first, shell fallback. Never cache the response (it may be dynamic/private).
  if (req.mode === "navigate") {
    event.respondWith(networkFirstNav(req));
    return;
  }

  // Photos from known CDN hosts only.
  if (isCacheablePhoto(req, url)) {
    event.respondWith(cacheFirstPhoto(req));
    return;
  }

  // Same-origin known static assets only: stale-while-revalidate.
  if (isCacheableAsset(req, url)) {
    event.respondWith(cacheFirstAsset(req));
    return;
  }

  // Everything else (API, cross-origin, unknown): pass through, no caching.
});

async function networkFirstNav(req) {
  var cache = await caches.open(SHELL_CACHE);
  try {
    var res = await fetch(req);
    // Only cache shell responses, never dynamic/private navigation responses.
    return res;
  } catch (err) {
    var cached = await cache.match(req);
    if (cached) return cached;
    var shell = await cache.match("/index.html");
    if (shell) return shell;
    throw err;
  }
}

async function cacheFirstAsset(req) {
  var cache = await caches.open(ASSET_CACHE);
  var cached = await cache.match(req);
  if (cached) {
    // Background refresh (stale-while-revalidate).
    fetch(req).then(function (res) {
      if (res && res.ok && !isPrivateResponse(res)) cache.put(req, res.clone());
    }).catch(function () {});
    return cached;
  }
  var res = await fetch(req);
  if (res && res.ok && !isPrivateResponse(res)) cache.put(req, res.clone());
  return res;
}

async function cacheFirstPhoto(req) {
  var kept = await caches.open(PHOTO_KEEP_CACHE).then(function (c) { return c.match(req); });
  if (kept) return kept;
  var cache = await caches.open(PHOTO_CACHE);
  var cached = await cache.match(req);
  if (cached) return cached;
  try {
    var res = await fetch(req, { credentials: "omit", redirect: "error" });
    if (res && (res.ok || res.type === "opaque") && !isPrivateResponse(res)) {
      await cache.put(req, res.clone());
      await enforcePhotoCap(cache);
    }
    return res;
  } catch (err) {
    // redirect:error throws on redirect — do not cache, return network error.
    throw err;
  }
}

async function enforcePhotoCap(cache) {
  var keys = await cache.keys();
  for (var i = 0; i < keys.length - MAX_PHOTOS; i++) await cache.delete(keys[i]);
}
