/* A REVISÃO ANTES DE GERAR (Build 103).
 *
 *   [1] ao lado do gerar, uma caixa lista o que falta, com a contagem;
 *   [2] cada item leva aonde se resolve (passos sem anotação → a revisão);
 *   [3] resolvido, o item some; sem nada, a caixa diz que está tudo certo;
 *   [4] erro sem descrição e identificação vazia aparecem na evidência;
 *   [5] a caixa só avisa: o botão de gerar continua liberado.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8705, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8705/app.html?lang=pt');
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(500);
  const itens = () => pg.evaluate(() => [...document.querySelectorAll('#agLista li')].map((l) => l.querySelector('span') ? l.querySelector('span').textContent : l.textContent));

  console.log('[1] a caixa lista o que falta');
  ok('a caixa aparece no painel do baixar (B125: painel próprio, acima)', await pg.locator('#ladoBaixar #antesGerar').isVisible());
  let it = await itens();
  ok('com os passos sem anotação contados', it.some((x) => /Passos sem anotação: 3/.test(x)), it.join(' | '));

  console.log('\n[2] o item leva aonde se resolve');
  await pg.locator('#agLista li', { hasText: 'Passos sem anotação' }).locator('button').click();
  await pg.waitForTimeout(600);
  ok('o "Ver" abriu a revisão', await pg.locator('#revBox').isVisible());
  await pg.locator('#revSair').click();

  console.log('\n[3] resolvido, some');
  for (let i = 0; i < 3; i++) await pg.locator('#thumbs figure').nth(i).locator('input.nota').fill('passo ' + (i + 1));
  await pg.evaluate(() => { const t = document.querySelector('#thumbs .toque'); t.click(); t.click(); });
  await pg.waitForTimeout(400);
  it = await itens();
  ok('sem passos sem anotação', !it.some((x) => /Passos sem anotação/.test(x)), it.join(' | '));
  // a sugestão de limpeza também conta; aplicada, some
  if (it.some((x) => /limpeza/.test(x))) { await pg.locator('#faxina').click(); await pg.waitForTimeout(400); it = await itens(); }
  ok('sem nada a resolver, diz que está tudo certo', it.length === 1 && /Tudo certo/.test(it[0]), it.join(' | '));

  console.log('\n[4] na evidência: erro sem descrição e identificação vazia');
  await pg.selectOption('#modelo', 'evidencia'); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const q = window.__quadros().filter((f) => f.keep); q[1].tipo = 'defeito'; q[1].nota = '';
    const t = document.querySelector('#thumbs .toque'); t.click(); t.click(); });
  await pg.waitForTimeout(400);
  it = await itens();
  ok('o erro sem descrição aparece', it.some((x) => /Erros marcados sem descrição: 1/.test(x)), it.join(' | '));
  ok('e a identificação vazia também', it.some((x) => /identificação da evidência está vazia/.test(x)), it.join(' | '));

  console.log('\n[5] só avisa');
  ok('o botão de gerar continua liberado', await pg.locator('#recPrim').isEnabled());
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nAntes de gerar (Build 103): tudo passou.');
process.exit(falhas ? 1 : 0);
