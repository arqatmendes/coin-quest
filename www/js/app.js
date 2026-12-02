/* Coin Quest — Eventos, configurações e início do app */
'use strict';

// ---------------- eventos
document.querySelectorAll('[data-pessoa]').forEach((b) => b.onclick = () => { S.pessoa = b.dataset.pessoa; document.querySelectorAll('[data-pessoa]').forEach((x) => x.classList.toggle('on', x === b)); S.pieSel = 0; S.mostrar = 40; if (S.data) renderTudo(); });
document.querySelectorAll('[data-pie]').forEach((b) => b.onclick = () => { S.pie = b.dataset.pie; S.pieSel = 0; document.querySelectorAll('[data-pie]').forEach((x) => x.classList.toggle('on', x === b)); if (S.data) renderPie(); });
document.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { S.filtro = b.dataset.f; S.mostrar = 40; document.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); if (S.data) renderTx(); });
$('sel-mes').onchange = (e) => { S.mes = e.target.value; S.pieSel = 0; S.mostrar = 40; if (S.data) renderTudo(); };
$('btn-more').onclick = () => { S.mostrar += 60; renderTx(); };
$('btn-sync').onclick = () => sincronizar(true);
$('btn-theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; aplicaTema(t); store.set(LS.theme, t); toast(t === 'dark' ? 'MODO ARCADE CRT' : 'MODO LCD CLARO', '', t === 'dark' ? '👾' : '☀️'); };
function aplicaTema(t) { document.documentElement.dataset.theme = t; $('btn-theme').textContent = t === 'dark' ? '👾' : '☀️'; document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#11131A' : '#EAE5D9'; if (S.data) desenhaPizza(); }
function abrirCfg() {
  const c = store.get(LS.cfg) || {};
  $('cfg-id').value = c.clientId || ''; $('cfg-secret').value = c.clientSecret || ''; $('cfg-items').value = (c.items || '').split(/[\s,;]+/).filter(Boolean).join('\n');
  $('cfg-rules').value = c.rules || ''; $('cfg-contrib').value = c.contrib || ''; $('cfg-auto').value = String(c.auto ?? 6);
  $('modal-cfg').classList.add('show');
}
$('btn-cfg').onclick = abrirCfg;
$('cfg-close').onclick = () => $('modal-cfg').classList.remove('show');
$('cfg-form').onsubmit = (e) => {
  e.preventDefault();
  const antes = store.get(LS.cfg) || {};
  const c = { clientId: $('cfg-id').value.trim(), clientSecret: $('cfg-secret').value.trim(), items: $('cfg-items').value.trim(), rules: $('cfg-rules').value, contrib: $('cfg-contrib').value.trim(), auto: Number($('cfg-auto').value) };
  store.set(LS.cfg, c); apiKey = null; $('modal-cfg').classList.remove('show');
  if (c.clientId !== antes.clientId || c.items !== antes.items || c.rules !== antes.rules || c.contrib !== antes.contrib || !S.data) sincronizar(false);
};
$('cfg-clear').onclick = () => { if (!window.confirm('Apagar chaves e dados guardados neste aparelho?')) return; store.del(LS.cfg); store.del(LS.cache); S.data = null; apiKey = null; location.reload(); };
// conexões do MeuPluggy recusam sincronização forçada: depois de saber disso, ao abrir o app só relê os dados
const deveForcar = () => !!S.data && precisaAtualizar() && (store.get('cq.soauto') || 0) < itemIds().length;
let ultimaLeitura = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !S.data || S.syncing) return;
  if (deveForcar()) sincronizar(true); else if (Date.now() - ultimaLeitura > 15 * 60e3) sincronizar(false);
});

// ---------------- início: mostra o save guardado e busca atualizações
(function iniciar() {
  const tema = store.get(LS.theme) || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  aplicaTema(tema);
  S.data = store.get(LS.cache);
  if (S.data) renderTudo(); else statusSave();
  const cfg = store.get(LS.cfg);
  if (!cfg || !cfg.clientId) { abrirCfg(); return; }
  // lê o que os bancos já sincronizaram; se estiver velho, antes pede uma sincronização nova (quando a conexão permite)
  sincronizar(deveForcar());
})();

// botão "voltar" do Android: fecha a janela de configurações; senão, sai do app
window.onAndroidBack = () => {
  const m = document.getElementById('modal-cfg');
  if (m && m.classList.contains('show') && store.get(LS.cfg)) { m.classList.remove('show'); return true; }
  return false;
};
