/* Coin Quest — Leitura do Open Finance pela API da Pluggy.
 * baixar() traz os dados crus (só o necessário) e guarda no aparelho; derivar() classifica tudo localmente.
 * Assim uma regra nova vale na hora, sem baixar nada, e as leituras seguintes trazem só os lançamentos novos. */
'use strict';

// ---------------- Pluggy
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prog = (p) => { $('progress').style.width = Math.round(p * 100) + '%'; };
const itemIds = () => String(cfg().items || '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
const VERSAO_RAW = 2;
const DIAS_COMPLETA = 7;   // uma leitura completa por semana; nas outras, só os lançamentos recentes
const DIAS_REVER = 10;     // lançamentos dos últimos dias são baixados de novo (pendentes viram lançados)

// fetch com tempo limite de 30 s e até 3 novas tentativas em 429/5xx/queda de rede
async function req(url, init, tent = 0) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 30e3);
  try {
    const r = await fetch(url, Object.assign({}, init, { signal: ac.signal }));
    if ((r.status === 429 || r.status >= 500) && tent < 3) {
      const ra = Number(r.headers.get('Retry-After'));
      await sleep(Math.min(60, ra > 0 ? ra : 2 ** tent) * 1000);
      return req(url, init, tent + 1);
    }
    return r;
  } catch (e) {
    if (tent < 3) { await sleep(2 ** tent * 1000); return req(url, init, tent + 1); }
    const err = new Error(e.name === 'AbortError' ? 'A Pluggy demorou demais para responder.' : 'Sem conexão com a internet.');
    err.rede = true; throw err;
  } finally { clearTimeout(t); }
}

let apiKey = null, apiKeyAt = 0;
async function autenticar() {
  const c = cfg();
  const r = await req(API + '/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: c.clientId, clientSecret: c.clientSecret }) });
  if (!r.ok) {
    const e = new Error(r.status === 401 || r.status === 403 ? 'Chaves da Pluggy recusadas. Confira o Client Secret em ⚙.' : 'Falha ao autenticar na Pluggy (' + r.status + ').');
    e.chave = r.status === 401 || r.status === 403; throw e;
  }
  apiKey = (await r.json()).apiKey; apiKeyAt = Date.now();
}
async function api(path, repetiu) {
  if (!apiKey || Date.now() - apiKeyAt > 90 * 60e3) await autenticar();
  const r = await req(API + path, { headers: { 'X-API-KEY': apiKey } });
  if (r.status === 401 && !repetiu) { apiKey = null; return api(path, true); } // chave de acesso vencida: renova uma vez
  if (!r.ok) {
    let corpo = {}; try { corpo = await r.json(); } catch (x) {}
    const e = new Error('Pluggy respondeu ' + r.status + ' em ' + path.split('?')[0]); e.status = r.status; e.code = corpo.codeDescription; throw e;
  }
  return r.status === 204 ? null : r.json();
}

// executa fn em cada item com até n ao mesmo tempo
async function emParalelo(itens, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => { while (i < itens.length) { const k = i++; await fn(itens[k], k); } }));
}

// só os campos que a classificação usa (o resto da resposta da Pluggy não é guardado)
function enxugar(t) {
  const doc = (lado) => { const d = lado && lado.documentNumber; const v = digitos(d && typeof d === 'object' ? d.value : d); return v ? { documentNumber: v } : undefined; };
  const pd = t.paymentData || {}, cc = t.creditCardMetadata || {};
  const r = { id: String(t.id), date: t.date, description: t.description || '', amount: t.amount, type: t.type, category: t.category || '', status: t.status };
  if (t.amountInAccountCurrency != null && t.amountInAccountCurrency !== t.amount) r.amountInAccountCurrency = t.amountInAccountCurrency;
  const payer = doc(pd.payer), receiver = doc(pd.receiver);
  if (payer || receiver) r.paymentData = { payer, receiver };
  if (cc.installmentNumber || cc.purchaseDate) r.creditCardMetadata = { installmentNumber: cc.installmentNumber, totalInstallments: cc.totalInstallments, purchaseDate: cc.purchaseDate };
  return r;
}
const chaveConta = (x) => [digitos(x.taxNumber), x.type, x.subtype, digitos(x.number), norm(x.name)].join('|');

