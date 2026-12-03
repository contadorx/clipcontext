/* OS CARTÕES AGRUPADOS POR PASSO (Build 124, mock de 03/12).
 *
 *   [1] um título por passo ("Passo N · k telas") acima do primeiro cartão
 *       dele, e o cartão não repete o "Passo N";
 *   [2] as ações são ícones no canto superior direito da imagem: editar,
 *       juntar ao passo anterior, mover e descartar; aparecem com o mouse e
 *       com o foco;
 *   [3] "juntar ao passo anterior" junta de fato (um título a menos) e volta;
 *       o ícone de descartar tira a tela do documento;
 *   [4] no celular, duas colunas.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8724, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const abrir = async (pg) => {
  await pg.goto('http://localhost:8724/app.html?lang=pt'); await pg.waitForTimeout(500);
  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '6');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 6, null, { timeout: 40000 });
  await pg.waitForTimeout(800);
};
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await abrir(pg);

  console.log('[1] o título do passo');
  const c = await pg.evaluate(() => ({
    cabs: [...document.querySelectorAll('#thumbs .passoCab')].map((p) => p.textContent.trim()),
    mantidos: [...document.querySelectorAll('#thumbs figure:not(.off)')].length,
    primeiro: document.querySelector('#thumbs').firstElementChild.className,
    passoNoCartao: [...document.querySelectorAll('#thumbs figcaption .passo')].filter((e) => e.offsetParent).length }));
  ok('um título por passo, antes do primeiro cartão', c.cabs.length >= 1 && c.primeiro === 'passoCab', JSON.stringify(c.cabs.slice(0, 3)));
  ok('"Passo 1 · 1 tela"', /^Passo 1\s+1 tela$/.test(c.cabs[0] || ''), c.cabs[0]);
  ok('o cartão não repete o passo', c.passoNoCartao === 0, String(c.passoNoCartao));

  console.log('\n[2] as ações no canto da imagem');
  const f2 = pg.locator('#thumbs figure').nth(1);
  await f2.hover(); await pg.waitForTimeout(250);
  const pos = await f2.evaluate((f) => {
    const a = f.querySelector('.acoes').getBoundingClientRect(), im = f.querySelector('.toque').getBoundingClientRect();
    return { dentro: a.top >= im.top && a.bottom <= im.bottom && a.right <= im.right + 1, direita: a.left > im.left + im.width / 2,
             op: getComputedStyle(f.querySelector('.acoes')).opacity,
             quais: [...f.querySelectorAll('.acoes button')].filter((b) => b.offsetParent).map((b) => b.className.split(' ')[0]) };
  });
  ok('sobre a imagem, à direita', pos.dentro && pos.direita, JSON.stringify(pos));
  ok('aparecem com o mouse', pos.op === '1', pos.op);
  ok('editar, juntar, mover e descartar', ['editar', 'junta', 'mover', 'fora'].every((k) => pos.quais.includes(k)), pos.quais.join(','));
  const semMouse = await pg.locator('#thumbs figure').nth(3).evaluate((f) => getComputedStyle(f.querySelector('.acoes')).opacity);
  ok('e somem sem ele', semMouse === '0', semMouse);
  ok('o primeiro cartão não oferece juntar', await pg.locator('#thumbs figure').first().locator('.junta').isHidden());

  console.log('\n[3] juntar e descartar');
  const antes = await pg.locator('#thumbs .passoCab').count();
  await f2.hover(); await f2.locator('.junta').click(); await pg.waitForTimeout(300);
  const depois = await pg.locator('#thumbs .passoCab').count();
  ok('juntar tira um título', depois === antes - 1, `${antes} → ${depois}`);
  ok('e o primeiro passo passa a ter 2 telas', /2 telas/.test(await pg.locator('#thumbs .passoCab').first().textContent()));
  const f2b = pg.locator('#thumbs figure').nth(1);
  await f2b.hover(); await f2b.locator('.junta').click(); await pg.waitForTimeout(300);
  ok('e separar devolve', (await pg.locator('#thumbs .passoCab').count()) === antes);
  const f3 = pg.locator('#thumbs figure').nth(2);
  await f3.hover(); await f3.locator('.fora').click(); await pg.waitForTimeout(300);
  ok('o ícone de descartar tira a tela', await pg.locator('#thumbs figure').nth(2).evaluate((f) => f.classList.contains('off')));

  console.log('\n[4] no celular');
  const p2 = await (await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true })).newPage();
  await abrir(p2);
  const ncol = await p2.evaluate(() => getComputedStyle(document.getElementById('thumbs')).gridTemplateColumns.split(' ').length);
  ok('duas colunas', ncol === 2, String(ncol));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nCartões agrupados por passo (Build 124): tudo passou.');
