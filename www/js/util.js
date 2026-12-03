/* Coin Quest — Utilidades: formatação, armazenamento local e criação de elementos */
'use strict';

const API = 'https://api.pluggy.ai';
const LS = { cfg: 'cq.cfg', cache: 'cq.cache', theme: 'cq.theme', pin: 'cq.pin', ajustes: 'cq.ajustes', hist: 'cq.hist', discreto: 'cq.discreto', conf: 'cq.conf' };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};

// EMB: valores embutidos no app (js/config.js, gerado só no APK). O aparelho guarda o Client Secret
// e só o que a pessoa mudar em relação ao embutido (regras, nomes do aporte, orçamento).
// cópia congelada: nada no app consegue alterar o que veio embutido (antes, criar uma regra alterava EMB.rules)
const congelar = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(congelar); Object.freeze(o); } return o; };
const EMB = congelar(JSON.parse(JSON.stringify(window.COIN_QUEST_CONFIG || {})));
const textoRegras = (r) => (!r ? '' : typeof r === 'string' ? r : JSON.stringify(r, null, 1));
function cfg() {
  const guardado = store.get(LS.cfg) || {};
  const c = Object.assign({}, EMB, guardado);
  if (EMB.clientId) c.clientId = EMB.clientId;
  if (EMB.items) c.items = EMB.items;
  if (COFRE.segredo) c.clientSecret = COFRE.segredo; // com PIN, o secret fica cifrado e só existe na memória
  return c;
}

