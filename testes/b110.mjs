/* OS COMANDOS DITOS NA GRAVAÇÃO (Build 110).
 *
 *   [1] "Marcar." dito como frase própria traz de volta e abre passo na tela
 *       capturada naquele instante;
 *   [2] "Erro." marca a tela como erro, e o que vem depois na mesma fala vira
 *       a descrição, limpa;
 *   [3] "o erro aparece aqui" é fala, não comando: nada muda;
 *   [4] sem comando, a mensagem ensina como dizer;
 *   [5] a transcrição continua como foi dita.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8712, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const ts = (s) => { const m = Math.floor(s / 60), r = (s - m * 60).toFixed(3).padStart(6, '0'); return `00:${String(m).padStart(2, '0')}:${r}`; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8712/app.html?lang=pt');
  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '4');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 4, null, { timeout: 40000 });
  await pg.waitForTimeout(400);
  const tempos = await pg.evaluate(() => window.__quadros().map((f) => f.t));
  // a tela 2 sai do documento, como a limpeza faria
  await pg.evaluate(() => { const q = window.__quadros(); q[2].keep = false; q[2].motivoFora = 'repetida'; q[2].junto = true; });

  console.log('[4] sem comando, a mensagem ensina');
  await pg.fill('#tr', `WEBVTT\n\n${ts(tempos[1] + 0.2)} --> ${ts(tempos[1] + 1.5)}\no erro aparece aqui quando salva`);
  await pg.dispatchEvent('#tr', 'input'); await pg.waitForTimeout(200);
  await pg.locator('#orgCx').evaluate((e) => (e.open = true));
  await pg.locator('#thumbs .toque').nth(0).click(); await pg.locator('#thumbs .toque').nth(0).click(); await pg.waitForTimeout(200);
  ok('o botão está habilitado com transcrição no tempo', !(await pg.locator('#vozCmd').isDisabled()));
  await pg.locator('#vozCmd').click(); await pg.waitForTimeout(200);
  let msg = (await pg.locator('#pdfStatus').textContent() || '').trim();
  ok('diz como falar o comando', /Diga “Marcar”/.test(msg), msg);
  console.log('\n[3] "o erro aparece aqui" não é comando');
  ok('nenhuma tela virou erro', await pg.evaluate(() => !window.__quadros().some((f) => f.tipo === 'defeito')));

  const vtt = `WEBVTT

${ts(tempos[1] + 0.2)} --> ${ts(tempos[1] + 1.5)}
o erro aparece aqui quando salva

${ts(tempos[2] + 0.3)} --> ${ts(tempos[2] + 1.2)}
Marcar.

${ts(tempos[3] + 0.2)} --> ${ts(tempos[3] + 2.5)}
Deu erro. ééé o campo fornecedor ficou vazio, né`;
  await pg.fill('#tr', vtt); await pg.dispatchEvent('#tr', 'input'); await pg.waitForTimeout(200);
  await pg.locator('#vozCmd').click(); await pg.waitForTimeout(300);
  const q = await pg.evaluate(() => window.__quadros().map((f) => ({ k: f.keep, j: !!f.junto, tp: f.tipo || '', n: f.nota || '', m: f.motivoFora || '' })));
  msg = (await pg.locator('#pdfStatus').textContent() || '').trim();

  console.log('\n[1] "Marcar." na tela daquele instante');
  ok('a tela 3 voltou ao documento', q[2].k && !q[2].m, JSON.stringify(q[2]));
  ok('e abre um passo', !q[2].j, JSON.stringify(q[2]));
  console.log('\n[2] "Deu erro." com a descrição');
  ok('a tela 4 é erro', q[3].tp === 'defeito', JSON.stringify(q[3]));
  ok('com a descrição limpa', q[3].n === 'O campo fornecedor ficou vazio.', q[3].n);
  ok('a mensagem conta 1 passo e 1 erro', /1 passo\(s\) marcado\(s\), 1 erro/.test(msg), msg);
  ok('a tela 2 não mudou', q[1].tp === '', JSON.stringify(q[1]));
  console.log('\n[5] a transcrição fica como foi dita');
  ok('o "ééé" continua na transcrição', (await pg.inputValue('#tr')).includes('Deu erro. ééé'));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nComandos ditos (Build 110): tudo passou.');
process.exit(falhas ? 1 : 0);
