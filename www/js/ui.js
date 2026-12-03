/* Coin Quest — Desenho das telas: indicadores, gráficos 8-bit e listas */
'use strict';

// ---------------- UI util
function statusTxt(t) { $('sync-status').textContent = t; }
const rel = (d) => { const m = Math.round((Date.now() - d) / 60000); return m < 1 ? 'AGORA' : m < 60 ? 'HÁ ' + m + ' MIN' : m < 1440 ? 'HÁ ' + Math.round(m / 60) + ' H' : 'HÁ ' + Math.round(m / 1440) + ' D'; };
function statusSave() {
  if (!S.data) { statusTxt(S.syncing ? 'CARREGANDO…' : 'SEM DADOS. TOQUE EM ⚙'); return; }
  const its = S.data.itens.filter((i) => i.at);
  const ult = its.length ? Math.min(...its.map((i) => Date.parse(i.at))) : null;
  const erro = S.data.itens.some((i) => i.status && !['UPDATED', 'UPDATING'].includes(i.status)) || (S.data.avisos || []).length > 0;
  statusTxt((ult ? 'BANCOS ' + rel(ult) : 'BANCOS ?') + ' · LIDO ' + rel(Date.parse(S.data.at)) + (erro ? ' · ⚠ VER CONEXÕES' : ''));
  $('sync-status').style.color = erro ? 'var(--accent-dmg)' : 'var(--accent-hp)';
}
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
let toastT;
function toast(t, d, i) { $('toast-t').textContent = t; $('toast-d').textContent = d || ''; $('toast-i').textContent = i || '🪙'; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), 3500); }
const doGrupo = (x) => S.pessoa === 'Tudo' || x.pessoa === S.pessoa;
const INTERNOS = ['Retirada do sócio', 'Retirada da empresa', 'Aporte na empresa', 'Aporte do sócio'];
// fora das somas: 'Ignorar …'; em TUDO, também retiradas e aportes entre PF e PJ
const conta = (t) => !String(t.cat).startsWith('Ignorar') && !(S.pessoa === 'Tudo' && INTERNOS.includes(t.cat));
// investimento (previdência, Gaia…) sai do caixa, mas não é gasto: fica fora de despesas
const ehGasto = (t) => t.natureza === 'despesa' && !String(t.cat).startsWith('Investimento');
const somaMes = (m) => { let r = 0, d = 0; for (const t of S.data.tx) if (t.data.startsWith(m) && doGrupo(t) && conta(t)) { if (t.natureza === 'receita') r += t.valor; else if (ehGasto(t)) d += t.valor; } return { r, d }; };
const corHp = (pct) => (pct >= 50 ? 'var(--accent-hp-bar)' : pct >= 20 ? 'var(--accent-gold)' : 'var(--accent-dmg-bar)');
// faturas que pesam no caixa agora: fechadas ou abertas com vencimento em até 40 dias (parcelas futuras ficam à parte)
const aVencer = (f) => !f.parcela && !f.paga && f.data >= hojeBR();
const faturasProximas = (D, grupo) => { const lim = somaDias(hojeBR(), 40); return D.faturas.filter((f) => (grupo || doGrupo)(f) && aVencer(f) && f.data <= lim); };
const saldoContas = (D, grupo) => D.contas.filter((c) => c.tipo === 'BANK' && (grupo || doGrupo)(c)).reduce((a, c) => a + c.saldo, 0);

// ---------------- render
function renderTudo() {
  const D = S.data; if (!D) { statusSave(); return; }
  const meses = [...new Set(D.tx.map((t) => t.data.slice(0, 7)))].sort().reverse();
  const hoje = hojeBR().slice(0, 7);
  if (!meses.includes(hoje)) meses.unshift(hoje);
  if (!S.mes || !meses.includes(S.mes)) S.mes = meses[0];
  const sel = $('sel-mes'); sel.replaceChildren(...meses.map((m) => new Option(nomeMes(m), m))); sel.value = S.mes;
  renderKpis(); renderAlertas(); renderSaldos(); renderProjecao(); renderPie(); renderOrcamento(); renderDiario(); renderMensal();
  renderRecorrentes(); renderPatrimonio(); renderInv(); renderFuturo(); renderFiltros(); renderTx(); renderConferencias(); renderCon(); statusSave();
}
function txMes() { return S.data.tx.filter((t) => t.data.startsWith(S.mes) && doGrupo(t) && conta(t)); }

function renderKpis() {
  const D = S.data; const tx = txMes();
  const rec = tx.filter((t) => t.natureza === 'receita'), des = tx.filter(ehGasto);
  const { r: R, d: De } = somaMes(S.mes);
  const saldo = saldoContas(D);
  const fat = faturasProximas(D).reduce((a, f) => a + f.valor, 0);
  $('k-saldo').textContent = brl(saldo); $('k-livre').textContent = brl(saldo - fat);
  $('k-rec').textContent = brl(R); $('k-rec-n').textContent = rec.length + (rec.length === 1 ? ' ENTRADA' : ' ENTRADAS');
  $('k-desp').textContent = brl(De); $('k-desp-n').textContent = des.length + (des.length === 1 ? ' ITEM' : ' ITENS');
  const hp = R > 0 ? Math.max(0, Math.min(100, Math.round((R - De) / R * 100))) : 0;
  $('k-hp').textContent = hp + '%'; $('k-hp').style.color = corHp(hp);
  $('k-hp-bar').style.width = hp + '%'; $('k-hp-bar').style.backgroundColor = corHp(hp);
  $('k-hp-track').setAttribute('aria-valuenow', hp);
  $('k-sobra').textContent = brl(R - De);
  // comparação com o mês anterior e com a média dos 3 meses anteriores
  const ant = somaMes(mesAnterior(S.mes)), m3 = [1, 2, 3].map((n) => somaMes(mesAnterior(S.mes, n)));
  const med = (k) => m3.reduce((a, x) => a + x[k], 0) / 3;
  const comp = (id, atual, k, maisEhBom) => {
    const dif = atual - ant[k], bom = (dif >= 0) === maisEhBom;
    $(id).replaceChildren(el('span', { style: 'color:' + (dif === 0 ? 'inherit' : bom ? 'var(--accent-hp)' : 'var(--accent-dmg)') }, (dif >= 0 ? '▲ ' : '▼ ') + brlSinal(dif)),
      ' VS ' + MES[+mesAnterior(S.mes).slice(5) - 1] + ' · MÉD 3M ' + brl0(med(k)));
  };
  comp('k-rec-c', R, 'r', true); comp('k-desp-c', De, 'd', false);
}

