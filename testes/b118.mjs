/* O CONFERIR E AS MINIATURAS COMO NA MOCK (Build 118, relato de 03/12:
 * "o aplicativo não ficou igual à mock").
 *
 *   [1] as miniaturas são cartões de pelo menos 200 px, a legenda em letra de
 *       texto (não de máquina), o selo de estado à esquerda, e as ações à vista;
 *   [2] o conferir não tem caixa dentro de caixa: o resumo e o organizar são
 *       faixas sem borda própria; sem letrinhas a/b/c, sem placar repetido.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8718, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8718/app.html?lang=pt'); await pg.waitForTimeout(500);
  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '6');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 6, null, { timeout: 40000 });
  await pg.waitForTimeout(800);

  console.log('[1] os cartões');
  const c = await pg.evaluate(() => {
    const f = document.querySelector('#thumbs figure'), r = f.getBoundingClientRect();
    const cap = getComputedStyle(f.querySelector('figcaption .passo')).fontFamily;
    const selo = f.querySelector('.estadoSelo').getBoundingClientRect();
    const ed = f.querySelector('.editar');
    return { larg: Math.round(r.width), mono: /mono|Menlo|Consolas/i.test(cap), seloEsq: selo.left - r.left < r.width / 2,
             edVis: getComputedStyle(ed).opacity === '1' && ed.offsetParent !== null };
  });
  ok('pelo menos 200 px', c.larg >= 200, String(c.larg));
  ok('a legenda em letra de texto', !c.mono);
  ok('o selo à esquerda', c.seloEsq);
  ok('e o Editar no cartão (B124: ícone que aparece com o mouse)', c.edVis);

  console.log('\n[2] sem caixa dentro de caixa');
  const b = await pg.evaluate(() => {
    const bord = (id) => { const s = getComputedStyle(document.getElementById(id)); return s.borderTopWidth + ' ' + s.borderLeftWidth; };
    return { resumo: bord('resumoRev'), org: getComputedStyle(document.getElementById('barraConf')).borderLeftWidth,
             letras: [...document.querySelectorAll('#prevCard .sbN, #cardVideo .sbN')].filter((e) => e.offsetParent !== null).length,
             placar: document.querySelector('.row.placar').offsetParent !== null,
             numeros: [...document.querySelectorAll('.resumoRev .passoN')].filter((e) => e.offsetParent !== null).length };
  });
  ok('o resumo não tem borda própria dos lados', /^0px 0px$/.test(b.resumo), b.resumo);
  ok('nem a barra de ações (B123: o organizar virou menu dela)', /^0px$/.test(b.org), b.org);
  ok('sem letrinhas a/b/c', b.letras === 0, String(b.letras));
  ok('sem o placar repetido', !b.placar);
  ok('sem os números 1/2 nos botões', b.numeros === 0);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nConferir como na mock (Build 118): tudo passou.');
process.exit(falhas ? 1 : 0);
