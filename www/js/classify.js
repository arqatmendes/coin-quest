/* Coin Quest — Classificação das transações (mesmas regras da tarefa diária do painel "Minhas Finanças") */
'use strict';

// ---------------- classificação (mesma lógica da tarefa diária do painel "Minhas Finanças", v2.5)
const norm = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\x00-\x7f]/g, '').toLowerCase().split(/\s+/).filter(Boolean).join(' ');
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const padrao = (p) => new RegExp('(?<![a-z0-9])' + escRe(norm(p)) + '(?![a-z0-9])');
const casa = (d, pads) => pads.some((p) => p.test(d));
const digitos = (v) => String(v || '').replace(/\D/g, '');
const REGRAS_PADRAO = {
  'Salário/Renda': ['c sal p', 'salario', 'pro labore', 'prolabore', 'folha de pagamento'],
  'Rendimentos': ['rendimento', 'rendimentos', 'dividendo', 'dividendos', 'juros sobre capital', 'jcp'],
  'Ignorar (transferência/fatura)': ['pagamento fatura', 'pag fatura', 'pagto fatura', 'fatura cartao', 'pagto cartao', 'pagamento cartao', 'pagamento recebido', 'transf mesma titularidade', 'pagto. por deb em c/c', 'pagto por deb em c/c', 'pagto antecipado', 'cardbankslip'],
  'Ignorar (investimento)': ['aplicacao', 'aplic', 'resgate', 'subscr acoes', 'aquisicao de cotas', 'cotas no fundo', 'cdb', 'tesouro direto', 'lci', 'lca', 'conta remunerada'],
  'Investimento (previdência)': ['previdencia', 'vgbl', 'pgbl', 'brasilprev', 'icatu'],
  'Compras': ['amazon', 'mercadolivre', 'mercado livre', 'shopee', 'shpp', 'magalu', 'aliexpress', 'shein', 'leroy merlin'],
  'Mercado': ['mercado', 'supermercado', 'carrefour', 'pao de acucar', 'assai', 'atacadao', 'hortifruti', 'supermercado extra', 'extra hiper', 'mercado extra'],
  'Alimentação fora': ['ifood', '99food', 'restaurante', 'lanchonete', 'padaria', 'rappi', 'burger', 'pizza', 'pizzaria', 'cafe', 'cafeteria', 'bar'],
  'Impostos/Taxas': ['iof', 'tarifa', 'juros', 'darf', 'das simples', 'pgto das', 'multa', 'tributo', 'imposto', 'iptu', 'ipva'],
  'Moradia': ['aluguel', 'condominio', 'enel', 'light', 'sabesp', 'comgas', 'cemig', 'copel', 'energia', 'agua'],
  'Transporte': ['uber', '99app', '99 pop', '99pop', '99 tecnologia', '99taxi', 'posto', 'combustivel', 'shell', 'ipiranga', 'estacionamento', 'sem parar', 'veloe', 'metro', 'prodata', 'autopass', 'bilhete unico', 'sptrans'],
  'Saúde': ['farmacia', 'drogasil', 'droga raia', 'raia', 'drogaria', 'unimed', 'amil', 'sulamerica', 'sul america', 'plano de saude', 'plano de sa', 'clinica', 'laboratorio', 'hospital'],
  'Seguros': ['seguro', 'seguros', 'allianz', 'porto seg'],
  'Serviços': ['lavanderia', 'lavander', 'cabeleireiro', 'cabeleire', 'barbearia'],
  'Doações': ['doacao', 'unicef', 'greenpeace'],
  'Assinaturas': ['netflix', 'spotify', 'amazon prime', 'disney', 'hbo', 'youtube', 'apple.com', 'google', 'claude', 'claude.ai', 'anthropic', 'chatgpt', 'openai'],
  'Educação': ['escola', 'faculdade', 'curso', 'udemy', 'livraria', 'livros'],
  'Lazer': ['cinema', 'ingresso', 'ingressos', 'sympla', 'show', 'teatro'],
};
const PLUGGY_DESPESA = {
  'Groceries': 'Mercado', 'Digital services': 'Assinaturas', 'Music streaming': 'Assinaturas', 'TV': 'Assinaturas', 'Eating out': 'Alimentação fora', 'Food delivery': 'Alimentação fora',
  'Food and drinks': 'Alimentação fora', 'Shopping': 'Compras', 'Online shopping': 'Compras', 'Clothing': 'Compras', 'Electronics': 'Compras', 'Houseware': 'Compras',
  'Kids and toys': 'Compras', 'Sports goods': 'Compras', 'Office supplies': 'Compras', 'Bicycle': 'Compras', 'Housing': 'Moradia', 'Rent': 'Moradia', 'Electricity': 'Moradia',
  'Utilities': 'Moradia', 'Internet': 'Moradia', 'Telecommunications': 'Moradia', 'Taxi and ride-hailing': 'Transporte', 'Gas stations': 'Transporte', 'Parking': 'Transporte',
  'Tolls and in vehicle payment': 'Transporte', 'Vehicle maintenance': 'Transporte', 'Transportation': 'Transporte', 'Public transportation': 'Transporte',
  'Automotive': 'Transporte', 'Pharmacy': 'Saúde', 'Hospital clinics and labs': 'Saúde', 'Healthcare': 'Saúde', 'Dentist': 'Saúde', 'Wellness and fitness': 'Saúde',
  'Wellness': 'Saúde', 'Insurance': 'Seguros', 'Donations': 'Doações', 'Bookstore': 'Educação', 'Education': 'Educação', 'Tickets': 'Lazer',
  'Cinema, theater and concerts': 'Lazer', 'Leisure': 'Lazer', 'Gaming': 'Lazer', 'Travel': 'Lazer', 'Accomodation': 'Lazer', 'Gambling': 'Lazer',
  'Tax on financial operations': 'Impostos/Taxas', 'Taxes': 'Impostos/Taxas', 'Bank fees': 'Impostos/Taxas', 'Credit card fees': 'Impostos/Taxas',
  'Services': 'Serviços', 'Mutual funds': 'Ignorar (investimento)', 'Investments': 'Ignorar (investimento)', 'Credit card payment': 'Ignorar (transferência/fatura)',
};
const PLUGGY_RECEITA = { 'Proceeds interests and dividends': 'Rendimentos', 'Salary': 'Salário/Renda', 'Mutual funds': 'Ignorar (investimento)', 'Investments': 'Ignorar (investimento)' };
const CONTRIBUICAO = 'Aporte mensal';
const TRANSF_PROPRIA = 'Ignorar (transferência entre suas contas)';
const FATURA = 'Ignorar (transferência/fatura)';
const INVESTIMENTO = 'Ignorar (investimento)';
const SO_RECEITA = ['Salário', 'Rendimentos', 'Aporte mensal', 'Contribuição', 'Reembolso', 'Retirada da empresa', 'Aporte do sócio'];
const comeca = (s, lista) => lista.some((p) => s.startsWith(p));
const compilar = (obj) => Object.entries(obj).filter(([c]) => !c.startsWith('_')).map(([c, ps]) => [c, ps.filter((p) => norm(p)).map(padrao)]);

