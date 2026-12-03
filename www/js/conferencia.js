/* Coin Quest — Conferência: importa o extrato do banco (OFX ou CSV) e compara com o que veio pelo Open Finance.
 * O arquivo é lido só no aparelho e não é guardado; fica salvo apenas o resumo de cada conferência. */
'use strict';

// ---------------- leitura do arquivo
function decodificar(buf) {
  const u8 = new Uint8Array(buf);
  const cabeca = new TextDecoder('latin1').decode(u8.subarray(0, 400));
  if (/CHARSET:\s*1252|ENCODING:\s*USASCII/i.test(cabeca)) return new TextDecoder('windows-1252').decode(u8);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('windows-1252').decode(u8); }
}
const numBR = (s) => {
  let t = String(s == null ? '' : s).trim().replace(/R\$|\s/g, '');
  if (!t) return NaN;
  let neg = /^\(.*\)$/.test(t) || /-$/.test(t) || /D$/i.test(t);
  t = t.replace(/[()]/g, '').replace(/[CD]$/i, '').replace(/-$/, '');
  if (t.startsWith('-')) { neg = !neg; t = t.slice(1); }
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); // 1.234,56
  else t = t.replace(/,/g, '');                                     // 1,234.56 ou 1234.56
  const v = Number(t);
  return Number.isFinite(v) ? (neg ? -v : v) : NaN;
};
const dataBRparaISO = (s) => {
  const t = String(s || '').trim();
  let m = /^(\d{2})[/.-](\d{2})[/.-](\d{4})/.exec(t); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{2})[/.-](\d{2})[/.-](\d{2})$/.exec(t); if (m) return `20${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(t); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
};

// OFX (padrão dos bancos brasileiros para "exportar para Money/Quicken")
function lerOFX(txt) {
  const tag = (blk, t) => { const m = new RegExp('<' + t + '>([^<\\r\\n]*)', 'i').exec(blk); return m ? m[1].trim() : ''; };
  const lanc = [];
  for (const m of txt.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/gi)) {
    const b = m[1], data = dataBRparaISO(tag(b, 'DTPOSTED').slice(0, 8)), valor = numBR(tag(b, 'TRNAMT').replace(',', '.'));
    if (!data || !Number.isFinite(valor)) continue;
    lanc.push({ data, valor: Math.round(valor * 100) / 100, desc: (tag(b, 'MEMO') || tag(b, 'NAME') || tag(b, 'TRNTYPE')).replace(/\s+/g, ' '), id: tag(b, 'FITID') });
  }
  const ledger = /<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|$)/i.exec(txt);
  const saldo = ledger && Number.isFinite(numBR(tag(ledger[1], 'BALAMT').replace(',', '.'))) ? { valor: numBR(tag(ledger[1], 'BALAMT').replace(',', '.')), data: dataBRparaISO(tag(ledger[1], 'DTASOF').slice(0, 8)) } : null;
  return { formato: 'OFX', conta: digitos(tag(txt, 'ACCTID')), banco: digitos(tag(txt, 'BANKID')).replace(/^0+/, ''),
    ini: dataBRparaISO(tag(txt, 'DTSTART').slice(0, 8)), fim: dataBRparaISO(tag(txt, 'DTEND').slice(0, 8)), saldo, lanc };
}

// CSV/TXT exportado pelo banco: acha a linha de cabeçalho e as colunas de data, descrição e valor (ou crédito/débito)
function lerCSV(txt) {
  const linhas = txt.split(/\r?\n/).filter((l) => l.trim());
  const amostra = linhas.slice(0, 30).join('\n');
  const sep = [';', '\t', ','].map((c) => [c, (amostra.match(new RegExp(c === '\t' ? '\\t' : c, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
  const cel = (l) => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === sep && !q) { out.push(cur.trim()); cur = ''; } else cur += ch; } out.push(cur.trim()); return out; };
  const rows = linhas.map(cel);
  const hi = rows.findIndex((r) => r.some((c) => /^data\b/i.test(norm(c))) && r.some((c) => /valor|credito|debito|montante/.test(norm(c))));
  if (hi < 0) throw new Error('Não achei as colunas de data e valor. Exporte o extrato em OFX, ou num CSV com cabeçalho "Data" e "Valor" (ou "Crédito"/"Débito").');
  const h = rows[hi].map(norm), col = (re) => h.findIndex((c) => re.test(c));
  const iData = col(/^data\b/), iDesc = col(/hist|descri|lancamento|memo|detalhe|estabelecimento/), iValor = col(/^valor|montante/),
    iCred = col(/credito|entrada/), iDeb = col(/debito|saida/), iSaldo = col(/^saldo/);
  if (iValor < 0 && iCred < 0 && iDeb < 0) throw new Error('Não achei a coluna de valor no CSV.');
  const lanc = []; let saldo = null;
  for (const r of rows.slice(hi + 1)) {
    const data = dataBRparaISO(r[iData]); if (!data) continue;
    const desc = iDesc >= 0 ? r[iDesc] : '';
    let valor;
    if (iValor >= 0 && Number.isFinite(numBR(r[iValor]))) valor = numBR(r[iValor]);
    else { const c = iCred >= 0 ? numBR(r[iCred]) : NaN, d = iDeb >= 0 ? numBR(r[iDeb]) : NaN; valor = (Number.isFinite(c) ? Math.abs(c) : 0) - (Number.isFinite(d) ? Math.abs(d) : 0); if (!Number.isFinite(c) && !Number.isFinite(d)) valor = NaN; }
    if (iSaldo >= 0 && Number.isFinite(numBR(r[iSaldo]))) saldo = { valor: numBR(r[iSaldo]), data };
    if (!Number.isFinite(valor) || valor === 0 || /^saldo/i.test(norm(desc))) continue;
    lanc.push({ data, valor: Math.round(valor * 100) / 100, desc: desc.replace(/\s+/g, ' '), id: '' });
  }
  // o saldo da última linha só vale se as linhas estão em ordem de data
  const ds = lanc.map((l) => l.data);
  if (saldo && ds.length && saldo.data !== ds.slice().sort().pop()) saldo = null;
  return { formato: 'CSV', conta: '', banco: '', ini: null, fim: null, saldo, lanc };
}

function lerExtrato(nome, buf) {
  const txt = decodificar(buf);
  const ext = /<OFX>|OFXHEADER/i.test(txt) ? lerOFX(txt) : lerCSV(txt);
  if (!ext.lanc.length) throw new Error('O arquivo não tem lançamentos que eu consiga ler.');
  const ds = ext.lanc.map((l) => l.data).sort();
  ext.ini = ext.ini || ds[0]; ext.fim = ext.fim || ds[ds.length - 1];
  if (ext.ini > ds[0]) ext.ini = ds[0]; if (ext.fim < ds[ds.length - 1]) ext.fim = ds[ds.length - 1];
  ext.arquivo = nome;
  return ext;
}

// ---------------- qual conta do app é a do extrato
const contasBanco = () => (S.data ? S.data.contas.filter((c) => c.tipo === 'BANK') : []);
const BANCOS = { 237: /bradesco/i, 208: /btg/i, 1: /brasil/i, 341: /ita[uú]/i, 33: /santander/i, 104: /caixa/i, 260: /nu/i, 77: /inter/i };
function contaDoExtrato(ext) {
  let cands = contasBanco();
  if (ext.banco && BANCOS[ext.banco]) { const f = cands.filter((c) => BANCOS[ext.banco].test(c.nome)); if (f.length) cands = f; }
  const d = ext.conta;
  if (d) {
    const casa = (a, b) => a && b && (a.endsWith(b.slice(-4)) || b.endsWith(a.slice(-4)) || a.slice(0, -1).endsWith(b.slice(-4)) || b.slice(0, -1).endsWith(a.slice(-4)));
    const f = cands.filter((c) => casa(c.numd || digitos(c.nome), d));
    if (f.length === 1) return f[0];
  }
  // sem número: a conta com mais lançamentos casando por data e valor
  let melhor = null, pontos = 0;
  for (const c of cands) { const r = comparar(ext, c); if (r.casados.length > pontos) { pontos = r.casados.length; melhor = c; } }
  return melhor;
}

// ---------------- comparação
const sinal = (t) => (t.natureza === 'receita' ? t.valor : -t.valor);
function comparar(ext, c) {
  const app = S.data.tx.filter((t) => t.contaId === c.id && t.data >= ext.ini && t.data <= ext.fim).map((t) => ({ data: t.data, valor: Math.round(sinal(t) * 100) / 100, desc: t.desc, pend: t.pend, cat: t.cat }));
  const livres = new Set(app.map((_, i) => i)), casados = [], soExtrato = [];
  for (const l of ext.lanc.slice().sort((a, b) => a.data.localeCompare(b.data))) {
    let achou = -1, dist = 99;
    for (const i of livres) { const t = app[i]; if (Math.abs(t.valor - l.valor) < 0.005) { const dd = Math.abs(difDias(t.data, l.data)); if (dd <= 3 && dd < dist) { achou = i; dist = dd; } } }
    if (achou >= 0) { livres.delete(achou); casados.push({ ext: l, app: app[achou], dias: dist }); } else soExtrato.push(l);
  }
  const soApp = [...livres].map((i) => app[i]);
  const soma = (xs, f) => Math.round(xs.filter(f).reduce((a, x) => a + x.valor, 0) * 100) / 100;
  // saldo do app na data do saldo do extrato: saldo atual menos o que entrou/saiu depois dessa data
  let saldoApp = null;
  if (ext.saldo && ext.saldo.data) {
    const depois = S.data.tx.filter((t) => t.contaId === c.id && t.data > ext.saldo.data && !t.pend).reduce((a, t) => a + sinal(t), 0);
    saldoApp = Math.round((c.saldo - depois) * 100) / 100;
  }
  const it = (S.data.itens || []).find((i) => i.id4 === c.item);
  const sync = it && it.at ? dataBR(it.at) : null;
  return { conta: c, casados, soExtrato, soApp, app,
    ext: { entradas: soma(ext.lanc, (x) => x.valor > 0), saidas: soma(ext.lanc, (x) => x.valor < 0) },
    noApp: { entradas: soma(app, (x) => x.valor > 0), saidas: soma(app, (x) => x.valor < 0) },
    saldoApp, saldoExt: ext.saldo, sync, extrapola: sync && ext.fim > sync };
}

// ---------------- tela
let EXT = null, RES = null;
function abrirConferencia(ext) {
  EXT = ext;
  const sel = $('conf-conta'), cs = contasBanco();
  sel.replaceChildren(...cs.map((c) => new Option(c.nome + ' (' + c.pessoa + ')', c.id)));
  const c = contaDoExtrato(ext);
  sel.value = c ? c.id : (cs[0] && cs[0].id);
  $('conf-arq').textContent = ext.arquivo + ' · ' + ext.formato + ' · ' + ext.lanc.length + ' lançamentos · ' + dBR(ext.ini) + '/' + ext.ini.slice(0, 4) + ' a ' + dBR(ext.fim) + '/' + ext.fim.slice(0, 4);
  $('conf-auto').textContent = c ? (ext.conta ? 'Conta reconhecida pelo número do extrato.' : 'Conta escolhida pelos lançamentos em comum; confira.') : 'Não reconheci a conta: escolha abaixo.';
  mostrarConferencia();
  abrirModal('modal-conf');
}
function mostrarConferencia() {
  const c = contasBanco().find((x) => x.id === $('conf-conta').value); if (!c || !EXT) return;
  const r = RES = comparar(EXT, c);
  const ok = !r.soExtrato.length && !r.soApp.length;
  const difSaldo = r.saldoApp != null ? Math.round((r.saldoApp - r.saldoExt.valor) * 100) / 100 : null;
  const linha = (k, a, b, cls) => el('tr', {}, el('td', { class: 'muted' }, k), el('td', { class: cls || '' }, a), el('td', { class: cls || '' }, b));
  const bloco = (titulo, xs, cls) => (xs.length ? el('details', { class: 'parc', open: xs.length <= 8 ? 'open' : null }, el('summary', {}, titulo + ' (' + xs.length + ') · ' + brlSinal(xs.reduce((a, x) => a + x.valor, 0))),
    ...xs.slice(0, 60).map((x) => el('div', { class: 'item' }, el('span', { class: 'ic' }, cls === 'dmg' ? '❗' : '❔'),
      el('div', { class: 'main' }, el('div', { class: 'd' }, x.desc || '—'), el('div', { class: 's' }, dBR(x.data), x.pend ? '⏳ PENDENTE NO APP' : null, x.cat ? el('span', { class: 'chip' }, x.cat) : null)),
      el('div', { class: 'v ' + (x.valor >= 0 ? 'hp' : 'dmg') }, brlSinal(x.valor)))), xs.length > 60 ? el('p', { class: 'empty' }, '… e mais ' + (xs.length - 60)) : null) : null);
  $('conf-res').replaceChildren(...[
    el('div', { class: 'alerta' + (ok && (difSaldo == null || Math.abs(difSaldo) < 0.01) ? ' ok' : '') }, ok && (difSaldo == null || Math.abs(difSaldo) < 0.01)
      ? '✔ TUDO CONFERE: ' + r.casados.length + ' lançamentos batem.'
      : '⚠ ' + r.casados.length + ' batem · ' + r.soExtrato.length + ' só no extrato · ' + r.soApp.length + ' só no app' + (difSaldo != null && Math.abs(difSaldo) >= 0.01 ? ' · saldo difere em ' + brl(difSaldo) : '')),
    r.extrapola ? el('p', { class: 'dmg', style: 'font-size:10px;margin-top:8px' }, '⚠ O extrato vai até ' + dBR(EXT.fim) + ', mas esta conta foi sincronizada em ' + dBR(r.sync) + '. Lançamentos depois disso ainda não chegaram ao app.') : null,
    el('table', { class: 'conf-tab' }, el('tr', {}, el('th', {}, ''), el('th', {}, 'EXTRATO'), el('th', {}, 'APP')),
      linha('ENTRADAS', brl(r.ext.entradas), brl(r.noApp.entradas), 'hp'), linha('SAÍDAS', brl(-r.ext.saidas), brl(-r.noApp.saidas), 'dmg'),
      linha('LANÇAMENTOS', String(EXT.lanc.length), String(r.app.length)),
      r.saldoExt ? linha('SALDO EM ' + dBR(r.saldoExt.data), brl(r.saldoExt.valor), brl(r.saldoApp), Math.abs(difSaldo) < 0.01 ? 'hp' : 'dmg') : null),
    !r.saldoExt ? el('p', { class: 'muted', style: 'font-size:10px' }, 'O arquivo não traz o saldo final; a conferência é só dos lançamentos.') : null,
    bloco('SÓ NO EXTRATO (faltam no app)', r.soExtrato, 'dmg'),
    bloco('SÓ NO APP (não estão no extrato)', r.soApp, 'xp'),
    r.casados.some((x) => x.dias) ? el('p', { class: 'muted', style: 'font-size:10px;margin-top:6px' }, r.casados.filter((x) => x.dias).length + ' lançamentos batem com até 3 dias de diferença na data (comum perto da meia-noite ou em fins de semana).') : null,
  ].filter(Boolean));
}
function salvarConferencia() {
  if (!RES) return;
  const conf = store.get(LS.conf) || {};
  const difSaldo = RES.saldoApp != null ? Math.round((RES.saldoApp - RES.saldoExt.valor) * 100) / 100 : null;
  conf[RES.conta.id] = { em: hojeBR(), ini: EXT.ini, fim: EXT.fim, casados: RES.casados.length, soExtrato: RES.soExtrato.length, soApp: RES.soApp.length, difSaldo };
  store.set(LS.conf, conf);
  fecharModal('modal-conf'); renderConferencias(); renderAlertas();
  toast('PERGAMINHO CONFERIDO', RES.conta.nome + ' · ' + dBR(EXT.ini) + ' a ' + dBR(EXT.fim), '📄');
}

const syncDaConta = (c) => { const it = S.data && (S.data.itens || []).find((i) => i.id4 === c.item); return it && it.at ? it.at : null; };
function renderConferencias() {
  const box = $('conf'); box.replaceChildren();
  const conf = store.get(LS.conf) || {}, hoje = hojeBR();
  const cs = contasBanco().filter(doGrupo).filter((c) => c.saldo || S.data.tx.some((t) => t.contaId === c.id));
  if (!cs.length) { box.append(el('p', { class: 'empty' }, 'Nenhuma conta neste grupo.')); return; }
  for (const c of cs) {
    const k = conf[c.id], at = syncDaConta(c), dias = k ? difDias(hoje, k.em) : null;
    const ok = k && !k.soExtrato && !k.soApp && (k.difSaldo == null || Math.abs(k.difSaldo) < 0.01);
    box.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, !k ? '📄' : dias > 35 ? '⏰' : ok ? '✔' : '⚠'),
      el('div', { class: 'main' }, el('div', { class: 'd' }, c.nome),
        el('div', { class: 's' }, el('span', { class: 'chip' }, c.pessoa), el('span', {}, '🔮 ' + (at ? quando(at) : '?')),
          el('span', {}, k ? 'CONFERIDA ' + dBR(k.em) + ' (' + dBR(k.ini) + '–' + dBR(k.fim) + ')' : 'NUNCA CONFERIDA'),
          k && !ok ? el('span', { class: 'dmg' }, k.soExtrato + ' SÓ NO EXTRATO · ' + k.soApp + ' SÓ NO APP' + (k.difSaldo ? ' · SALDO ' + brlSinal(k.difSaldo) : '')) : null)),
      el('div', { class: 'v ' + (c.saldo < 0 ? 'dmg' : 'gold') }, brl(c.saldo))));
  }
}
// lembrete mensal: alguma conta com movimento sem conferência há mais de 35 dias (só depois da primeira conferência)
function conferenciasAtrasadas() {
  const conf = store.get(LS.conf) || {};
  if (!Object.keys(conf).length || !S.data) return [];
  const hoje = hojeBR();
  return contasBanco().filter(doGrupo).filter((c) => S.data.tx.some((t) => t.contaId === c.id && t.data > somaDias(hoje, -60)))
    .filter((c) => !conf[c.id] || difDias(hoje, conf[c.id].em) > 35);
}

// eventos
$('btn-conf').onclick = () => { if (!S.data) { toast('SEM DADOS', 'Espere a primeira leitura terminar.', '⏳'); return; } $('conf-file').value = ''; $('conf-file').click(); };
$('conf-file').onchange = async (e) => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  if (f.size > 5 * 1024 * 1024) { toast('ARQUIVO GRANDE DEMAIS', 'Exporte um período menor (até 5 MB).', '✖'); return; }
  try { abrirConferencia(lerExtrato(f.name, await f.arrayBuffer())); }
  catch (err) { toast('NÃO CONSEGUI LER', err.message, '✖'); }
};
$('conf-conta').onchange = mostrarConferencia;
$('conf-salvar').onclick = salvarConferencia;
$('conf-fechar').onclick = () => fecharModal('modal-conf');
