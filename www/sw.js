// Coin Quest — guarda a "casca" do app para abrir rápido e offline (iPhone/web).
// Cada publicação muda VERSAO (tools/versao.sh, rodado antes do commit): o navegador baixa a versão nova inteira
// de uma vez e mostra "NOVA VERSÃO"; até a pessoa tocar, todos os arquivos vêm da mesma versão (nada misturado).
// Chamadas à Pluggy nunca passam pelo cache.
const VERSAO = '202612031939';
const CACHE = 'coin-quest-' + VERSAO;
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
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // na versão de desenvolvimento, rede primeiro; publicada, a cópia desta versão primeiro (abre na hora e offline)
    if (VERSAO !== 'dev') { const r = await c.match(e.request, { ignoreSearch: true }); if (r) return r; }
    try {
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok && VERSAO === 'dev') c.put(e.request, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
