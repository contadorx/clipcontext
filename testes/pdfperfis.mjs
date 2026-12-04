/* O PDF COM ESCOLHA DE PESO E DE EXTENSÃO (Build 78, A03, A04, A15).
 *
 * O diagnóstico de 02/12: 98% do PDF são imagens guardadas sem perda; a
 * compressão já estava ligada, e JPEG em tudo piorou 30%. O que funciona é uma
 * cópia leve só para o PDF (1500 px, JPEG 0,80), com os originais intactos. E
 * o PDF tinha páginas de apoio fixas (índice, transcrição integral) que quem
 * só quer os passos não podia tirar.
 *
 *   [1] no "Passo a passo", a saída recomendada é o PDF, e as escolhas de
 *       peso e extensão estão junto dela;
 *   [2] o leve sai menor que o completo, com o mesmo número de páginas;
 *   [3] no leve, a página de hashes diz que eles são das imagens ORIGINAIS;
 *   [4] sem índice e sem transcrição no fim, o PDF tem menos páginas;
 *   [5] o tamanho do arquivo aparece na tela.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { execSync } from 'child_process';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const jspdf = fs.readFileSync(`${RAIZ_WS}/vendor/jspdf.umd.min.js`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
try { execSync('command -v pdfinfo', { stdio: 'ignore' }); }
catch (e) { console.log('PULADO  falta o pdfinfo (apt install poppler-utils)'); process.exit(0); }

const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8940, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const paginas = (p) => +((execSync(`pdfinfo ${p}`, { encoding: 'utf8' }).match(/Pages:\s+(\d+)/) || [])[1] || 0);

try {
  const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1250, height: 980 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.route('**/jspdf**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: jspdf }));
  await pg.goto('http://localhost:8940/app.html?lang=pt');
  await pg.waitForTimeout(400);
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA);
  await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '4');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 4, null, { timeout: 40000 });
  await pg.fill('#tr', 'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nabri a tela de pedidos\n\n00:00:05.000 --> 00:00:09.000\ninformei o fornecedor');
  await pg.dispatchEvent('#tr', 'input');
  await pg.locator('#evBox').evaluate((e) => (e.open = true)).catch(() => {});
  if (await pg.locator('#evHash').isVisible().catch(() => false)) await pg.locator('#evHash').check();
  await pg.waitForTimeout(400);

  console.log('[1] no Passo a passo, o PDF é o recomendado');
  const rec = await pg.evaluate(() => ({
    alvo: document.getElementById('recPrim').dataset.alvo,
    /* B127: o peso fica ao lado do botão; o resto, em "Opções do PDF" */
    opcoesJunto: !!document.querySelector('#recCx #pesoRec #pdfPeso') && !!document.querySelector('#opPdf #pdfOpcoes'),
  }));
  ok('a saída recomendada é o PDF', rec.alvo === 'go', rec.alvo);
  ok('com as escolhas de peso e extensão junto dela', rec.opcoesJunto);

  const gerar = async (destino) => {
    const dl = pg.waitForEvent('download', { timeout: 120000 });
    await pg.locator('#go').click();
    await (await dl).saveAs(destino);
    await pg.waitForTimeout(500);
    return fs.statSync(destino).size;
  };
  const kb = (b) => Math.round(b / 1024) + ' KB';

  console.log('\n[2] completo e leve');
  await pg.selectOption('#pdfPeso', 'completo');
  const tCompleto = await gerar('/tmp/pdfperfis-completo.pdf');
  await pg.selectOption('#pdfPeso', 'leve');
  const tLeve = await gerar('/tmp/pdfperfis-leve.pdf');
  console.log(`     completo ${kb(tCompleto)} · leve ${kb(tLeve)}`);
  ok('o leve sai menor que o completo', tLeve < tCompleto, `${kb(tLeve)} < ${kb(tCompleto)}`);
  ok('com o mesmo número de páginas',
     paginas('/tmp/pdfperfis-leve.pdf') === paginas('/tmp/pdfperfis-completo.pdf'));

  console.log('\n[3] os hashes do leve são das originais');
  {
    // a página de hashes sai na evidência de teste, com a opção marcada
    await pg.selectOption('#modelo', 'evidencia');
    await pg.locator('#evBox').evaluate((e) => (e.open = true));
    await pg.locator('#evHash').check();
    await pg.waitForTimeout(300);
    await pg.selectOption('#pdfPeso', 'leve');
    await gerar('/tmp/pdfperfis-hleve.pdf');
    await pg.selectOption('#pdfPeso', 'completo');
    await gerar('/tmp/pdfperfis-hcompleto.pdf');
    const txtLeve = execSync('pdftotext /tmp/pdfperfis-hleve.pdf -', { encoding: 'utf8' });
    const txtCompleto = execSync('pdftotext /tmp/pdfperfis-hcompleto.pdf -', { encoding: 'utf8' });
    ok('há página de hashes', /SHA-256/.test(txtCompleto));
    /* Desde o Build 83 os dois dizem que o hash é da imagem ORIGINAL (o PDF
       guarda pixels, não arquivos); o leve diz ALÉM disso que é um PDF leve. */
    ok('o leve diz que os hashes são das imagens originais', /ORIGINAL/.test(txtLeve) && /PDF\s+leve/.test(txtLeve));
    ok('o completo também aponta a imagem original, sem se dizer leve',
       /ORIGINAL/.test(txtCompleto) && !/PDF\s+leve/.test(txtCompleto));
  }

  console.log('\n[4] sem índice e sem transcrição no fim');
  await pg.selectOption('#pdfPeso', 'completo');
  await pg.locator('#pdfIndice').uncheck();
  await pg.locator('#pdfTrFim').uncheck();
  await gerar('/tmp/pdfperfis-curto.pdf');
  const pc = paginas('/tmp/pdfperfis-completo.pdf'), pcurto = paginas('/tmp/pdfperfis-curto.pdf');
  ok('o PDF tem menos páginas', pcurto < pc, `${pc} → ${pcurto}`);
  const txtCurto = execSync('pdftotext /tmp/pdfperfis-curto.pdf -', { encoding: 'utf8' });
  /* B134: a fala vira o título (a primeira frase, com maiúscula) e o detalhe (o resto). */
  ok('mas a fala de cada passo continua junto da imagem', /informei o fornecedor/i.test(txtCurto));

  console.log('\n[5] o tamanho aparece na tela');
  const st = (await pg.locator('#pdfStatus').textContent()) || '';
  ok('a mensagem diz o tamanho do arquivo', /Arquivo de \d+([,.]\d)? (KB|MB)/.test(st), st);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nperfis do PDF ok');
process.exit(falhas ? 1 : 0);
