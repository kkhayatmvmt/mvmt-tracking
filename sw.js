// mvmt tracking service worker: app works offline; updates arrive on the next open.
// Bump VERSION whenever you upload new app files.
const VERSION = 'mvmt-tracking-v16';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest', './firebase-config.js',
  './js/app.js', './js/online.js', './js/colors.js', './js/store.js', './js/logic.js', './js/util.js',
  './icons/icon-192.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Firebase SDK files (fixed version) and the font — cache first.
  if ((url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res;
    })));
    return;
  }
  // App files — network first so updates show up, cache when offline.
  if (url.origin === location.origin) {
    // no-cache: always ask GitHub if the file changed (GitHub otherwise lets devices keep old copies for 10 min)
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))));
  }
  // Everything else (Firestore, Auth) goes straight to the network.
});
