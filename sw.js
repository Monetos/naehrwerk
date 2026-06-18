/* Nährwerk Service Worker
   App-Shell cache-first (Offline-Betrieb); network-first für die beiden
   Online-Dienste (Anthropic-API, Open Food Facts). */
'use strict';
const VERSION = 'naehrwerk-v1.0.0';
const SHELL = VERSION + '-shell';
const RUNTIME = VERSION + '-runtime';

/* Relative Pfade -> funktioniert auch unter /repo/ auf GitHub Pages */
const APP_SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'css/styles.css',
  'js/app.js', 'js/db.js', 'js/api.js', 'js/image.js', 'js/ui.js',
  'js/diary.js', 'js/add.js', 'js/favorites.js', 'js/barcode.js',
  'js/weight.js', 'js/stats.js', 'js/dashboard.js', 'js/backup.js',
  'assets/icon-192.png', 'assets/icon-512.png',
  'assets/fonts/sourceserif4-600.woff2', 'assets/fonts/sourceserif4-700.woff2',
  'assets/fonts/nunitosans-400.woff2', 'assets/fonts/nunitosans-600.woff2',
  'assets/fonts/nunitosans-700.woff2', 'assets/fonts/nunitosans-800.woff2',
  'assets/fonts/firacode-400.woff2', 'assets/fonts/firacode-500.woff2',
  'assets/fonts/firacode-600.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL)
      .then((c) => c.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== RUNTIME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return; // POST an Anthropic etc. nie cachen
  const url = new URL(req.url);

  // Online-Dienste: network-first
  if (url.hostname === 'api.anthropic.com') {
    return; // direkt ans Netz, kein SW-Eingriff
  }
  if (url.hostname.endsWith('openfoodfacts.org')) {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(RUNTIME).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // App-Shell (same-origin): cache-first
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('index.html');
        return new Response('', { status: 504, statusText: 'offline' });
      }))
    );
  }
});
