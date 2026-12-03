// Offline support. API calls are never cached, so prices, stock and carts are always live.
const SHELL = "shell-v2";
const MEDIA = "media-v1";
const MEDIA_LIMIT = 200;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/", "/offline.html", "/icons/mark.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== MEDIA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function cacheFirst(request, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    await cache.put(request, res.clone());
    if (name === MEDIA) {
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MEDIA_LIMIT)).map((k) => cache.delete(k)));
    }
  }
  return res;
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    e.respondWith(
      fetch(request)
        .then(async (res) => {
          if (res.ok) (await caches.open(SHELL)).put("/", res.clone());
          return res;
        })
        .catch(() => caches.match("/offline.html"))
    );
  } else if (url.pathname.startsWith("/assets/")) {
    e.respondWith(cacheFirst(request, SHELL));
  } else if (url.pathname.startsWith("/uploads/") || url.pathname.startsWith("/images/")) {
    e.respondWith(cacheFirst(request, MEDIA));
  }
});
