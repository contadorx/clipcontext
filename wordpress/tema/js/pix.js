/* O Pix da página "Apoiar o projeto" (Build 91).
 *
 * O tema já escreveu na página a chave, o "copia e cola" (o código BR Code,
 * montado em PHP a partir das opções do tema) e a caixa vazia do QR. Aqui só se
 * desenha o QR a partir desse mesmo código, no navegador de quem visita, e se
 * liga o botão de copiar. Nada é enviado a lugar nenhum.
 *
 * O desenho do QR é da biblioteca qrcode-generator (Kazuhiko Arase, licença
 * MIT), em js/qrcode.js — servida pelo próprio site, porque o CSP só aceita
 * scripts daqui. */
(function () {
  var cx = document.querySelector('[data-pix]');
  if (!cx) return;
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
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(codigo).then(ok, function () { if (campo) { campo.select(); } });
    } else if (campo) { campo.select(); try { document.execCommand('copy'); ok(); } catch (e) {} }
  });
})();
