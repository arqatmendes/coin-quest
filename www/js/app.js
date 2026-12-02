/* Coin Quest — Eventos, configurações e início do app */
'use strict';

// ---------------- seletores e filtros
const marcar = (sel, alvo) => document.querySelectorAll(sel).forEach((x) => { x.classList.toggle('on', x === alvo); x.setAttribute('aria-pressed', x === alvo); });
document.querySelectorAll('[data-pessoa]').forEach((b) => b.onclick = () => { S.pessoa = b.dataset.pessoa; marcar('[data-pessoa]', b); S.pieSel = 0; S.mostrar = 40; if (S.data) renderTudo(); });
document.querySelectorAll('[data-pie]').forEach((b) => b.onclick = () => { S.pie = b.dataset.pie; S.pieSel = 0; marcar('[data-pie]', b); if (S.data) renderPie(); });
document.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { S.filtro = b.dataset.f; S.mostrar = 40; marcar('[data-f]', b); if (S.data) renderTx(); });
$('sel-mes').onchange = (e) => { S.mes = e.target.value; S.pieSel = 0; S.mostrar = 40; if (S.data) renderTudo(); };
$('btn-more').onclick = () => { S.mostrar += 60; renderTx(); };
let buscaT;
$('f-busca').oninput = (e) => { clearTimeout(buscaT); buscaT = setTimeout(() => { S.busca = e.target.value; S.mostrar = 40; if (S.data) renderTx(); }, 200); };
$('f-cat').onchange = (e) => { S.fCat = e.target.value; S.mostrar = 40; renderTx(); };
$('f-conta').onchange = (e) => { S.fConta = e.target.value; S.mostrar = 40; renderTx(); };
$('f-pend').onclick = () => { S.fPend = !S.fPend; renderFiltros(); renderTx(); };
$('f-limpar').onclick = () => { S.busca = ''; S.fCat = ''; S.fConta = ''; S.fPend = false; S.filtro = 'all'; marcar('[data-f]', document.querySelector('[data-f="all"]')); renderFiltros(); renderTx(); };
$('btn-csv').onclick = () => { if (S.data) exportarCsv(); };

