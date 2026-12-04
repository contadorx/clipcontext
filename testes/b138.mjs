/* A PRIMEIRA GRAVAÇÃO, GUIADA (Build 138, pedido de 04/12).
 *
 * Três dicas curtas, cada uma no momento dela, e só na primeira vez:
 *   [1] na entrada, "1 de 3" acima dos cartões; some no "Entendi" e não volta;
 *       abrir um vídeo também a dá por vista;
 *   [2] (a da janelinha é a do Build 121, cobrada em b121.mjs);
 *   [3] no conferir, "3 de 3" logo abaixo da barra; some no "Entendi" e não
 *       volta.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8736, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const URL = 'http://localhost:8736/app.html?lang=pt';
const extrair = async (pg) => {
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.evaluate(() => document.body.classList.add('verFala'));
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '6');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 6, null, { timeout: 40000 });
  await pg.evaluate(() => document.body.classList.remove('verFala')); await pg.waitForTimeout(1200);
};
try {
  const ctx = await br.newContext({ viewport: { width: 1366, height: 900 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto(URL); await pg.waitForTimeout(900);

  console.log('[1] a dica da entrada');
  ok('"1 de 3" à vista na primeira vez', await pg.locator('#guia1').isVisible() && /1 de 3/.test(await pg.locator('#guia1').innerText()));
  const g = await pg.evaluate(() => { const a = document.getElementById('guia1').getBoundingClientRect(), b = document.getElementById('viaRec').getBoundingClientRect(); return a.bottom <= b.top + 1; });
  ok('acima dos cartões', g);
  await pg.locator('#guia1 [data-guia]').click(); await pg.waitForTimeout(150);
  ok('some no "Entendi"', await pg.locator('#guia1').isHidden());
  await pg.reload(); await pg.waitForTimeout(900);
  ok('e não volta', await pg.locator('#guia1').isHidden());

  console.log('\n[3] a dica do conferir');
  await extrair(pg);
  ok('"3 de 3" à vista quando as telas chegam', await pg.locator('#guia3').isVisible() && /Gerar PDF/.test(await pg.locator('#guia3').innerText()));
  const g3 = await pg.evaluate(() => { const a = document.getElementById('guia3').getBoundingClientRect(), b = document.getElementById('barraConf').getBoundingClientRect(), c = document.getElementById('thumbs').getBoundingClientRect(); return a.top >= b.bottom - 1 && a.bottom <= c.top; });
  ok('entre a barra e a grade', g3);
  await pg.locator('#guia3 [data-guia]').click(); await pg.waitForTimeout(150);
  ok('some no "Entendi"', await pg.locator('#guia3').isHidden());
  ok('sem erro de JS', erros.length === 0, erros[0]);

  console.log('\n[1b] abrir um vídeo também dá a 1 por vista');
  const pg2 = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  await pg2.goto(URL); await pg2.waitForTimeout(900);
  await extrair(pg2);
  ok('a 1 fica dada', await pg2.evaluate(() => (localStorage.getItem('Walkstamp.guia') || '').includes('1')));
  ok('a 3 aparece mesmo assim', await pg2.locator('#guia3').isVisible());
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA primeira gravação guiada (Build 138): tudo passou.');
process.exit(falhas ? 1 : 0);
