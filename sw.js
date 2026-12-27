// Réseau d'abord pour rester à jour, copie locale si la connexion manque.
const C = 'mon-velo-4', FILES = ['./', 'app.css', 'manifest.webmanifest', 'fonts/overpass-400.woff2', 'fonts/overpass-700.woff2', 'fonts/overpass-900.woff2', 'icons/icon.svg', 'icons/icon-192.png', ...['app', 'ble', 'protocols', 'ride', 'store', 'metrics', 'workouts', 'export', 'sync', 'scene', 'route3d', 'plantes', 'sim'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mon-velo-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache : l'hébergeur autorise 10 minutes de cache, ce qui mélangerait deux versions après une mise à jour.
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
