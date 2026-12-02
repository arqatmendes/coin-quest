/* Coin Quest — Desenho das telas: indicadores, gráficos 8-bit e listas */
'use strict';

// ---------------- UI util
function botaoSync(on) { const b = $('btn-sync'); b.disabled = on; b.replaceChildren(on ? el('span', { class: 'spin' }, '⟳') : '⟳', on ? ' …' : ' ATUALIZAR'); }
function statusTxt(t) { $('sync-status').textContent = t; }
function statusSave() {
  if (!S.data) { statusTxt('SEM DADOS. TOQUE EM ⚙'); return; }
  const its = S.data.itens.filter((i) => i.at);
  const ult = its.length ? new Date(Math.min(...its.map((i) => Date.parse(i.at)))) : null;
  const rel = (d) => { const m = Math.round((Date.now() - d) / 60000); return m < 1 ? 'AGORA' : m < 60 ? 'HÁ ' + m + ' MIN' : m < 1440 ? 'HÁ ' + Math.round(m / 60) + ' H' : 'HÁ ' + Math.round(m / 1440) + ' D'; };
  const erro = S.data.itens.some((i) => i.status && !['UPDATED', 'UPDATING'].includes(i.status));
  statusTxt((ult ? 'BANCOS ' + rel(ult) : 'BANCOS ?') + ' · LIDO ' + rel(Date.parse(S.data.at)) + (erro ? ' · ⚠ VER CONEXÕES' : ''));
  $('sync-status').style.color = erro ? 'var(--accent-dmg)' : 'var(--accent-hp)';
}
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
let toastT;
function toast(t, d, i) { $('toast-t').textContent = t; $('toast-d').textContent = d || ''; $('toast-i').textContent = i || '🪙'; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), 3200); }
const doGrupo = (x) => S.pessoa === 'Tudo' || x.pessoa === S.pessoa;
const INTERNOS = ['Retirada do sócio', 'Retirada da empresa', 'Aporte na empresa', 'Aporte do sócio'];
// fora das somas: 'Ignorar …'; em TUDO, também retiradas e aportes entre PF e PJ
const conta = (t) => !String(t.cat).startsWith('Ignorar') && !(S.pessoa === 'Tudo' && INTERNOS.includes(t.cat));
// investimento (previdência, Gaia…) sai do caixa, mas não é gasto: fica fora de despesas
const ehGasto = (t) => t.natureza === 'despesa' && !String(t.cat).startsWith('Investimento');

