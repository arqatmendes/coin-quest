/* Coin Quest — iPhone/web: funciona offline e avisa quando há uma versão nova (não usado no app Android) */
(function () {
  if (/CoinQuestAndroid/.test(navigator.userAgent) || !('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  // a 1ª versão registrava um service worker na raiz do site (fora de /www/): desliga esse registro antigo
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => { if (!/\/www\/$/.test(r.scope)) r.unregister(); })).catch(() => {});
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (w) => {
      if (!w || !navigator.serviceWorker.controller) return;
      const bar = document.createElement('button');
      bar.className = 'update-bar'; bar.textContent = '✨ NOVA VERSÃO DO COIN QUEST — TOQUE PARA ATUALIZAR';
      bar.onclick = () => { w.postMessage('skipWaiting'); bar.textContent = 'ATUALIZANDO…'; };
      document.body.appendChild(bar);
    };
    if (reg.waiting) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    });
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
})();