// regras pessoais do ⚙: JSON {"Categoria": ["palavra", ...]} ou linhas "palavra = Categoria"
// Devolve sempre um objeto NOVO {Categoria: [palavras]}: quem chamar pode alterar sem mexer na origem.
// Tolerante: "Categoria": "palavra" vira ["palavra"]; valores que não são texto são ignorados.
function regrasPessoais(txt) {
  let o = null;
  if (txt && typeof txt === 'object') o = txt;
  else {
    const t = String(txt || '').trim(); if (!t) return {};
    try { const j = JSON.parse(t); if (j && typeof j === 'object' && !Array.isArray(j)) o = j; } catch (e) {}
    if (!o) {
      const r = {};
      for (const l of t.split('\n')) { const i = l.indexOf('='); if (i < 1) continue; const p = l.slice(0, i).trim(), c = l.slice(i + 1).trim(); if (p && c) (r[c] = r[c] || []).push(p); }
      return r;
    }
  }
  const r = {};
  for (const [c, ps] of Object.entries(o)) {
    const lista = (Array.isArray(ps) ? ps : [ps]).filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim());
    if (lista.length) r[c] = lista;
  }
  return r;
}
// erros de digitação nas regras e no orçamento, para avisar antes de salvar
function validarRegras(txt) {
  const t = String(txt || '').trim(); if (!t) return null;
  if (/^[{[]/.test(t)) {
    try { const j = JSON.parse(t); if (!j || typeof j !== 'object' || Array.isArray(j)) return 'O JSON precisa ser um objeto {"Categoria": ["palavra"]}.';
      for (const [c, ps] of Object.entries(j)) if (!(typeof ps === 'string' || (Array.isArray(ps) && ps.every((p) => typeof p === 'string')))) return 'Em "' + c + '", use uma lista de palavras: ["palavra"].';
      return null;
    } catch (e) { return 'JSON inválido: ' + e.message; }
  }
  const ruins = t.split('\n').map((l, i) => [l, i + 1]).filter(([l]) => l.trim() && !/^[^=]+=[^=]+$/.test(l.trim()));
  return ruins.length ? 'Linha ' + ruins[0][1] + ' fora do formato "palavra = Categoria".' : null;
}
function validarOrcamento(txt) {
  const ruins = String(txt || '').split('\n').map((l, i) => [l, i + 1]).filter(([l]) => l.trim() && !/^[^=]+=\s*(R\$\s*)?[\d.,]+\s*$/.test(l.trim()));
  return ruins.length ? 'Orçamento, linha ' + ruins[0][1] + ': use "Categoria = valor".' : null;
}
// categorias que uma regra consegue atribuir a uma entrada ou a uma saída (igual à classificação automática)
const catRegra = (cat, natureza) => cat.startsWith('Ignorar') || (natureza === 'receita' ? comeca(cat, SO_RECEITA) : !comeca(cat, SO_RECEITA) && cat !== 'Outras receitas' && cat !== 'Outros');
// para um item só (ajuste manual) valem também as categorias "de sobra" de cada tipo
const catItem = (cat, natureza) => catRegra(cat, natureza) || cat === (natureza === 'receita' ? 'Outras receitas' : 'Outros');

function classificar(t, conta) {
  const valor = Math.abs(Number(t.amountInAccountCurrency || t.amount || 0));
  if (conta.type === 'CREDIT') {
    const bruto = Number(t.amount || 0);
    if (bruto >= 0) return ['despesa', valor, 'compra'];
    const d = norm(t.description);
    if (t.category === 'Credit card payment' || /(?<![a-z0-9])(pagamento|pagto|pgto|pag)(?![a-z0-9])/.test(d)) return ['receita', valor, 'pagamento_fatura'];
    return ['despesa', -valor, 'estorno'];
  }
  if (t.type === 'CREDIT' || (t.type !== 'DEBIT' && Number(t.amount || 0) > 0)) return ['receita', valor, 'entrada'];
  return ['despesa', valor, 'saida'];
}
function contraparteDoc(t, natureza) {
  const pd = t.paymentData || {}; const lado = natureza === 'receita' ? pd.payer : pd.receiver;
  const doc = (lado || {}).documentNumber;
  return digitos(doc && typeof doc === 'object' ? doc.value : doc);
}
// palavra da regra que casou (para mostrar o motivo da classificação)
const qual = (d, pads) => { const p = pads.find((x) => x.test(d)); return p ? '"' + p.source.replace(/\(\?<?![^)]*\)/g, '').replace(/\\/g, '') + '"' : ''; };
// devolve [categoria, evidência de transferência, motivo]
function categorizar(t, natureza, tipoMov, regras, proprios, contrib) {
  const d = norm(t.description), pluggy = t.category || '';
  if (tipoMov === 'pagamento_fatura') return [FATURA, true, 'pagamento de fatura no cartão'];
  if (natureza === 'receita') {
    for (const [cat, pads] of regras) if (comeca(cat, ['Salário', 'Rendimentos']) && casa(d, pads)) return [cat, false, 'regra ' + qual(d, pads)];
    if (contrib.length && casa(d, contrib)) return [CONTRIBUICAO, false, 'nome do aporte mensal'];
    if (comeca(PLUGGY_RECEITA[pluggy] || '', ['Salário', 'Rendimentos'])) return [PLUGGY_RECEITA[pluggy], false, 'categoria da Pluggy "' + pluggy + '"'];
  }
  const doc = contraparteDoc(t, natureza);
  const porNome = proprios.pads.some((p) => p.test(d)), porDoc = !!(doc && proprios.docs.has(doc)), mesma = pluggy === 'Same person transfer';
  const proprio = porNome || porDoc || mesma;
  for (const [cat, pads] of regras) if (cat.startsWith('Ignorar') && casa(d, pads)) return [cat, proprio || cat === FATURA, 'regra ' + qual(d, pads)];
  if (proprio) return [TRANSF_PROPRIA, true, porDoc ? 'documento de uma conta sua' : porNome ? 'seu nome na descrição' : 'Pluggy: mesma titularidade'];
  for (const [cat, pads] of regras) {
    if (cat.startsWith('Ignorar')) continue;
    if (natureza === 'receita' && !comeca(cat, SO_RECEITA)) continue;
    if (natureza === 'despesa' && comeca(cat, SO_RECEITA)) continue;
    if (casa(d, pads)) return [cat, false, 'regra ' + qual(d, pads)];
  }
  const mapa = natureza === 'receita' ? PLUGGY_RECEITA : PLUGGY_DESPESA;
  if (mapa[pluggy]) return [mapa[pluggy], mapa[pluggy] === FATURA, 'categoria da Pluggy "' + pluggy + '"'];
  return [natureza === 'receita' ? 'Outras receitas' : 'Outros', false, pluggy ? 'sem regra (Pluggy: "' + pluggy + '")' : 'sem regra'];
}
// data em Brasília (UTC−3), como no painel
const dataBR = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t - 3 * 3600e3).toISOString().slice(0, 10) : null; };
const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const somaMeses = (ymd, n) => { const [a, m, d] = ymd.split('-').map(Number); const t = (m - 1) + n; const A = a + Math.floor(t / 12), M = ((t % 12) + 12) % 12 + 1; const ult = new Date(Date.UTC(A, M, 0)).getUTCDate(); return A + '-' + String(M).padStart(2, '0') + '-' + String(Math.min(d, ult)).padStart(2, '0'); };
const difDias = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
const somaDias = (ymd, n) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

