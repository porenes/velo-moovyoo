// Réseau d'abord pour rester à jour, copie locale si la connexion manque.
const C = 'mon-velo-2', FILES = ['./', 'app.css', 'manifest.webmanifest', 'fonts/overpass-400.woff2', 'fonts/overpass-700.woff2', 'fonts/overpass-900.woff2', 'icons/icon.svg', 'icons/icon-192.png', ...['app', 'ble', 'protocols', 'ride', 'store', 'metrics', 'workouts', 'export', 'sync', 'sim'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mon-velo-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
