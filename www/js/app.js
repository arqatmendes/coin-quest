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
function aplicaDiscreto() { $('btn-disc').textContent = S.discreto ? '🙈' : '👁'; $('btn-disc').setAttribute('aria-pressed', S.discreto); if (S.data) { renderTudo(); agendarAlertas(S.data); } }
$('btn-disc').onclick = () => { S.discreto = !S.discreto; store.set(LS.discreto, S.discreto); aplicaDiscreto(); };

// ---------------- detalhe da transação: recategorizar um item ou criar regra (com prévia do impacto)
$('det-fechar').onclick = () => fecharModal('modal-tx');
function salvarAjuste(t, cat) {
  if (!cat || cat === t.cat0) delete MEM.ajustes[t.id]; else MEM.ajustes[t.id] = { cat, k: chaveAjuste(t) };
  guardar('ajustes'); aplicarAjustes(S.data);
}
$('det-salvar').onclick = () => {
  const t = txAberta; if (!t) return;
  const nova = $('det-cat').value;
  salvarAjuste(t, nova);
  fecharModal('modal-tx'); renderTudo();
  toast('ITEM RECLASSIFICADO', t.desc.slice(0, 40) + ' → ' + nova + (t.pend ? ' (pendente: se o banco trocar o lançamento, o ajuste é reaplicado pela descrição)' : ''), '✎');
};
$('det-desfazer').onclick = () => { salvarAjuste(txAberta, null); fecharModal('modal-tx'); renderTudo(); };
function dicaRegra() {
  const t = txAberta, cat = $('det-cat').value, ok = t && catRegra(cat, t.natureza);
  $('det-regra').disabled = !ok;
  $('det-regra-h').textContent = ok ? 'Todas as transações com essa palavra na descrição passam para a categoria escolhida. Antes de salvar, o app mostra o que muda.'
    : '"' + cat + '" não pode ser atribuída por regra a ' + (t && t.natureza === 'receita' ? 'uma entrada' : 'uma saída') + ' (é a categoria de sobra). Use "SALVAR SÓ ESTE ITEM".';
  $('det-previa').replaceChildren();
}
$('det-cat').onchange = dicaRegra;
$('det-palavra').oninput = () => $('det-previa').replaceChildren();
let regraProposta = null;
$('det-regra').onclick = () => {
  const p = norm($('det-palavra').value), cat = $('det-cat').value;
  if (!p) { toast('FALTA A PALAVRA', 'Escreva um trecho da descrição.', '✖'); return; }
  if (!MEM.raw) { toast('SEM DADOS', 'Espere a leitura terminar.', '⏳'); return; }
  const r = regrasPessoais(cfg().rules); r[cat] = (r[cat] || []).concat((r[cat] || []).includes(p) ? [] : [p]);
  const novo = derivar(MEM.raw, { rules: r });
  // compara item a item e soma o efeito por mês
  const antes = new Map(S.data.tx.map((t) => [t.id + '|' + t.contaId, t]));
  const mudam = novo.tx.filter((t) => { const a = antes.get(t.id + '|' + t.contaId); return a && a.cat !== t.cat; });
  const porMes = new Map();
  for (const t of mudam) {
    const a = antes.get(t.id + '|' + t.contaId), m = t.data.slice(0, 7);
    const efeito = (x) => (String(x.cat).startsWith('Ignorar') ? 0 : x.natureza === 'receita' ? x.valor : String(x.cat).startsWith('Investimento') ? 0 : -x.valor);
    porMes.set(m, (porMes.get(m) || 0) + efeito(t) - efeito(a));
  }
  regraProposta = { p, cat, r };
  const linhas = [...porMes.entries()].filter(([, v]) => Math.abs(v) >= 0.01).sort().reverse().slice(0, 6);
  $('det-previa').replaceChildren(el('div', { class: 'alerta' + (mudam.length ? '' : ' ok') },
    el('b', {}, mudam.length ? mudam.length + (mudam.length === 1 ? ' ITEM MUDA' : ' ITENS MUDAM') : 'NENHUM ITEM MUDA'), ' de categoria com "' + p + '" → ' + cat + '.',
    linhas.length ? el('div', { style: 'margin-top:6px;font-size:10px' }, 'Efeito na sobra: ' + linhas.map(([m, v]) => nomeMes(m) + ' ' + brlSinal(v)).join(' · ')) : null,
    mudam.length ? el('div', { style: 'margin-top:6px;font-size:10px' }, 'Ex.: ' + mudam.slice(0, 3).map((t) => t.desc.slice(0, 28)).join(' · ')) : null),
  el('button', { type: 'button', class: 'btn primary', style: 'width:100%;margin-top:8px', onclick: confirmarRegra }, 'CONFIRMAR REGRA ▶'));
};
function confirmarRegra() {
  if (!regraProposta) return;
  const { p, cat, r } = regraProposta; regraProposta = null;
  const c = store.get(LS.cfg) || {}; c.rules = JSON.stringify(r, null, 1); store.set(LS.cfg, c);
  aplicarDados(); fecharModal('modal-tx');
  toast('REGRA CRIADA', '"' + p + '" → ' + cat + '. Já aplicada.', '📜');
}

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
  $('cfg-trava').value = String(c.travaMin ?? 5); $('f-trava').hidden = !temPin();
  $('f-seguro').hidden = !NATIVO; $('cfg-seguro').checked = !c.capturas;
  mostraBio(); mostraNotif();
  $('cfg-msg').textContent = S.segredoPerdido ? 'O PIN foi trocado no meio e o Client Secret não abriu. Digite o Client Secret de novo e salve.' : '';
  $('cfg-close').hidden = !c.clientSecret; $('modal-cfg').dataset.fechavel = c.clientSecret ? 'sim' : 'nao';
  abrirModal('modal-cfg');
}
$('btn-cfg').onclick = abrirCfg;
$('cfg-close').onclick = () => fecharModal('modal-cfg');
$('cfg-voltar').onclick = () => { $('cfg-rules').value = textoRegras(EMB.rules); $('cfg-contrib').value = EMB.contrib || ''; $('cfg-orc').value = EMB.orcamento || ''; toast('REGRAS DO APK', 'Toque em SALVAR para usar.', '📜'); };
$('cfg-form').onsubmit = async (e) => {
  e.preventDefault();
  const pin = $('cfg-pin').value, pin2 = $('cfg-pin2').value;
  const erro = (t, d) => { $('cfg-msg').textContent = t + ': ' + d; toast(t, d, '✖'); };
  if (pin && !pinValido(pin)) return erro('PIN FRACO', 'Use 6 ou mais números, ou uma frase-senha de 8+ caracteres com letras.');
  if (pin && pin !== pin2) return erro('PIN DIFERENTE', 'Os dois campos do PIN não são iguais.');
  const eReg = validarRegras($('cfg-rules').value); if (eReg) return erro('REGRAS', eReg);
  const eOrc = validarOrcamento($('cfg-orc').value); if (eOrc) return erro('ORÇAMENTO', eOrc);
  const antes = cfg();
  const c = store.get(LS.cfg) || {};
  if (!EMB.clientId) c.clientId = $('cfg-id').value.trim();
  if (!EMB.items) c.items = $('cfg-items').value.trim();
  // só guarda o que difere do embutido no APK: assim um APK novo com regras novas passa a valer
  const campo = (k, v, emb) => { if (String(v).trim() === String(emb || '').trim()) delete c[k]; else c[k] = v; };
  campo('rules', $('cfg-rules').value, textoRegras(EMB.rules));
  campo('contrib', $('cfg-contrib').value.trim(), EMB.contrib);
  campo('orcamento', $('cfg-orc').value, EMB.orcamento);
  c.travaMin = Number($('cfg-trava').value);
  if (NATIVO) { c.capturas = !$('cfg-seguro').checked; nativo('setSeguro', !c.capturas); }
  store.set(LS.cfg, c);
  await guardarSegredo($('cfg-secret').value.trim());
  if (pin) {
    try { await definirPin(pin); toast('PIN DEFINIDO', bioDisponivel() ? 'Abra as configurações de novo para ativar a biometria.' : 'O app vai pedir o PIN ao abrir.', '🔒'); }
    catch (x) { return erro('PIN NÃO SALVO', x.message); }
  }
  fecharModal('modal-cfg');
  const depois = cfg();
  const precisaBaixar = ['clientId', 'clientSecret', 'items'].some((k) => depois[k] !== antes[k]);
  const reclassificar = ['rules', 'contrib'].some((k) => JSON.stringify(depois[k]) !== JSON.stringify(antes[k]));
  if (precisaBaixar) { apiKey = null; sincronizar(depois.items !== antes.items); }
  else if (reclassificar) { aplicarDados(); toast('REGRAS APLICADAS', 'Tudo reclassificado com as regras novas.', '📜'); }
  else if (S.data) renderTudo();
  else sincronizar();
};
$('cfg-pin-rem').onclick = async () => { await removerPin(); $('cfg-pin-rem').hidden = true; $('f-trava').hidden = true; $('cfg-pin-l').textContent = 'CRIAR PIN (OPCIONAL)'; mostraBio(); toast('PIN REMOVIDO', 'A biometria também foi desligada.', '🔓'); };

