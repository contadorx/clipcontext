/* DESFAZER A ÚLTIMA CAPTURA, NA JANELINHA (Build 80, A06).
 *
 * Marcou por engano, ou a tela errada: antes, o jeito era esperar acabar e
 * procurar a miniatura. O "↶" da janelinha (e a tecla D) descarta a captura
 * mais recente desta gravação — não apaga: o quadro volta com um clique na
 * revisão — e devolve o título do roteiro que ela tinha levado.
 *
 *   [1] marcar 2, desfazer 1: a janelinha diz o passo desfeito, e o documento
 *       tem um passo a menos;
 *   [2] com roteiro: o título desfeito volta para a fila, e a próxima marcação
 *       recebe o mesmo título;
 *   [3] o quadro desfeito continua na lista, só descartado.
 */
import { chromium } from './_navegador.mjs';   // B122/B123: o que a mock recolhe, aberto
import http from 'http'; import fs from 'fs';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8950, r));

let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const br = await chromium.launch({ executablePath: CHROME_WS, args: ['--autoplay-policy=no-user-gesture-required'] });

try {
  const ctx = await br.newContext({ viewport: { width: 1200, height: 950 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.addInitScript(() => {
    function tela() {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
      const g = c.getContext('2d'); let i = 0;
      setInterval(() => { i++; g.fillStyle = ['#123', '#eee', '#567', '#fa0', '#0af'][i % 5]; g.fillRect(0, 0, 1280, 720); }, 700);
      return c.captureStream(12);
    }
    navigator.mediaDevices.getDisplayMedia = async () => tela();
    navigator.mediaDevices.getUserMedia = async () => { throw new Error('sem mic'); };
  });
  await pg.goto('http://localhost:8950/app.html?lang=pt');
  await pg.selectOption('#modelo', 'tutorial').catch(() => {});
  await pg.waitForTimeout(500);
  await pg.locator('#roteiroAbrir').click();
  await pg.fill('#roteiroTxt', '1. Abrir o pedido\n2. Informar o fornecedor\n3. Salvar');
  await pg.locator('#roteiroUsar').click();
  await pg.locator('#semTr').check();
  await pg.evaluate(() => window.__contagem(1));
  await pg.locator('#rec').click();
  await pg.waitForSelector('#recStop:visible', { timeout: 40000 });
  await pg.waitForTimeout(1500);
  const jn = ctx.pages().find((p) => p !== pg);
  const estado = () => pg.evaluate(() => {
    const todos = window.__quadros() || [];
    const q = todos.filter((f) => f.keep);
    let passos = 0; q.forEach((f, i) => { if (i === 0 || !f.junto) passos++; });
    return { passos, total: todos.length, desfeitos: todos.filter((f) => f.desfeito).length,
             notas: q.map((f) => f.nota || '') };
  });

  console.log('[1] marcar 2, desfazer 1');
  await jn.locator('#marcar').click(); await pg.waitForTimeout(900);
  await jn.locator('#marcar').click(); await pg.waitForTimeout(900);
  const e1 = await estado();
  ok('o botão de desfazer está ligado', !(await jn.locator('#desfazer').isDisabled()));
  await jn.locator('#desfazer').click(); await pg.waitForTimeout(300);
  const aviso = (await jn.locator('#txt').textContent()) || '';
  const e2 = await estado();
  ok('a janelinha diz o passo desfeito', /↶ passo \d+ desfeito/.test(aviso), aviso);
  ok('o documento tem um passo a menos', e2.passos === e1.passos - 1, `${e1.passos} → ${e2.passos}`);
  ok('o quadro não sumiu: ficou descartado', e2.total === e1.total && e2.desfeitos === 1,
     `total ${e1.total} → ${e2.total}, desfeitos ${e2.desfeitos}`);

  console.log('\n[2] o título do roteiro volta para a fila');
  ok('antes de desfazer, o 2º título estava em uso', e1.notas.includes('Informar o fornecedor'), e1.notas.join(' | '));
  ok('desfeito, ele saiu do documento', !e2.notas.includes('Informar o fornecedor'), e2.notas.join(' | '));
  await jn.locator('#marcar').click(); await pg.waitForTimeout(900);
  const e3 = await estado();
  ok('e a próxima marcação recebe o mesmo título', e3.notas.includes('Informar o fornecedor'), e3.notas.join(' | '));
  ok('sem o 3º título no lugar dele', !e3.notas.includes('Salvar'), e3.notas.join(' | '));

  console.log('\n[3] tecla D na janelinha');
  await jn.keyboard.press('d'); await pg.waitForTimeout(300);
  const e4 = await estado();
  ok('a tecla D também desfaz', e4.passos === e3.passos - 1, `${e3.passos} → ${e4.passos}`);
  await pg.locator('#recStop').click();
  await pg.waitForTimeout(2000);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\ndesfazer ok');
process.exit(falhas ? 1 : 0);
