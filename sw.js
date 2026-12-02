/* Offline cache: the app works without internet once opened once. Bump VERSION after each rebuild. */
const VERSION = 'fep-1796213144';
const FILES = ['./', './index.html', './app/app.js', './app/style.css', './data/meta.js', './data/schedule.js', './data/content.js',
  './vendor/katex.css', './vendor/katex.min.js', './vendor/marked.min.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
/* network first (fresh content after a rebuild), cache as fallback when offline */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true})));
});
