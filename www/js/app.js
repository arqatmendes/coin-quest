/* Coin Quest — Eventos, configurações e início do app */
'use strict';

// ---------------- eventos
document.querySelectorAll('[data-pessoa]').forEach((b) => b.onclick = () => { S.pessoa = b.dataset.pessoa; document.querySelectorAll('[data-pessoa]').forEach((x) => x.classList.toggle('on', x === b)); S.pieSel = 0; S.mostrar = 40; if (S.data) renderTudo(); });
document.querySelectorAll('[data-pie]').forEach((b) => b.onclick = () => { S.pie = b.dataset.pie; S.pieSel = 0; document.querySelectorAll('[data-pie]').forEach((x) => x.classList.toggle('on', x === b)); if (S.data) renderPie(); });
document.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { S.filtro = b.dataset.f; S.mostrar = 40; document.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); if (S.data) renderTx(); });
$('sel-mes').onchange = (e) => { S.mes = e.target.value; S.pieSel = 0; S.mostrar = 40; if (S.data) renderTudo(); };
$('btn-more').onclick = () => { S.mostrar += 60; renderTx(); };
$('btn-theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; aplicaTema(t); store.set(LS.theme, t); toast(t === 'dark' ? 'MODO ARCADE CRT' : 'MODO LCD CLARO', '', t === 'dark' ? '👾' : '☀️'); };
function aplicaTema(t) { document.documentElement.dataset.theme = t; $('btn-theme').textContent = t === 'dark' ? '👾' : '☀️'; document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#11131A' : '#EAE5D9'; if (S.data) desenhaPizza(); }
function abrirCfg() {
  const c = cfg();
  // Client ID e Item IDs embutidos no app não aparecem para edição
  $('f-id').hidden = !!EMB.clientId; $('f-items').hidden = !!EMB.items;
  $('cfg-id').required = !EMB.clientId; $('cfg-items').required = !EMB.items;
  $('cfg-id').value = c.clientId || ''; $('cfg-secret').value = c.clientSecret || ''; $('cfg-items').value = String(c.items || '').split(/[\s,;]+/).filter(Boolean).join('\n');
  $('cfg-rules').value = typeof c.rules === 'string' ? c.rules : JSON.stringify(c.rules || {}, null, 1);
  $('cfg-contrib').value = c.contrib || '';
  $('modal-cfg').classList.add('show');
}
$('btn-cfg').onclick = abrirCfg;
$('cfg-close').onclick = () => $('modal-cfg').classList.remove('show');
$('cfg-form').onsubmit = (e) => {
  e.preventDefault();
  const antes = cfg();
  const c = { clientSecret: $('cfg-secret').value.trim(), rules: $('cfg-rules').value, contrib: $('cfg-contrib').value.trim() };
  if (!EMB.clientId) c.clientId = $('cfg-id').value.trim();
  if (!EMB.items) c.items = $('cfg-items').value.trim();
  store.set(LS.cfg, c); apiKey = null; $('modal-cfg').classList.remove('show');
  const depois = cfg();
  if (['clientId', 'clientSecret', 'items', 'rules', 'contrib'].some((k) => JSON.stringify(depois[k]) !== JSON.stringify(antes[k])) || !S.data) sincronizar();
};
$('cfg-clear').onclick = () => { if (!window.confirm('Apagar chaves e dados guardados neste aparelho?')) return; store.del(LS.cfg); store.del(LS.cache); S.data = null; apiKey = null; location.reload(); };
// ao voltar para o app depois de 15 minutos, lê de novo
let ultimaLeitura = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.data && !S.syncing && Date.now() - ultimaLeitura > 15 * 60e3) sincronizar();
});

// ---------------- início: mostra o save guardado e busca atualizações
(function iniciar() {
  const tema = store.get(LS.theme) || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  aplicaTema(tema);
  S.data = store.get(LS.cache);
  if (S.data) renderTudo(); else statusSave();
  const c = cfg();
  if (!c.clientId || !c.clientSecret || !itemIds().length) { abrirCfg(); return; }
  // lê o que os bancos já sincronizaram (as conexões do MeuPluggy sincronizam sozinhas uma vez por dia)
  sincronizar();
})();

// botão "voltar" do Android: fecha a janela de configurações; senão, sai do app
window.onAndroidBack = () => {
  const m = document.getElementById('modal-cfg');
  if (m && m.classList.contains('show') && cfg().clientSecret) { m.classList.remove('show'); return true; }
  return false;
};