function removerPendentesDuplicadas(ls) {
  const post = new Map();
  for (const x of ls) if (!x.pend) { const k = x.contaId + '|' + x.valor + '|' + norm(x.desc); (post.get(k) || post.set(k, []).get(k)).push(x.data); }
  return ls.filter((x) => !x.pend || !(post.get(x.contaId + '|' + x.valor + '|' + norm(x.desc)) || []).some((d) => Math.abs(difDias(d, x.data)) <= 5));
}
function parearTransferencias(ls, dias = 4, minimo = 100) {
  const livres = [INVESTIMENTO, 'Investimento', 'Salário', 'Rendimentos', 'Aporte mensal', 'Contribuição', 'Reembolso'];
  const saidas = ls.filter((x) => x.natureza === 'despesa' && !x.cartao && x.valor >= minimo && !comeca(x.cat, livres));
  const ents = ls.filter((x) => x.natureza === 'receita' && x.valor >= minimo && !comeca(x.cat, livres));
  const porValor = new Map(); for (const e of ents) (porValor.get(e.valor) || porValor.set(e.valor, []).get(e.valor)).push(e);
  saidas.sort((a, b) => (a.evid === b.evid ? 0 : a.evid ? -1 : 1));
  const usados = new Set();
  for (const s of saidas) {
    const cands = (porValor.get(s.valor) || []).filter((e) => !usados.has(e.id) && e.contaId !== s.contaId && (s.evid || e.evid) && Math.abs(difDias(e.data, s.data)) <= dias);
    if (!cands.length) continue;
    const e = cands.reduce((m, c) => (Math.abs(difDias(c.data, s.data)) < Math.abs(difDias(m.data, s.data)) ? c : m));
    usados.add(e.id);
    if (e.cartao) s.cat = e.cat = FATURA;
    else if (s.pessoa === 'PJ' && e.pessoa === 'PF') { s.cat = 'Retirada do sócio'; e.cat = 'Retirada da empresa'; }
    else if (s.pessoa === 'PF' && e.pessoa === 'PJ') { s.cat = 'Aporte na empresa'; e.cat = 'Aporte do sócio'; }
    else s.cat = e.cat = TRANSF_PROPRIA;
    s.motivo = 'par com entrada de mesmo valor em ' + e.conta + ' (' + dBR(e.data) + ')';
    e.motivo = 'par com saída de mesmo valor em ' + s.conta + ' (' + dBR(s.data) + ')';
  }
}
function parcelasFuturas(ls) {
  const g = new Map();
  for (const x of ls) {
    const m = /^(\d+)\/(\d+)$/.exec(x.parcela || ''); if (!m || !x.cartao || x.natureza !== 'despesa') continue;
    const i = +m[1], n = +m[2], k = x.contaId + '|' + norm(x.desc).replace(/\d+/g, '') + '|' + x.valor + '|' + n + '|' + (x.compra || '');
    if (!g.has(k) || i > g.get(k)[0]) g.set(k, [i, x, n]);
  }
  const out = [];
  for (const [i, x, n] of g.values()) for (let k = 1; k <= n - i; k++) out.push({ nome: x.desc, pessoa: x.pessoa, data: somaMeses(x.data, k), valor: x.valor, detalhe: 'parcela ' + (i + k) + '/' + n + ' (estimada)', parcela: true });
  return out;
}