$('cfg-pin-abc').onclick = () => {
  const abc = $('cfg-pin-abc').getAttribute('aria-pressed') !== 'true';
  $('cfg-pin-abc').setAttribute('aria-pressed', abc);
  for (const id of ['cfg-pin', 'cfg-pin2']) { $(id).inputMode = abc ? 'text' : 'numeric'; $(id).blur(); }
  $('cfg-pin').focus();
};

// ---------------- notificações (APK): mostra se estão permitidas e leva aos ajustes do Android
function mostraNotif() {
  const st = nativo('notifStatus');
  $('f-notif').hidden = !st;
  if (!st) return;
  $('cfg-notif').textContent = st === 'ok' ? '✔ PERMITIDAS: avisos 2 dias antes e no dia do vencimento, às 9h.' : st === 'negada' ? '✖ BLOQUEADAS: os avisos de fatura não aparecem.' : 'AINDA NÃO PEDIDAS: o app pergunta na próxima leitura.';
  $('cfg-notif-btn').hidden = st === 'ok';
}
$('cfg-notif-btn').onclick = () => { abrindoFora(); nativo('abrirAjustesNotif'); };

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
  nativo('bioAtivar', COFRE.pin);
};
window.__bio = (evento, valor) => {
  if (evento === 'ativada') { mostraBio(); toast('BIOMETRIA ATIVADA', 'Na próxima abertura, use a digital ou o rosto.', '👆'); }
  else if (evento === 'pin') desbloquearCom(valor);
  else if (evento === 'erro' && valor !== 'cancelado') { if (!$('trava').hidden) $('trava-msg').textContent = String(valor).toUpperCase(); else toast('BIOMETRIA', valor, '✖'); mostraBio(); }
};
$('cfg-clear').onclick = () => { if (window.confirm('Apagar o Client Secret, o PIN, os ajustes, o histórico e os dados guardados neste aparelho?')) apagarTudo(); };

