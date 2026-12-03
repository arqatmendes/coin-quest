/* Coin Quest — Conferência: importa o extrato do banco (OFX ou CSV) e compara com o que veio pelo Open Finance.
 * O arquivo é lido só no aparelho e não é guardado; fica salvo apenas o resumo de cada conferência. */
'use strict';

// ---------------- leitura do arquivo
function decodificar(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0x50 && u8[1] === 0x4B) throw new Error('Este arquivo é uma planilha Excel (.xlsx). No banco, escolha exportar em OFX (Money/Quicken) ou CSV; ou abra no Excel e salve como CSV.');
  if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
  if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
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
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');  // 1.500 (milhar, sem centavos)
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
    const b = m[1], data = dataBRparaISO(tag(b, 'DTPOSTED').slice(0, 8)), valor = numBR(tag(b, 'TRNAMT'));
    if (!data || !Number.isFinite(valor)) continue;
    lanc.push({ data, valor: Math.round(valor * 100) / 100, desc: (tag(b, 'MEMO') || tag(b, 'NAME') || tag(b, 'TRNTYPE')).replace(/\s+/g, ' '), id: tag(b, 'FITID') });
  }
  const ledger = /<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|$)/i.exec(txt);
  const fim = dataBRparaISO(tag(txt, 'DTEND').slice(0, 8));
  const cartao = /<CCSTMTRS>/i.test(txt);
  let saldo = null;
  if (ledger && !cartao) {
    const v = numBR(tag(ledger[1], 'BALAMT')), d = dataBRparaISO(tag(ledger[1], 'DTASOF').slice(0, 8)) || fim;
    if (Number.isFinite(v) && d) saldo = { valor: v, data: d };
  }
  const total = (txt.match(/<STMTTRN>/gi) || []).length;
  return { formato: cartao ? 'OFX DE CARTÃO' : 'OFX', cartao, descartadas: total - lanc.length, conta: digitos(tag(txt, 'ACCTID')), banco: digitos(tag(txt, 'BANKID')).replace(/^0+/, ''),
    ini: dataBRparaISO(tag(txt, 'DTSTART').slice(0, 8)), fim, saldo, lanc };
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
  const h = rows[hi].map(norm), col = (re, ex = []) => h.findIndex((c, i) => !ex.includes(i) && re.test(c));
  const iData = col(/^data\b/), iValor = col(/^valor|montante/), iCred = col(/credito|entrada/), iDeb = col(/debito|saida/), iSaldo = col(/^saldo/);
  // descrição: nunca a coluna da data ("Data Lançamento") nem as de valor
  const iDesc = col(/hist|descri|lancamento|memo|detalhe|estabelecimento/, [iData, iValor, iCred, iDeb, iSaldo]);
  const iDesc2 = iDesc >= 0 ? col(/hist|descri|memo|detalhe|estabelecimento/, [iData, iValor, iCred, iDeb, iSaldo, iDesc]) : -1;
  if (iValor < 0 && iCred < 0 && iDeb < 0) throw new Error('Não achei a coluna de valor no CSV.');
  const lanc = []; let saldo = null, descartadas = 0, futuros = 0;
  const hoje = hojeBR();
  for (const r of rows.slice(hi + 1)) {
    // um segundo cabeçalho ou um título ("Lançamentos futuros") encerra a parte do extrato
    if (r.some((c) => /^data\b/i.test(norm(c))) && r.some((c) => /valor|credito|debito/.test(norm(c)))) break;
    if (/futur|agendad|programad/.test(norm(r.join(' '))) && !dataBRparaISO(r[iData])) break;
    const data = dataBRparaISO(r[iData]);
    if (!data) { if (r.some((c) => /\d/.test(c))) descartadas++; continue; }
    if (data > hoje) { futuros++; continue; }
    const desc = [iDesc, iDesc2].filter((i) => i >= 0 && r[i]).map((i) => r[i]).filter((x, k, xs) => xs.indexOf(x) === k).join(' · ');
    let valor;
    if (iValor >= 0 && Number.isFinite(numBR(r[iValor]))) valor = numBR(r[iValor]);
    else { const c = iCred >= 0 ? numBR(r[iCred]) : NaN, d = iDeb >= 0 ? numBR(r[iDeb]) : NaN; valor = (Number.isFinite(c) ? Math.abs(c) : 0) - (Number.isFinite(d) ? Math.abs(d) : 0); if (!Number.isFinite(c) && !Number.isFinite(d)) valor = NaN; }
    if (iSaldo >= 0 && Number.isFinite(numBR(r[iSaldo]))) saldo = { valor: numBR(r[iSaldo]), data };
    if (/^saldo/i.test(norm(desc)) || valor === 0) continue;
    if (!Number.isFinite(valor)) { descartadas++; continue; }
    lanc.push({ data, valor: Math.round(valor * 100) / 100, desc: desc.replace(/\s+/g, ' '), id: '' });
  }
  // o saldo da última linha só vale se as linhas estão em ordem de data
  const ds = lanc.map((l) => l.data);
  if (saldo && ds.length && saldo.data !== ds.slice().sort().pop()) saldo = null;
  return { formato: 'CSV', conta: '', banco: '', ini: null, fim: null, saldo, lanc, descartadas, futuros };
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
const contasCartao = () => (S.data ? S.data.contas.filter((c) => c.tipo === 'CREDIT') : []);
const contasDo = (ext) => (ext.cartao ? contasCartao() : contasBanco());
const daConta = (c) => { const ids = c.ids || [c.id]; return (t) => ids.includes(t.contaId); };
// chave de uma pendência marcada como "já vi" (vale para os dois lados)
const chaveVista = (x) => x.data + '|' + x.valor.toFixed(2) + '|' + norm(x.desc).slice(0, 40);
const BANCOS = { 237: /bradesco/i, 208: /btg/i, 1: /brasil/i, 341: /ita[uú]/i, 33: /santander/i, 104: /caixa/i, 260: /nu/i, 77: /inter/i };
function contaDoExtrato(ext) {
  let cands = contasDo(ext);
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
  const naConta = daConta(c);
  const app = S.data.tx.filter((t) => naConta(t) && t.data >= ext.ini && t.data <= ext.fim).map((t) => ({ data: t.data, valor: Math.round(sinal(t) * 100) / 100, desc: t.desc, pend: t.pend, cat: t.cat }));
  const livres = new Set(app.map((_, i) => i)), casados = [], soExtrato = [];
  for (const l of ext.lanc.slice().sort((a, b) => a.data.localeCompare(b.data))) {
    let achou = -1, dist = 99;
    for (const i of livres) { const t = app[i]; if (Math.abs(t.valor - l.valor) < 0.005) { const dd = Math.abs(difDias(t.data, l.data)); if (dd <= 3 && dd < dist) { achou = i; dist = dd; } } }
    if (achou >= 0) { livres.delete(achou); casados.push({ ext: l, app: app[achou], dias: dist }); } else soExtrato.push(l);
  }
  // 1×N: um lançamento de um lado igual à soma de 2 ou 3 do outro, até 1 dia de diferença (ex.: PIX + tarifa)
  const grupos = [];
  const somaDe = (alvo, pool, usar) => {
    const xs = [...pool].filter((i) => Math.abs(difDias(usar(i).data, alvo.data)) <= 1);
    for (let a = 0; a < xs.length; a++) for (let b = a + 1; b < xs.length; b++) {
      if (Math.abs(usar(xs[a]).valor + usar(xs[b]).valor - alvo.valor) < 0.005) return [xs[a], xs[b]];
      for (let c3 = b + 1; c3 < xs.length && xs.length <= 40; c3++) if (Math.abs(usar(xs[a]).valor + usar(xs[b]).valor + usar(xs[c3]).valor - alvo.valor) < 0.005) return [xs[a], xs[b], xs[c3]];
    }
    return null;
  };
  for (let k = soExtrato.length - 1; k >= 0; k--) {
    const g = somaDe(soExtrato[k], livres, (i) => app[i]);
    if (g) { g.forEach((i) => livres.delete(i)); grupos.push({ ext: [soExtrato[k]], app: g.map((i) => app[i]) }); soExtrato.splice(k, 1); }
  }
  for (const i of [...livres]) {
    const pool = new Set(soExtrato.map((_, j) => j));
    const g = somaDe(app[i], pool, (j) => soExtrato[j]);
    if (g) { livres.delete(i); grupos.push({ ext: g.map((j) => soExtrato[j]), app: [app[i]] }); g.sort((a, b) => b - a).forEach((j) => soExtrato.splice(j, 1)); }
  }
  let soApp = [...livres].map((i) => app[i]);
  // pendências que a pessoa já marcou como vistas não contam como divergência
  const vistas = new Set(((MEM.conf[c.id] || {}).vistas) || []);
  const jaVistas = [...soExtrato, ...soApp].filter((x) => vistas.has(chaveVista(x))).length;
  const naoVista = (x) => !vistas.has(chaveVista(x));
  const soma = (xs, f) => Math.round(xs.filter(f).reduce((a, x) => a + x.valor, 0) * 100) / 100;
  // saldo do app na data do saldo do extrato: saldo atual menos o que entrou/saiu depois dessa data
  let saldoApp = null;
  if (ext.saldo && ext.saldo.data) {
    const depois = S.data.tx.filter((t) => naConta(t) && t.data > ext.saldo.data && !t.pend).reduce((a, t) => a + sinal(t), 0);
    saldoApp = Math.round((c.saldo - depois) * 100) / 100;
  }
  const it = (S.data.itens || []).find((i) => i.id4 === c.item);
  const sync = it && it.at ? dataBR(it.at) : null;
  return { conta: c, casados, grupos, jaVistas, soExtrato: soExtrato.filter(naoVista), soApp: soApp.filter(naoVista), app,
    ext: { entradas: soma(ext.lanc, (x) => x.valor > 0), saidas: soma(ext.lanc, (x) => x.valor < 0) },
    noApp: { entradas: soma(app, (x) => x.valor > 0), saidas: soma(app, (x) => x.valor < 0) },
    saldoApp, saldoExt: ext.saldo, sync, extrapola: sync && ext.fim > sync };
}

