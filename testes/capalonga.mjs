/* A CAPA QUEBRA A PÁGINA EM VEZ DE INVADIR O RODAPÉ (Build 76, A10).
 *
 * O diagnóstico de 02/12 preencheu a pré-condição com 1890 caracteres (o
 * campo aceita 2000): a ficha e o bloco de autoria desceram até 295,6 mm numa
 * folha de 297, por cima do rodapé. A capa somava altura sem quebrar página.
 *
 * Esta régua gera o PDF com pré-condição e resultado esperado no limite e
 * lê a posição de cada palavra com `pdftotext -bbox`:
 *
 *   [1] todas as palavras da pré-condição chegam ao PDF;
 *   [2] nenhuma delas passa da linha do rodapé (20 mm do fim da folha);
 *   [3] a frase do bloco de autoria também não.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { execSync } from 'child_process';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const jspdf = fs.readFileSync(`${RAIZ_WS}/vendor/jspdf.umd.min.js`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
try { execSync('command -v pdftotext', { stdio: 'ignore' }); }
catch (e) { console.log('PULADO  falta o pdftotext (apt install poppler-utils)'); process.exit(0); }

const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8990, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

/* Palavras numeradas: cada uma é achável no PDF, e a contagem diz se alguma
   sumiu no corte de linha ou de página. */
const palavras = (pre, n) => Array.from({ length: n }, (_, i) => `${pre}${String(i).padStart(3, '0')}`);
const PRE = palavras('pcx', 270);   // ~1900 caracteres
const ESP = palavras('rex', 140);   // ~980 caracteres (o campo aceita 1000)

try {
  const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1250, height: 980 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.route('**/jspdf**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: jspdf }));
  await pg.goto('http://localhost:8990/app.html?lang=pt');
  await pg.waitForTimeout(400);
  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA);
  await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.locator('#evBox').evaluate((e) => (e.open = true));
  await pg.fill('#evCaso', 'UAT-1890 Capa longa');
  await pg.fill('#evPre', PRE.join(' '));
  await pg.fill('#evEsperado', ESP.join(' '));
  for (const id of ['#evCaso', '#evPre', '#evEsperado']) await pg.dispatchEvent(id, 'input');
  await pg.waitForTimeout(300);
  const dl = pg.waitForEvent('download', { timeout: 90000 });
  await pg.locator('#go').click();
  await (await dl).saveAs('/tmp/capalonga.pdf');
  ok('sem erro de JS', erros.length === 0, erros[0]);

  // as palavras com a posição de cada uma, página por página
  const xml = execSync('pdftotext -bbox /tmp/capalonga.pdf -', { encoding: 'utf8' });
  const paginas = xml.split(/<page /).slice(1).map((p) => {
    const h = +((p.match(/height="([\d.]+)"/) || [])[1] || 842);
    const ws = [...p.matchAll(/<word xMin="[\d.]+" yMin="([\d.]+)" xMax="[\d.]+" yMax="([\d.]+)">([^<]*)<\/word>/g)]
      .map((m) => ({ y: +m[2], txt: m[3] }));
    return { h, ws };
  });
  const limitePt = (h) => h - (20 / 25.4) * 72;   // 20 mm do fim da folha, em pontos

  console.log('[1] a pré-condição e o esperado chegam inteiros');
  const todas = paginas.flatMap((p) => p.ws.map((w) => w.txt));
  const faltaPre = PRE.filter((w) => !todas.includes(w));
  const faltaEsp = ESP.filter((w) => !todas.includes(w));
  ok('as 270 palavras da pré-condição', faltaPre.length === 0, faltaPre.slice(0, 5).join(' '));
  ok('as 140 do resultado esperado', faltaEsp.length === 0, faltaEsp.slice(0, 5).join(' '));

  console.log('\n[2] nada da ficha passa da linha do rodapé');
  const invasoras = [];
  paginas.forEach((p, i) => p.ws.forEach((w) => {
    if (/^(pcx|rex)\d{3}$/.test(w.txt) && w.y > limitePt(p.h)) invasoras.push(`p${i + 1}:${w.txt}@${w.y.toFixed(0)}`);
  }));
  ok('nenhuma palavra da ficha abaixo de 20 mm do fim', invasoras.length === 0, invasoras.slice(0, 4).join(' '));
  /* Com estes tamanhos a ficha ainda cabe na primeira folha; quem não cabe
     mais é o bloco de autoria, que antes descia por cima do rodapé. */

  console.log('\n[3] o bloco de autoria também respeita o rodapé');
  const blocoAutoria = paginas.flatMap((p, i) => p.ws
    .filter((w) => /^documento$/i.test(w.txt) && w.y > limitePt(p.h)).map((w) => `p${i + 1}@${w.y.toFixed(0)}`));
  ok('a frase da autoria fica acima do rodapé', blocoAutoria.length === 0, blocoAutoria.join(' '));
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\ncapa longa ok');
process.exit(falhas ? 1 : 0);