function renderAlertas() {
  const box = $('alertas'), hoje = hojeBR(), lim = somaDias(hoje, 3), novos = [];
  for (const f of S.data.faturas.filter((x) => doGrupo(x) && aVencer(x) && x.data <= lim))
    novos.push(el('div', { class: 'alerta' }, '⚔ ', el('b', {}, f.data === hoje ? 'VENCE HOJE' : 'VENCE ' + dBR(f.data)), ' · ' + f.nome + ' · ' + brl(f.valor)));
  const atrasadas = conferenciasAtrasadas();
  if (atrasadas.length) novos.push(el('button', { type: 'button', class: 'alerta alerta-btn', onclick: () => $('sec-conf').scrollIntoView({ behavior: 'smooth' }) }, '📄 ', el('b', {}, 'CONFERÊNCIA DO MÊS'), ' · ' + atrasadas.length + (atrasadas.length === 1 ? ' conta sem conferir' : ' contas sem conferir') + ' há mais de um mês. Toque para abrir o Pergaminho Real.'));
  // só troca (e o leitor de tela só anuncia) quando o conteúdo muda
  const texto = novos.map((n) => n.textContent).join('|');
  if (box.dataset.texto !== texto) { box.dataset.texto = texto; box.replaceChildren(...novos); }
  box.hidden = !novos.length;
}

function linhaBarra(nome, v, max, cor, forte, extra, sub) {
  return el('div', { class: 'barrow' },
    el('div', { class: 'hd' }, el('span', { class: 'n', style: forte ? 'font-weight:700' : '' }, nome), el('span', { class: 'v', style: 'color:' + (v < 0 ? 'var(--accent-dmg)' : cor) }, extra || brl(v))),
    sub ? el('div', { class: 'sub' }, sub) : null,
    el('div', { class: 'track' }, el('div', { class: 'fill', style: `width:${Math.min(100, Math.max(v ? 2 : 0, Math.abs(v) / max * 100))}%;background-color:${v < 0 ? 'var(--accent-dmg-bar)' : cor}` })));
}
function renderSaldos() {
  const cs = S.data.contas.filter((c) => c.tipo === 'BANK' && doGrupo(c)).sort((a, b) => b.saldo - a.saldo);
  const box = $('saldos'); box.replaceChildren();
  if (!cs.length) { box.append(el('p', { class: 'empty' }, 'Nenhuma conta neste grupo.')); return; }
  const tot = cs.reduce((a, c) => a + c.saldo, 0);
  const max = Math.max(tot, ...cs.map((c) => Math.abs(c.saldo)), 1);
  box.append(linhaBarra('SALDO TOTAL', tot, max, 'var(--accent-gold)', true));
  for (const c of cs) { const at = syncDaConta(c); box.append(linhaBarra(c.nome, c.saldo, max, 'var(--accent-xp-bar)', false, null, at ? '🔮 BOLA DE CRISTAL USADA EM ' + quando(at) + ' · ' + rel(Date.parse(at)) : '🔮 BOLA DE CRISTAL AINDA NÃO CONSULTADA (ABRA DE NOVO)')); }
}

// Projeção do saldo em contas no fim do mês corrente (estimativa simples)
function renderProjecao() {
  const D = S.data, hoje = hojeBR(), mes = hoje.slice(0, 7);
  const [a, m, d] = hoje.split('-').map(Number), ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate(), resta = ultimo - d;
  const saldo = D.contas.filter((c) => c.tipo === 'BANK' && doGrupo(c)).reduce((x, c) => x + c.saldo, 0);
  // medianas dos 3 meses completos anteriores: um gasto ou recebimento fora do comum não distorce a estimativa
  const mediana = (xs) => { const v = xs.filter((x) => x > 0).sort((p, q) => p - q); return !v.length ? 0 : v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; };
  const ants = [1, 2, 3].map((n) => mesAnterior(mes, n));
  const recMed = mediana(ants.map((x) => somaMes(x).r));
  const recebido = somaMes(mes).r, aReceber = Math.max(0, recMed - recebido);
  const fatMes = D.faturas.filter((f) => doGrupo(f) && aVencer(f) && f.data.startsWith(mes)).reduce((x, f) => x + f.valor, 0);
  // gasto que sai direto das contas (sem cartão, que já entra pela fatura), por dia
  const gastoConta = (m) => D.tx.filter((t) => t.data.startsWith(m) && doGrupo(t) && conta(t) && ehGasto(t) && !t.cartao).reduce((x, t) => x + t.valor, 0);
  const diasMes = (m) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm, 0)).getUTCDate(); };
  const gastoDia = mediana(ants.map((x) => gastoConta(x) / diasMes(x)));
  const proj = saldo + aReceber - fatMes - gastoDia * resta;
  $('proj-val').textContent = brl(proj); $('proj-val').style.color = proj < 0 ? 'var(--accent-dmg)' : 'var(--accent-gold)';
  $('proj-det').replaceChildren(
    el('div', {}, 'SALDO HOJE ', el('b', {}, brl(saldo))),
    el('div', {}, '+ RECEITA AINDA ESPERADA ', el('b', { class: 'hp' }, brl(aReceber)), el('span', { class: 'muted' }, ' (mediana 3M ' + brl0(recMed) + ')')),
    el('div', {}, '− FATURAS ATÉ ' + String(ultimo).padStart(2, '0') + '/' + String(m).padStart(2, '0') + ' ', el('b', { class: 'dmg' }, brl(fatMes))),
    el('div', {}, '− GASTO EM CONTA ' + resta + ' DIAS × ' + brl0(gastoDia) + ' ', el('b', { class: 'dmg' }, brl(gastoDia * resta))));
}

