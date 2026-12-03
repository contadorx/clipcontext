/* A JANELINHA CONTA PASSOS, E AVISA QUANDO NÃO VAI EXISTIR (Build 77).
 *
 * O diagnóstico de 02/12: a janelinha dizia "N quadros · M marcadas", e quem
 * grava passos não sabia quantos PASSOS o documento ia ter — a tela a mais de
 * um passo e a captura automática entravam na mesma conta (A05). E num
 * navegador sem `documentPictureInPicture` a gravação funcionava, mas os
 * botões ficavam só na aba, sem aviso nenhum antes de começar (A07).
 *
 *   [1] gravando: depois de Marcar, Marcar e "+ Tela", a janelinha diz o
 *       mesmo número de passos que o documento vai ter, e as telas à parte;
 *   [2] a confirmação de Marcar diz o NÚMERO do passo;
 *   [3] sem a API, o aviso aparece no cartão de gravar antes de gravar, em
 *       pt e en; com a API, não aparece.
 */
import { chromium } from './_navegador.mjs';   // B122/B123: o que a mock recolhe, aberto
import http from 'http'; import fs from 'fs';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8999, r));

let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const br = await chromium.launch({ executablePath: CHROME_WS, args: ['--autoplay-policy=no-user-gesture-required'] });

try {
  console.log('[1] gravando: a janelinha conta passos');
  {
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
    await pg.goto('http://localhost:8999/app.html?lang=pt');
    await pg.selectOption('#modelo', 'evidencia').catch(() => {});
    await pg.waitForTimeout(600);
    ok('com a API, o aviso de "sem janelinha" não aparece', await pg.locator('#semPip').isHidden());
    await pg.locator('#semTr').check();
    await pg.evaluate(() => window.__contagem(1));
    await pg.locator('#rec').click();
    await pg.waitForSelector('#recStop:visible', { timeout: 40000 });
    await pg.waitForTimeout(1500);
    const jn = ctx.pages().find((p) => p !== pg);
    ok('a janelinha abriu', !!jn);
    if (jn) {
      await jn.locator('#marcar').click(); await pg.waitForTimeout(900);
      const conf = (await jn.locator('#txt').textContent()) || '';
      await jn.locator('#marcar').click(); await pg.waitForTimeout(900);
      await jn.locator('#maisTela').click(); await pg.waitForTimeout(4200);   // B102: até 1,5 s esperando a tela parar + 2,2 s da confirmação
      const texto = (await jn.locator('#txt').textContent()) || '';
      const doc = await pg.evaluate(() => {
        const q = (window.__quadros() || []).filter((f) => f.keep);
        let passos = 0; q.forEach((f, i) => { if (i === 0 || !f.junto) passos++; });
        return { passos, telas: q.length };
      });
      console.log('     janelinha: "' + texto + '"  ·  documento: ' + JSON.stringify(doc));
      ok('a confirmação diz o número do passo', /✓ passo \d+ marcado/.test(conf), conf);
      const m = texto.match(/^(\d+) passos?(?: · (\d+) telas)?$/);
      ok('a janelinha fala em passos', !!m, texto);
      ok('o mesmo número de passos do documento', m && +m[1] === doc.passos, texto + ' vs ' + doc.passos);
      ok('e as telas à parte, quando há mais telas que passos',
         doc.telas > doc.passos ? (m && +m[2] === doc.telas) : !(m && m[2]), texto);
      ok('sem "1 quadros"', !/\b1 quadros\b/.test(texto));
    }
    ok('sem erro de JS', erros.length === 0, erros[0]);
    await ctx.close();
  }

  console.log('\n[2] sem a API: o aviso vem antes de gravar');
  for (const L of ['pt', 'en']) {
    const ctx = await br.newContext({ viewport: { width: 1200, height: 950 } });
    const pg = await ctx.newPage();
    await pg.addInitScript(() => { try { delete window.documentPictureInPicture; } catch (e) {}
                                   Object.defineProperty(window, 'documentPictureInPicture', { value: undefined, configurable: true });
                                   delete window.documentPictureInPicture; });
    await pg.goto(`http://localhost:8999/app.html?lang=${L}`);
    await pg.waitForTimeout(600);
    const vis = await pg.locator('#semPip').isVisible();
    const txt = (await pg.locator('#semPip').textContent()) || '';
    ok(`${L}: o aviso está visível no cartão de gravar`, vis, txt.slice(0, 60));
    ok(`${L}: e diz onde ficam os botões`, L === 'pt' ? /nesta aba/.test(txt) : /this tab/.test(txt), txt.slice(0, 80));
    await ctx.close();
  }
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\njanelinha com contexto ok');
process.exit(falhas ? 1 : 0);
