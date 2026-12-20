const CACHE_VERSION = 'v1.4.1';
const CACHE_NAME = 'crowdtext-' + CACHE_VERSION;

const APP_SHELL = [
  './',
  './app.html',
  './styles.css',
  './theme.css',
  './js/theme.js',
  './landing.css?v=1.4.1',
  './manifest.webmanifest',
  './js/app.js',
  './js/landing.js?v=1.4.1',
  './js/state.js',
  './js/fitter.js',
  './js/display.js',
  './assets/concert-crowd.webp',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('crowdtext-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    const fallbackKey =
      url.pathname.endsWith('/app') || url.pathname.endsWith('/app.html')
        ? './app.html'
        : './';

    event.respondWith(
      caches.match(request).then(
        (cached) =>
          (cached && !cached.redirected ? cached : null) ||
          fetch(request).catch(() =>
            caches
              .match(fallbackKey)
              .then((fallback) => (fallback && !fallback.redirected ? fallback : null))
          )
      )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