// ---------------- download: modo 'completa' (tudo) ou 'recente' (só lançamentos desde a última data − 10 dias)
async function baixar(R0, modo, onStep) {
  const ids = itemIds(), hoje = hojeBR();
  const R = { v: VERSAO_RAW, at: new Date().toISOString(), atCompleta: modo === 'completa' ? new Date().toISOString() : R0.atCompleta,
    ids, itens: [], contas: [], proprios: { nomes: [], docs: [] }, tx: {}, bills: {}, inv: [], avisos: [], falhas: [] };
  const vistas = new Set(), docs = new Set();
  let passo = 0; const total = ids.length * 3 + 1;
  const daAnterior = (id4) => R0 && R0.v === VERSAO_RAW ? { item: R0.itens.find((i) => i.id4 === id4), contas: R0.contas.filter((c) => c.item === id4) } : null;
  // 1) conexões, contas e titular
  const porItem = [];
  for (const [n, id] of ids.entries()) {
    const id4 = id.slice(-4);
    try {
      const it = await api('/items/' + id);
      const acc = ((await api('/accounts?itemId=' + id)) || {}).results || [];
      const tamDocs = new Set(acc.map((x) => digitos(x.taxNumber).length).filter(Boolean));
      let pessoa = tamDocs.has(14) ? 'PJ' : tamDocs.has(11) ? 'PF' : null;
      let idt = {}; try { idt = (await api('/identity?itemId=' + id)) || {}; } catch (e) { if (e.chave || e.rede) throw e; }
      if (!pessoa) pessoa = (String(idt.documentType || '').toUpperCase() === 'CNPJ' || idt.companyName) ? 'PJ' : 'PF';
      for (const [nome, k] of [[idt.fullName, 2], [idt.socialName, 2], [idt.companyName, 3]]) { const p = norm(nome).split(' ').filter(Boolean); if (p.length >= k) R.proprios.nomes.push(p.slice(0, k).join(' ')); }
      const novas = acc.filter((x) => !vistas.has(chaveConta(x)));
      if (novas.length < acc.length) R.avisos.push('Conexão ' + (n + 1) + ' repete contas de outra; lidas uma vez só.');
      for (const x of novas) { vistas.add(chaveConta(x)); const d = digitos(x.taxNumber); if (d) docs.add(d); }
      const contas = novas.map((x) => {
        const num = String(x.number || '').replace(/[^0-9a-zA-Z]/g, ''), cd = x.creditData || {};
        return { id: x.id, item: id4, pessoa, type: x.type, nome: (x.name || x.marketingName || 'Conta') + (num ? ' ···' + num.slice(-4) : ''), numd: digitos(x.number).slice(-8),
          saldo: Math.round((x.balance || 0) * 100) / 100, cd: x.type === 'CREDIT' ? { limite: cd.creditLimit, disponivel: cd.availableCreditLimit, vence: cd.balanceDueDate, minimo: cd.minimumPayment } : undefined };
      });
      R.contas.push(...contas);
      R.itens.push({ id4, nome: it.connector && it.connector.name, status: it.status, exec: it.executionStatus, at: it.lastUpdatedAt, prox: it.nextAutoSyncAt, pessoa, contas: contas.length });
      porItem.push({ id, id4, contas });
    } catch (e) {
      if (e.chave || e.rede) throw e;
      // a conexão falhou: mantém o que se sabia dela (contas, lançamentos, faturas, investimentos)
      const ant = daAnterior(id4);
      R.falhas.push(id4);
      R.avisos.push('Conexão ' + (n + 1) + ' (···' + id4 + ') não respondeu: ' + e.message + (ant && ant.item ? ' Mostrando os dados da leitura anterior.' : ''));
      if (ant && ant.item) {
        R.itens.push(Object.assign({}, ant.item, { falhou: true }));
        for (const c of ant.contas) { if (vistas.has(c.id)) continue; vistas.add(c.id); R.contas.push(c); R.tx[c.id] = R0.tx[c.id] || []; if (R0.bills[c.id]) R.bills[c.id] = R0.bills[c.id]; }
        R.inv.push(...R0.inv.filter((v) => v.item === id4));
      }
    }
    onStep(++passo / total);
  }
  if (!R.itens.length) throw new Error('Nenhuma conexão pôde ser lida. ' + R.avisos.join(' '));
  R.proprios.docs = [...docs].concat(R0 && R0.proprios ? R0.proprios.docs.filter((d) => !docs.has(d)) : []);
  if (!R.proprios.nomes.length && R0 && R0.proprios) R.proprios.nomes = R0.proprios.nomes;
  // 2) lançamentos (até 3 contas ao mesmo tempo); se uma conta falhar, usa os lançamentos guardados dela
  const contas = porItem.flatMap((p) => p.contas);
  await emParalelo(contas, 3, async (c) => {
    const velhos = R0 && R0.tx && R0.tx[c.id];
    let desde = null;
    if (modo === 'recente' && velhos && velhos.length) {
      const ult = velhos.reduce((m, t) => { const d = dataBR(t.date); return d && d > m ? d : m; }, '');
      if (ult) desde = somaDias(ult, -DIAS_REVER);
    }
    try {
      const novos = []; let next = '/v2/transactions?accountId=' + c.id + (desde ? '&dateFrom=' + desde : ''), pag = 0; const vistos = new Set();
      while (next) {
        if (++pag > 200) { R.avisos.push(c.nome + ': mais de 200 páginas; o restante ficou de fora.'); break; }
        const pg = (await api(next)) || {};
        for (const t of pg.results || []) novos.push(enxugar(t));
        let nx = pg.next ? String(pg.next) : null;
        if (nx) {
          nx = nx.replace(API, '');
          nx = nx.startsWith('/') ? nx : nx.startsWith('?') ? '/v2/transactions' + nx : '/v2/transactions?accountId=' + c.id + '&after=' + encodeURIComponent(nx);
          if (vistos.has(nx)) nx = null; else vistos.add(nx);
        }
        next = nx;
      }
      // junta: o que é anterior à janela fica como estava; a janela inteira vem nova
      R.tx[c.id] = desde ? velhos.filter((t) => (dataBR(t.date) || '') < desde).concat(novos) : novos;
    } catch (e) {
      if (e.chave) throw e;
      R.tx[c.id] = velhos || [];
      R.falhas.push(c.id);
      R.avisos.push(c.nome + ': ' + e.message + (velhos && velhos.length ? ' Mostrando os ' + velhos.length + ' lançamentos da leitura anterior.' : ''));
    }
    onStep(Math.min(0.9, ++passo / total));
  });
  // 3) faturas dos cartões e investimentos
  for (const { id, id4, contas: cs } of porItem) {
    for (const c of cs.filter((x) => x.type === 'CREDIT')) {
      try {
        R.bills[c.id] = (((await api('/bills?accountId=' + c.id)) || {}).results || [])
          .filter((b) => b.dueDate && b.dueDate.slice(0, 10) >= somaDias(hoje, -45))
          .map((b) => ({ id: b.id, due: b.dueDate.slice(0, 10), total: Math.round((b.totalAmount || 0) * 100) / 100, minimo: b.minimumPaymentAmount }));
      } catch (e) {
        if (e.chave) throw e;
        R.bills[c.id] = (R0 && R0.bills && R0.bills[c.id]) || [];
        R.falhas.push('bills:' + c.id); R.avisos.push('Não consegui ler as faturas de ' + c.nome + '; usando as da leitura anterior.');
      }
    }
    try {
      for (const v of (((await api('/investments?itemId=' + id + '&pageSize=500')) || {}).results || [])) {
        if (!(Math.abs(v.balance || 0) > 0) || v.status === 'TOTAL_WITHDRAWAL') continue; // resgatado ou zerado
        R.inv.push({ item: id4, chave: [v.code || v.isin || norm(v.name), v.type, Math.round((v.balance || 0) * 100)].join('|'), nome: v.name || v.type || 'Investimento', tipo: v.subtype || v.type, saldo: v.balance || 0, taxa12: v.lastTwelveMonthsRate, vence: v.dueDate });
      }
    } catch (e) {
      if (e.chave) throw e;
      R.inv.push(...((R0 && R0.inv) || []).filter((v) => v.item === id4));
      R.falhas.push('inv:' + id4); R.avisos.push('Não consegui ler os investimentos de uma conexão; usando os da leitura anterior.');
    }
    onStep(Math.min(0.97, ++passo / total));
  }
  onStep(1);
  return R;
}

