/* ROTEIRO × GRAVAÇÃO E TELAS DO MESMO APP (Build 106).
 *
 *   [1] com roteiro, "Antes de gerar" diz quais passos do roteiro ficaram sem
 *       tela e quantos passos gravados estão fora dele;
 *   [2] sem roteiro, nenhum desses avisos;
 *   [3] "Juntar telas do mesmo app" põe no mesmo passo as telas seguidas com o
 *       mesmo nome na barra do Fiori, sem tocar em quem tem anotação própria;
 *   [4] sem o texto das telas lido, o botão explica o que falta.
 * A leitura da tela (OCR) é simulada, como em b105.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8708, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const abrir = async (pg, n) => {
  await pg.goto('http://localhost:8708/app.html?lang=pt');
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', String(n));
  await pg.locator('#extract').click();
  await pg.waitForFunction((k) => document.querySelectorAll('#thumbs figure').length >= k, n, { timeout: 40000 });
  await pg.waitForTimeout(400);
};
const avisos = (pg) => pg.evaluate(() => (document.getElementById('antesGerar') || {}).textContent || '');
try {
  const ctx = await br.newContext({ viewport: { width: 1300, height: 900 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));

  console.log('[2] sem roteiro, sem aviso de roteiro');
  await abrir(pg, 3);
  let a = await avisos(pg);
  ok('nada sobre o roteiro', !/roteiro/i.test(a), a.slice(0, 120));

  console.log('\n[1] roteiro × gravação');
  await pg.locator('#entradaMostrar').click(); await pg.waitForTimeout(200);   // B123: com telas, a entrada abre pelo "Trocar vídeo"
  await pg.evaluate(() => { const c = document.getElementById('roteiroCx'); if (c) c.classList.remove('hide'); });
  await pg.fill('#roteiroTxt', 'Abrir o app\nFiltrar pedidos\nAprovar pedido\nConferir o status');
  await pg.locator('#roteiroUsar').click(); await pg.waitForTimeout(400);
  a = await avisos(pg);
  ok('diz que 1 passo do roteiro ficou sem tela', /sem tela gravada: 1/.test(a), a.slice(0, 160));
  ok('e qual é', /Conferir o status/.test(a));
  ok('nenhum passo gravado fora do roteiro', !/não estão no roteiro/.test(a));
  await pg.evaluate(() => { const q = window.__quadros().filter((f) => f.keep); q[2].nota = 'Passo improvisado'; });
  // descartar e trazer de volta força a repintura, como um clique da pessoa
  await pg.locator('#thumbs .toque').nth(0).click(); await pg.locator('#thumbs .toque').nth(0).click();
  await pg.waitForTimeout(300);
  a = await avisos(pg);
  ok('trocar um título: 2 sem tela', /sem tela gravada: 2/.test(a), a.slice(0, 160));
  ok('e 1 gravado fora do roteiro', /não estão no roteiro: 1/.test(a), a.slice(0, 200));

  console.log('\n[4] sem leitura das telas, o botão explica');
  await abrir(pg, 4);
  await pg.locator('#orgCx').evaluate((e) => (e.open = true));
  await pg.locator('#agruparApp').click(); await pg.waitForTimeout(200);
  const msg0 = (await pg.locator('#movMsg').textContent() || '').trim();
  ok('pede para ler o texto primeiro', /Leia o texto das telas/.test(msg0), msg0);

  console.log('\n[3] juntar telas do mesmo app');
  await pg.evaluate(() => {
    const q = window.__quadros().filter((f) => f.keep);
    const w = (txt, x) => ({ txt, x, y: 0.02, w: 0.06, h: 0.03 });
    const app = (a, b) => [w(a, 0.2), w(b, 0.27)];
    q.forEach((f) => { f.junto = false; f.nota = ''; f.notaAuto = false; });
    q[0].palavras = app('Gerenciar', 'pedidos'); q[0].nota = 'Gerenciar pedidos'; q[0].notaAuto = true;
    q[1].palavras = app('Gerenciar', 'pedidos'); q[1].nota = 'Gerenciar pedidos'; q[1].notaAuto = true;
    q[2].palavras = app('Gerenciar', 'pedidos'); q[2].nota = 'Filtrar por fornecedor';
    q[3].palavras = app('Criar', 'pedido');
  });
  await pg.locator('#agruparApp').click(); await pg.waitForTimeout(300);
  const r = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).map((f) => ({ j: !!f.junto, n: f.nota || '' })));
  const msg = (await pg.locator('#movMsg').textContent() || '').trim();
  ok('a segunda tela do mesmo app entrou no passo 1', r[1].j, JSON.stringify(r));
  ok('e perdeu o título automático repetido', r[1].n === '', r[1].n);
  ok('a tela com anotação própria continua um passo', !r[2].j, JSON.stringify(r[2]));
  ok('o app diferente continua um passo', !r[3].j);
  ok('a primeira tela fica como está', !r[0].j && r[0].n === 'Gerenciar pedidos');
  ok('a mensagem conta 1', /juntadas ao passo anterior \(mesmo app\): 1\./.test(msg), msg);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nRoteiro × gravação e mesmo app (Build 106): tudo passou.');
process.exit(falhas ? 1 : 0);
