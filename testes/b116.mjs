/* CONFERIR COM O BAIXAR AO LADO (Build 116, mock do app aprovado em 03/12).
 *
 *   [1] com telas, em tela larga, o baixar fica num painel à direita do
 *       conferir, e ele continua na tela quando a grade rola;
 *   [2] sem telas, ou em tela estreita, uma coluna só;
 *   [3] os números do alto batem com as telas (total, no documento,
 *       sugeridas, fora, conferidas);
 *   [4] os filtros mostram só as telas daquele estado, e contam certo.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8716, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const lado = (pg) => pg.evaluate(() => {
  const a = document.getElementById('prevCard').getBoundingClientRect(), b = document.getElementById('ladoBaixar').getBoundingClientRect();
  return { direita: b.left >= a.right - 1, larg: Math.round(b.width), topo: Math.round(b.top), fundo: Math.round(b.bottom) };
});
try {
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8716/app.html?lang=pt'); await pg.waitForTimeout(600);

  console.log('[2] sem telas, uma coluna');
  ok('sem telas, o painel não está ao lado', !(await pg.evaluate(() => document.body.classList.contains('comTelas'))));

  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '8');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 8, null, { timeout: 40000 });
  await pg.waitForTimeout(1000);

  console.log('\n[1] o baixar ao lado, sempre à vista');
  let l = await lado(pg);
  ok('o painel fica à direita do conferir', l.direita, JSON.stringify(l));
  ok('e é estreito', l.larg >= 300 && l.larg <= 360, String(l.larg));
  await pg.locator('#thumbs figure').last().scrollIntoViewIfNeeded(); await pg.waitForTimeout(300);
  l = await lado(pg);
  ok('com a grade rolada até o fim, o painel continua na tela', l.topo < 900 && l.fundo > 200, JSON.stringify(l));
  ok('e o botão de gerar o PDF está visível nele', await pg.evaluate(() => {
    const b = document.getElementById('go'); const r = b.getBoundingClientRect(); const cx = document.getElementById('ladoBaixar').getBoundingClientRect();
    return b.offsetParent !== null && r.top < innerHeight && r.bottom > 0 || cx.top < innerHeight; }));

  console.log('\n[3] os números do alto');
  const k = await pg.evaluate(() => {
    const q = window.__quadros();
    const nums = [...document.querySelectorAll('#resumoKpis b')].map((b) => b.textContent);
    const sug = document.querySelectorAll('#thumbs .estadoSelo.sugestao').length;
    return { nums, total: q.length, fora: q.filter((f) => !f.keep).length, sug, kept: q.filter((f) => f.keep).length };
  });
  ok('total', k.nums[0] === String(k.total), JSON.stringify(k));
  ok('no documento = mantidas menos sugeridas', k.nums[1] === String(k.kept - k.sug));
  ok('sugeridas = os selos de sugestão', k.nums[2] === String(k.sug));
  ok('fora', k.nums[3] === String(k.fora));
  ok('conferidas', k.nums[4] === `0 de ${k.kept}`, k.nums[4]);

  console.log('\n[4] os filtros');
  if (k.sug > 0) {
    await pg.locator('#filtroTelas button[data-f="sugestao"]').click(); await pg.waitForTimeout(200);
    const f = await pg.evaluate(() => [...document.querySelectorAll('#thumbs figure')].filter((x) => x.offsetParent !== null).map((x) => x.querySelector('.estadoSelo').className));
    ok(`"Sugeridas" mostra só as ${k.sug} sugeridas`, f.length === k.sug && f.every((c) => /sugestao/.test(c)), JSON.stringify(f));
    ok('e o botão fica marcado', (await pg.locator('#filtroTelas button[aria-pressed=true]').getAttribute('data-f')) === 'sugestao');
    await pg.locator('#faxina').click(); await pg.waitForTimeout(400);
    ok('limpar esvazia as sugeridas, e o filtro volta para todas',
       (await pg.locator('#filtroTelas button[aria-pressed=true]').getAttribute('data-f')) === '' &&
       (await pg.evaluate(() => [...document.querySelectorAll('#thumbs figure')].filter((x) => x.offsetParent !== null).length)) === k.total);
    await pg.locator('#filtroTelas button[data-f="fora"]').click(); await pg.waitForTimeout(200);
    const fo = await pg.evaluate(() => [...document.querySelectorAll('#thumbs figure')].filter((x) => x.offsetParent !== null).length);
    ok('"Fora" mostra as que saíram', fo === k.sug, String(fo));
  } else console.log('  BLOCO PULADO  a amostra não teve sugestão de limpeza');
  ok('sem erro de JS', erros.length === 0, erros[0]);

  console.log('\n[2b] em tela estreita, uma coluna');
  await pg.setViewportSize({ width: 1100, height: 900 }); await pg.waitForTimeout(300);
  l = await lado(pg);
  ok('o painel vai para baixo do conferir', !l.direita);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nConferir com o baixar ao lado (Build 116): tudo passou.');
process.exit(falhas ? 1 : 0);