// ---------------- render
function renderTudo() {
  const D = S.data; if (!D) { statusSave(); return; }
  const meses = [...new Set(D.tx.map((t) => t.data.slice(0, 7)))].sort().reverse();
  const hoje = ymdLocal(new Date()).slice(0, 7);
  if (!meses.includes(hoje)) meses.unshift(hoje);
  if (!S.mes || !meses.includes(S.mes)) S.mes = meses[0];
  const sel = $('sel-mes'); sel.replaceChildren(...meses.map((m) => new Option(nomeMes(m), m))); sel.value = S.mes;
  renderKpis(); renderSaldos(); renderPie(); renderDiario(); renderMensal(); renderInv(); renderFuturo(); renderTx(); renderCon(); statusSave();
}
function txMes() { return S.data.tx.filter((t) => t.data.startsWith(S.mes) && doGrupo(t) && conta(t)); }
function renderKpis() {
  const D = S.data; const tx = txMes();
  const rec = tx.filter((t) => t.natureza === 'receita'), des = tx.filter(ehGasto);
  const R = rec.reduce((a, t) => a + t.valor, 0), De = des.reduce((a, t) => a + t.valor, 0);
  const saldo = D.contas.filter((c) => c.tipo === 'BANK' && doGrupo(c)).reduce((a, c) => a + c.saldo, 0);
  const fat = D.faturas.filter(doGrupo).reduce((a, f) => a + f.valor, 0);
  $('k-saldo').textContent = brl(saldo); $('k-livre').textContent = brl(saldo - fat);
  $('k-rec').textContent = brl(R); $('k-rec-n').textContent = rec.length + (rec.length === 1 ? ' ENTRADA' : ' ENTRADAS');
  $('k-desp').textContent = brl(De); $('k-desp-n').textContent = des.length + (des.length === 1 ? ' ITEM' : ' ITENS');
  const hp = R > 0 ? Math.max(0, Math.min(100, Math.round((R - De) / R * 100))) : 0;
  const cor = hp >= 50 ? 'var(--accent-hp-bar)' : hp >= 20 ? 'var(--accent-gold)' : 'var(--accent-dmg-bar)';
  $('k-hp').textContent = hp + '%'; $('k-hp').style.color = cor;
  $('k-hp-bar').style.width = hp + '%'; $('k-hp-bar').style.backgroundColor = cor;
  $('k-sobra').textContent = brl(R - De);
}
function renderSaldos() {
  const cs = S.data.contas.filter((c) => c.tipo === 'BANK' && doGrupo(c)).sort((a, b) => b.saldo - a.saldo);
  const box = $('saldos'); box.replaceChildren();
  if (!cs.length) { box.append(el('p', { class: 'empty' }, 'Nenhuma conta neste grupo.')); return; }
  const tot = cs.reduce((a, c) => a + c.saldo, 0);
  const max = Math.max(tot, ...cs.map((c) => Math.abs(c.saldo)), 1);
  const linha = (nome, v, cor, forte) => el('div', { class: 'barrow' },
    el('div', { class: 'hd' }, el('span', { class: 'n', style: forte ? 'font-weight:700' : '' }, nome), el('span', { class: 'v', style: 'color:' + (v < 0 ? 'var(--accent-dmg)' : cor) }, brl(v))),
    el('div', { class: 'track' }, el('div', { class: 'fill', style: `width:${Math.max(v ? 2 : 0, Math.abs(v) / max * 100)}%;background-color:${v < 0 ? 'var(--accent-dmg-bar)' : cor}` })));
  box.append(linha('SALDO TOTAL', tot, 'var(--accent-gold)', true));
  for (const c of cs) box.append(linha(c.nome, c.saldo, 'var(--accent-xp-bar)'));
}

