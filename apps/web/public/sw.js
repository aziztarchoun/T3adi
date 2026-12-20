// Simple app-shell service worker for T3adi.
// It caches the shell and static files so the app opens offline.
// API calls are not cached here; the app uses its own offline queue.

const CACHE_NAME = "t3adi-shell-v1";
const SHELL_FILES = [
  "",
  "index.html",
  "manifest.webmanifest",
  "assets/logo.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          SHELL_FILES.map((file) =>
            cache.add(new URL(file, self.registration.scope).toString()),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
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
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const basePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(basePath)) return;
  if (url.pathname.includes("/api/") || url.pathname.includes("/uploads/")) {
    return;
  }

  // App pages: network first, cached shell as fallback.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then(
              (cached) =>
                cached ||
                caches.match(
                  new URL("index.html", self.registration.scope).toString(),
                ),
            ),
        ),
    );
    return;
  }

  // Static files: cache first, then network.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          void caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
