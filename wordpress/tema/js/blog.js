/* A lista de guias e artigos (Build 93): busca, tema e filtros rápidos, tudo
 * no navegador. Os temas são as etiquetas do WordPress; os filtros rápidos são
 * links de verdade para a página da etiqueta, e aqui viram filtro sem recarregar. */
(function () {
  var tab = document.getElementById('blogTab');
  if (!tab) return;
  var busca = document.getElementById('fBusca'), tema = document.getElementById('fTema');
  var limpar = document.getElementById('fLimpar'), conta = document.getElementById('blogConta');
  var vazio = document.getElementById('blogVazio'), form = document.getElementById('blogFiltro');
  var chips = Array.prototype.slice.call(document.querySelectorAll('.chips .chipf'));
  /* B113: as linhas são cartões (.bRow) com capa; o primeiro visível é o destaque. */
  var linhas = Array.prototype.slice.call(tab.querySelectorAll('.bRow'));
  function aplicar() {
    var q = (busca.value || '').trim().toLowerCase(), t = tema.value, n = 0;
    linhas.forEach(function (tr) {
      var temas = (tr.getAttribute('data-temas') || '').split('|');
      var ok = (!q || (tr.getAttribute('data-busca') || '').indexOf(q) >= 0) && (!t || temas.indexOf(t) >= 0);
      tr.hidden = !ok;
      tr.classList.toggle('bDest', ok && n === 0);
      if (ok) n++;
    });
    chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-tema') === t)); });
    if (conta) conta.textContent = '(' + n + ')';
    if (vazio) vazio.hidden = n > 0;
  }
  if (form) form.addEventListener('submit', function (e) { e.preventDefault(); });
  busca.addEventListener('input', aplicar);
  tema.addEventListener('change', aplicar);
  limpar.addEventListener('click', function () { busca.value = ''; tema.value = ''; aplicar(); });
  chips.forEach(function (c) {
    c.addEventListener('click', function (e) {
      e.preventDefault();
      var v = c.getAttribute('data-tema');
      tema.value = (tema.value === v) ? '' : v;
      aplicar();
    });
  });
})();