const ICON = { 'Mercado': '🍞', 'Alimentação fora': '🍔', 'Assinaturas': '📜', 'Transporte': '🐎', 'Saúde': '🧪', 'Moradia': '🏰', 'Compras': '🛍', 'Educação': '📚', 'Lazer': '🎮', 'Doações': '🤝', 'Impostos/Taxas': '⚖', 'Seguros': '🛡', 'Serviços': '🔧', 'Transferências': '🔁', 'Rendimentos': '🪙', 'Salário': '💰', 'Outros': '❔', 'Outras receitas': '✨', 'Salário/Renda': '💰', 'Aporte mensal': '💞', 'Serviços domésticos': '🧹', 'Reembolsos': '↩', 'Ajuda à família': '🤝', 'Retirada do sócio': '🏦', 'Retirada da empresa': '🏦', 'Aporte na empresa': '🏦', 'Aporte do sócio': '🏦', 'Investimento (previdência)': '💎', 'Ignorar (transferência entre suas contas)': '🔁', 'Ignorar (transferência/fatura)': '🧾', 'Ignorar (investimento)': '💎' };
const PAL_D = ['#EF4444', '#F59E0B', '#3B82F6', '#A855F7', '#EC4899', '#14B8A6', '#F97316'];
const PAL_R = ['#22C55E', '#FACC15', '#38BDF8', '#A855F7', '#F97316', '#14B8A6', '#EC4899'];
const icone = (cat) => ICON[cat] || (String(cat).startsWith('Investimento') ? '💎' : String(cat).startsWith('Ignorar') ? '·' : '❔');
const VERSAO_REGRAS = '2.5-cq2';