let fatias = [];
function porCategoria(m, modo) {
  const por = new Map();
  for (const t of S.data.tx) if (t.data.startsWith(m) && doGrupo(t) && conta(t) && (modo === 'despesa' ? ehGasto(t) : t.natureza === 'receita')) por.set(t.cat, (por.get(t.cat) || 0) + t.valor);
  return por;
}
function renderPie() {
  const modo = S.pie; const por = porCategoria(S.mes, modo), ant = porCategoria(mesAnterior(S.mes), modo);
  let arr = [...por.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (arr.length > 7) { const resto = arr.slice(6); arr = arr.slice(0, 6).concat([['Outras (' + resto.length + ')', resto.reduce((a, [, v]) => a + v, 0), resto.map(([k]) => k)]]); }
  const total = arr.reduce((a, [, v]) => a + v, 0);
  const pal = modo === 'despesa' ? PAL_D : PAL_R;
  let ang = -Math.PI / 2;
  fatias = arr.map(([nome, v, grupo], i) => { const a = v / total * Math.PI * 2; const f = { i, nome, v, grupo, pct: Math.round(v / total * 100), cor: pal[i % pal.length], a0: ang, a1: ang + a, ant: grupo ? grupo.reduce((x, k) => x + (ant.get(k) || 0), 0) : ant.get(nome) || 0 }; ang += a; return f; });
  if (S.pieSel >= fatias.length) S.pieSel = 0;
  desenhaPizza();
  $('pie-tot-l').textContent = modo === 'despesa' ? 'TOTAL DE DANO NO MÊS' : 'TOTAL DE LOOT NO MÊS';
  $('pie-tot').textContent = brl(total); $('pie-tot').style.color = modo === 'despesa' ? 'var(--accent-dmg)' : 'var(--accent-hp)';
  const leg = $('pie-legend'); leg.replaceChildren();
  $('pi-ver').hidden = !fatias.length;
  if (!fatias.length) { leg.append(el('p', { class: 'empty' }, 'Nada registrado neste mês.')); $('pi-nome').textContent = 'SEM REGISTROS'; $('pi-val').textContent = brl(0); $('pi-pct').textContent = '0%'; $('pi-comp').textContent = ''; return; }
  const s = fatias[S.pieSel];
  $('pi-nome').textContent = icone(s.nome) + ' ' + s.nome; $('pi-val').textContent = brl(s.v); $('pi-pct').textContent = s.pct + '%'; $('pi-pct').style.color = s.cor;
  const dif = s.v - s.ant, bom = (dif <= 0) === (modo === 'despesa');
  $('pi-comp').replaceChildren(el('span', { style: 'color:' + (dif === 0 ? 'inherit' : bom ? 'var(--accent-hp)' : 'var(--accent-dmg)') }, (dif >= 0 ? '▲ ' : '▼ ') + brlSinal(dif)), ' VS MÊS ANTERIOR (' + brl0(s.ant) + ')');
  for (const f of fatias) leg.append(el('button', { type: 'button', class: 'leg-btn' + (f.i === S.pieSel ? ' sel' : ''), 'aria-pressed': f.i === S.pieSel ? 'true' : 'false', onclick: () => { S.pieSel = f.i; renderPie(); } },
    el('span', { class: 'nm' }, el('span', { class: 'sw', style: 'background:' + f.cor }), icone(f.nome) + ' ' + f.nome),
    el('span', { style: 'font-weight:700;white-space:nowrap' }, brl0(f.v) + ' · ' + f.pct + '%')));
}
// pizza pixelada desenhada numa passada só (ImageData)
function desenhaPizza() {
  const cv = $('pie'), ctx = cv.getContext('2d'), N = cv.width, cx = N >> 1, cy = N >> 1, R = 33, r = 13;
  const dark = document.documentElement.dataset.theme === 'dark';
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const linha = hex(dark ? '#E2E8F0' : '#1E1E24'), vazio = hex(dark ? '#242838' : '#E6E1D6');
  const img = ctx.createImageData(N, N), px = img.data;
  const pinta = (x, y, c) => { const k = (y * N + x) * 4; px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; px[k + 3] = 255; };
  const sel = fatias[S.pieSel]; const mid = sel ? (sel.a0 + sel.a1) / 2 : 0;
  const ox = sel && fatias.length > 1 ? Math.round(Math.cos(mid) * 3) : 0, oy = sel && fatias.length > 1 ? Math.round(Math.sin(mid) * 3) : 0;
  const cores = fatias.map((f) => hex(f.cor));
  const ponto = (x, y, dx0, dy0) => { const dx = x - (cx + dx0), dy = y - (cy + dy0), d = Math.hypot(dx, dy); let a = Math.atan2(dy, dx); if (a < -Math.PI / 2) a += Math.PI * 2; return { d, a }; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!fatias.length) { const { d } = ponto(x, y, 0, 0); if (d <= R && d >= r) pinta(x, y, vazio); continue; }
    let f = null, p = null;
    if (sel) { const q = ponto(x, y, ox, oy); if (q.d <= R + 1 && q.d >= r - 1 && q.a >= sel.a0 && q.a < sel.a1) { f = sel; p = q; } }
    if (!f) { const q = ponto(x, y, 0, 0); if (q.d <= R + 1 && q.d >= r - 1) { const g = fatias.find((s) => s !== sel && q.a >= s.a0 && q.a < s.a1); if (g) { f = g; p = q; } } }
    if (!f) continue;
    const borda = p.d > R - 1.2 || p.d < r + 1.1, seam = fatias.length > 1 && Math.abs(p.a - f.a0) * p.d < 1.1;
    pinta(x, y, borda || seam ? linha : cores[f.i]);
  }
  ctx.putImageData(img, 0, 0);
}
$('pie').addEventListener('click', (e) => {
  if (!fatias.length) return;
  const cv = e.currentTarget, rc = cv.getBoundingClientRect();
  const px = (e.clientX - rc.left) * cv.width / rc.width - (cv.width >> 1), py = (e.clientY - rc.top) * cv.height / rc.height - (cv.height >> 1);
  const d = Math.hypot(px, py); if (d < 11 || d > 37) return;
  let a = Math.atan2(py, px); if (a < -Math.PI / 2) a += Math.PI * 2;
  const f = fatias.find((s) => a >= s.a0 && a < s.a1); if (f) { S.pieSel = f.i; renderPie(); }
});
// "VER ITENS": filtra o inventário pela fatia escolhida
$('pi-ver').onclick = () => {
  const f = fatias[S.pieSel]; if (!f) return;
  S.fCat = f.grupo ? '' : f.nome; S.filtro = S.pie; S.busca = ''; S.mostrar = 40;
  document.querySelectorAll('[data-f]').forEach((x) => { x.classList.toggle('on', x.dataset.f === S.filtro); x.setAttribute('aria-pressed', x.dataset.f === S.filtro); });
  renderFiltros(); renderTx(); $('sec-tx').scrollIntoView({ behavior: 'smooth' });
};

