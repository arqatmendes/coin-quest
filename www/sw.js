// Coin Quest — guarda a "casca" do app para abrir rápido e offline (iPhone/web).
// Chamadas à Pluggy nunca passam pelo cache. Ao mudar qualquer arquivo, suba a versão abaixo.
const CACHE = 'coin-quest-v3';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/config.js', 'js/util.js', 'js/classify.js', 'js/pluggy.js', 'js/ui.js', 'js/app.js', 'js/pwa.js',
  'fonts/jetbrains-mono.woff2', 'fonts/press-start-2p.woff2', 'fonts/silkscreen-400.woff2', 'fonts/silkscreen-700.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); });
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((m) => m || fetch(e.request)));
});
