// Immer zuerst das Netz, damit niemand alte Dateien sieht. Der Vorrat dient nur ohne Verbindung.
const CACHE = 'schach';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'data/puzzles.json', 'img/icon.svg', 'img/icon-192.png', 'img/pieces.svg',
  ...['account', 'achievements', 'admin', 'app', 'board', 'bots', 'designs', 'engine', 'lessons', 'net', 'openings', 'progress', 'sound', 'table', 'util',
    'view-account', 'view-analysis', 'view-computer', 'view-design', 'view-drills', 'view-home', 'view-learn', 'view-online', 'view-puzzles', 'view-top'].map((f) => `js/${f}.js`),
  'vendor/chess.js', 'vendor/jost.woff2', 'vendor/stockfish-19-lite-single.js', 'vendor/stockfish-19-lite-single.wasm'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.status === 200) e.waitUntil(cache.put(url.origin + url.pathname, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(url.origin + url.pathname);
      if (hit) return hit;
      throw err;
    }
  })());
});