// ---------------- backup: regras, ajustes, orçamento, histórico e conferências num arquivo cifrado com senha
$('bkp-exportar').onclick = async () => {
  const senha = $('bkp-senha').value;
  if (senha.length < 8) { toast('SENHA CURTA', 'Use 8 ou mais caracteres para o backup.', '✖'); return; }
  const c = cfg();
  const dados = { app: 'coin-quest', versao: 1, em: new Date().toISOString(), rules: textoRegras(c.rules), contrib: c.contrib || '', orcamento: c.orcamento || '', ajustes: MEM.ajustes, hist: MEM.hist, conf: MEM.conf };
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const texto = JSON.stringify({ app: 'coin-quest-backup', sal: b64(sal), pac: await cifrar(await derivarChave(senha, sal), dados) });
  const nome = 'coin-quest-backup-' + hojeBR() + '.json';
  if (NATIVO && NATIVO.saveFile) { abrindoFora(); nativo('saveFile', nome, texto); return; }
  const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  const a = el('a', { href: url, download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('BACKUP EXPORTADO', nome, '💾');
};
$('bkp-importar').onclick = () => { abrindoFora(); $('bkp-file').value = ''; $('bkp-file').click(); };
$('bkp-file').onchange = async (e) => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'coin-quest-backup') throw new Error('Este arquivo não é um backup do Coin Quest.');
    let d; try { d = await decifrar(await derivarChave($('bkp-senha').value, deB64(j.sal)), j.pac); } catch (x) { throw new Error('Senha do backup incorreta.'); }
    Object.assign(MEM.ajustes, d.ajustes || {}); MEM.hist = Object.assign({}, d.hist || {}, MEM.hist); Object.assign(MEM.conf, d.conf || {});
    await guardarTudo();
    const c = store.get(LS.cfg) || {};
    for (const [k, emb] of [['rules', textoRegras(EMB.rules)], ['contrib', EMB.contrib], ['orcamento', EMB.orcamento]]) if (d[k] != null && String(d[k]).trim() !== String(emb || '').trim()) c[k] = d[k];
    store.set(LS.cfg, c);
    fecharModal('modal-cfg'); aplicarDados();
    toast('BACKUP RESTAURADO', 'Regras, ajustes, orçamento, histórico e conferências de ' + String(d.em || '').slice(0, 10).split('-').reverse().join('/') + '.', '💾');
  } catch (x) { toast('NÃO RESTAUROU', x.message, '✖'); }
};

