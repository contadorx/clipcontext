/* TELAS POR PÁGINA, À VISTA (Build 142, relato de 04/12: "o pdf default é
 * figuras pequenas? queria que isso ficasse visível, pois é importante figura
 * única, duas ou várias, talvez com um select antes de baixar").
 *
 * O automático virava a grade de 6 por página quando não havia fala — o caso
 * do genérico "só as telas". Cobra-se:
 *   [1] o seletor "Telas" mora no Baixar, ao lado do PDF, à vista;
 *   [2] o genérico começa em "2 por página", e não na grade;
 *   [3] escolher ali muda o leiaute do PDF; trocar o tipo (Ata) reflete ali.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8739, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8739/app.html?lang=pt'); await pg.waitForTimeout(800);
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.evaluate(() => document.body.classList.add('verFala'));
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '6');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 6, null, { timeout: 40000 });
  await pg.evaluate(() => document.body.classList.remove('verFala')); await pg.waitForTimeout(1200);

  console.log('[1] à vista');
  ok('"Telas" no Baixar, à vista', await pg.locator('#recCx #layoutSel').isVisible());
  const g = await pg.evaluate(() => { const a = document.getElementById('recPrim').getBoundingClientRect(), b = document.getElementById('layoutRec').getBoundingClientRect(); return b.top >= a.top && b.top - a.bottom < 40; });
  ok('logo abaixo do Gerar PDF', g);
  const ops = await pg.locator('#layoutSel option').allTextContents();
  ok('uma, duas ou várias por página', ops.length === 3 && /1 por página/.test(ops[0]) && /2 por página/.test(ops[1]) && /6 por página/.test(ops[2]), JSON.stringify(ops));

  console.log('\n[2] o genérico não começa na grade');
  ok('"2 por página" de saída', (await pg.inputValue('#layoutSel')) === 'full' && (await pg.inputValue('#layout')) === 'full');
  ok('e o resumo das opções do PDF diz o mesmo', /duas telas por página/.test(await pg.locator('#opPdfRes').textContent()));

  console.log('\n[3] escolher ali vale para o PDF');
  await pg.selectOption('#layoutSel', 'uma'); await pg.waitForTimeout(200);
  ok('"1 por página" muda o leiaute do PDF', (await pg.inputValue('#layout')) === 'uma');
  await pg.selectOption('#modeloBaixar', 'ata'); await pg.waitForTimeout(900);
  ok('o tipo Ata traz a grade, e o seletor mostra', (await pg.inputValue('#layout')) === 'grid' && (await pg.inputValue('#layoutSel')) === 'grid');
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nTelas por página à vista (Build 142): tudo passou.');
process.exit(falhas ? 1 : 0);
