/* Coin Quest — Utilidades: formatação, armazenamento local e criação de elementos */
'use strict';

const API = 'https://api.pluggy.ai';
const LS = { cfg: 'cq.cfg', cache: 'cq.cache', theme: 'cq.theme' };
// EMB: valores embutidos no app (js/config.js, gerado só no APK). O aparelho guarda o Client Secret
// e, se a pessoa editar, regras e nomes do aporte mensal.
const EMB = window.COIN_QUEST_CONFIG || {};
function cfg() {
  const c = Object.assign({}, EMB, (() => { try { return JSON.parse(localStorage.getItem(LS.cfg)) || {}; } catch (e) { return {}; } })());
  if (EMB.clientId) c.clientId = EMB.clientId;
  if (EMB.items) c.items = EMB.items;
  return c;
}
const $ = (id) => document.getElementById(id);
const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brl0 = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const MES = ['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
const nomeMes = (m) => { const [a, b] = m.split('-'); return MES[+b - 1] + '/' + a.slice(2); };
const dBR = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
const ymdLocal = (dt) => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
const toLocalDay = (iso) => ymdLocal(new Date(iso));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e[k] = v; else if (v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

// ---------------- estado
const S = { pessoa: 'PF', mes: null, pie: 'despesa', pieSel: 0, filtro: 'all', mostrar: 40, data: null, syncing: false, diaSel: null, mesSel: null };
