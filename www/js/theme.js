/* Coin Quest — aplica o tema antes de desenhar a página (evita piscar no tema errado) */
(function () {
  try {
    var t = JSON.parse(localStorage.getItem('cq.theme'));
    document.documentElement.dataset.theme = t || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  } catch (e) {}
})();