let fatias = [];
function renderPie() {
  const modo = S.pie; const tx = txMes().filter((t) => (modo === 'despesa' ? ehGasto(t) : t.natureza === 'receita'));
  const por = new Map(); for (const t of tx) por.set(t.cat, (por.get(t.cat) || 0) + t.valor);
  let arr = [...por.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (arr.length > 7) { const resto = arr.slice(6); arr = arr.slice(0, 6).concat([['Outras (' + resto.length + ')', resto.reduce((a, [, v]) => a + v, 0)]]); }
  const total = arr.reduce((a, [, v]) => a + v, 0);
  const pal = modo === 'despesa' ? PAL_D : PAL_R;
  let ang = -Math.PI / 2;
  fatias = arr.map(([nome, v], i) => { const a = v / total * Math.PI * 2; const f = { i, nome, v, pct: Math.round(v / total * 100), cor: pal[i % pal.length], a0: ang, a1: ang + a }; ang += a; return f; });
  if (S.pieSel >= fatias.length) S.pieSel = 0;
  desenhaPizza();
  $('pie-tot-l').textContent = modo === 'despesa' ? 'TOTAL DE DANO NO MÊS' : 'TOTAL DE LOOT NO MÊS';
  $('pie-tot').textContent = brl(total); $('pie-tot').style.color = modo === 'despesa' ? 'var(--accent-dmg)' : 'var(--accent-hp)';
  const leg = $('pie-legend'); leg.replaceChildren();
  if (!fatias.length) { leg.append(el('p', { class: 'empty' }, 'Nada registrado neste mês.')); $('pi-nome').textContent = 'SEM REGISTROS'; $('pi-val').textContent = brl(0); $('pi-pct').textContent = '0%'; return; }
  const s = fatias[S.pieSel];
  $('pi-nome').textContent = (ICON[s.nome] || '❔') + ' ' + s.nome; $('pi-val').textContent = brl(s.v); $('pi-pct').textContent = s.pct + '%'; $('pi-pct').style.color = s.cor;
  for (const f of fatias) leg.append(el('button', { type: 'button', class: 'leg-btn' + (f.i === S.pieSel ? ' sel' : ''), onclick: () => { S.pieSel = f.i; renderPie(); } },
    el('span', { class: 'nm' }, el('span', { class: 'sw', style: 'background:' + f.cor }), (ICON[f.nome] || '❔') + ' ' + f.nome),
    el('span', { style: 'font-weight:700;white-space:nowrap' }, brl0(f.v) + ' · ' + f.pct + '%')));
}
function desenhaPizza() {
  const cv = $('pie'), ctx = cv.getContext('2d'), N = cv.width, cx = N >> 1, cy = N >> 1, R = 33, r = 13;
  const dark = document.documentElement.dataset.theme === 'dark';
  const linha = dark ? '#E2E8F0' : '#1E1E24';
  ctx.clearRect(0, 0, N, N);
  if (!fatias.length) {
    ctx.fillStyle = dark ? '#242838' : '#E6E1D6';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= R && d >= r) ctx.fillRect(x, y, 1, 1); }
    return;
  }
  for (const f of fatias) {
    const sel = f.i === S.pieSel, mid = (f.a0 + f.a1) / 2;
    const ox = sel ? Math.round(Math.cos(mid) * 3) : 0, oy = sel ? Math.round(Math.sin(mid) * 3) : 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x - (cx + ox), dy = y - (cy + oy), d = Math.hypot(dx, dy);
      if (d > R + 1 || d < r - 1) continue;
      let a = Math.atan2(dy, dx); if (a < -Math.PI / 2) a += Math.PI * 2;
      if (a < f.a0 || a >= f.a1) continue;
      const borda = d > R - 1.2 || d < r + 1.1, seam = fatias.length > 1 && Math.abs(a - f.a0) * d < 1.1;
      ctx.fillStyle = borda || seam ? linha : f.cor; ctx.fillRect(x, y, 1, 1);
    }
  }
}
$('pie').addEventListener('click', (e) => {
  if (!fatias.length) return;
  const cv = e.currentTarget, rc = cv.getBoundingClientRect();
  const px = (e.clientX - rc.left) * cv.width / rc.width - (cv.width >> 1), py = (e.clientY - rc.top) * cv.height / rc.height - (cv.height >> 1);
  const d = Math.hypot(px, py); if (d < 11 || d > 37) return;
  let a = Math.atan2(py, px); if (a < -Math.PI / 2) a += Math.PI * 2;
  const f = fatias.find((s) => a >= s.a0 && a < s.a1); if (f) { S.pieSel = f.i; renderPie(); }
});