// Orçamento por categoria: "Categoria = valor" na tela ⚙
const orcamento = () => { const o = {}; for (const l of String(cfg().orcamento || '').split('\n')) { const i = l.lastIndexOf('='); if (i < 1) continue; const v = Number(l.slice(i + 1).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')); if (v > 0) o[l.slice(0, i).trim()] = v; } return o; };
function renderOrcamento() {
  const o = orcamento(), box = $('orc'); box.replaceChildren();
  const cats = Object.keys(o);
  if (!cats.length) { box.append(el('p', { class: 'empty' }, 'Defina limites mensais por categoria em ⚙ (ex.: Mercado = 1500).')); return; }
  const gasto = porCategoria(S.mes, 'despesa');
  for (const c of cats.sort((a, b) => (gasto.get(b) || 0) / o[b] - (gasto.get(a) || 0) / o[a])) {
    const g = gasto.get(c) || 0, pct = g / o[c] * 100;
    const cor = pct >= 100 ? 'var(--accent-dmg-bar)' : pct >= 80 ? 'var(--accent-gold)' : 'var(--accent-hp-bar)';
    box.append(linhaBarra((pct >= 100 ? '💀 ' : pct >= 80 ? '⚠ ' : icone(c) + ' ') + c, g, o[c], cor, false, brl0(g) + ' / ' + brl0(o[c]) + ' · ' + Math.round(pct) + '%'));
  }
}

function barraAcessivel(col, rotulo, acao) {
  col.tabIndex = 0; col.setAttribute('role', 'button'); col.setAttribute('aria-label', rotulo);
  col.onclick = acao; col.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); acao(); } };
}
function renderDiario() {
  const D = S.data, hoje = hojeBR();
  const dias = []; for (let n = -29; n <= 10; n++) dias.push({ d: somaDias(hoje, n), fut: n > 0, e: 0, s: 0 });
  const idx = new Map(dias.map((x, i) => [x.d, i]));
  for (const t of D.tx) { if (!doGrupo(t) || !conta(t)) continue; const i = idx.get(t.data); if (i == null || dias[i].fut) continue; if (t.natureza === 'receita') dias[i].e += t.valor; else if (ehGasto(t)) dias[i].s += t.valor; }
  for (const f of D.faturas) { if (!doGrupo(f) || f.paga) continue; const i = idx.get(f.data); if (i != null && dias[i].fut) dias[i].s += f.valor; }
  const maxE = Math.max(1, ...dias.map((x) => x.e)), maxS = Math.max(1, ...dias.map((x) => Math.max(0, x.s)));
  const H = 200, zero = Math.round(H * maxE / (maxE + maxS));
  const box = $('daily'); box.replaceChildren();
  const mostra = (x) => { $('d-lbl').textContent = dBR(x.d) + (x.fut ? ' PREVISTO' : ''); $('d-val').replaceChildren(el('span', { class: 'hp' }, '+' + brl0(x.e)), ' | ', el('span', { class: 'dmg' }, '-' + brl0(x.s))); };
  dias.forEach((x) => {
    const col = el('div', { class: 'col' + (x.fut ? ' fut' : '') + (S.diaSel === x.d ? ' sel' : '') });
    if (x.e > 0) col.append(el('div', { class: 'up', style: `bottom:${H - zero}px;height:${Math.max(2, x.e / maxE * zero)}px;background:var(--accent-hp-bar)` }));
    if (x.s > 0) col.append(el('div', { class: 'dn', style: `top:${zero}px;height:${Math.max(2, x.s / maxS * (H - zero))}px;background:var(--accent-dmg-bar)` }));
    barraAcessivel(col, dBR(x.d) + (x.fut ? ' previsto' : '') + ': entradas ' + brl0(x.e) + ', saídas ' + brl0(x.s), () => { S.diaSel = x.d; box.querySelectorAll('.col.sel').forEach((c) => c.classList.remove('sel')); col.classList.add('sel'); mostra(x); });
    box.append(col);
  });
  box.append(el('div', { class: 'zero', style: `top:${zero - 1}px` }));
  const ih = dias.findIndex((x) => x.fut);
  if (ih > 0) { const p = ih / dias.length * 100; box.append(el('div', { class: 'today', style: `left:${p}%` }), el('span', { class: 'tag', style: `left:${p}%` }, 'HOJE')); }
  $('daily-x').replaceChildren(...dias.map((x, i) => (i % 10 === 4 ? el('span', { style: `left:${(i + 0.5) / dias.length * 100}%` }, dBR(x.d)) : null)).filter(Boolean));
  const s = dias.find((x) => x.d === S.diaSel); if (s) mostra(s); else { $('d-lbl').textContent = 'TOQUE NAS BARRAS'; $('d-val').textContent = '—'; }
}