// ---------------- trava por PIN
let desbloqueando = false;
async function desbloquearCom(pin) {
  if (desbloqueando || !$('trava').hidden && !temPin()) return;
  desbloqueando = true; $('trava-msg').textContent = 'VERIFICANDO…';
  try {
    if (await abrirCofre(pin)) { $('trava').hidden = true; $('trava-msg').textContent = ''; await continuar(); }
    else { $('trava-msg').textContent = 'PIN INCORRETO'; $('trava-pin').focus(); }
  } catch (e) {
    console.error(e); $('trava-msg').textContent = 'ERRO AO ABRIR: ' + String(e.message || e).toUpperCase();
  } finally { desbloqueando = false; }
}
$('trava-form').onsubmit = (e) => { e.preventDefault(); const pin = $('trava-pin').value; $('trava-pin').value = ''; desbloquearCom(pin); };
$('trava-bio').onclick = () => { $('trava-msg').textContent = ''; nativo('bioDesbloquear'); };
$('trava-esqueci').onclick = () => { if (window.confirm('Sem o PIN não dá para ler o secret nem os dados guardados. Apagar tudo e configurar de novo?')) apagarTudo(); };
function mostrarTrava() {
  $('trava').hidden = false; $('trava-msg').textContent = '';
  const p = store.get(LS.pin) || {}; $('trava-pin').inputMode = p.num === false ? 'text' : 'numeric';
  // com biometria ativa, já abre o pedido de digital/rosto; "Usar PIN" volta para o teclado
  if (bioAtiva()) { $('trava-bio').hidden = false; setTimeout(() => nativo('bioDesbloquear'), 300); }
  else setTimeout(() => $('trava-pin').focus(), 50);
}
// trava automática: com PIN, depois de N minutos fora do app, tranca de novo e tira os dados da memória
let saiuEm = 0;
function travarAgora() {
  COFRE.chave = null; COFRE.segredo = null; COFRE.pin = null; apiKey = null;
  S.data = null; MEM.raw = null; MEM.ajustes = {}; MEM.hist = {}; MEM.conf = {};
  document.querySelectorAll('.modal.show').forEach((m) => m.classList.remove('show'));
  mostrarTrava();
}

// ---------------- quando ler de novo
let ultimaLeitura = 0;
// abrir o seletor de arquivo, salvar um arquivo ou os ajustes do Android não conta como sair do app
let foraPermitido = 0;
function abrindoFora() { foraPermitido = Date.now() + 10 * 60e3; }
const saiu = () => { if (!saiuEm) saiuEm = Date.now(); };
function voltou() {
  const fora = saiuEm ? Date.now() - saiuEm : 0; saiuEm = 0;
  const min = cfg().travaMin ?? 5;
  const permitido = foraPermitido > Date.now(); foraPermitido = 0;
  if (!permitido && temPin() && COFRE.chave && min >= 0 && fora && fora >= min * 60e3) { travarAgora(); return; }
  aoVoltar();
}
document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? saiu() : voltou()));
window.addEventListener('online', () => { if (COFRE.chave || !temPin()) sincronizar(); });
function aoVoltar() { if ((COFRE.chave || !temPin()) && !S.syncing && Date.now() - ultimaLeitura > 15 * 60e3) sincronizar(); }
window.onAndroidPause = saiu;
window.onAndroidResume = voltou;

// botão "voltar" do Android: fecha a janela aberta; senão, sai do app
window.onAndroidBack = () => {
  const m = modalAberto();
  if (m && m.dataset.fechavel !== 'nao') { fecharModal(m.id); return true; }
  return false;
};

// ---------------- início: trava (se houver PIN), mostra os dados guardados e consulta os bancos
async function continuar() {
  await carregarLocais();
  aplicarDados();
  const c = cfg();
  if (S.segredoPerdido || !c.clientId || !c.clientSecret || !itemIds().length) { abrirCfg(); return; }
  sincronizar();
}
(function iniciar() {
  aplicaTema(document.documentElement.dataset.theme || 'dark');
  aplicaDiscreto();
  if (NATIVO) nativo('setSeguro', !cfg().capturas);
  if (temPin()) { mostrarTrava(); return; }
  continuar();
})();
