/* Multi-tools offline shell — versioned cache with safe cleanup and update handling. */
const CACHE_PREFIX = "multi-tools-";
const CACHE_NAME = "multi-tools-v4";
const CORE_FILES = [
  "./",
  "./index.html",
  "./bhasabot.html",
  "./css/style.css",
  "./js/tools.js",
  "./js/app.js",
  "./manifest.json",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const requests = CORE_FILES.map(path => new Request(new URL(path, self.registration.scope), { cache: "reload" }));
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(key => {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) return caches.delete(key);
      return Promise.resolve(false);
    }));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const scopeUrl = new URL(self.registration.scope);
  if (url.origin !== scopeUrl.origin || !url.pathname.startsWith(scopeUrl.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    // Always try the network first for page navigations so published updates appear promptly.
    if (request.mode === "navigate") {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          await cache.put(request, response.clone());
          return response;
        }
      } catch (_) {}
      return (await cache.match(request)) || (await cache.match(new URL("./index.html", scopeUrl).href)) || new Response("Offline page unavailable.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }

    // Use a scoped cache lookup, then refresh from the network in the background.
    const cached = await cache.match(request);
    const refresh = fetch(request).then(async response => {
      if (response && response.ok && response.type !== "opaque") await cache.put(request, response.clone());
      return response;
    });

    if (cached) {
      event.waitUntil(refresh.catch(() => undefined));
      return cached;
    }

    try {
      return await refresh;
    } catch (_) {
      return new Response("This resource is not available offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  })());
});
