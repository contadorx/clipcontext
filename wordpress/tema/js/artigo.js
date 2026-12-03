/* O índice da lateral do artigo (Build 114): marca a seção que está na tela.
 * Só leitura do que já está na página; nada é enviado a lugar nenhum. */
(function () {
  var links = Array.prototype.slice.call(document.querySelectorAll('.aIndice a'));
  if (!links.length || !('IntersectionObserver' in window)) return;
  var alvos = links.map(function (a) { return document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); });
  function marcar(i) { links.forEach(function (a, k) { a.classList.toggle('on', k === i); if (k === i) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); }); }
  var visiveis = {};
  var ob = new IntersectionObserver(function (ents) {
    ents.forEach(function (e) { visiveis[alvos.indexOf(e.target)] = e.isIntersecting; });
    for (var i = 0; i < alvos.length; i++) if (visiveis[i]) { marcar(i); return; }
  }, { rootMargin: '-70px 0px -60% 0px' });
  alvos.forEach(function (el) { if (el) ob.observe(el); });
  marcar(0);
})();
