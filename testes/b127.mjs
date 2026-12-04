/* O BAIXAR COM MAIS OPÇÕES À MÃO (Build 127, relato de 03/12: "numa mock
 * antiga tinha mais opções de baixar").
 *
 * Playwright direto: o estado FECHADO dos dois blocos é parte do que se mede.
 *   [1] o botão do PDF com o peso ao lado, na mesma linha;
 *   [2] "Opções do PDF" e "Outros formatos" nascem fechados e dizem no título
 *       o que há dentro; o resumo das opções acompanha o que se marca;
 *   [3] abertos, mostram o índice, a transcrição, o layout, o papel, e os
 *       formatos (Word, .zip, SCORM, projeto).
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8727, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8727/app.html?lang=pt'); await pg.waitForTimeout(500);
  await pg.locator('#tipoTrocar').click(); await pg.locator('#tipoChips button[data-v=evidencia]').click();
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.evaluate(() => document.body.classList.add('verFala'));
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '4');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 4, null, { timeout: 40000 });
  await pg.evaluate(() => document.body.classList.remove('verFala'));
  await pg.waitForTimeout(1000);

  console.log('[1] o PDF com o peso ao lado');
  const l = await pg.evaluate(() => { const a = document.getElementById('recPrim').getBoundingClientRect(), b = document.getElementById('pesoRec').getBoundingClientRect();
    return { txt: document.getElementById('recPrim').textContent.trim(), mesma: Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) < 6 && b.left > a.left, peso: b.width > 0 }; });
  ok('o botão é o do PDF', /PDF/.test(l.txt), l.txt);
  ok('e o peso está ao lado dele', l.peso && l.mesma, JSON.stringify(l));

  console.log('\n[2] os dois blocos, fechados, dizem o que têm');
  const t = await pg.evaluate(() => ['opPdf', 'opOutros'].map((id) => { const d = document.getElementById(id); return { aberto: d.open, tit: d.querySelector('summary').textContent.replace(/\s+/g, ' ').trim(), vis: !!d.offsetParent }; }));
  ok('"Opções do PDF" fechado, com o resumo', t[0].vis && !t[0].aberto && /Opções do PDF/.test(t[0].tit) && /índice no início/.test(t[0].tit) && /transcrição no fim/.test(t[0].tit), t[0].tit);
  ok('"Outros formatos" fechado, com a lista', t[1].vis && !t[1].aberto && /Outros formatos/.test(t[1].tit) && /PowerPoint/.test(t[1].tit) && /Jira/.test(t[1].tit) /* B137: o Word foi para o lado do PDF */, t[1].tit);

  console.log('\n[3] abertos');
  await pg.locator('#opPdf > summary').click(); await pg.waitForTimeout(200);
  ok('índice, transcrição, layout e papel à vista', await pg.locator('#pdfIndice').isVisible() && await pg.locator('#pdfTrFim').isVisible() && await pg.locator('#layout').isVisible() && await pg.locator('#papel').isVisible());
  await pg.locator('#pdfIndice').uncheck(); await pg.waitForTimeout(900);
  ok('desmarcar o índice tira ele do resumo', !/índice no início/.test(await pg.locator('#opPdfRes').textContent()), await pg.locator('#opPdfRes').textContent());
  await pg.locator('#opOutros > summary').click(); await pg.waitForTimeout(200);
  ok('Word, .zip e projeto à vista', await pg.locator('#docx').isVisible() && await pg.locator('#zip').isVisible() && await pg.locator('#json').isVisible());
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nO baixar com mais opções à mão (Build 127): tudo passou.');
process.exit(falhas ? 1 : 0);
