// Offline: network first (so a reload always gets the newest version), cache as fallback when offline.
const VER = 'serviceheft-v3', FILES = ['./', './index.html', './qrcode.js', './codec.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VER).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Every page open (card link with #data) is index.html; the data lives in the hash.
  const key = e.request.mode === 'navigate' ? './index.html' : e.request;
  e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(VER).then(x => x.put(key, c)); }
    return r;
  }).catch(() => caches.match(key, {ignoreSearch: true})));
});