function renderMensal() {
  const atual = hojeBR().slice(0, 7); const ms = [];
  for (let n = 11; n >= 0; n--) { const m = mesAnterior(atual, n); const { r, d } = somaMes(m); ms.push({ m, r, d }); }
  const max = Math.max(1, ...ms.map((x) => Math.max(x.r, x.d)));
  const box = $('mensal'); box.replaceChildren();
  const mostra = (x) => { $('m-lbl').textContent = nomeMes(x.m); $('m-val').replaceChildren(el('span', { class: 'hp' }, '+' + brl0(x.r)), ' | ', el('span', { class: 'dmg' }, '-' + brl0(x.d))); };
  for (const x of ms) {
    const col = el('div', { class: 'col' + (x.m === S.mes ? ' sel' : '') },
      el('div', { class: 'pair' },
        el('div', { class: 'px-bar', style: `height:${Math.max(x.r ? 4 : 0, x.r / max * 100)}%;background-color:var(--accent-hp-bar)` }),
        el('div', { class: 'px-bar', style: `height:${Math.max(x.d ? 4 : 0, Math.max(0, x.d) / max * 100)}%;background-color:var(--accent-dmg-bar)` })));
    barraAcessivel(col, nomeMes(x.m) + ': receitas ' + brl0(x.r) + ', despesas ' + brl0(x.d), () => {
      mostra(x);
      if ([...$('sel-mes').options].some((o) => o.value === x.m)) { S.mes = x.m; $('sel-mes').value = x.m; S.pieSel = 0; S.mostrar = 40; renderKpis(); renderPie(); renderOrcamento(); renderFiltros(); renderTx(); box.querySelectorAll('.col').forEach((c) => c.classList.remove('sel')); col.classList.add('sel'); }
    });
    box.append(col);
  }
  $('mensal-x').replaceChildren(...ms.map((x) => el('span', {}, MES[+x.m.slice(5) - 1])));
  const at = ms.find((x) => x.m === S.mes); if (at) mostra(at);
}

// Assinaturas e gastos recorrentes: mesma descrição (sem números) em 3+ dos últimos 6 meses fechados mais o mês atual, com valores parecidos
const chaveRec = (d) => norm(d).replace(/\d+/g, ' ').replace(/[^a-z ]/g, ' ').split(' ').filter((w) => w.length > 1).slice(0, 4).join(' ');
function recorrentes() {
  const atual = hojeBR().slice(0, 7), meses = [0, 1, 2, 3, 4, 5, 6].map((n) => mesAnterior(atual, n)), janela = new Set(meses);
  const g = new Map();
  for (const t of S.data.tx) {
    if (!doGrupo(t) || !conta(t) || !ehGasto(t) || t.valor <= 0 || t.parcela || !janela.has(t.data.slice(0, 7))) continue;
    const k = chaveRec(t.desc); if (!k) continue;
    const x = g.get(k) || g.set(k, { nome: t.desc, cat: t.cat, por: new Map() }).get(k);
    const m = t.data.slice(0, 7); x.por.set(m, (x.por.get(m) || 0) + t.valor);
  }
  const out = [];
  for (const x of g.values()) {
    const ms = [...x.por.keys()].sort(), vals = ms.map((m) => x.por.get(m));
    const estavel = Math.max(...vals) <= Math.min(...vals) * 1.5;
    const completos = ms.filter((m) => m !== atual);
    const ultimo = x.por.get(ms[ms.length - 1]), penult = ms.length > 1 ? x.por.get(ms[ms.length - 2]) : null;
    const recorrente = completos.length >= 3 && estavel;
    const nova = !recorrente && estavel && ms.length === 2 && ms[1] >= mesAnterior(atual, 1) && ms[0] === mesAnterior(ms[1]);
    if (!recorrente && !nova) continue;
    out.push({ nome: x.nome, cat: x.cat, valor: ultimo, meses: ms.length, nova, subiu: penult && ultimo > penult * 1.05 ? ultimo - penult : 0, ult: ms[ms.length - 1] });
  }
  return out.sort((a, b) => b.valor - a.valor);
}
function renderRecorrentes() {
  const rs = recorrentes(), box = $('rec'); box.replaceChildren();
  $('rec-tot').textContent = brl(rs.filter((r) => !r.nova).reduce((a, r) => a + r.valor, 0)) + '/MÊS';
  if (!rs.length) { box.append(el('p', { class: 'empty' }, 'Nenhum gasto recorrente nos 6 meses anteriores nem no mês atual.')); return; }
  for (const r of rs.slice(0, 25)) box.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, r.nova ? '🆕' : r.subiu ? '📈' : icone(r.cat)),
    el('div', { class: 'main' }, el('div', { class: 'd' }, r.nome), el('div', { class: 's' }, el('span', { class: 'chip' }, r.cat), el('span', {}, r.nova ? 'NOVA' : r.meses + ' MESES'), r.subiu ? el('span', { class: 'dmg' }, 'SUBIU ' + brl(r.subiu)) : null, el('span', {}, 'ÚLTIMA ' + nomeMes(r.ult)))),
    el('div', { class: 'v dmg' }, brl(r.valor))));
}

