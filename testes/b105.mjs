/* O TÍTULO DO PASSO PELA BARRA DO FIORI (Build 105).
 *
 *   [1] o passo sem anotação ganha o nome do app lido na barra superior,
 *       sem a marca (à esquerda) e sem o canto do usuário (à direita);
 *   [2] o passo que já tem anotação não é tocado;
 *   [3] tela sem texto na barra não ganha título;
 *   [4] o título aparece no campo da miniatura, editável.
 * A leitura da tela (OCR) é simulada: as palavras são postas no quadro como o
 * reconhecimento as devolveria.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8707, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8707/app.html?lang=pt');
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(400);
  const n = await pg.evaluate(() => {
    const q = window.__quadros().filter((f) => f.keep);
    const w = (txt, x, y, ww) => ({ txt, x, y, w: ww || 0.06, h: 0.03 });
    q[0].palavras = [w('SAP', 0.01, 0.02, 0.04), w('Gerenciar', 0.20, 0.02), w('pedidos', 0.27, 0.02), w('de', 0.34, 0.02, 0.02),
                     w('compra', 0.37, 0.02), w('LP', 0.95, 0.02, 0.03), w('Fornecedor', 0.1, 0.4)];
    q[1].nota = 'minha anotação'; q[1].palavras = [w('Criar', 0.2, 0.02), w('pedido', 0.27, 0.02)];
    q[2].palavras = [w('Total', 0.3, 0.5), w('1.234,00', 0.4, 0.5)];
    return window.__sugerirTitulos();
  });
  const notas = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).map((f) => f.nota || ''));
  console.log('[1] o nome do app vira o título');
  ok('o passo 1 ganhou "Gerenciar pedidos de compra"', notas[0] === 'Gerenciar pedidos de compra', notas[0]);
  ok('sem a marca e sem o canto do usuário', !/SAP|LP/.test(notas[0]), notas[0]);
  console.log('\n[2] o que a pessoa escreveu fica');
  ok('o passo 2 manteve a anotação', notas[1] === 'minha anotação', notas[1]);
  console.log('\n[3] sem texto na barra, sem título');
  ok('o passo 3 ficou vazio', notas[2] === '', notas[2]);
  ok('e a função contou um título', n === 1, String(n));
  console.log('\n[4] no campo da miniatura');
  const campo = await pg.locator('#thumbs figure').first().locator('input.nota').inputValue();
  ok('o campo mostra o título, editável', campo === 'Gerenciar pedidos de compra', campo);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nTítulo pela barra do Fiori (Build 105): tudo passou.');
process.exit(falhas ? 1 : 0);
