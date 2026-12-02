/* Coin Quest — Leitura do Open Finance pela API da Pluggy e sincronização */
'use strict';

// ---------------- Pluggy
let apiKey = null, apiKeyAt = 0;
async function api(path, opts = {}) {
  const c = cfg();
  if (!apiKey || Date.now() - apiKeyAt > 90 * 60e3) {
    const r = await fetch(API + '/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: c.clientId, clientSecret: c.clientSecret }) });
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Chaves da Pluggy recusadas. Confira em ⚙.' : 'Falha ao autenticar na Pluggy (' + r.status + ').');
    apiKey = (await r.json()).apiKey; apiKeyAt = Date.now();
  }
  const r = await fetch(API + path, { method: opts.method || 'GET', headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!r.ok) {
    let corpo = {}; try { corpo = await r.json(); } catch (x) {}
    const e = new Error('Pluggy respondeu ' + r.status + ' em ' + path.split('?')[0]); e.status = r.status; e.code = corpo.codeDescription; throw e;
  }
  return r.status === 204 ? null : r.json();
}
const itemIds = () => String(cfg().items || '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prog = (p) => { $('progress').style.width = Math.round(p * 100) + '%'; };

async function lerTudo(onStep) {
  const c = cfg();
  const regras = compilar(regrasPessoais(c.rules)).concat(compilar(REGRAS_PADRAO));
  const contrib = String(c.contrib || '').split(',').filter((n) => norm(n)).map(padrao);
  const ids = itemIds(); const hoje = hojeBR();
  const out = { at: new Date().toISOString(), itens: [], contas: [], tx: [], inv: [], faturas: [], avisos: [] };
  const proprios = { nomes: [], docs: new Set() };
  const vistas = new Map(); const porItem = [];
  let passo = 0; const total = ids.length * 3 + 1;
  // 1) conexões, contas e titular
  for (const [n, id] of ids.entries()) {
    try {
      const it = await api('/items/' + id);
      const acc = (await api('/accounts?itemId=' + id)).results || [];
      const docs = new Set(acc.map((c) => digitos(c.taxNumber).length).filter(Boolean));
      let pessoa = docs.has(14) ? 'PJ' : docs.has(11) ? 'PF' : null;
      let idt = {}; try { idt = await api('/identity?itemId=' + id); } catch (e) {}
      if (!pessoa) pessoa = (String(idt.documentType || '').toUpperCase() === 'CNPJ' || idt.companyName) ? 'PJ' : 'PF';
      for (const [nome, k] of [[idt.fullName, 2], [idt.socialName, 2], [idt.companyName, 3]]) { const p = norm(nome).split(' ').filter(Boolean); if (p.length >= k) proprios.nomes.push(p.slice(0, k).join(' ')); }
      const chave = (c) => [digitos(c.taxNumber), c.type, c.subtype, digitos(c.number), norm(c.name)].join('|');
      const novas = acc.filter((c) => !vistas.has(chave(c)));
      if (novas.length < acc.length) out.avisos.push('Conexão ' + (n + 1) + ' repete contas de outra; lidas uma vez só.');
      for (const c of novas) { vistas.set(chave(c), n); const d = digitos(c.taxNumber); if (d) proprios.docs.add(d); }
      porItem.push({ id, pessoa, contas: novas });
      out.itens.push({ id4: id.slice(-4), nome: it.connector && it.connector.name, status: it.status, exec: it.executionStatus, at: it.lastUpdatedAt, prox: it.nextAutoSyncAt, pessoa, contas: novas.length });
    } catch (e) {
      if (e.status === 401 || e.status === 403) throw e;
      out.avisos.push('Conexão ' + (n + 1) + ' (···' + id.slice(-4) + ') ficou de fora: ' + e.message);
    }
    onStep(++passo / total);
  }
  if (!porItem.length) throw new Error('Nenhuma conexão pôde ser lida. ' + out.avisos.join(' '));
  // 2) transações
  let ls = [];
  for (const { id, pessoa, contas } of porItem) {
    for (const c of contas) {
      const num = String(c.number || '').replace(/[^0-9a-zA-Z]/g, '');
      const nome = (c.name || c.marketingName || 'Conta') + (num ? ' ···' + num.slice(-4) : '');
      c._nome = nome;
      let next = '/v2/transactions?accountId=' + c.id, guard = 0; const vistos = new Set();
      while (next && guard++ < 200) {
        const pg = await api(next.startsWith('/v2') ? next : next.startsWith('?') ? '/v2/transactions' + next : next.startsWith('/') ? next : '/v2/transactions?accountId=' + c.id + '&after=' + encodeURIComponent(next));
        for (const t of pg.results || []) {
          const [natureza, valor, tipoMov] = classificar(t, c);
          const [cat, evid] = categorizar(t, natureza, tipoMov, regras, proprios, contrib);
          const cc = t.creditCardMetadata || {};
          ls.push({ id: String(t.id), data: dataBR(t.date), desc: t.description || '', conta: nome, contaId: c.id, pessoa, cartao: c.type === 'CREDIT', natureza, valor: Math.round(valor * 100) / 100, cat, evid, pend: t.status === 'PENDING', parcela: cc.installmentNumber && cc.totalInstallments ? cc.installmentNumber + '/' + cc.totalInstallments : '' });
        }
        next = pg.next ? String(pg.next) : null;
        if (next && vistos.has(next)) break; if (next) vistos.add(next);
      }
    }
    onStep(++passo / total);
  }
  ls = removerPendentesDuplicadas(ls);
  parearTransferencias(ls);
  for (const x of ls) delete x.evid;
  out.tx = ls;
  // 3) posição: contas, cartões, faturas, parcelas e investimentos
  const comMov = new Set(ls.map((x) => x.contaId)); const cartoes = new Map(); const invVistos = new Set();
  for (const { id, pessoa, contas } of porItem) {
    for (const c of contas) {
      const saldo = Math.round((c.balance || 0) * 100) / 100;
      if (c.type !== 'CREDIT') {
        if (saldo === 0 && !comMov.has(c.id)) continue;
        const bd = c.bankData || {};
        out.contas.push({ id: c.id, nome: c._nome, tipo: 'BANK', pessoa, saldo, cheque: bd.overdraftContractedLimit || null });
        continue;
      }
      const cd = c.creditData || {};
      const k = [id, cd.creditLimit, cd.availableCreditLimit, saldo].join('|');
      const primeiro = !cartoes.has(k);
      if (primeiro) { const linha = { id: c.id, nome: c._nome, tipo: 'CREDIT', pessoa, saldo, limite: cd.creditLimit, disponivel: cd.availableCreditLimit }; cartoes.set(k, linha); out.contas.push(linha); }
      else cartoes.get(k).nome += ' + ' + c._nome;
      let bills = []; try { bills = ((await api('/bills?accountId=' + c.id)).results || []).filter((b) => b.dueDate && b.dueDate.slice(0, 10) >= hoje); } catch (e) { out.avisos.push('Não consegui ler as faturas de ' + c._nome + '.'); }
      for (const b of bills) out.faturas.push({ nome: 'Fatura ' + c._nome, pessoa, data: b.dueDate.slice(0, 10), valor: Math.round((b.totalAmount || 0) * 100) / 100, minimo: b.minimumPaymentAmount });
      if (!bills.length && saldo > 0 && primeiro) {
        let d = cd.balanceDueDate ? cd.balanceDueDate.slice(0, 10) : hoje; while (d < hoje) d = somaMeses(d, 1);
        out.faturas.push({ nome: 'Fatura ' + c._nome, pessoa, data: d, valor: saldo, minimo: cd.minimumPayment, est: true });
      }
    }
    try {
      for (const v of (await api('/investments?itemId=' + id + '&pageSize=500')).results || []) {
        const k = [pessoa, v.code || v.isin || norm(v.name), v.type, Math.round((v.balance || 0) * 100)].join('|');
        if (invVistos.has(k)) continue; invVistos.add(k);
        out.inv.push({ nome: v.name || v.type || 'Investimento', tipo: v.subtype || v.type, pessoa, saldo: v.balance || 0, taxa12: v.lastTwelveMonthsRate, vence: v.dueDate, lucro: v.amountProfit });
      }
    } catch (e) { out.avisos.push('Não consegui ler os investimentos de uma conexão.'); }
    onStep(++passo / total);
  }
  for (const p of parcelasFuturas(ls)) if (p.data >= hoje) out.faturas.push(p);
  onStep(1);
  return out;
}

async function sincronizar() {
  if (S.syncing) return;
  const c = cfg();
  if (!c.clientId || !c.clientSecret || !itemIds().length) { abrirCfg(); return; }
  S.syncing = true; prog(0.02); statusTxt('CARREGANDO LOOT…');
  try {
    const dados = await lerTudo((p) => prog(0.05 + 0.95 * p));
    S.data = dados; ultimaLeitura = Date.now();
    if (!store.set(LS.cache, dados)) console.warn('cache cheio');
    prog(1); setTimeout(() => prog(0), 500);
    renderTudo();
    toast('SAVE CARREGADO', dados.tx.length + ' itens em ' + dados.contas.length + ' contas.', '💾');
  } catch (e) {
    console.error(e); prog(0);
    toast('ERRO NA MISSÃO', e.message || 'Falha de rede.', '💀');
    if (e.status === 401 || e.status === 403 || String(e.message).includes('Chaves')) abrirCfg();
  } finally { S.syncing = false; statusSave(); }
}
