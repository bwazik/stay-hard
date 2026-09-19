// Stay Hard — Service Worker
// Minimal shell: network-first for all requests, with offline fallback for
// navigation requests only. We don't cache app data since it's always fresh
// from Supabase. The main purpose is satisfying the PWA installability
// criteria on Android (Chrome requires a registered SW).

const CACHE_NAME = "stay-hard-shell-v2";

// Static assets worth caching for offline shell
const PRECACHE = [
  "/",
  "/login",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/fonts/tajawal/tajawal-400.ttf",
  "/fonts/tajawal/tajawal-500.ttf",
  "/fonts/tajawal/tajawal-700.ttf",
  "/fonts/tajawal/tajawal-800.ttf",
  "/fonts/tajawal/tajawal-900.ttf",
];

// Install: pre-cache shell assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

// Activate: clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Fetch: network-first, fall back to cache for navigation
self.addEventListener("fetch", (event) => {
  // Skip non-GET and cross-origin requests
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Skip Next.js internal routes and API calls
  if (url.pathname.startsWith("/_next/")) {
    event.respondWith(fetch(event.request));
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Cache successful static asset responses
        if (response.ok && !url.pathname.startsWith("/api")) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        // Offline: serve from cache, or the login page as last resort
        caches.match(event.request).then(
          (cached) => cached || caches.match("/login"),
        ),
      ),
  );
});
