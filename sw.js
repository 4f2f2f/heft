// Offline: cache the app once, then serve it from cache. Bump VER when index.html or qrcode.js change.
const VER = 'serviceheft-v2', FILES = ['./', './index.html', './qrcode.js', './codec.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VER).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Every page open (card link with #data) is served the cached index.html; the data lives in the hash.
  const req = e.request.mode === 'navigate' ? './index.html' : e.request;
  e.respondWith(caches.match(req, {ignoreSearch: true}).then(r => r || fetch(e.request)));
});