// ---------------- classificação local de tudo o que está guardado
function derivar(R, opc) {
  const c = Object.assign({}, cfg(), opc || {}), hoje = hojeBR();
  const regras = compilar(regrasPessoais(c.rules)).concat(compilar(REGRAS_PADRAO));
  const contrib = String(c.contrib || '').split(',').filter((n) => norm(n)).map(padrao);
  const proprios = { nomes: R.proprios.nomes, docs: new Set(R.proprios.docs), pads: R.proprios.nomes.map(padrao) };
  const pessoaDe = new Map(R.itens.map((i) => [i.id4, i.pessoa]));
  let ls = [];
  for (const conta of R.contas) {
    for (const t of R.tx[conta.id] || []) {
      const data = dataBR(t.date); if (!data) continue;
      const [natureza, valor, tipoMov] = classificar(t, conta);
      const [cat, evid, motivo] = categorizar(t, natureza, tipoMov, regras, proprios, contrib);
      const cc = t.creditCardMetadata || {};
      ls.push({ id: t.id, data, desc: t.description || '', conta: conta.nome, contaId: conta.id, pessoa: conta.pessoa || pessoaDe.get(conta.item) || 'PF', cartao: conta.type === 'CREDIT',
        natureza, valor: Math.round(valor * 100) / 100, cat, evid, motivo, pluggy: t.category || '', pend: t.status === 'PENDING', tipoMov,
        parcela: cc.installmentNumber && cc.totalInstallments ? cc.installmentNumber + '/' + cc.totalInstallments : '', compra: cc.purchaseDate ? cc.purchaseDate.slice(0, 10) : '' });
    }
  }
  ls = removerPendentesDuplicadas(ls);
  parearTransferencias(ls);
  for (const t of ls) { delete t.evid; t.cat0 = t.cat; }
  const D = { at: R.at, atCompleta: R.atCompleta, itens: R.itens, avisos: R.avisos, falhas: R.falhas, tx: ls, contas: [], faturas: [], inv: [] };
  aplicarAjustes(D);
  // contas e cartões (cartões que dividem o mesmo limite e saldo aparecem uma vez só)
  const comMov = new Set(ls.map((t) => t.contaId)), cartoes = new Map();
  for (const x of R.contas) {
    if (x.type !== 'CREDIT') {
      if (x.saldo === 0 && !comMov.has(x.id)) continue;
      D.contas.push({ id: x.id, nome: x.nome, tipo: 'BANK', pessoa: x.pessoa, saldo: x.saldo, item: x.item, numd: x.numd });
      continue;
    }
    const k = [x.item, x.cd.limite, x.cd.disponivel, x.saldo].join('|');
    if (cartoes.has(k)) { const g = cartoes.get(k); g.nome += ' + ' + x.nome; g.ids.push(x.id); continue; }
    const linha = { id: x.id, ids: [x.id], nome: x.nome, tipo: 'CREDIT', pessoa: x.pessoa, saldo: x.saldo, limite: x.cd.limite, disponivel: x.cd.disponivel, item: x.item, cd: x.cd, numd: x.numd };
    cartoes.set(k, linha); D.contas.push(linha);
  }
  // faturas: fechadas (do banco) ou a aberta estimada; marca como paga quando há pagamento no cartão que cubra o valor
  const vistas = new Set();
  for (const g of cartoes.values()) {
    // cada pagamento quita uma fatura só: as faturas são atendidas da mais antiga para a mais nova
    const pagamentos = ls.filter((t) => g.ids.includes(t.contaId) && t.tipoMov === 'pagamento_fatura').sort((a, b) => a.data.localeCompare(b.data)).map((t) => ({ data: t.data, resta: t.valor }));
    const contaNome = (id) => (R.contas.find((x) => x.id === id) || g).nome;
    const bills = [];
    for (const id of g.ids) for (const b of R.bills[id] || []) {
      const kb = b.id || [g.item, b.due, b.total].join('|'); if (vistas.has(kb)) continue; vistas.add(kb);
      bills.push(Object.assign({ conta: id }, b));
    }
    let temFechada = false;
    for (const b of bills.sort((x, y) => x.due.localeCompare(y.due))) {
      let falta = b.total;
      for (const p of pagamentos) {
        if (falta <= b.total * 0.02) break;
        if (p.resta <= 0 || p.data < somaDias(b.due, -15) || p.data > somaDias(b.due, 5)) continue; // entre o fechamento (~10 dias antes) e logo após o vencimento
        const usa = Math.min(p.resta, falta); p.resta -= usa; falta -= usa;
      }
      const paga = b.total > 0 && falta <= b.total * 0.02;
      if (b.due < hoje && !paga) continue; // vencida e sem pagamento identificado: o saldo da conta já diz se saiu
      if (b.due >= hoje) temFechada = true;
      D.faturas.push({ nome: 'Fatura ' + contaNome(b.conta), pessoa: g.pessoa, data: b.due, valor: b.total, minimo: b.minimo, paga, contaId: b.conta });
    }
    if (!temFechada && g.saldo > 0) {
      let d = g.cd.vence ? g.cd.vence.slice(0, 10) : hoje; while (d < hoje) d = somaMeses(d, 1);
      D.faturas.push({ nome: 'Fatura ' + g.nome, pessoa: g.pessoa, data: d, valor: g.saldo, minimo: g.cd.minimo, est: true, contaId: g.id });
    }
  }
  for (const p of parcelasFuturas(ls)) if (p.data >= hoje) D.faturas.push(p);
  // investimentos: o mesmo papel pode vir por duas conexões; dentro da mesma conexão, cada posição conta
  const invVistos = new Map();
  for (const v of R.inv) {
    const pessoa = pessoaDe.get(v.item) || 'PF', k = pessoa + '|' + v.chave;
    if (invVistos.has(k) && invVistos.get(k) !== v.item) continue; invVistos.set(k, v.item);
    D.inv.push(Object.assign({ pessoa }, v));
  }
  return D;
}

