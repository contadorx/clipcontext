/* TÍTULO ACIMA DA IMAGEM, DETALHE ABAIXO (Build 134, pedido de 04/12: "no
 * documento final, ter o texto falado acima, de passo, e abaixo o detalhe do
 * que foi realizado").
 *
 *   [1] sem anotação, o TÍTULO é a primeira frase da fala do passo, limpa das
 *       muletas, e o DETALHE é o resto da fala; o cartão mostra o título que
 *       viria, como sugestão;
 *   [2] uma anotação longa vira título (a primeira frase) e detalhe (o resto);
 *   [3] na revisão: o título numa caixa curta (Enter leva ao detalhe) e
 *       "O que foi feito" numa caixa grande, já preenchida e editável;
 *   [4] o documento: no Markdown e no Word o título vem ANTES da imagem e o
 *       detalhe DEPOIS; no PDF o detalhe sai abaixo; no caso de teste, Ação =
 *       título e Resultado obtido = detalhe;
 *   [5] o detalhe escrito à mão vai no projeto (.json) e volta ao reabrir.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs'; import { execFileSync } from 'child_process';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
/* Os arquivos ao lado do app (a biblioteca do PDF, por exemplo) saem do public/, como no ar. */
const TIPOS = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const arq = `${RAIZ_WS}/public${u}`;
  if (u !== '/' && !u.endsWith('.html') && !u.includes('..') && fs.existsSync(arq) && fs.statSync(arq).isFile()) {
    const ext = u.slice(u.lastIndexOf('.'));
    r.writeHead(200, { 'Content-Type': TIPOS[ext] || 'application/octet-stream' }); return r.end(fs.readFileSync(arq));
  }
  r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html);
});
await new Promise((r) => srv.listen(8732, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const TMP = fs.mkdtempSync('/tmp/b134-');
try {
  const ctx = await br.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8732/app.html?lang=pt'); await pg.waitForTimeout(500);
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(500);
  const ts = await pg.evaluate(() => window.__quadros().map((q) => q.t));
  const hh = (v) => { const m = Math.floor(v / 60), s = v - m * 60; return '00:' + String(m).padStart(2, '0') + ':' + s.toFixed(3).padStart(6, '0'); };
  const falas = ['Né, abri a lista de pedidos. Depois filtrei pelo fornecedor ACME.',
                 'Aqui eu aprovei o pedido 4500012345. Apareceu a mensagem de sucesso.',
                 'Conferi o status no relatório.'];
  const vtt = 'WEBVTT\n\n' + ts.map((t, i) => `${hh(t + 0.05)} --> ${hh(t + 0.60)}\n${falas[i] || ''}`).join('\n\n') + '\n';
  await pg.fill('#tr', vtt); await pg.dispatchEvent('#tr', 'input'); await pg.waitForTimeout(800);

  console.log('[1] título e detalhe a partir da fala');
  const tx = await pg.evaluate(() => window.__textosDoPasso());
  ok('título = a primeira frase, sem a muleta', /^Abri a lista de pedidos\.$/i.test(tx[0].titulo), JSON.stringify(tx[0]));
  ok('detalhe = o resto da fala', tx[0].detalhe === 'Depois filtrei pelo fornecedor ACME.', tx[0].detalhe);
  ok('fala de uma frase só: tudo no título, detalhe vazio', tx[2].titulo === 'Conferi o status no relatório.' && tx[2].detalhe === '', JSON.stringify(tx[2]));
  const ph = await pg.locator('#thumbs figure').first().locator('.nota').getAttribute('placeholder');
  ok('o cartão sugere o título que viria', /Abri a lista de pedidos/i.test(ph), ph);

  console.log('\n[2] a anotação longa se divide');
  await pg.locator('#thumbs figure').nth(1).locator('.nota').fill('Aprovar o pedido. Conferir que a mensagem verde aparece.');
  await pg.waitForTimeout(300);
  const tx2 = await pg.evaluate(() => window.__textosDoPasso()[1]);
  ok('título = a primeira frase da anotação', tx2.titulo === 'Aprovar o pedido.', tx2.titulo);
  ok('detalhe = o resto da anotação e a fala', /^Conferir que a mensagem verde aparece\. .*aprovei o pedido/i.test(tx2.detalhe), tx2.detalhe);

  console.log('\n[3] na revisão');
  await pg.locator('#revisar').click(); await pg.waitForTimeout(600);
  ok('o título sugerido na caixa curta', /Abri a lista de pedidos/i.test(await pg.locator('#revNotaEd').getAttribute('placeholder')));
  ok('"O que foi feito" já preenchido com o resto da fala', (await pg.inputValue('#revDetEd')) === 'Depois filtrei pelo fornecedor ACME.');
  await pg.locator('#revNotaEd').click(); await pg.keyboard.press('Enter');
  ok('Enter no título leva ao detalhe', await pg.evaluate(() => document.activeElement && document.activeElement.id === 'revDetEd'));
  await pg.locator('#revDetEd').fill('Filtrei pelo fornecedor ACME e a lista mostrou 3 pedidos.');
  ok('o que se escreve vale', await pg.evaluate(() => window.__quadros().filter((f) => f.keep)[0].detalhe) === 'Filtrei pelo fornecedor ACME e a lista mostrou 3 pedidos.');
  await pg.locator('#revSair').click(); await pg.waitForTimeout(300);

  console.log('\n[4] o documento');
  const baixar = async (id) => { const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 150000 }), pg.locator('#' + id).click()]); const f = `${TMP}/${d.suggestedFilename()}`; await d.saveAs(f); return f; };
  const md = fs.readFileSync(await baixar('md'), 'utf8');
  const b1 = md.slice(md.indexOf('Abri a lista de pedidos'), md.indexOf('Aprovar o pedido.'));
  console.log('     ' + md.split('\n').filter((l) => /^## /.test(l)).slice(0, 3).join(' | '));
  ok('Markdown: o título no cabeçalho do passo', /^## .*— Abri a lista de pedidos\./mi.test(md));
  ok('e o detalhe DEPOIS da imagem', b1.indexOf('![') > 0 && b1.indexOf('Filtrei pelo fornecedor ACME') > b1.indexOf('!['), b1.slice(0, 200).replace(/data:[^)]{40,}/, 'data:…'));
  const dx = await baixar('docx');
  const xml = execFileSync('unzip', ['-p', dx, 'word/document.xml'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const pT = xml.indexOf('Abri a lista de pedidos'), pI = xml.indexOf('<w:drawing', pT), pD = xml.indexOf('Filtrei pelo fornecedor ACME');
  ok('Word: título, imagem e detalhe nessa ordem', pT > 0 && pI > pT && pD > pI, `${pT} ${pI} ${pD}`);
  const pdf = await baixar('go');
  const txt = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' });
  ok('PDF: o título e o detalhe estão lá', /Abri a lista de pedidos/.test(txt) && /Filtrei pelo fornecedor ACME/.test(txt));
  const csv = await pg.evaluate(() => window.__casoCsv());
  const l1 = csv.split('\r\n')[1] || '';
  ok('caso de teste: Ação = título, Resultado obtido = detalhe', /"Abri a lista de pedidos\."/.test(l1) && /"Filtrei pelo fornecedor ACME/.test(l1), l1.slice(0, 160));

  console.log('\n[5] o detalhe vai no projeto e volta');
  const js = await baixar('json');
  const proj = JSON.parse(fs.readFileSync(js, 'utf8'));
  const q = (proj.frames || proj.quadros || []).find((x) => x.detalhe);
  ok('no .json, como "detalhe"', q && /Filtrei pelo fornecedor ACME/.test(q.detalhe));
  const p2 = await ctx.newPage();
  await p2.goto('http://localhost:8732/app.html?lang=pt'); await p2.waitForTimeout(500);
  await p2.setInputFiles('#reabrirArq', js); await p2.waitForTimeout(2500);
  ok('e volta ao reabrir', await p2.evaluate(() => (window.__quadros().find((f) => f.detalhe) || {}).detalhe) === 'Filtrei pelo fornecedor ACME e a lista mostrou 3 pedidos.');
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nTítulo acima, detalhe abaixo (Build 134): tudo passou.');
process.exit(falhas ? 1 : 0);