// ---------------- tela
let EXT = null, RES = null;
function abrirConferencia(ext) {
  EXT = ext;
  const sel = $('conf-conta'), cs = contasDo(ext);
  if (!cs.length) throw new Error(ext.cartao ? 'Nenhum cartão no app para conferir este extrato.' : 'Nenhuma conta corrente no app.');
  sel.replaceChildren(...cs.map((c) => new Option(c.nome + ' (' + c.pessoa + ')', c.id)));
  const c = contaDoExtrato(ext);
  sel.value = c ? c.id : cs[0].id;
  const extra = [ext.descartadas ? ext.descartadas + ' linha(s) ignorada(s) por data ou valor ilegível' : '', ext.futuros ? ext.futuros + ' lançamento(s) futuro(s) fora da conferência' : ''].filter(Boolean).join(' · ');
  $('conf-arq').textContent = ext.arquivo + ' · ' + ext.formato + ' · ' + ext.lanc.length + ' lançamentos · ' + dBR(ext.ini) + '/' + ext.ini.slice(0, 4) + ' a ' + dBR(ext.fim) + '/' + ext.fim.slice(0, 4) + (extra ? ' · ' + extra : '');
  $('conf-auto').textContent = c ? (ext.conta ? 'Conta reconhecida pelo número do extrato.' : 'Conta escolhida pelos lançamentos em comum; confira.') : 'Não reconheci a conta: escolha abaixo.';
  mostrarConferencia();
  abrirModal('modal-conf');
}
const difSaldoDe = (r) => (r.saldoApp != null && r.saldoExt ? Math.round((r.saldoApp - r.saldoExt.valor) * 100) / 100 : null);
function marcarVista(x) {
  const c = RES.conta, k = MEM.conf[c.id] || (MEM.conf[c.id] = {});
  k.vistas = (k.vistas || []).concat(chaveVista(x)).slice(-500);
  guardar('conf'); mostrarConferencia();
}
function mostrarConferencia() {
  const c = contasDo(EXT || {}).find((x) => x.id === $('conf-conta').value); if (!c || !EXT) return;
  const r = RES = comparar(EXT, c);
  const difSaldo = difSaldoDe(r), saldoOk = difSaldo == null || Math.abs(difSaldo) < 0.01;
  const ok = !r.soExtrato.length && !r.soApp.length && saldoOk;
  const linha = (k, a, b, cls) => el('tr', {}, el('td', { class: 'muted' }, k), el('td', { class: cls || '' }, a), el('td', { class: cls || '' }, b));
  const bloco = (titulo, xs, cls) => (xs.length ? el('details', { class: 'parc', open: xs.length <= 8 ? 'open' : null }, el('summary', {}, titulo + ' (' + xs.length + ') · ' + brlSinal(xs.reduce((a, x) => a + x.valor, 0))),
    ...xs.slice(0, 60).map((x) => el('div', { class: 'item' }, el('span', { class: 'ic' }, cls === 'dmg' ? '❗' : '❔'),
      el('div', { class: 'main' }, el('div', { class: 'd' }, x.desc || '—'), el('div', { class: 's' }, dBR(x.data), x.pend ? '⏳ PENDENTE NO APP' : null, x.cat ? el('span', { class: 'chip' }, x.cat) : null,
        el('button', { type: 'button', class: 'btn btn-sm', style: 'padding:2px 6px;font-size:8px', title: 'Não mostrar mais esta diferença', onclick: () => marcarVista(x) }, 'JÁ VI'))),
      el('div', { class: 'v ' + (x.valor >= 0 ? 'hp' : 'dmg') }, brlSinal(x.valor)))), xs.length > 60 ? el('p', { class: 'empty' }, '… e mais ' + (xs.length - 60)) : null) : null);
  const nota = (t) => el('p', { class: 'muted', style: 'font-size:10px;margin-top:6px' }, t);
  $('conf-res').replaceChildren(...[
    el('div', { class: 'alerta' + (ok ? ' ok' : '') }, ok
      ? '✔ TUDO CONFERE: ' + (r.casados.length + r.grupos.length) + ' lançamentos batem.'
      : '⚠ ' + (r.casados.length + r.grupos.length) + ' batem · ' + r.soExtrato.length + ' só no extrato · ' + r.soApp.length + ' só no app' + (!saldoOk ? ' · saldo difere em ' + brl(difSaldo) : '')),
    r.extrapola ? el('p', { class: 'dmg', style: 'font-size:10px;margin-top:8px' }, '⚠ O extrato vai até ' + dBR(EXT.fim) + ', mas esta conta foi sincronizada em ' + dBR(r.sync) + '. Lançamentos depois disso ainda não chegaram ao app.') : null,
    el('table', { class: 'conf-tab' }, el('tr', {}, el('th', {}, ''), el('th', {}, 'EXTRATO'), el('th', {}, 'APP')),
      linha('ENTRADAS', brl(r.ext.entradas), brl(r.noApp.entradas), 'hp'), linha('SAÍDAS', brl(-r.ext.saidas), brl(-r.noApp.saidas), 'dmg'),
      linha('LANÇAMENTOS', String(EXT.lanc.length), String(r.app.length)),
      r.saldoExt && r.saldoApp != null ? linha('SALDO EM ' + dBR(r.saldoExt.data), brl(r.saldoExt.valor), brl(r.saldoApp), saldoOk ? 'hp' : 'dmg') : null),
    !r.saldoExt ? nota(EXT.cartao ? 'Extrato de cartão: a conferência é dos lançamentos (sem saldo).' : 'O arquivo não traz o saldo final; a conferência é só dos lançamentos.') : null,
    bloco('SÓ NO EXTRATO (faltam no app)', r.soExtrato, 'dmg'),
    bloco('SÓ NO APP (não estão no extrato)', r.soApp, 'xp'),
    r.grupos.length ? nota(r.grupos.length + ' lançamento(s) batem pela soma de 2 ou 3 do outro lado (ex.: um PIX e a tarifa juntos).') : null,
    r.jaVistas ? nota(r.jaVistas + ' diferença(s) marcada(s) como "já vi" não aparecem.') : null,
    r.casados.some((x) => x.dias) ? nota(r.casados.filter((x) => x.dias).length + ' lançamentos batem com até 3 dias de diferença na data (comum perto da meia-noite ou em fins de semana).') : null,
  ].filter(Boolean));
}
function salvarConferencia() {
  if (!RES) return;
  const ant = MEM.conf[RES.conta.id] || {};
  MEM.conf[RES.conta.id] = { em: hojeBR(), ini: EXT.ini, fim: EXT.fim, casados: RES.casados.length + RES.grupos.length, soExtrato: RES.soExtrato.length, soApp: RES.soApp.length, difSaldo: difSaldoDe(RES), cartao: !!EXT.cartao, vistas: ant.vistas || [] };
  guardar('conf');
  fecharModal('modal-conf'); renderConferencias(); renderAlertas();
  toast('PERGAMINHO CONFERIDO', RES.conta.nome + ' · ' + dBR(EXT.ini) + ' a ' + dBR(EXT.fim), '📄');
}

