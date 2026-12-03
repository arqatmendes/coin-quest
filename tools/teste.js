// Teste de regressão da classificação: roda o código do app (www/js) sobre dados fictícios e compara com o resultado guardado.
// Uso: node tools/teste.js            (compara)
//      node tools/teste.js --gravar   (grava o novo resultado de referência, depois de conferir a mudança)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const www = path.join(__dirname, '..', 'www', 'js');
const mem = {};
// relógio fixo: o resultado não depende do dia em que o teste roda
const AGORA = Date.parse('2026-03-30T15:00:00Z');
class DataFixa extends Date { constructor(...a) { super(...(a.length ? a : [AGORA])); } static now() { return AGORA; } }
const ctx = { console, Intl, Date: DataFixa, Math, JSON, Promise, setTimeout, clearTimeout, TextEncoder, TextDecoder, URL, crypto: globalThis.crypto, btoa, atob,
  localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
  document: { getElementById: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} } }), addEventListener() {} } };
ctx.window = ctx; ctx.self = ctx;
vm.createContext(ctx);
for (const f of ['util.js', 'classify.js', 'pluggy.js']) vm.runInContext(fs.readFileSync(path.join(www, f), 'utf8'), ctx, { filename: f });
const R = require('./fixture.js');
const regras = { 'Moradia': ['condominio'], 'Assinaturas': ['netflix'] };
ctx.__R = R; ctx.__opc = { rules: regras, contrib: 'maria exemplo' };
const D = vm.runInContext('derivar(__R, __opc)', ctx);
const r2 = (v) => Math.round(v * 100) / 100;
const out = { tx: {}, totais: {}, faturas: D.faturas.map((f) => [f.data, r2(f.valor), !!f.paga, !!f.est, !!f.parcela, f.pessoa]).sort(), contas: D.contas.map((c) => [c.id, c.tipo, c.pessoa, r2(c.saldo)]) };
for (const t of D.tx.slice().sort((a, b) => (a.data + a.id).localeCompare(b.data + b.id))) {
  out.tx[t.id] = [t.data, t.natureza, r2(t.valor), t.cat, t.pend ? 'pend' : ''].join(' | ');
  const k = t.pessoa + ' ' + t.data.slice(0, 7) + ' ' + t.natureza + ' ' + t.cat;
  out.totais[k] = r2((out.totais[k] || 0) + t.valor);
}
const arq = path.join(__dirname, 'referencia.json');
if (process.argv.includes('--gravar')) { fs.writeFileSync(arq, JSON.stringify(out, null, 1) + '\n'); console.log('referência gravada:', Object.keys(out.tx).length, 'lançamentos'); process.exit(0); }
const ref = JSON.parse(fs.readFileSync(arq, 'utf8'));
const dif = [];
for (const sec of Object.keys(ref)) {
  const a = JSON.stringify(ref[sec]), b = JSON.stringify(out[sec]);
  if (a === b) continue;
  if (Array.isArray(ref[sec])) { dif.push(sec + ':\n  antes ' + a + '\n  agora ' + b); continue; }
  for (const k of new Set([...Object.keys(ref[sec]), ...Object.keys(out[sec])])) if (JSON.stringify(ref[sec][k]) !== JSON.stringify(out[sec][k])) dif.push(sec + ' ' + k + ':\n  antes ' + JSON.stringify(ref[sec][k]) + '\n  agora ' + JSON.stringify(out[sec][k]));
}
if (dif.length) { console.error('A CLASSIFICAÇÃO MUDOU (' + dif.length + '):\n' + dif.join('\n')); process.exit(1); }
console.log('ok: ' + Object.keys(out.tx).length + ' lançamentos e ' + Object.keys(out.totais).length + ' totais iguais à referência');
