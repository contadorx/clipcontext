/* A FALA LIMPA NA ANOTAÇÃO (Build 107).
 *
 *   [1] uma tabela de casos, nos cinco idiomas: saem os sons de hesitação, as
 *       muletas entre vírgulas e a palavra repetida colada; o verbo "é" e o
 *       substantivo "tipo" ficam; maiúscula no começo e ponto no fim;
 *   [2] "Usar a fala como anotação" passa por essa limpeza, e a transcrição
 *       em si continua como foi dita.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8709, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const CASOS = [
  ['pt', 'ééé então, aí, clica no no botão Salvar, né', 'Clica no botão Salvar.'],
  ['pt', 'o botão é azul', 'O botão é azul.'],
  ['pt', 'o botão é, é azul', 'O botão é azul.'],
  ['pt', 'ahn tipo, escolhe o tipo de documento', 'Escolhe o tipo de documento.'],
  ['pt', 'não não não, volta', 'Não, volta.'],
  ['pt', 'hum, depois clica em confirmar...', 'Depois clica em confirmar...'],
  ['pt', 'Total 10 10 itens', 'Total 10 10 itens.'],
  ['pt', 'ééé', ''],
  ['pt', 'salva, né depois fecha', 'Salva depois fecha.'],
  ['en', 'uh so, you click the the button, right', 'You click the button.'],
  ['en', 'um I mean, open the app', 'Open the app.'],
  ['es', 'eh o sea, haces clic en guardar, ¿no?', 'Haces clic en guardar.'],
  ['de', 'ähm also, dann klicken Sie auf Sichern, ne', 'Dann klicken Sie auf Sichern.'],
  ['fr', 'euh genre, on clique sur valider, quoi', 'On clique sur valider.'],
];
try {
  const pg = await (await br.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8709/app.html?lang=pt');

  console.log('[1] a tabela de casos');
  for (const [l, ent, esp] of CASOS) {
    const sai = await pg.evaluate(([a, b]) => window.__limparFala(a, b), [ent, l]);
    ok(`${l}: ${JSON.stringify(ent)}`, sai === esp, JSON.stringify(sai));
  }

  console.log('\n[2] o botão usa a limpeza; a transcrição fica como foi dita');
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  const bruto = `WEBVTT

00:00:00.000 --> 00:00:03.000
ééé então, abre o o app Gerenciar pedidos, né

00:00:03.100 --> 00:00:06.000
ahn depois clica em Filtrar

00:00:06.100 --> 00:00:08.000
tipo, confere o total`;
  await pg.fill('#tr', bruto); await pg.dispatchEvent('#tr', 'input');
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.click('#extract');
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(300);
  await pg.click('#falaNota'); await pg.waitForTimeout(300);
  const notas = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).map((f) => f.nota || ''));
  ok('a primeira anotação saiu limpa', /^Abre o app Gerenciar pedidos\b/.test(notas[0]) && !/ o o /.test(notas[0]), notas[0]);
  ok('nenhuma anotação tem som de hesitação', notas.every((n) => !/ééé|\bahn\b|\bné\b/i.test(n)), JSON.stringify(notas));
  ok('todas começam com maiúscula', notas.filter(Boolean).every((n) => /^\p{Lu}/u.test(n)), JSON.stringify(notas));
  ok('a transcrição continua como foi dita', (await pg.inputValue('#tr')).includes('ééé então, abre o o app'));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nFala limpa na anotação (Build 107): tudo passou.');
process.exit(falhas ? 1 : 0);