// Evolução do patrimônio: um registro por dia (contas + investimentos − faturas próximas), guardado no aparelho
function registrarPatrimonio(D) {
  const h = MEM.hist || (MEM.hist = {}), dia = hojeBR();
  const soma = (p) => { const f = (x) => p === 'Tudo' || x.pessoa === p; return Math.round((saldoContas(D, f) + D.inv.filter(f).reduce((a, v) => a + v.saldo, 0) - faturasProximas(D, f).reduce((a, x) => a + x.valor, 0)) * 100) / 100; };
  h[dia] = { PF: soma('PF'), PJ: soma('PJ'), Tudo: soma('Tudo') };
  const dias = Object.keys(h).sort(); while (dias.length > 800) delete h[dias.shift()];
  guardar('hist');
}
function renderPatrimonio() {
  const h = MEM.hist || {}, dias = Object.keys(h).sort().filter((d) => d >= somaDias(hojeBR(), -365));
  const pts = dias.map((d) => ({ d, v: (h[d] || {})[S.pessoa] || 0 }));
  const box = $('pat'); box.replaceChildren();
  $('pat-val').textContent = pts.length ? brl(pts[pts.length - 1].v) : '—';
  if (pts.length < 2) { box.append(el('p', { class: 'empty' }, 'Registrando desde ' + (pts[0] ? dBR(pts[0].d) : 'hoje') + '. A linha aparece a partir do segundo dia.')); return; }
  const W = 320, H = 120, min = Math.min(...pts.map((p) => p.v)), max = Math.max(...pts.map((p) => p.v)), amp = max - min || 1;
  const x = (i) => Math.round(i / (pts.length - 1) * (W - 1)), y = (v) => Math.round((H - 6) - (v - min) / amp * (H - 12));
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'pat-svg'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Patrimônio de ' + dBR(pts[0].d) + ' a ' + dBR(pts[pts.length - 1].d) + (S.discreto ? '' : ': de ' + brl0(pts[0].v) + ' para ' + brl0(pts[pts.length - 1].v)));
  svg.setAttribute('shape-rendering', 'crispEdges');
  let d = ''; pts.forEach((p, i) => { d += (i ? ` H${x(i)} V${y(p.v)}` : `M0 ${y(p.v)}`); }); // degraus, estilo 8-bit
  const path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'var(--accent-xp-bar)'); path.setAttribute('stroke-width', '3');
  svg.append(path); box.append(svg,
    el('div', { class: 'xlab' }, el('span', { style: 'text-align:left' }, dBR(pts[0].d) + ' ' + brl0(pts[0].v)), el('span', { style: 'text-align:right' }, dBR(pts[pts.length - 1].d) + ' ' + brl0(pts[pts.length - 1].v))));
}

function renderInv() {
  const vs = S.data.inv.filter(doGrupo).sort((a, b) => b.saldo - a.saldo);
  const box = $('inv'); box.replaceChildren();
  $('inv-tot').textContent = brl(vs.reduce((a, v) => a + v.saldo, 0));
  if (!vs.length) { box.append(el('p', { class: 'empty' }, 'Nenhum investimento informado neste grupo.')); return; }
  for (const v of vs) box.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, '💎'),
    el('div', { class: 'main' }, el('div', { class: 'd' }, v.nome), el('div', { class: 's' }, el('span', { class: 'chip' }, String(v.tipo || '').replace(/_/g, ' ')), v.taxa12 != null ? '12M ' + Number(v.taxa12).toFixed(2).replace('.', ',') + '%' : null, v.vence ? 'VENCE ' + dBR(v.vence.slice(0, 10)) : null)),
    el('div', { class: 'v xp' }, brl(v.saldo))));
}
function renderFuturo() {
  const fs = S.data.faturas.filter(doGrupo).sort((a, b) => a.data.localeCompare(b.data));
  const hoje = hojeBR(), fechadas = fs.filter((f) => !f.parcela && (f.data >= hoje || (f.paga && f.data >= somaDias(hoje, -7)))), parcelas = fs.filter((f) => f.parcela);
  const cs = S.data.contas.filter((c) => c.tipo === 'CREDIT' && doGrupo(c));
  const box = $('futuro'); box.replaceChildren();
  if (!fs.length && !cs.length) { box.append(el('p', { class: 'empty' }, 'Nada a vencer neste grupo.')); return; }
  for (const f of fechadas) box.append(el('div', { class: 'item' + (f.paga ? ' ign' : '') }, el('span', { class: 'ic' }, f.paga ? '✔' : '⚔'),
    el('div', { class: 'main' }, el('div', { class: 'd' }, f.nome), el('div', { class: 's' }, el('span', {}, 'VENCE ' + dBR(f.data)), el('span', { class: 'chip' }, f.paga ? 'PAGA' : f.est ? 'ABERTA · ESTIMADA' : 'FECHADA'), f.minimo && !f.paga ? el('span', {}, 'MÍN. ' + brl(f.minimo)) : null)),
    el('div', { class: 'v ' + (f.paga ? 'hp' : 'dmg') }, brl(f.valor))));
  if (parcelas.length) {
    const det = el('details', { class: 'parc' }, el('summary', {}, 'PARCELAS FUTURAS ESTIMADAS: ' + parcelas.length + ' · ' + brl(parcelas.reduce((a, f) => a + f.valor, 0))));
    for (const f of parcelas) det.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, '🧾'),
      el('div', { class: 'main' }, el('div', { class: 'd' }, f.nome), el('div', { class: 's' }, dBR(f.data), f.detalhe)), el('div', { class: 'v dmg' }, brl(f.valor))));
    box.append(det);
  }
  for (const c of cs) if (c.limite) box.append(el('div', { class: 'barrow', style: 'margin-top:10px' },
    el('div', { class: 'hd' }, el('span', { class: 'n' }, c.nome), el('span', { class: 'v muted' }, 'LIVRE ' + brl0(c.disponivel) + ' / ' + brl0(c.limite))),
    el('div', { class: 'track' }, el('div', { class: 'fill', style: `width:${Math.min(100, Math.max(0, (c.limite - (c.disponivel || 0)) / c.limite * 100))}%;background-color:var(--accent-gold)` }))));
}

