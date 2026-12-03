/* O PIX À MÃO, SEM NAVEGAR (Build 131, pedido de 03/12: "coloca o QR code do
 * Pix na home e em outras áreas, como artigos e no app, para ter a doação
 * diretamente, sem precisar navegar na página").
 *
 *   [1] TEMA: a faixa de apoio da home vira QR + "Pix copia e cola" quando há
 *       chave; sem chave, o marcador some e a faixa fica como era;
 *   [2] TEMA: o endereço que o app consulta é público, devolve o código e a
 *       biblioteca do QR do próprio site; sem chave, 404;
 *   [3] TEMA: o fim do artigo ganha o "copia e cola" ao lado do QR;
 *   [4] SITE: o pix.js desenha o QR e liga o copiar em CADA bloco da página;
 *   [5] APP: com o endereço respondendo, o QR aparece no "Documento pronto" e
 *       no "?" (Apoiar com Pix), e o copiar copia o código; sem ele, nada.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import { execFileSync } from 'child_process';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const php = (...a) => JSON.parse(execFileSync('php', [`${RAIZ_WS}/testes/_wpfunc.php`, ...a], { encoding: 'utf8' }));

console.log('[1] a faixa da home');
const com = php('com', 'pt'), sem = php('sem', 'pt'), en = php('com', 'en');
ok('com chave: a faixa ganha o código, o QR e "Pix copia e cola"', /class="apoioFaixa apoioHome" data-pix="000201/.test(com.mini) && /class="pixQr"/.test(com.mini) && /Pix copia e cola/.test(com.mini) && /Aponte a câmera/.test(com.mini));
ok('o "copia e cola" fica ao lado de "Apoiar com Pix"', /class="apoioAcoes"><a class="btn btnApoio"[^>]*>[^<]*<\/a><button type="button" class="pixCopiar"/.test(com.mini));
ok('sem chave: os marcadores somem', !/pixMini|pixCopiaSlot|data-pix/.test(sem.mini), sem.mini.slice(0, 120));
ok('em inglês, "Pix copy and paste"', /Pix copy and paste/.test(en.mini));

console.log('\n[2] o endereço do app');
ok('público, com o código e a biblioteca do site', com.publico && com.rest.ok && /^000201/.test(com.rest.codigo) && /\/js\/qrcode\.js/.test(com.rest.qrjs), JSON.stringify(com.rest).slice(0, 120));
ok('sem chave: 404', sem.rest.status === 404);

console.log('\n[3] o fim do artigo');
const art = execFileSync('php', [`${RAIZ_WS}/testes/_wptema.php`, `${RAIZ_WS}/dist/wordpress/tema/walkstamp/conteudo.json`, 'post', 'cenario-nao-e-roteiro', 'pt'], { encoding: 'utf8', env: { ...process.env, WS_PIX: '1' } });
const faixa = (art.match(/<div class="apoioFaixa apoioHome aApoio"[\s\S]*?class="pixLeg"[\s\S]*?<\/span><\/div><\/div>/) || [''])[0];   // B132: o mesmo desenho da home
ok('QR e "Pix copia e cola" juntos na faixa do fim', /data-pix=/.test(faixa) && /pixQr/.test(faixa) && /pixCopiar/.test(faixa));

const srv = http.createServer((q, r) => {
  const u = q.url;
  if (u.startsWith('/site.css')) { r.writeHead(200, { 'Content-Type': 'text/css' }); return r.end(fs.readFileSync(`${RAIZ_WS}/public/site.css`)); }
  if (u.startsWith('/js/')) { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(fs.readFileSync(`${RAIZ_WS}/wordpress/tema${u.split('?')[0]}`)); }
  if (u.startsWith('/?rest_route=/walkstamp/v1/pix')) {
    if (process.env.SEM) { r.writeHead(404); return r.end('{}'); }
    r.writeHead(200, { 'Content-Type': 'application/json' });
    return r.end(JSON.stringify({ ok: true, codigo: com.rest.codigo, chave: 'teste@exemplo.com', nome: 'WALKSTAMP', qrjs: '/js/qrcode.js?ver=1.9' }));
  }
  if (u.startsWith('/pagina')) {
    r.writeHead(200, { 'Content-Type': 'text/html' });
    return r.end(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><link rel=stylesheet href="/site.css"><body><main class="wrap" style="max-width:1180px;margin:0 auto;padding:16px">${com.mini}${faixa}</main><script src="/js/qrcode.js"></script><script src="/js/pix.js"></script>`);
  }
  r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8'));
});
await new Promise((r) => srv.listen(8730, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
try {
  console.log('\n[4] o pix.js em cada bloco');
  const c1 = await br.newContext(); await c1.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8730' });
  const pg = await c1.newPage();
  await pg.goto('http://localhost:8730/pagina'); await pg.waitForTimeout(300);
  ok('os dois QR desenhados (home e artigo)', (await pg.locator('[data-pix] .pixQr svg').count()) === 2);
  /* B132: a faixa da home proporcional — QR pequeno, botões lado a lado, uma fileira só */
  const fx = await pg.evaluate(() => { const f = document.querySelector('.apoioHome'), q = f.querySelector('.pixQr').getBoundingClientRect(),
    a = f.querySelector('.btnApoio').getBoundingClientRect(), b = f.querySelector('.pixCopiar').getBoundingClientRect();
    return { qr: Math.round(q.width), alt: Math.round(f.getBoundingClientRect().height), lado: Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) < 4 && Math.abs(a.height - b.height) < 3 && b.left > a.left,
             qrDir: q.left > b.right, fundoBt: getComputedStyle(f.querySelector('.pixCopiar')).backgroundColor }; });
  ok('o QR pequeno (até 110 px), à direita dos botões', fx.qr <= 110 && fx.qrDir, JSON.stringify(fx));
  ok('"Apoiar com Pix" e "Pix copia e cola" lado a lado, da mesma altura', fx.lado);
  ok('a faixa baixa (até 190 px)', fx.alt <= 190, String(fx.alt));
  await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(150);
  const cel = await pg.evaluate(() => ({ larg: document.documentElement.scrollWidth, qr: Math.round(document.querySelector('.apoioHome .pixQr').getBoundingClientRect().width) }));
  ok('no celular, nada passa da largura e o QR encolhe', cel.larg <= 390 && cel.qr <= 90, JSON.stringify(cel));
  await pg.setViewportSize({ width: 1280, height: 800 });
  await pg.locator('.aApoio .pixCopiar').click(); await pg.waitForTimeout(150);
  const codArt = await pg.locator('.aApoio').getAttribute('data-pix');
  ok('o copiar do artigo copia o código DELE', (await pg.evaluate(() => navigator.clipboard.readText())) === codArt);
  ok('e diz que copiou', /Copiado/.test(await pg.locator('.aApoio .pixMsg').textContent()));

  console.log('\n[5] o app');
  const ap = await c1.newPage(); const erros = []; ap.on('pageerror', (e) => erros.push(e.message));
  await ap.goto('http://localhost:8730/app/?lang=pt'); await ap.waitForTimeout(2600);
  ok('o QR do "Documento pronto" desenhado', await ap.evaluate(() => !!document.querySelector('#pixFim .pixQr svg') && !document.getElementById('pixFim').classList.contains('hide')));
  await ap.locator('#ajudaBtn').click(); await ap.waitForTimeout(100);
  ok('"Apoiar com Pix" no "?"', await ap.locator('#ajudaPix').isVisible());
  await ap.locator('#ajudaPix').click(); await ap.waitForTimeout(150);
  ok('abre o QR ali mesmo', await ap.locator('#pixAjuda .pixQr svg').isVisible());
  await ap.locator('#pixAjuda .pixCopiar').click(); await ap.waitForTimeout(150);
  ok('e o copiar copia o código', (await ap.evaluate(() => navigator.clipboard.readText())) === com.rest.codigo);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }

console.log('\n[5b] o app sem Pix configurado');
{
  const s2 = http.createServer((q, r) => { if (q.url.startsWith('/?rest_route=')) { r.writeHead(404); return r.end('{}'); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8')); });
  await new Promise((r) => s2.listen(8731, r));
  const b2 = await chromium.launch({ executablePath: CHROME_WS });
  try {
    const ap = await b2.newPage(); await ap.goto('http://localhost:8731/app/?lang=pt'); await ap.waitForTimeout(2600);
    ok('nada de Pix aparece', await ap.locator('#ajudaPix').isHidden() && await ap.evaluate(() => document.getElementById('pixFim').classList.contains('hide')));
  } finally { await b2.close(); s2.close(); }
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nO Pix à mão (Build 131): tudo passou.');
process.exit(falhas ? 1 : 0);
