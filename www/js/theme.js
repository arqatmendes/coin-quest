/* Coin Quest — aplica o tema antes de desenhar a página (evita piscar no tema errado) */
(function () {
  try {
    var t = JSON.parse(localStorage.getItem('cq.theme'));
    document.documentElement.dataset.theme = t || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  } catch (e) {}
})();
// navegador antigo demais (iOS < 16.4, WebView do Android sem atualização): avisa em vez de abrir quebrado
(function () {
  var ok = true;
  try { new RegExp('(?<=a)b'); ok = !!(window.crypto && crypto.subtle && window.indexedDB && Element.prototype.replaceChildren && Array.prototype.flatMap); } catch (e) { ok = false; }
  if (ok) return;
  document.addEventListener('DOMContentLoaded', function () {
    var d = document.createElement('div');
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;inset:0;z-index:999;background:#11131A;color:#F5C542;padding:32px 20px;font:14px/1.6 monospace;text-align:center';
    d.textContent = 'O COIN QUEST PRECISA DE UM NAVEGADOR MAIS NOVO. No iPhone, atualize para o iOS 16.4 ou mais recente. No Android, atualize o "Android System WebView" e o Chrome na Play Store.';
    document.body.appendChild(d);
  });
})();
