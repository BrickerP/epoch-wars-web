/* Epoch Wars v3.2.0 — Service Worker (Cache-First media/atlases, Network-First manifest & HTML) */
const CACHE_NAME = 'epoch-wars-v3.2.0';
const CACHE_PREFIX = 'epoch-wars-';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheFirstAssetPath(pathname) {
  return (
    pathname.includes('/assets/prod/') ||
    pathname.includes('/assets/audio/') ||
    pathname.includes('/assets/video/')
  );
}

function isNetworkFirstPath(request, pathname) {
  if (request.mode === 'navigate') return true;
  if (pathname.endsWith('/assets/manifest.json')) return true;
  if (pathname === '/' || pathname.endsWith('/index.html')) return true;
  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  // Never intercept byte-range media requests (HTTP 206 cannot be cached in CacheStorage)
  if (request.headers.has('range')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.pathname.includes('/api/') || url.pathname.endsWith('/ws')) return;

  // 1. Network-First for manifest.json & HTML entrypoints
  if (isNetworkFirstPath(request, url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || Response.error())),
    );
    return;
  }

  // 2. Cache-First for versioned production atlases, audio, & Veo videos
  if (isCacheFirstAssetPath(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});
