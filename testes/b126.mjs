/* A REVISÃO COM O LADO CHEIO E A BARRA FIXA (Build 126, relato de 03/12: "o
 * quadro do lado era melhor utilizado, incluindo anotações com texto longo e
 * não caixa de uma linha, e mais informações; havia uma barra fixa").
 *
 *   [1] a anotação é uma caixa de várias linhas; Enter quebra a linha (não
 *       avança) e Ctrl+Enter mantém e avança;
 *   [2] ao lado da imagem: hora, tempo no vídeo e fala;
 *   [3] a barra das ações fica presa no rodapé da janela, de ponta a ponta,
 *       com "Tela N de M · K conferidas".
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8725, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 860 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8725/app.html?lang=pt'); await pg.waitForTimeout(500);
  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '5');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 5, null, { timeout: 40000 });
  await pg.waitForTimeout(600);
  await pg.locator('#revisar').click(); await pg.waitForTimeout(700);

  console.log('[1] a anotação');
  const cx = await pg.evaluate(() => { const e = document.getElementById('revNotaEd'); return { tag: e.tagName, alt: Math.round(e.getBoundingClientRect().height) }; });
  ok('é uma caixa de várias linhas', cx.tag === 'TEXTAREA' && cx.alt >= 90, JSON.stringify(cx));
  const pos = () => pg.locator('#revPos').textContent();
  await pg.locator('#revNotaEd').click();
  await pg.keyboard.type('Primeira linha'); await pg.keyboard.press('Enter'); await pg.keyboard.type('segunda linha');
  ok('Enter quebra a linha e não avança', (await pg.inputValue('#revNotaEd')) === 'Primeira linha\nsegunda linha' && /^Tela 1 de/.test(await pos()), await pos());
  await pg.keyboard.press('Control+Enter'); await pg.waitForTimeout(300);
  ok('Ctrl+Enter mantém e avança', /^Tela 2 de/.test(await pos()), await pos());
  ok('e a anotação ficou no passo 1', await pg.evaluate(() => window.__quadros().filter((f) => f.keep)[0].nota === 'Primeira linha\nsegunda linha'));

  console.log('\n[2] o que se sabe da tela');
  const info = await pg.evaluate(() => [...document.querySelectorAll('#revInfo dt')].map((d) => d.textContent + '=' + d.nextElementSibling.textContent));
  ok('hora, no vídeo e fala', /^Hora=/.test(info[0] || '') && /^No vídeo=\d/.test(info[1] || '') && /^Fala=/.test(info[2] || ''), info.join(' | '));

  console.log('\n[3] a barra presa no rodapé');
  const b = await pg.evaluate(() => { const r = document.getElementById('revBarra').getBoundingClientRect(); return { pos: getComputedStyle(document.getElementById('revBarra')).position, fundo: Math.round(innerHeight - r.bottom), larg: Math.round(r.width), vw: innerWidth }; });
  ok('fixa no rodapé da janela, de ponta a ponta', b.pos === 'fixed' && b.fundo === 0 && b.larg >= b.vw - 20, JSON.stringify(b));
  ok('"Tela 2 de 5 · 1 conferidas" à esquerda', /^Tela 2 de 5 · 1 conferida/.test(await pos()), await pos());
  await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForTimeout(200);
  ok('e continua lá com a página no alto', await pg.evaluate(() => Math.round(innerHeight - document.getElementById('revBarra').getBoundingClientRect().bottom) === 0));
  await pg.locator('#revSair').click(); await pg.waitForTimeout(300);
  ok('fora da revisão, ela não fica presa', await pg.evaluate(() => !document.body.classList.contains('revendo')));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA revisão com o lado cheio e a barra fixa (Build 126): tudo passou.');
