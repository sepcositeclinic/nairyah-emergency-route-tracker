const CACHE_NAME = "nairayah-1-routes-v17";
const NAVIGATION_TIMEOUT_MS = 4000;
const PRECACHE_URLS = [
  "./",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./maps/nairayah-epc-map.png",
];

function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { signal: controller.signal }).finally(() =>
    clearTimeout(timer)
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isNextStatic = url.pathname.includes("/_next/static/");

  // Always bypass cache for cross-origin (Supabase/Google), auth, and non-static Next.js paths
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes("supabase.co") ||
    url.pathname.includes("/auth/") ||
    (url.pathname.includes("/_next/") && !isNextStatic)
  ) {
    return;
  }

  // Network-first with 4s weak-signal timeout for HTML navigation
  if (request.mode === "navigate") {
    event.respondWith(
      fetchWithTimeout(request, NAVIGATION_TIMEOUT_MS)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((res) => res || caches.match("./"))
        )
    );
    return;
  }

  // Cache-first for hashed Next.js JS/CSS bundles and static assets
  if (
    isNextStatic ||
    url.pathname.includes("/maps/") ||
    url.pathname.includes("/icons/") ||
    url.pathname.endsWith("/manifest.json")
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (
            response &&
            response.status === 200 &&
            url.origin === self.location.origin
          ) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }
});
