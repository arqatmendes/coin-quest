// Coin Quest — guarda a "casca" do app para abrir rápido e offline (iPhone/web).
// Chamadas à Pluggy nunca passam pelo cache. A versão abaixo é trocada pelo workflow a cada publicação
// (quando o Pages publica pelo GitHub Actions); de todo modo, os arquivos vêm da rede primeiro.
const CACHE = 'coin-quest-dev';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/theme.js', 'js/pixel.js', 'js/config.js', 'js/util.js', 'js/classify.js', 'js/pluggy.js', 'js/ui.js', 'js/conferencia.js', 'js/app.js', 'js/pwa.js',
  'fonts/jetbrains-mono.woff2', 'fonts/press-start-2p.woff2', 'fonts/silkscreen-400.woff2', 'fonts/silkscreen-700.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];

// cache: 'reload' ignora o cache HTTP do navegador, para não guardar arquivos de uma versão anterior
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
// apaga só caches antigos do próprio Coin Quest (o endereço github.io é dividido com outros apps)
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('coin-quest-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // rede primeiro (sempre a versão publicada mais nova); sem internet ou após 4 s, usa a cópia guardada
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await Promise.race([fetch(e.request, { cache: 'no-cache' }), new Promise((_, n) => setTimeout(() => n(new Error('lento')), 4000))]);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
