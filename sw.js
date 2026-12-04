/* Multi-tools offline shell — versioned cache with resilient, update-first assets. */
const CACHE_PREFIX = "multi-tools-";
const CACHE_NAME = "multi-tools-v11";
const CORE_FILES = [
  "./", "./index.html", "./bhasabot.html",
  "./css/style.css?v=20261204-5", "./css/bhasabot.css?v=20261204-2", "./js/tools.js?v=20261204-4", "./js/app.js?v=20261204-5",
  "./manifest.json", "./assets/icon.svg", "./assets/icon-192.png", "./assets/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE_FILES.map(async path => {
      const url = new URL(path, self.registration.scope);
      const request = new Request(url, { cache: "reload" });
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME ? caches.delete(key) : false));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url), scopeUrl = new URL(self.registration.scope);
  if (url.origin !== scopeUrl.origin || !url.pathname.startsWith(scopeUrl.pathname)) return;

  const isCoreAsset = request.mode === "navigate" || /\.(css|js)$/i.test(url.pathname);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (isCoreAsset) {
      try {
        const response = await fetch(request, { cache: "no-cache" });
        if (response && response.ok && response.type !== "opaque") await cache.put(request, response.clone());
        return response;
      } catch (_) {
        return (await cache.match(request)) || (request.mode === "navigate" ? await cache.match(new URL("./index.html", scopeUrl).href) : null) || new Response("This resource is not available offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
    }

    const cached = await cache.match(request);
    if (cached) {
      event.waitUntil(fetch(request).then(async response => {
        if (response && response.ok && response.type !== "opaque") await cache.put(request, response.clone());
      }).catch(() => undefined));
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type !== "opaque") await cache.put(request, response.clone());
      return response;
    } catch (_) {
      return new Response("This resource is not available offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  })());
});