// ---------------- inventário: busca, filtros, detalhe, exportação
function renderFiltros() {
  const todos = S.data.tx.filter((t) => t.data.startsWith(S.mes) && doGrupo(t));
  const cats = [...new Set(todos.map((t) => t.cat))].sort(), contas = [...new Set(todos.map((t) => t.conta))].sort();
  if (S.fCat && !cats.includes(S.fCat)) cats.unshift(S.fCat);
  $('f-cat').replaceChildren(new Option('TODAS AS CATEGORIAS', ''), ...cats.map((c) => new Option(c, c))); $('f-cat').value = S.fCat;
  $('f-conta').replaceChildren(new Option('TODAS AS CONTAS', ''), ...contas.map((c) => new Option(c, c))); $('f-conta').value = contas.includes(S.fConta) ? S.fConta : (S.fConta = '');
  $('f-busca').value = S.busca; $('f-pend').setAttribute('aria-pressed', S.fPend); $('f-pend').classList.toggle('on', S.fPend);
}
function txFiltradas() {
  const q = norm(S.busca);
  return S.data.tx.filter((t) => t.data.startsWith(S.mes) && doGrupo(t)
    && (S.filtro === 'all' || (conta(t) && (S.filtro === 'receita' ? t.natureza === 'receita' : ehGasto(t))))
    && (!S.fCat || t.cat === S.fCat) && (!S.fConta || t.conta === S.fConta) && (!S.fPend || t.pend)
    && (!q || norm(t.desc + ' ' + t.cat + ' ' + t.conta).includes(q))).sort((a, b) => b.data.localeCompare(a.data));
}
function renderTx() {
  $('cnt').textContent = S.data.tx.filter((t) => t.data.startsWith(S.mes) && doGrupo(t)).length;
  const ls = txFiltradas();
  const box = $('tx'); box.replaceChildren();
  const tot = ls.filter(conta).reduce((a, t) => a + (t.natureza === 'receita' ? t.valor : -t.valor), 0);
  $('tx-res').textContent = ls.length + (ls.length === 1 ? ' ITEM' : ' ITENS') + ' · SALDO ' + brlSinal(tot);
  if (!ls.length) box.append(el('p', { class: 'empty' }, 'Nenhum item com esses filtros.'));
  for (const t of ls.slice(0, S.mostrar)) {
    const rec = t.natureza === 'receita', est = t.valor < 0;
    box.append(el('button', { type: 'button', class: 'item item-btn' + (conta(t) ? '' : ' ign'), onclick: () => abrirDetalhe(t) }, el('span', { class: 'ic' }, icone(t.cat)),
      el('span', { class: 'main' }, el('span', { class: 'd' }, t.desc), el('span', { class: 's' }, dBR(t.data), el('span', { class: 'chip' }, (t.ajustado ? '✎ ' : '') + t.cat), t.conta, t.pend ? '⏳ PENDENTE' : null)),
      el('span', { class: 'v ' + (rec || est ? 'hp' : 'dmg') }, (rec ? '+' : est ? '↩ ' : '-') + brl(Math.abs(t.valor)))));
  }
  const mais = $('btn-more'); mais.hidden = ls.length <= S.mostrar; mais.textContent = 'VER MAIS (' + Math.max(0, ls.length - S.mostrar) + ')';
}

const TODAS_CATS = (natureza) => [...new Set(Object.keys(REGRAS_PADRAO).concat(Object.values(PLUGGY_DESPESA), Object.values(PLUGGY_RECEITA), Object.keys(regrasPessoais(cfg().rules)),
  [CONTRIBUICAO, TRANSF_PROPRIA, 'Outros', 'Outras receitas', ...INTERNOS], S.data ? S.data.tx.map((t) => t.cat0 || t.cat) : []))].filter((c) => !natureza || catItem(c, natureza)).sort();
let txAberta = null;
function abrirDetalhe(t) {
  txAberta = t;
  const linha = (k, v) => (v ? el('div', { class: 'det-l' }, el('span', { class: 'muted' }, k), el('span', {}, v)) : null);
  $('det-corpo').replaceChildren(...[
    el('p', { class: 'det-desc' }, t.desc),
    el('p', { class: 'det-val ' + (t.natureza === 'receita' || t.valor < 0 ? 'hp' : 'dmg') }, (t.natureza === 'receita' ? '+' : t.valor < 0 ? '↩ ' : '-') + brl(Math.abs(t.valor))),
    linha('DATA', t.data.split('-').reverse().join('/')), linha('CONTA', t.conta), linha('GRUPO', t.pessoa), linha('TIPO', t.natureza === 'receita' ? 'Entrada' : t.valor < 0 ? 'Estorno' : 'Saída'),
    linha('PARCELA', t.parcela), linha('SITUAÇÃO', t.pend ? 'Pendente' : 'Lançada'), linha('CATEGORIA DA PLUGGY', t.pluggy),
    linha('CLASSIFICAÇÃO AUTOMÁTICA', t.cat0), linha('MOTIVO', t.motivo), t.ajustado ? linha('AJUSTADA À MÃO PARA', t.cat) : null].filter(Boolean));
  const cats = TODAS_CATS(t.natureza); if (!cats.includes(t.cat)) cats.unshift(t.cat);
  $('det-cat').replaceChildren(...cats.map((c) => new Option(c, c))); $('det-cat').value = t.cat;
  $('det-previa').replaceChildren(); dicaRegra();
  $('det-palavra').value = chaveRec(t.desc).split(' ').slice(0, 2).join(' ');
  $('det-desfazer').hidden = !t.ajustado;
  abrirModal('modal-tx');
}

