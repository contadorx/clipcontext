/* O CASO DE TESTE A PARTIR DA GRAVAÇÃO (Build 108).
 *
 *   [1] o roteiro aceita o resultado esperado depois de uma tabulação (colado
 *       do Excel) ou de " => ", e o título do passo continua sendo só a ação;
 *   [2] "Caso de teste (.csv)" sai com uma linha por PASSO: ação, esperado,
 *       obtido, status e quantas telas;
 *   [3] o status só diz Falhou onde há erro marcado; sugestão de erro vira
 *       "A conferir"; o resto, Passou;
 *   [4] a planilha de casos aberta como roteiro traz o esperado da 2ª coluna;
 *   [5] a guarda de fórmula vale aqui também.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8710, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const linhasCsv = (txt) => txt.replace(/^﻿/, '').trim().split(/\r\n/).map((l) => l.split(';').map((c) => c.replace(/^"|"$/g, '').replace(/""/g, '"')));
try {
  const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1300, height: 900 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8710/app.html?lang=pt');
  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '4');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 4, null, { timeout: 40000 });
  await pg.waitForTimeout(400);

  console.log('[1] o roteiro com o resultado esperado');
  await pg.evaluate(() => { const c = document.getElementById('cardVideo'); if (c && c.classList.contains('recolhida')) document.getElementById('entradaMostrar').click(); });   // B123: com telas, a entrada abre pelo "Trocar vídeo"
  await pg.evaluate(() => { const c = document.getElementById('roteiroCx'); if (c) c.classList.remove('hide'); });
  await pg.fill('#roteiroTxt', '1. Abrir o app\tLista de pedidos aparece\nSalvar o pedido => =Mensagem de sucesso\nConferir o status');
  await pg.locator('#roteiroUsar').click(); await pg.waitForTimeout(400);
  const notas = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).map((f) => f.nota || ''));
  ok('o título é só a ação', notas[0] === 'Abrir o app' && notas[1] === 'Salvar o pedido', JSON.stringify(notas));

  console.log('\n[2] uma linha por passo');
  await pg.evaluate(() => {
    const q = window.__quadros().filter((f) => f.keep);
    q[1].tipo = 'defeito';
    q[3].junto = true; q[3].nota = 'Status: liberado';
    q[2].sugErro = true;
  });
  const btnTxt = (await pg.locator('#casoCsv').textContent() || '').trim();
  ok('o botão se chama Caso de teste (.csv)', btnTxt === 'Caso de teste (.csv)', btnTxt);
  const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 40000 }),
    pg.evaluate(() => document.getElementById('casoCsv').click())]);
  const arq = path.join(os.tmpdir(), 'b108-' + Date.now() + '.csv'); await d.saveAs(arq);
  const L = linhasCsv(fs.readFileSync(arq, 'utf8'));
  ok('o arquivo termina em .caso.csv', /\.caso\.csv$/.test(d.suggestedFilename()), d.suggestedFilename());
  ok('o cabeçalho tem ação, esperado, obtido e status',
     L[0].slice(0, 5).join('|') === 'Passo|Ação|Resultado esperado|Resultado obtido|Status', L[0].join('|'));
  ok('3 passos, não 4 telas', L.length === 4, String(L.length - 1));
  ok('o esperado vem do roteiro (tabulação)', L[1][2] === 'Lista de pedidos aparece', L[1][2]);
  ok('o obtido traz a anotação da tela juntada', L[3][3] === 'Status: liberado', L[3][3]);
  ok('o passo 3 conta 2 telas', L[3][5] === '2', L[3][5]);

  console.log('\n[3] o status');
  ok('erro marcado: Falhou', L[2][4] === 'Falhou', L[2][4]);
  ok('sugestão de erro: A conferir', L[3][4] === 'A conferir', L[3][4]);
  ok('sem erro: Passou', L[1][4] === 'Passou', L[1][4]);

  console.log('\n[5] guarda de fórmula');
  ok('o esperado que começa com = vira texto', L[2][2] === "'=Mensagem de sucesso", L[2][2]);

  console.log('\n[4] a planilha de casos como roteiro');
  await pg.locator('#roteiroTirar').click().catch(() => {});
  const csvCasos = path.join(os.tmpdir(), 'b108-casos.csv');
  fs.writeFileSync(csvCasos, 'Passo;Esperado\n"Abrir o app";"Lista aparece"\nSalvar;"Pedido criado"\n');
  await pg.setInputFiles('#roteiroArq', csvCasos); await pg.waitForTimeout(500);
  const esp = await pg.evaluate(async () => (await window.__casoCsv()));
  ok('o esperado da 2ª coluna chega ao caso', /"Lista aparece"/.test(esp), esp.split('\r\n')[1]);
  ok('e o título do passo não leva a 2ª coluna',
     await pg.evaluate(() => !window.__quadros().some((f) => /Lista aparece/.test(f.nota || ''))));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nCaso de teste (Build 108): tudo passou.');
process.exit(falhas ? 1 : 0);
