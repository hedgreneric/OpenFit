// Service worker: caches the app shell so OpenFit works fully offline.
// Bump CACHE when you change any file so phones pick up the new version.
const CACHE = 'openfit-v10';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/db.js',
  './js/catalog.js',
  './js/schema.js',
  './js/ui.js',
  './js/timer.js',
  './js/exerciseMedia.js',
  './js/stats.js',
  './fonts/inter.woff2',
  './fonts/barlow-condensed.woff2',
  './fonts/barlow-condensed-italic.woff2',
  './images/hero.webp',
  './images/upper.webp',
  './images/lower.webp',
  './images/core.webp',
  './images/cardio.webp',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Stale-while-revalidate: answer instantly from the cache (works offline and
// on bad gym wifi), then refresh the cache in the background so the next
// launch gets any update.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached || caches.match('./index.html'));
      if (cached) {
        e.waitUntil(network.catch(() => {}));
        return cached;
      }
      return network;
    })
  );
});