// CSV no formato do Excel em português (ponto e vírgula, vírgula decimal)
function exportarCsv() {
  const ls = txFiltradas();
  const q = (s) => { let v = String(s == null ? '' : s); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(,\d+)?$/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const linhas = [['data', 'descrição', 'categoria', 'categoria automática', 'conta', 'grupo', 'natureza', 'valor', 'parcela', 'pendente'].map(q).join(';')]
    .concat(ls.map((t) => [t.data, t.desc, t.cat, t.cat0, t.conta, t.pessoa, t.natureza, (t.natureza === 'receita' ? t.valor : -t.valor).toFixed(2).replace('.', ','), t.parcela, t.pend ? 'sim' : 'não'].map(q).join(';')));
  const nome = 'coin-quest-' + S.mes + '-' + S.pessoa.toLowerCase() + '.csv', texto = '﻿' + linhas.join('\r\n');
  if (window.CoinQuestNative && CoinQuestNative.saveFile) { abrindoFora(); CoinQuestNative.saveFile(nome, texto); return; }
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = el('a', { href: url, download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('CSV EXPORTADO', ls.length + ' itens em ' + nome, '⬇');
}
window.__onNativeFileSaved = (ok) => toast(ok ? 'CSV SALVO' : 'NÃO FOI SALVO', ok ? 'Arquivo gravado onde você escolheu.' : 'A gravação foi cancelada.', ok ? '⬇' : '✖');

// Avisos de vencimento de fatura: no Android, notificação 2 dias antes e no dia (9h); na web, o destaque no topo
function agendarAlertas(D) {
  if (!(window.CoinQuestNative && CoinQuestNative.agendar)) return;
  const hoje = hojeBR(), lista = [];
  for (const f of D.faturas.filter((x) => aVencer(x) && !x.est)) for (const n of [2, 0]) {
    const dia = somaDias(f.data, -n), ms = Date.parse(dia + 'T12:00:00Z'); // 9h em Brasília
    if (ms > Date.now()) lista.push({ quando: ms, titulo: n ? 'Fatura vence em 2 dias' : 'Fatura vence hoje', texto: f.nome + (S.discreto ? '' : ' · ' + fmt.brl.format(f.valor)) });
  }
  lista.sort((a, b) => a.quando - b.quando);
  try { CoinQuestNative.agendar(JSON.stringify(lista.slice(0, 20))); } catch (e) { console.warn(e); }
}

function renderCon() {
  const box = $('conexoes'); box.replaceChildren();
  S.data.itens.forEach((i, n) => box.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, i.status === 'UPDATED' ? '🟢' : i.status === 'UPDATING' ? '🟡' : '🔴'),
    el('div', { class: 'main' }, el('div', { class: 'd' }, (n + 1) + '. ' + (i.nome || 'Conexão') + ' ···' + i.id4), el('div', { class: 's' }, el('span', { class: 'chip' }, i.pessoa), i.status + ' / ' + (i.exec || '—'), i.contas + ' contas', i.prox ? 'PRÓXIMA SYNC ' + quando(i.prox) : null)),
    el('div', { class: 'v muted', style: 'font-weight:400;font-size:10px' }, i.at ? quando(i.at) : '—'))));
  for (const a of S.data.avisos || []) box.append(el('p', { class: 'dmg', style: 'font-size:10px;margin-top:8px' }, '⚠ ' + a));
  box.append(el('p', { class: 'muted', style: 'font-size:10px;margin-top:8px;line-height:1.5' }, 'Conexões do MeuPluggy sincronizam sozinhas uma vez por dia. O app consulta a Pluggy sempre que é aberto e só baixa tudo de novo quando algum banco sincronizou.'));
}

// ---------------- janelas (modais) com foco preso, Esc e "voltar" do Android
let focoAntes = null;
function abrirModal(id) {
  focoAntes = document.activeElement;
  const m = $(id); m.classList.add('show');
  const f = [...m.querySelectorAll('input:not([type=hidden]), select, textarea, button')].find((x) => !x.disabled && x.offsetParent !== null); if (f) setTimeout(() => f.focus(), 30);
}
function fecharModal(id) { $(id).classList.remove('show'); if (focoAntes && focoAntes.focus) focoAntes.focus(); }
const modalAberto = () => document.querySelector('.modal.show');
document.addEventListener('keydown', (e) => {
  const m = modalAberto(); if (!m) return;
  if (e.key === 'Escape' && m.dataset.fechavel !== 'nao') { fecharModal(m.id); return; }
  if (e.key === 'Tab') {
    const fs = [...m.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!fs.length) return;
    const p = fs[0], u = fs[fs.length - 1];
    if (e.shiftKey && document.activeElement === p) { e.preventDefault(); u.focus(); } else if (!e.shiftKey && document.activeElement === u) { e.preventDefault(); p.focus(); }
  }
});