function renderDiario() {
  const D = S.data; const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const dias = []; for (let n = -29; n <= 10; n++) { const d = new Date(hoje); d.setDate(d.getDate() + n); dias.push({ d: ymdLocal(d), fut: n > 0, e: 0, s: 0 }); }
  const idx = new Map(dias.map((x, i) => [x.d, i]));
  for (const t of D.tx) { if (!doGrupo(t) || !conta(t)) continue; const i = idx.get(t.data); if (i == null || dias[i].fut) continue; if (t.natureza === 'receita') dias[i].e += t.valor; else dias[i].s += t.valor; }
  for (const f of D.faturas) { if (!doGrupo(f)) continue; const i = idx.get(f.data); if (i != null && dias[i].fut) dias[i].s += f.valor; }
  const maxE = Math.max(1, ...dias.map((x) => x.e)), maxS = Math.max(1, ...dias.map((x) => Math.max(0, x.s)));
  const H = 200, zero = Math.round(H * maxE / (maxE + maxS));
  const box = $('daily'); box.replaceChildren();
  const mostra = (x) => { $('d-lbl').textContent = dBR(x.d) + (x.fut ? ' PREVISTO' : ''); $('d-val').replaceChildren(el('span', { class: 'hp' }, '+' + brl0(x.e)), ' | ', el('span', { class: 'dmg' }, '-' + brl0(x.s))); };
  dias.forEach((x, i) => {
    const col = el('div', { class: 'col' + (x.fut ? ' fut' : '') + (S.diaSel === x.d ? ' sel' : ''), title: dBR(x.d) });
    if (x.e > 0) col.append(el('div', { class: 'up', style: `bottom:${H - zero}px;height:${Math.max(2, x.e / maxE * zero)}px;background:var(--accent-hp-bar)` }));
    if (x.s > 0) col.append(el('div', { class: 'dn', style: `top:${zero}px;height:${Math.max(2, x.s / maxS * (H - zero))}px;background:var(--accent-dmg-bar)` }));
    col.onclick = () => { S.diaSel = x.d; box.querySelectorAll('.col.sel').forEach((c) => c.classList.remove('sel')); col.classList.add('sel'); mostra(x); };
    box.append(col);
  });
  box.append(el('div', { class: 'zero', style: `top:${zero - 1}px` }));
  const ih = dias.findIndex((x) => x.fut);
  if (ih > 0) { const p = ih / dias.length * 100; box.append(el('div', { class: 'today', style: `left:${p}%` }), el('span', { class: 'tag', style: `left:${p}%` }, 'HOJE')); }
  const xl = $('daily-x'); xl.classList.add('abs');
  xl.replaceChildren(...dias.map((x, i) => (i % 10 === 4 ? el('span', { style: `left:${(i + 0.5) / dias.length * 100}%` }, dBR(x.d)) : null)).filter(Boolean));
  const s = dias.find((x) => x.d === S.diaSel); if (s) mostra(s); else { $('d-lbl').textContent = 'TOQUE NAS BARRAS'; $('d-val').textContent = '—'; }
}

