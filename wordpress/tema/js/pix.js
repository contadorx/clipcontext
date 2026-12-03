/* O Pix do site (Build 91; B131: em todo lugar onde houver um).
 *
 * O tema já escreveu na página o "copia e cola" (o código BR Code, montado em
 * PHP a partir das opções do tema) e a caixa vazia do QR. Aqui só se desenha o
 * QR a partir desse mesmo código, no navegador de quem visita, e se liga o
 * botão de copiar — em CADA bloco com `data-pix` da página (a página Apoiar, a
 * faixa da home, o fim do artigo). Nada é enviado a lugar nenhum.
 *
 * O desenho do QR é da biblioteca qrcode-generator (Kazuhiko Arase, licença
 * MIT), em js/qrcode.js — servida pelo próprio site, porque o CSP só aceita
 * scripts daqui. */
(function () {
  var caixas = document.querySelectorAll('[data-pix]');
  Array.prototype.forEach.call(caixas, function (cx) {
    var codigo = cx.getAttribute('data-pix') || '';
    var alvo = cx.querySelector('.pixQr');
    if (alvo && typeof qrcode === 'function' && codigo) {
      try {
        var qr = qrcode(0, 'M');
        qr.addData(codigo);
        qr.make();
        alvo.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true,
                                           alt: alvo.getAttribute('aria-label') || 'QR Code Pix' });
      } catch (e) { alvo.hidden = true; }
    }
    var bt = cx.querySelector('.pixCopiar'), msg = cx.querySelector('.pixMsg'), campo = cx.querySelector('.pixCola');
    if (!bt) return;
    bt.addEventListener('click', function () {
      var ok = function () { if (msg) msg.textContent = bt.getAttribute('data-ok') || 'Copiado.'; };
      var falhou = function () {
        if (campo) { campo.select(); try { document.execCommand('copy'); ok(); } catch (e) {} return; }
        var t = document.createElement('textarea'); t.value = codigo; t.setAttribute('readonly', '');
        t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); ok(); } catch (e) {} document.body.removeChild(t);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(codigo).then(ok, falhou);
      else falhou();
    });
  });
})();
