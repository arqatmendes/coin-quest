/* Coin Quest — Leitura do Open Finance pela API da Pluggy e sincronização */
'use strict';

// ---------------- Pluggy
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prog = (p) => { $('progress').style.width = Math.round(p * 100) + '%'; };
const itemIds = () => String(cfg().items || '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);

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

// assinatura do que muda a classificação: se mudar, a leitura completa é obrigatória
const assinatura = () => { const c = cfg(); return JSON.stringify([VERSAO_REGRAS, itemIds(), c.rules || '', c.contrib || '']); };

async function lerTudo(onStep, anterior) {
  const c = cfg();
  const regras = compilar(regrasPessoais(c.rules)).concat(compilar(REGRAS_PADRAO));
  const contrib = String(c.contrib || '').split(',').filter((n) => norm(n)).map(padrao);
  const ids = itemIds(); const hoje = hojeBR();
  const out = { at: new Date().toISOString(), sig: assinatura(), itens: [], contas: [], tx: [], inv: [], faturas: [], avisos: [] };
  const proprios = { nomes: [], docs: new Set(), pads: [] };
  const vistas = new Set(); const porItem = [];
  let passo = 0; const total = ids.length * 3 + 1;
  // 1) conexões, contas e titular
  for (const [n, id] of ids.entries()) {
    try {
      const it = await api('/items/' + id);
      const acc = ((await api('/accounts?itemId=' + id)) || {}).results || [];
      const docs = new Set(acc.map((x) => digitos(x.taxNumber).length).filter(Boolean));
      let pessoa = docs.has(14) ? 'PJ' : docs.has(11) ? 'PF' : null;
      let idt = {}; try { idt = (await api('/identity?itemId=' + id)) || {}; } catch (e) { if (e.chave || e.rede) throw e; }
      if (!pessoa) pessoa = (String(idt.documentType || '').toUpperCase() === 'CNPJ' || idt.companyName) ? 'PJ' : 'PF';
      for (const [nome, k] of [[idt.fullName, 2], [idt.socialName, 2], [idt.companyName, 3]]) { const p = norm(nome).split(' ').filter(Boolean); if (p.length >= k) proprios.nomes.push(p.slice(0, k).join(' ')); }
      const chave = (x) => [digitos(x.taxNumber), x.type, x.subtype, digitos(x.number), norm(x.name)].join('|');
      const novas = acc.filter((x) => !vistas.has(chave(x)));
      if (novas.length < acc.length) out.avisos.push('Conexão ' + (n + 1) + ' repete contas de outra; lidas uma vez só.');
      for (const x of novas) { vistas.add(chave(x)); const d = digitos(x.taxNumber); if (d) proprios.docs.add(d); }
      porItem.push({ id, pessoa, contas: novas });
      out.itens.push({ id4: id.slice(-4), nome: it.connector && it.connector.name, status: it.status, exec: it.executionStatus, at: it.lastUpdatedAt, prox: it.nextAutoSyncAt, pessoa, contas: novas.length });
    } catch (e) {
      if (e.chave || e.rede) throw e;
      out.avisos.push('Conexão ' + (n + 1) + ' (···' + id.slice(-4) + ') ficou de fora: ' + e.message);
    }
    onStep(++passo / total);
  }
  if (!porItem.length) throw new Error('Nenhuma conexão pôde ser lida. ' + out.avisos.join(' '));
  proprios.pads = proprios.nomes.map(padrao);
  // 2) transações (até 3 contas ao mesmo tempo); se uma conta falhar, usa o que estava guardado dela
  const contas = []; for (const { pessoa, contas: cs } of porItem) for (const x of cs) contas.push({ x, pessoa });
  const porConta = new Map();
  await emParalelo(contas, 3, async ({ x, pessoa }) => {
    const num = String(x.number || '').replace(/[^0-9a-zA-Z]/g, '');
    const nome = (x.name || x.marketingName || 'Conta') + (num ? ' ···' + num.slice(-4) : '');
    x._nome = nome;
    const ls = [];
    try {
      let next = '/v2/transactions?accountId=' + x.id, pag = 0; const vistos = new Set();
      while (next) {
        if (++pag > 200) { out.avisos.push(nome + ': mais de 200 páginas; o restante ficou de fora.'); break; }
        const pg = (await api(next)) || {};
        for (const t of pg.results || []) {
          const data = dataBR(t.date); if (!data) continue;
          const [natureza, valor, tipoMov] = classificar(t, x);
          const [cat, evid, motivo] = categorizar(t, natureza, tipoMov, regras, proprios, contrib);
          const cc = t.creditCardMetadata || {};
          ls.push({ id: String(t.id), data, desc: t.description || '', conta: nome, contaId: x.id, pessoa, cartao: x.type === 'CREDIT', natureza, valor: Math.round(valor * 100) / 100, cat, evid, motivo, pluggy: t.category || '', pend: t.status === 'PENDING', parcela: cc.installmentNumber && cc.totalInstallments ? cc.installmentNumber + '/' + cc.totalInstallments : '' });
        }
        let nx = pg.next ? String(pg.next) : null;
        if (nx) {
          nx = nx.replace(API, '');
          nx = nx.startsWith('/') ? nx : nx.startsWith('?') ? '/v2/transactions' + nx : '/v2/transactions?accountId=' + x.id + '&after=' + encodeURIComponent(nx);
          if (vistos.has(nx)) nx = null; else vistos.add(nx);
        }
        next = nx;
      }
      porConta.set(x.id, ls);
    } catch (e) {
      if (e.chave) throw e;
      const velhas = anterior && anterior.sig === out.sig ? anterior.tx.filter((t) => t.contaId === x.id) : [];
      porConta.set(x.id, velhas.map((t) => Object.assign({}, t, { cat: t.cat0 || t.cat })));
      out.avisos.push(nome + ': ' + e.message + (velhas.length ? ' Mostrando os ' + velhas.length + ' lançamentos da leitura anterior.' : ''));
    }
    onStep(Math.min(0.9, ++passo / total));
  });
  let ls = contas.flatMap(({ x }) => porConta.get(x.id) || []);
  ls = removerPendentesDuplicadas(ls);
  parearTransferencias(ls);
  for (const t of ls) { delete t.evid; t.cat0 = t.cat; }
  out.tx = ls;
  // 3) posição: contas, cartões, faturas, parcelas e investimentos
  const comMov = new Set(ls.map((t) => t.contaId)); const cartoes = new Map(); const invVistos = new Map(); const faturasVistas = new Set();
  for (const { id, pessoa, contas: cs } of porItem) {
    for (const x of cs) {
      const saldo = Math.round((x.balance || 0) * 100) / 100;
      if (x.type !== 'CREDIT') {
        if (saldo === 0 && !comMov.has(x.id)) continue;
        // item: conexão de origem (hora da sincronização); numd: final do número da conta, para reconhecer o extrato importado
        out.contas.push({ id: x.id, nome: x._nome, tipo: 'BANK', pessoa, saldo, item: id.slice(-4), numd: digitos(x.number).slice(-8) });
        continue;
      }
      const cd = x.creditData || {};
      const k = [id, cd.creditLimit, cd.availableCreditLimit, saldo].join('|');
      const primeiro = !cartoes.has(k);
      if (primeiro) { const linha = { id: x.id, nome: x._nome, tipo: 'CREDIT', pessoa, saldo, limite: cd.creditLimit, disponivel: cd.availableCreditLimit, item: id.slice(-4) }; cartoes.set(k, linha); out.contas.push(linha); }
      else cartoes.get(k).nome += ' + ' + x._nome;
      let bills = [];
      try { bills = (((await api('/bills?accountId=' + x.id)) || {}).results || []).filter((b) => b.dueDate && b.dueDate.slice(0, 10) >= hoje); }
      catch (e) { if (e.chave) throw e; out.avisos.push('Não consegui ler as faturas de ' + x._nome + '.'); }
      for (const b of bills) {
        // a mesma fatura pode vir pelo cartão titular e pelo adicional: conta uma vez só
        const kb = b.id || [id, b.dueDate.slice(0, 10), b.totalAmount].join('|');
        if (faturasVistas.has(kb)) continue; faturasVistas.add(kb);
        out.faturas.push({ nome: 'Fatura ' + x._nome, pessoa, data: b.dueDate.slice(0, 10), valor: Math.round((b.totalAmount || 0) * 100) / 100, minimo: b.minimumPaymentAmount });
      }
      if (!bills.length && saldo > 0 && primeiro) {
        let d = cd.balanceDueDate ? cd.balanceDueDate.slice(0, 10) : hoje; while (d < hoje) d = somaMeses(d, 1);
        out.faturas.push({ nome: 'Fatura ' + x._nome, pessoa, data: d, valor: saldo, minimo: cd.minimumPayment, est: true });
      }
    }
    try {
      for (const v of (((await api('/investments?itemId=' + id + '&pageSize=500')) || {}).results || [])) {
        if (!(Math.abs(v.balance || 0) > 0)) continue; // resgatado ou zerado
        // o mesmo papel pode vir por duas conexões; dentro da mesma conexão, cada posição conta
        const k = [pessoa, v.code || v.isin || norm(v.name), v.type, Math.round((v.balance || 0) * 100)].join('|');
        if (invVistos.has(k) && invVistos.get(k) !== id) continue; invVistos.set(k, id);
        out.inv.push({ nome: v.name || v.type || 'Investimento', tipo: v.subtype || v.type, pessoa, saldo: v.balance || 0, taxa12: v.lastTwelveMonthsRate, vence: v.dueDate });
      }
    } catch (e) { if (e.chave) throw e; out.avisos.push('Não consegui ler os investimentos de uma conexão.'); }
    onStep(Math.min(0.97, ++passo / total));
  }
  for (const p of parcelasFuturas(ls)) if (p.data >= hoje) out.faturas.push(p);
  onStep(1);
  return out;
}

// Leitura inteligente: se nenhuma conexão sincronizou desde a última leitura e as regras não mudaram, não baixa tudo de novo.
async function nadaMudou(D) {
  if (!D || D.sig !== assinatura() || !D.itens || D.itens.length !== itemIds().length) return false;
  if (Date.now() - Date.parse(D.at) > 24 * 3600e3) return false; // ao menos uma leitura completa por dia
  const ids = itemIds(); const novos = [];
  for (const [n, id] of ids.entries()) {
    const it = await api('/items/' + id);
    const velho = D.itens.find((i) => i.id4 === id.slice(-4));
    if (!velho || velho.at !== it.lastUpdatedAt || it.status === 'UPDATING') return false;
    novos.push(Object.assign({}, velho, { status: it.status, exec: it.executionStatus, prox: it.nextAutoSyncAt }));
    prog(0.1 + 0.8 * (n + 1) / ids.length);
  }
  D.itens = novos; D.at = new Date().toISOString();
  return true;
}

async function sincronizar(completa) {
  if (S.syncing) { S.pendente = true; return; } // salvou o ⚙ durante uma leitura: lê de novo ao terminar
  const c = cfg();
  if (!c.clientId || !c.clientSecret || !itemIds().length) { abrirCfg(); return; }
  S.syncing = true; prog(0.02); statusTxt('CONSULTANDO OS BANCOS…');
  try {
    let dados = S.data, rapida = false;
    if (!completa && await nadaMudou(dados)) rapida = true;
    else {
      statusTxt('CARREGANDO LOOT…');
      dados = await lerTudo((p) => prog(0.05 + 0.95 * p), S.data);
    }
    aplicarAjustes(dados);
    S.data = dados; ultimaLeitura = Date.now();
    await salvarCache(dados);
    registrarPatrimonio(dados);
    agendarAlertas(dados);
    prog(1); setTimeout(() => prog(0), 500);
    renderTudo();
    if (!rapida) toast('SAVE CARREGADO', dados.tx.length + ' itens em ' + dados.contas.length + ' contas.', '💾');
  } catch (e) {
    (e.rede ? console.warn : console.error)(e.message); prog(0);
    toast(e.rede ? 'SEM CONEXÃO' : 'ERRO NA MISSÃO', e.message || 'Falha de rede.', e.rede ? '📡' : '💀');
    if (e.chave) abrirCfg();
  } finally {
    S.syncing = false; statusSave();
    if (S.pendente) { S.pendente = false; sincronizar(); }
  }
}
