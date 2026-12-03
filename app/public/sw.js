// Offline support: once the app has been opened, it (and any model it has used) works without a connection.
// Strategy: pages are network-first (so a new version shows up on the next visit), everything else is
// cache-first with a quiet refresh in the background.
const CACHE = 'findnow-v2';
// Big, never-changing files (models, engines): once cached they are never fetched again.
const HEAVY = /\/(models|ort|ocr|zxing)\//;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r || Response.error())),
    );
    return;
  }

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit && HEAVY.test(url.pathname)) return hit;
      const refresh = fetch(req)
        .then((res) => {
          if (res.ok && res.status === 200) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (hit) {
        e.waitUntil(refresh);
        return hit;
      }
      return (await refresh) || Response.error();
    }),
  );
});