// ---------------- sincronização
// Leitura rápida: se nenhuma conexão sincronizou desde a última vez, não baixa mais nada.
async function nadaMudou(R) {
  try {
    const novos = [];
    for (const [n, id] of itemIds().entries()) {
      const it = await api('/items/' + id);
      const velho = R.itens.find((i) => i.id4 === id.slice(-4));
      if (!velho || velho.falhou || velho.at !== it.lastUpdatedAt || it.status === 'UPDATING') return false;
      novos.push(Object.assign({}, velho, { status: it.status, exec: it.executionStatus, prox: it.nextAutoSyncAt }));
      prog(0.1 + 0.8 * (n + 1) / itemIds().length);
    }
    R.itens = novos; R.at = new Date().toISOString();
    return true;
  } catch (e) {
    if (e.chave || e.rede) throw e;
    return false; // uma conexão sumiu ou deu erro: a leitura normal sabe lidar
  }
}

function aplicarDados() {
  S.data = MEM.raw ? derivar(MEM.raw) : null;
  if (S.data) renderTudo(); else statusSave();
}

async function sincronizar(completa) {
  if (S.syncing) { S.pendente = true; return; } // pedido durante uma leitura: lê de novo ao terminar
  const c = cfg();
  if (!c.clientId || !c.clientSecret || !itemIds().length) { abrirCfg(); return; }
  S.syncing = true; prog(0.02); statusTxt('CONSULTANDO OS BANCOS…');
  try {
    const R0 = MEM.raw && MEM.raw.v === VERSAO_RAW ? MEM.raw : null;
    const mesmasConexoes = R0 && JSON.stringify(R0.ids) === JSON.stringify(itemIds());
    const velha = !R0 || !R0.atCompleta || Date.now() - Date.parse(R0.atCompleta) > DIAS_COMPLETA * 864e5;
    let R, rapida = false;
    if (!completa && mesmasConexoes && !velha && await nadaMudou(R0)) { R = R0; rapida = true; }
    else {
      statusTxt('CARREGANDO LOOT…');
      R = await baixar(R0, completa || !mesmasConexoes || velha ? 'completa' : 'recente', (p) => prog(0.05 + 0.95 * p));
    }
    MEM.raw = R; await guardar('raw');
    S.data = derivar(R); ultimaLeitura = Date.now();
    if (!R.falhas.length) registrarPatrimonio(S.data); // com conexão faltando, o total do dia sairia errado
    agendarAlertas(S.data);
    prog(1); setTimeout(() => prog(0), 500);
    renderTudo();
    if (!rapida) toast('SAVE CARREGADO', S.data.tx.length + ' itens em ' + S.data.contas.length + ' contas.', '💾');
  } catch (e) {
    (e.rede ? console.warn : console.error)(e.message); prog(0);
    toast(e.rede ? 'SEM CONEXÃO' : 'ERRO NA MISSÃO', e.message || 'Falha de rede.', e.rede ? '📡' : '💀');
    if (e.chave) abrirCfg();
  } finally {
    S.syncing = false; statusSave();
    if (S.pendente) { S.pendente = false; sincronizar(); }
  }
}