const $ = (id) => document.getElementById(id);
const fmt = { brl: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }), brl0: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) };
const brl = (v) => (S.discreto ? 'R$ •••' : fmt.brl.format(v || 0));
const brl0 = (v) => (S.discreto ? 'R$ •••' : fmt.brl0.format(v || 0));
const brlSinal = (v) => (S.discreto ? '•••' : (v >= 0 ? '+' : '−') + fmt.brl0.format(Math.abs(v || 0)));
const MES = ['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
const nomeMes = (m) => { const [a, b] = m.split('-'); return MES[+b - 1] + '/' + a.slice(2); };
const dBR = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
const mesAnterior = (m, n = 1) => { const [a, b] = m.split('-').map(Number); const t = a * 12 + (b - 1) - n; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e[k] = v; else if (v != null && v !== false) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

// ---------------- estado
const S = { pessoa: 'PF', mes: null, pie: 'despesa', pieSel: 0, filtro: 'all', busca: '', fCat: '', fConta: '', fPend: false, mostrar: 40,
  data: null, syncing: false, pendente: false, diaSel: null, discreto: !!store.get(LS.discreto) };

// ---------------- cofre: PIN opcional que cifra o Client Secret e os dados guardados (WebCrypto, PBKDF2 + AES-GCM)
const COFRE = { chave: null, segredo: null, pin: null }; // pin: só na memória, para ativar a biometria
// biometria (só no APK Android 9+): o Android guarda o PIN cifrado por uma chave que exige digital/rosto
const NATIVO = window.CoinQuestNative || null;
const nativo = (f, ...a) => { try { return NATIVO && typeof NATIVO[f] === 'function' ? NATIVO[f](...a) : undefined; } catch (e) { return undefined; } };
const bioDisponivel = () => !!nativo('bioDisponivel');
const bioAtiva = () => !!nativo('bioAtiva');
const bioRemover = () => nativo('bioRemover');
const b64 = (u8) => { u8 = new Uint8Array(u8); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derivarChave(pin, sal) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: 210000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function cifrar(chave, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, new TextEncoder().encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}
async function decifrar(chave, pac) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(pac.iv) }, chave, deB64(pac.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
const temPin = () => !!store.get(LS.pin);
// PIN: 6+ números ou frase-senha de 8+ caracteres (um PIN antigo de 4–5 números continua abrindo)
const pinValido = (p) => /^\d{6,}$/.test(p) || (p.length >= 8 && !/^\d+$/.test(p));
async function abrirCofre(pin) {
  const p = store.get(LS.pin); if (!p) return false;
  const chave = await derivarChave(pin, deB64(p.sal));
  try { await decifrar(chave, p.teste); } catch (e) { return false; }
  COFRE.chave = chave; COFRE.pin = pin;
  const c = store.get(LS.cfg) || {};
  // se o secret não abrir (troca de PIN interrompida), o resto continua: o app só pede o secret de novo
  try { COFRE.segredo = c.segredoCifrado ? await decifrar(chave, c.segredoCifrado) : null; } catch (e) { COFRE.segredo = null; S.segredoPerdido = true; }
  return true;
}
async function definirPin(pin) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const chave = await derivarChave(pin, sal);
  const c = store.get(LS.cfg) || {};
  const segredo = COFRE.segredo || c.clientSecret || '';
  // ordem segura: primeiro o secret cifrado com a chave nova, depois o PIN; se algo falhar, nada muda
  const c2 = Object.assign({}, c); delete c2.clientSecret; c2.segredoCifrado = await cifrar(chave, segredo);
  if (!store.set(LS.cfg, c2)) throw new Error('Sem espaço para guardar o PIN.');
  if (!store.set(LS.pin, { sal: b64(sal), teste: await cifrar(chave, 'ok'), num: /^\d+$/.test(pin) })) { store.set(LS.cfg, c); throw new Error('Sem espaço para guardar o PIN.'); }
  COFRE.chave = chave; COFRE.segredo = segredo; COFRE.pin = pin;
  bioRemover(); // o PIN mudou: a biometria precisa ser ativada de novo
  await guardarTudo();
}
async function removerPin() {
  const c = store.get(LS.cfg) || {};
  c.clientSecret = COFRE.segredo || ''; delete c.segredoCifrado;
  store.set(LS.cfg, c); store.del(LS.pin);
  COFRE.chave = null; COFRE.segredo = null; COFRE.pin = null;
  bioRemover();
  await guardarTudo();
}
async function guardarSegredo(secret) {
  const c = store.get(LS.cfg) || {};
  if (COFRE.chave) { COFRE.segredo = secret; delete c.clientSecret; c.segredoCifrado = await cifrar(COFRE.chave, secret); }
  else c.clientSecret = secret;
  S.segredoPerdido = false;
  store.set(LS.cfg, c);
}

// ---------------- banco local (IndexedDB): dados crus da Pluggy, ajustes, histórico do patrimônio e conferências.
// Sem o limite de ~5 MB do localStorage; com PIN, cada valor é guardado cifrado.
const MEM = { raw: null, ajustes: {}, hist: {}, conf: {} };
const KV = ['raw', 'ajustes', 'hist', 'conf'];
let idbDb = null;
function idbAbrir() {
  if (idbDb) return Promise.resolve(idbDb);
  return new Promise((ok, erro) => {
    const r = indexedDB.open('coinquest', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(idbDb = r.result);
    r.onerror = () => erro(r.error);
  });
}
async function idb(modo, fn) {
  const db = await idbAbrir();
  return new Promise((ok, erro) => { const tx = db.transaction('kv', modo); const req = fn(tx.objectStore('kv')); tx.oncomplete = () => ok(req && req.result); tx.onerror = tx.onabort = () => erro(tx.error); });
}
let avisouGuardar = false;
async function guardar(k) {
  try {
    const v = MEM[k];
    // cifra antes de abrir a transação (ela não pode ficar esperando)
    const reg = COFRE.chave ? { cifrado: true, pac: v == null ? null : await cifrar(COFRE.chave, v) } : { claro: v };
    await idb('readwrite', (s) => s.put(reg, k));
  } catch (e) {
    console.warn('não guardou', k, e);
    if (!avisouGuardar) { avisouGuardar = true; toast('NÃO CONSEGUI GUARDAR', 'O aparelho recusou gravar os dados do app (espaço cheio?). Eles valem até fechar.', '⚠'); }
  }
}
async function guardarTudo() { for (const k of KV) await guardar(k); }
async function carregarLocais() {
  for (const k of KV) {
    let v = null;
    try {
      const r = await idb('readonly', (s) => s.get(k));
      if (r && r.cifrado) { if (COFRE.chave && r.pac) { try { v = await decifrar(COFRE.chave, r.pac); } catch (e) { v = null; } } }
      else if (r) v = r.claro;
    } catch (e) { console.warn('IndexedDB indisponível', e); }
    MEM[k] = v != null ? v : k === 'raw' ? null : {};
  }
  // migra o que versões antigas guardavam no localStorage
  const antigo = { ajustes: store.get(LS.ajustes), hist: store.get(LS.hist), conf: store.get(LS.conf) };
  for (const [k, v] of Object.entries(antigo)) if (v && typeof v === 'object') {
    if (k === 'ajustes') for (const [id, cat] of Object.entries(v)) { if (!MEM.ajustes[id]) MEM.ajustes[id] = typeof cat === 'string' ? { cat } : cat; }
    else MEM[k] = Object.assign({}, v, MEM[k]);
    await guardar(k); store.del(LS[k]);
  }
  store.del(LS.cache); // o cache antigo (já classificado) foi trocado pelos dados crus no IndexedDB
}
async function apagarTudo() {
  for (const k of Object.values(LS)) if (k !== LS.theme) store.del(k);
  try { await idb('readwrite', (s) => s.clear()); } catch (e) {}
  bioRemover(); location.reload();
}

// ---------------- ajustes manuais de categoria (por transação), aplicados depois da classificação automática
// guardados pelo id da transação e por uma chave reserva (conta, valor, tipo e descrição), caso a Pluggy troque o id
const chaveAjuste = (t) => [t.contaId, t.valor, t.natureza, norm(t.desc)].join('|');
function aplicarAjustes(D) {
  if (!D) return;
  const aj = MEM.ajustes || {}, porChave = new Map();
  // chave reserva (conta, valor, tipo, descrição): só para ajustes cujo id sumiu (o banco trocou o pendente pelo lançado)
  const ids = new Set(D.tx.map((t) => t.id));
  for (const [id, a] of Object.entries(aj)) if (a && a.k && !ids.has(id)) porChave.set(a.k, porChave.has(a.k) ? null : a.cat); // chave repetida: não usa
  const usadas = new Set();
  for (const t of D.tx) {
    if (!t.cat0) t.cat0 = t.cat;
    let c = aj[t.id] ? aj[t.id].cat : null;
    if (!c && !aj[t.id]) { const k = chaveAjuste(t); if (porChave.get(k) && !usadas.has(k)) { c = porChave.get(k); usadas.add(k); } }
    t.cat = c || t.cat0; t.ajustado = !!c;
  }
}