function renderMensal() {
  const agora = new Date(); const ms = [];
  for (let n = 11; n >= 0; n--) { const d = new Date(agora.getFullYear(), agora.getMonth() - n, 1); ms.push({ m: ymdLocal(d).slice(0, 7), r: 0, d: 0 }); }
  const idx = new Map(ms.map((x, i) => [x.m, i]));
  for (const t of S.data.tx) { if (!doGrupo(t) || !conta(t)) continue; const i = idx.get(t.data.slice(0, 7)); if (i == null) continue; if (t.natureza === 'receita') ms[i].r += t.valor; else if (ehGasto(t)) ms[i].d += t.valor; }
  const max = Math.max(1, ...ms.map((x) => Math.max(x.r, x.d)));
  const box = $('mensal'); box.replaceChildren();
  const mostra = (x) => { $('m-lbl').textContent = nomeMes(x.m); $('m-val').replaceChildren(el('span', { class: 'hp' }, '+' + brl0(x.r)), ' | ', el('span', { class: 'dmg' }, '-' + brl0(x.d))); };
  for (const x of ms) {
    const col = el('div', { class: 'col' + (x.m === S.mes ? ' sel' : '') },
      el('div', { class: 'pair' },
        el('div', { class: 'px-bar', style: `height:${Math.max(x.r ? 4 : 0, x.r / max * 100)}%;background-color:var(--accent-hp-bar)` }),
        el('div', { class: 'px-bar', style: `height:${Math.max(x.d ? 4 : 0, Math.max(0, x.d) / max * 100)}%;background-color:var(--accent-dmg-bar)` })));
    col.onclick = () => { mostra(x); if ([...$('sel-mes').options].some((o) => o.value === x.m)) { S.mes = x.m; $('sel-mes').value = x.m; S.pieSel = 0; S.mostrar = 40; renderKpis(); renderPie(); renderTx(); box.querySelectorAll('.col').forEach((c) => c.classList.remove('sel')); col.classList.add('sel'); } };
    box.append(col);
  }
  $('mensal-x').replaceChildren(...ms.map((x) => el('span', {}, MES[+x.m.slice(5) - 1])));
  const atual = ms.find((x) => x.m === S.mes); if (atual) mostra(atual);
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
  const hoje = ymdLocal(new Date());
  const fs = S.data.faturas.filter(doGrupo).sort((a, b) => a.data.localeCompare(b.data));
  const cs = S.data.contas.filter((c) => c.tipo === 'CREDIT' && doGrupo(c));
  const box = $('futuro'); box.replaceChildren();
  if (!fs.length && !cs.length) { box.append(el('p', { class: 'empty' }, 'Nada a vencer neste grupo.')); return; }
  for (const f of fs) box.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, f.data < hoje ? '💀' : '⚔'),
    el('div', { class: 'main' }, el('div', { class: 'd' }, f.nome), el('div', { class: 's' }, 'VENCE ' + dBR(f.data), el('span', { class: 'chip' }, f.parcela ? 'PARCELA ESTIMADA' : f.est ? 'ABERTA · ESTIMADA' : 'FECHADA'), f.detalhe || null, f.minimo ? 'MÍN. ' + brl(f.minimo) : null)),
    el('div', { class: 'v dmg' }, brl(f.valor))));
  for (const c of cs) if (c.limite) box.append(el('div', { class: 'barrow', style: 'margin-top:10px' },
    el('div', { class: 'hd' }, el('span', { class: 'n' }, c.nome), el('span', { class: 'v muted' }, 'LIVRE ' + brl0(c.disponivel) + ' / ' + brl0(c.limite))),
    el('div', { class: 'track' }, el('div', { class: 'fill', style: `width:${Math.min(100, Math.max(0, (c.limite - (c.disponivel || 0)) / c.limite * 100))}%;background-color:var(--accent-gold)` }))));
}
function renderTx() {
  const todos = S.data.tx.filter((t) => t.data.startsWith(S.mes) && doGrupo(t)).sort((a, b) => b.data.localeCompare(a.data));
  $('cnt').textContent = todos.length;
  const ls = todos.filter((t) => S.filtro === 'all' || (t.natureza === S.filtro && conta(t)));
  const box = $('tx'); box.replaceChildren();
  if (!ls.length) box.append(el('p', { class: 'empty' }, 'Nenhum item neste mês.'));
  for (const t of ls.slice(0, S.mostrar)) {
    const rec = t.natureza === 'receita', est = t.valor < 0;
    box.append(el('div', { class: 'item' + (conta(t) ? '' : ' ign') }, el('span', { class: 'ic' }, ICON[t.cat] || '❔'),
      el('div', { class: 'main' }, el('div', { class: 'd' }, t.desc), el('div', { class: 's' }, dBR(t.data), el('span', { class: 'chip' }, t.cat), t.conta, t.pend ? '⏳ PENDENTE' : null)),
      el('div', { class: 'v ' + (rec || est ? 'hp' : 'dmg') }, (rec ? '+' : est ? '↩ ' : '-') + brl(Math.abs(t.valor)))));
  }
  const mais = $('btn-more'); mais.hidden = ls.length <= S.mostrar; mais.textContent = 'VER MAIS (' + (ls.length - S.mostrar) + ')';
}
function renderCon() {
  const box = $('conexoes'); box.replaceChildren();
  S.data.itens.forEach((i, n) => box.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, i.status === 'UPDATED' ? '🟢' : i.status === 'UPDATING' ? '🟡' : '🔴'),
    el('div', { class: 'main' }, el('div', { class: 'd' }, (n + 1) + '. ' + (i.nome || 'Conexão') + ' ···' + i.id4), el('div', { class: 's' }, el('span', { class: 'chip' }, i.pessoa), i.status + ' / ' + (i.exec || '—'), i.contas + ' contas', i.prox ? 'PRÓXIMA SYNC ' + quando(i.prox) : null)),
    el('div', { class: 'v muted', style: 'font-weight:400;font-size:10px' }, i.at ? quando(i.at) : '—'))));
  for (const a of S.data.avisos || []) box.append(el('p', { class: 'dmg', style: 'font-size:10px;margin-top:8px' }, '⚠ ' + a));
  box.append(el('p', { class: 'muted', style: 'font-size:10px;margin-top:8px;line-height:1.5' }, 'Conexões do MeuPluggy sincronizam sozinhas uma vez por dia; a Pluggy não deixa o app forçar essa sincronização. O botão ATUALIZAR relê o que já chegou.'));
}
