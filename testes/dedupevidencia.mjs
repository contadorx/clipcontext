/* A LIMPEZA EM LOTE NÃO TIRA O QUE A PESSOA DISSE QUE IMPORTA (Build 76, A02).
 *
 * O diagnóstico de 02/12 reduziu 12 quadros a 2 com "Descartar repetidos", e
 * foram junto telas marcadas, anotadas e uma que só mudava um centavo. Para a
 * assinatura de imagem, um centavo é "quase igual"; para a evidência, é a
 * prova.
 *
 *   [1] num vídeo em que só o relógio muda, há candidatos a repetido;
 *   [2] com uma nota em cada quadro, nenhum é candidato, e o botão não tira
 *       nada;
 *   [3] sem as notas, os candidatos voltam (a proteção é a nota, e não um
 *       defeito que desligou a limpeza).
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/so-relogio.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }

const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8996, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  const ctx = await br.newContext({ viewport: { width: 1250, height: 980 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8996/app.html?lang=pt');
  await pg.waitForTimeout(400);
  await pg.setInputFiles('#file', AMOSTRA);
  await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '6');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 6, null, { timeout: 40000 });
  await pg.waitForTimeout(600);

  const candidatos = () => pg.evaluate(() => {
    const m = (document.getElementById('dedup').textContent || '').match(/\((\d+)\)/);
    return m ? +m[1] : 0;
  });
  const mantidos = () => pg.evaluate(() => document.querySelectorAll('#thumbs figure:not(.off)').length);
  const notas = async (txt) => {
    const n = await pg.locator('#thumbs figure').count();
    for (let i = 0; i < n; i++) await pg.locator('#thumbs figure').nth(i).locator('input.nota').fill(txt);
    await pg.waitForTimeout(400);
  };

  console.log('[1] só o relógio muda: há candidatos a repetido');
  const n0 = await candidatos();
  ok('a limpeza vê repetidos', n0 > 0, n0 + ' candidato(s)');

  console.log('\n[2] com uma nota em cada quadro');
  await notas('confere o valor desta tela');
  ok('nenhum quadro anotado é candidato', (await candidatos()) === 0, await pg.locator('#dedup').textContent());
  const antes = await mantidos();
  await pg.evaluate(() => document.getElementById('dedup').click());
  await pg.waitForTimeout(500);
  ok('e o botão não descarta nenhum', (await mantidos()) === antes, antes + ' → ' + (await mantidos()));

  console.log('\n[3] sem as notas');
  await notas('');
  ok('os candidatos voltam', (await candidatos()) === n0, (await candidatos()) + ' de ' + n0);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nlimpeza protege a evidência');
process.exit(falhas ? 1 : 0);
