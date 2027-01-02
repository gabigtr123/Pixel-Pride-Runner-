const IS_BETA_SCOPE = self.location.pathname.includes('/beta/');
const CACHE_PREFIX = IS_BETA_SCOPE ? 'pixel-stride-beta-pwa-' : 'pixel-stride-pwa-';
const CACHE_NAME = `${CACHE_PREFIX}v16.0.0-stride-3d-sculpted-beta9`;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png']),
      ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => {
              if (k === CACHE_NAME) return false;
              return IS_BETA_SCOPE
                ? k.startsWith('pixel-stride-beta-pwa-')
                : !k.startsWith('pixel-stride-beta-pwa-');
            })
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/fdroid/')) return;
  if (!IS_BETA_SCOPE && url.pathname.includes('/beta/')) return;

  // Immutable content-hashed Vite bundles: cache-first with safe offline fallback
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              const clone = response.clone();
              event.waitUntil(
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)),
              );
            }
            return response;
          })
          .catch(() => Response.error());
      }),
    );
    return;
  }

  // Unhashed art layers: stale-while-revalidate with safe offline fallback
  if (url.pathname.includes('/art/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkPromise = fetch(event.request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              const clone = response.clone();
              event.waitUntil(
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)),
              );
            }
            return response;
          })
          .catch(() => cached ?? Response.error());
        return cached ?? networkPromise;
      }),
    );
    return;
  }

  // HTML navigations & mutable shell assets: network-first, falling back to index.html only for navigations
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)),
          );
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html').then((fallback) => fallback ?? Response.error());
          }
          return Response.error();
        }),
      ),
  );
});
