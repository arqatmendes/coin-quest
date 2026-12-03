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
const EMB = window.COIN_QUEST_CONFIG || {};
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
const bioDisponivel = () => { try { return !!(NATIVO && NATIVO.bioDisponivel && NATIVO.bioDisponivel()); } catch (e) { return false; } };
const bioAtiva = () => { try { return !!(NATIVO && NATIVO.bioAtiva && NATIVO.bioAtiva()); } catch (e) { return false; } };
const bioRemover = () => { try { if (NATIVO && NATIVO.bioRemover) NATIVO.bioRemover(); } catch (e) {} };
const b64 = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8)));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derivarChave(pin, sal) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: 210000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function cifrar(chave, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, new TextEncoder().encode(JSON.stringify(obj)));
  // texto grande: converte em blocos para não estourar a pilha
  const u8 = new Uint8Array(ct); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return { iv: b64(iv), ct: btoa(s) };
}
async function decifrar(chave, pac) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(pac.iv) }, chave, deB64(pac.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
const temPin = () => !!store.get(LS.pin);
async function abrirCofre(pin) {
  const p = store.get(LS.pin);
  const chave = await derivarChave(pin, deB64(p.sal));
  try { await decifrar(chave, p.teste); } catch (e) { return false; }
  COFRE.chave = chave; COFRE.pin = pin;
  const c = store.get(LS.cfg) || {};
  if (c.segredoCifrado) COFRE.segredo = await decifrar(chave, c.segredoCifrado);
  return true;
}
async function definirPin(pin) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const chave = await derivarChave(pin, sal);
  const c = store.get(LS.cfg) || {};
  const segredo = COFRE.segredo || c.clientSecret || '';
  store.set(LS.pin, { sal: b64(sal), teste: await cifrar(chave, 'ok') });
  COFRE.chave = chave; COFRE.segredo = segredo; COFRE.pin = pin;
  bioRemover(); // o PIN mudou: a biometria precisa ser ativada de novo
  delete c.clientSecret; c.segredoCifrado = await cifrar(chave, segredo);
  store.set(LS.cfg, c);
  if (S.data) await salvarCache(S.data);
}
async function removerPin() {
  const c = store.get(LS.cfg) || {};
  c.clientSecret = COFRE.segredo || ''; delete c.segredoCifrado;
  store.set(LS.cfg, c); store.del(LS.pin);
  COFRE.chave = null; COFRE.segredo = null; COFRE.pin = null;
  bioRemover();
  if (S.data) await salvarCache(S.data);
}
async function guardarSegredo(secret) {
  const c = store.get(LS.cfg) || {};
  if (COFRE.chave) { COFRE.segredo = secret; delete c.clientSecret; c.segredoCifrado = await cifrar(COFRE.chave, secret); }
  else c.clientSecret = secret;
  store.set(LS.cfg, c);
}
async function salvarCache(D) {
  const ok = store.set(LS.cache, COFRE.chave ? { cifrado: await cifrar(COFRE.chave, D) } : D);
  if (!ok) { store.del(LS.cache); console.warn('cache cheio: dados não guardados'); }
}
async function lerCache() {
  const c = store.get(LS.cache);
  if (!c) return null;
  if (c.cifrado) { if (!COFRE.chave) return null; try { return await decifrar(COFRE.chave, c.cifrado); } catch (e) { return null; } }
  return c;
}

// ---------------- ajustes manuais de categoria (por transação), aplicados depois da classificação automática
function aplicarAjustes(D) {
  if (!D) return;
  const aj = store.get(LS.ajustes) || {};
  for (const t of D.tx) { if (!t.cat0) t.cat0 = t.cat; t.cat = aj[t.id] || t.cat0; t.ajustado = !!aj[t.id]; }
}
