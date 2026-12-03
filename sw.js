/* Network-first service worker: always the newest files when online, full offline use afterwards. */
const CACHE = 'nermeen-clinic-v2';
const FILES = ['./', 'index.html', 'app.js', 'core.js', 'data.js', 'fonts.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'fonts/almarai-arabic-400.woff2', 'fonts/almarai-arabic-700.woff2', 'fonts/almarai-arabic-800.woff2', 'fonts/almarai-latin-400.woff2', 'fonts/almarai-latin-700.woff2', 'fonts/almarai-latin-800.woff2', 'fonts/cairo-arabic-400-800.woff2', 'fonts/cairo-latin-400-800.woff2', 'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-500.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-500.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2', 'fonts/readex-arabic-400-700.woff2', 'fonts/readex-latin-400-700.woff2', 'fonts/tajawal-arabic-400.woff2', 'fonts/tajawal-arabic-500.woff2', 'fonts/tajawal-arabic-700.woff2', 'fonts/tajawal-arabic-800.woff2', 'fonts/tajawal-latin-400.woff2', 'fonts/tajawal-latin-500.woff2', 'fonts/tajawal-latin-700.woff2', 'fonts/tajawal-latin-800.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('index.html')))
  );
});
