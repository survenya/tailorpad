// Offline support: keep the app files on the iPad so it opens without internet.
// Bump VERSION whenever you change any app file, so iPads pick up the update.
const VERSION = 'tailorpad-v1';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './vendor/qrcode.js',
  './js/app.js', './js/core.js', './js/db.js', './js/ui.js', './js/garments.js', './js/sketch.js',
  './js/share.js', './js/neworder.js', './js/orders.js', './js/customers.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates show up), fall back to the saved copy when offline.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
