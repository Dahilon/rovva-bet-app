// App-shell cache only. Odds, wallet and every other API response always go to the network:
// a cached price shown as current would be worse than an error.
const SHELL = 'rovva-shell-v1';
const ASSETS = 'rovva-assets-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.add('/')).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== SHELL && key !== ASSETS).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Staff investigations must never be served from the customer offline shell.
  if (url.pathname.startsWith('/staff/') || url.pathname.startsWith('/api/')) return;

  // Hashed build files never change, so after the first visit they cost no data at all.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.open(ASSETS).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    }));
    return;
  }

  // Pages: always try the network first so a new release is picked up, fall back to the saved shell offline.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) caches.open(SHELL).then((cache) => cache.put('/', response.clone()));
      return response;
    }).catch(() => caches.match('/')));
  }
});
