const CACHE = 'sm-v1';
const CORE = [
  './', 'index.html', 'style.css', 'script.js',
  'style/settings-panel.css', 'style/settings-panel.js',
  'style/slowmo.css', 'style/slowmo.js',
  'style/generate-btn.css', 'style/generate-btn.js',
  'style/touch-effect.css', 'style/touch-effect.js',
  'assets/icons/settings.svg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(CORE.map(function (u) { return c.add(u).catch(function () {}); }));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    })
  );
  self.clients.claim();
});

// Network-first: online selalu ambil terbaru, offline pakai simpanan
self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(function (res) {
      const copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () { return caches.match(req); })
  );
});