const syncDaConta = (c) => { const it = S.data && (S.data.itens || []).find((i) => i.id4 === c.item); return it && it.at ? it.at : null; };
function renderConferencias() {
  const box = $('conf'); box.replaceChildren();
  const conf = MEM.conf, hoje = hojeBR();
  const cs = contasBanco().filter(doGrupo).filter((c) => c.saldo || S.data.tx.some(daConta(c)))
    .concat(contasCartao().filter(doGrupo).filter((c) => conf[c.id]));
  if (!cs.length) { box.append(el('p', { class: 'empty' }, 'Nenhuma conta neste grupo.')); return; }
  for (const c of cs) {
    const k = conf[c.id] && conf[c.id].em ? conf[c.id] : null, at = syncDaConta(c), dias = k ? difDias(hoje, k.em) : null;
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
  const conf = MEM.conf;
  if (!Object.keys(conf).length || !S.data) return [];
  const hoje = hojeBR();
  if (!Object.values(conf).some((k) => k.em)) return [];
  return contasBanco().filter(doGrupo).filter((c) => S.data.tx.some((t) => t.contaId === c.id && t.data > somaDias(hoje, -60)))
    .filter((c) => !conf[c.id] || !conf[c.id].em || difDias(hoje, conf[c.id].em) > 35);
}

// eventos
$('btn-conf').onclick = () => { if (!S.data) { toast('SEM DADOS', 'Espere a primeira leitura terminar.', '⏳'); return; } abrindoFora(); $('conf-file').value = ''; $('conf-file').click(); };
$('conf-file').onchange = async (e) => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  if (f.size > 5 * 1024 * 1024) { toast('ARQUIVO GRANDE DEMAIS', 'Exporte um período menor (até 5 MB).', '✖'); return; }
  try { abrirConferencia(lerExtrato(f.name, await f.arrayBuffer())); }
  catch (err) { toast('NÃO CONSEGUI LER', err.message, '✖'); }
};
$('conf-conta').onchange = mostrarConferencia;
$('conf-salvar').onclick = salvarConferencia;
$('conf-fechar').onclick = () => fecharModal('modal-conf');