// ---------------- tema e modo discreto
$('btn-theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; aplicaTema(t); store.set(LS.theme, t); toast(t === 'dark' ? 'MODO ARCADE CRT' : 'MODO LCD CLARO', '', t === 'dark' ? '👾' : '☀️'); };
function aplicaTema(t) { document.documentElement.dataset.theme = t; $('btn-theme').textContent = t === 'dark' ? '👾' : '☀️'; document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#11131A' : '#EAE5D9'; if (S.data) desenhaPizza(); }
function aplicaDiscreto() { $('btn-disc').textContent = S.discreto ? '🙈' : '👁'; $('btn-disc').setAttribute('aria-pressed', S.discreto); if (S.data) renderTudo(); }
$('btn-disc').onclick = () => { S.discreto = !S.discreto; store.set(LS.discreto, S.discreto); aplicaDiscreto(); };

// ---------------- detalhe da transação: recategorizar e criar regra
$('det-fechar').onclick = () => fecharModal('modal-tx');
$('det-salvar').onclick = () => {
  const t = txAberta; if (!t) return;
  const aj = store.get(LS.ajustes) || {}, nova = $('det-cat').value;
  if (nova === t.cat0) delete aj[t.id]; else aj[t.id] = nova;
  store.set(LS.ajustes, aj); aplicarAjustes(S.data); salvarCache(S.data);
  fecharModal('modal-tx'); renderTudo(); toast('ITEM RECLASSIFICADO', t.desc.slice(0, 40) + ' → ' + nova, '✎');
};
$('det-desfazer').onclick = () => { const aj = store.get(LS.ajustes) || {}; delete aj[txAberta.id]; store.set(LS.ajustes, aj); aplicarAjustes(S.data); salvarCache(S.data); fecharModal('modal-tx'); renderTudo(); };
$('det-regra').onclick = () => {
  const p = norm($('det-palavra').value), cat = $('det-cat').value;
  if (!p) { toast('FALTA A PALAVRA', 'Escreva um trecho da descrição.', '✖'); return; }
  const r = regrasPessoais(cfg().rules); r[cat] = (r[cat] || []).concat(r[cat] && r[cat].includes(p) ? [] : [p]);
  // regra nova muda a classificação de tudo: grava e lê de novo
  const c = store.get(LS.cfg) || {}; c.rules = JSON.stringify(r, null, 1); store.set(LS.cfg, c);
  fecharModal('modal-tx'); toast('REGRA CRIADA', '"' + p + '" → ' + cat + '. Reclassificando…', '📜'); sincronizar(true);
};

// ---------------- configurações (⚙)
function abrirCfg() {
  const c = cfg();
  $('f-id').hidden = !!EMB.clientId; $('f-items').hidden = !!EMB.items;
  $('cfg-id').required = !EMB.clientId; $('cfg-items').required = !EMB.items;
  $('cfg-id').value = c.clientId || ''; $('cfg-secret').value = c.clientSecret || '';
  $('cfg-items').value = String(c.items || '').split(/[\s,;]+/).filter(Boolean).join('\n');
  $('cfg-rules').value = textoRegras(c.rules); $('cfg-contrib').value = c.contrib || ''; $('cfg-orc').value = c.orcamento || '';
  $('cfg-voltar').hidden = !(EMB.rules || EMB.contrib || EMB.orcamento);
  $('cfg-pin').value = ''; $('cfg-pin2').value = ''; $('cfg-pin-rem').hidden = !temPin();
  $('cfg-pin-l').textContent = temPin() ? 'TROCAR PIN' : 'CRIAR PIN (OPCIONAL)';
  mostraBio();
  $('cfg-close').hidden = !c.clientSecret; $('modal-cfg').dataset.fechavel = c.clientSecret ? 'sim' : 'nao';
  abrirModal('modal-cfg');
}
$('btn-cfg').onclick = abrirCfg;
$('cfg-close').onclick = () => fecharModal('modal-cfg');
$('cfg-voltar').onclick = () => { $('cfg-rules').value = textoRegras(EMB.rules); $('cfg-contrib').value = EMB.contrib || ''; $('cfg-orc').value = EMB.orcamento || ''; toast('REGRAS DO APK', 'Toque em SALVAR para usar.', '📜'); };
$('cfg-form').onsubmit = async (e) => {
  e.preventDefault();
  const pin = $('cfg-pin').value.trim(), pin2 = $('cfg-pin2').value.trim();
  if (pin && (!/^\d{4,8}$/.test(pin) || pin !== pin2)) { toast('PIN INVÁLIDO', 'Use de 4 a 8 números, iguais nos dois campos.', '✖'); return; }
  const antes = assinatura(), segredoAntes = cfg().clientSecret;
  const c = store.get(LS.cfg) || {};
  if (!EMB.clientId) c.clientId = $('cfg-id').value.trim();
  if (!EMB.items) c.items = $('cfg-items').value.trim();
  // só guarda o que difere do embutido no APK: assim um APK novo com regras novas passa a valer
  const campo = (k, v, emb) => { if (String(v).trim() === String(emb || '').trim()) delete c[k]; else c[k] = v; };
  campo('rules', $('cfg-rules').value, textoRegras(EMB.rules));
  campo('contrib', $('cfg-contrib').value.trim(), EMB.contrib);
  campo('orcamento', $('cfg-orc').value, EMB.orcamento);
  store.set(LS.cfg, c);
  await guardarSegredo($('cfg-secret').value.trim());
  if (pin) { await definirPin(pin); toast('PIN DEFINIDO', bioDisponivel() ? 'Abra ⚙ para ativar a biometria.' : 'O app vai pedir o PIN ao abrir.', '🔒'); }
  apiKey = null; fecharModal('modal-cfg');
  if (S.data) renderTudo();
  if (assinatura() !== antes || cfg().clientSecret !== segredoAntes || !S.data) sincronizar(assinatura() !== antes);
};
$('cfg-pin-rem').onclick = async () => { await removerPin(); $('cfg-pin-rem').hidden = true; $('cfg-pin-l').textContent = 'CRIAR PIN (OPCIONAL)'; mostraBio(); toast('PIN REMOVIDO', 'A biometria também foi desligada.', '🔓'); };

// ---------------- biometria (APK Android 9+): o nativo responde em window.__bio(evento, valor)
function mostraBio() {
  const disp = bioDisponivel();
  $('f-bio').hidden = !disp;
  if (!disp) return;
  const ativa = bioAtiva();
  $('cfg-bio').textContent = ativa ? '✖ DESATIVAR BIOMETRIA' : '👆 ATIVAR BIOMETRIA';
  $('cfg-bio').disabled = !ativa && !temPin();
  $('cfg-bio-h').textContent = !temPin() ? 'Crie um PIN e toque em SALVAR; depois ative a biometria aqui.'
    : 'Desbloqueia com digital ou rosto no lugar do PIN. O PIN continua valendo e fica guardado cifrado pelo próprio Android.';
}
$('cfg-bio').onclick = () => {
  if (bioAtiva()) { bioRemover(); mostraBio(); toast('BIOMETRIA DESATIVADA', 'O app volta a pedir só o PIN.', '🔒'); return; }
  if (!COFRE.pin) { toast('FALTA O PIN', 'Crie um PIN e salve antes de ativar a biometria.', '✖'); return; }
  NATIVO.bioAtivar(COFRE.pin);
};
window.__bio = (evento, valor) => {
  if (evento === 'ativada') { mostraBio(); toast('BIOMETRIA ATIVADA', 'Na próxima abertura, use a digital ou o rosto.', '👆'); }
  else if (evento === 'pin') desbloquearCom(valor);
  else if (evento === 'erro' && valor !== 'cancelado') { if (!$('trava').hidden) $('trava-msg').textContent = String(valor).toUpperCase(); else toast('BIOMETRIA', valor, '✖'); mostraBio(); }
};
$('cfg-clear').onclick = () => {
  if (!window.confirm('Apagar o Client Secret, o PIN, os ajustes e os dados guardados neste aparelho?')) return;
  for (const k of Object.values(LS)) if (k !== LS.theme) store.del(k);
  bioRemover(); location.reload();
};

// ---------------- trava por PIN
async function desbloquearCom(pin) {
  $('trava-msg').textContent = 'VERIFICANDO…';
  if (await abrirCofre(pin)) { $('trava').hidden = true; $('trava-msg').textContent = ''; continuar(); }
  else { $('trava-msg').textContent = 'PIN INCORRETO'; $('trava-pin').focus(); }
}
$('trava-form').onsubmit = (e) => { e.preventDefault(); const pin = $('trava-pin').value; $('trava-pin').value = ''; desbloquearCom(pin); };
$('trava-bio').onclick = () => { $('trava-msg').textContent = ''; NATIVO.bioDesbloquear(); };
$('trava-esqueci').onclick = () => {
  if (!window.confirm('Sem o PIN não dá para ler o secret nem os dados guardados. Apagar tudo e configurar de novo?')) return;
  for (const k of Object.values(LS)) if (k !== LS.theme) store.del(k);
  bioRemover(); location.reload();
};

// ---------------- quando ler de novo
let ultimaLeitura = 0;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') aoVoltar(); });
window.addEventListener('online', () => { if (COFRE.chave || !temPin()) sincronizar(); });
function aoVoltar() { if ((COFRE.chave || !temPin()) && !S.syncing && Date.now() - ultimaLeitura > 15 * 60e3) sincronizar(); }
window.onAndroidResume = aoVoltar;

// botão "voltar" do Android: fecha a janela aberta; senão, sai do app
window.onAndroidBack = () => {
  const m = modalAberto();
  if (m && m.dataset.fechavel !== 'nao') { fecharModal(m.id); return true; }
  return false;
};

// ---------------- início: trava (se houver PIN), mostra o save guardado e consulta os bancos
async function continuar() {
  S.data = await lerCache();
  aplicarAjustes(S.data);
  if (S.data) renderTudo(); else statusSave();
  const c = cfg();
  if (!c.clientId || !c.clientSecret || !itemIds().length) { abrirCfg(); return; }
  sincronizar();
}
(function iniciar() {
  aplicaTema(document.documentElement.dataset.theme || 'dark');
  aplicaDiscreto();
  if (temPin()) {
    $('trava').hidden = false;
    // com biometria ativa, já abre o pedido de digital/rosto; "Usar PIN" volta para o teclado
    if (bioAtiva()) { $('trava-bio').hidden = false; setTimeout(() => NATIVO.bioDesbloquear(), 300); }
    else setTimeout(() => $('trava-pin').focus(), 50);
    return;
  }
  continuar();
})();
