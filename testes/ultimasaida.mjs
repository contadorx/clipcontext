/* "BAIXAR DE NOVO" ENTREGA A ÚLTIMA SAÍDA — INCLUSIVE O PDF (Build 76, A09).
 *
 * O diagnóstico de 02/12 gerou Word, PowerPoint, Markdown e depois o PDF: a
 * tela final continuou citando o Markdown, e "Baixar de novo" baixou o `.md`.
 * O PDF saía por `doc.save`, que não passava pela porta que anota a última
 * saída (`saidaCrua`). O PDF é a saída principal de quem grava passos.
 *
 *   [1] Markdown, depois PDF: "Baixar de novo" entrega o PDF;
 *   [2] PDF, depois Markdown: entrega o Markdown (a ordem vale nos dois
 *       sentidos);
 *   [3] o arquivo baixado de novo é o mesmo, byte a byte.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import crypto from 'crypto';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const jspdf = fs.readFileSync(`${RAIZ_WS}/vendor/jspdf.umd.min.js`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }

const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8843, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

try {
  const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1250, height: 980 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.route('**/jspdf**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: jspdf }));
  await pg.goto('http://localhost:8843/app.html?lang=pt');
  await pg.waitForTimeout(400);
  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA);
  await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(500);

  const baixar = async (seletor, destino) => {
    const dl = pg.waitForEvent('download', { timeout: 90000 });
    await pg.locator(seletor).click();
    const d = await dl;
    await d.saveAs(destino);
    await pg.waitForTimeout(600);
    return d.suggestedFilename();
  };

  console.log('[1] Markdown e depois PDF');
  const md1 = await baixar('#md', '/tmp/ultimasaida-1.md');
  const pdf1 = await baixar('#go', '/tmp/ultimasaida-1.pdf');
  ok('saíram um .md e um .pdf', /\.md$/.test(md1) && /\.pdf$/.test(pdf1), md1 + ' · ' + pdf1);
  const de1 = await baixar('#fimDeNovo', '/tmp/ultimasaida-1b.pdf');
  ok('"Baixar de novo" entrega o PDF', de1 === pdf1, de1);
  ok('o mesmo arquivo, byte a byte', sha('/tmp/ultimasaida-1.pdf') === sha('/tmp/ultimasaida-1b.pdf'));

  console.log('\n[2] PDF e depois Markdown');
  await baixar('#go', '/tmp/ultimasaida-2.pdf');
  const md2 = await baixar('#md', '/tmp/ultimasaida-2.md');
  const de2 = await baixar('#fimDeNovo', '/tmp/ultimasaida-2b.md');
  ok('"Baixar de novo" entrega o Markdown', de2 === md2, de2);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\núltima saída ok');
process.exit(falhas ? 1 : 0);
