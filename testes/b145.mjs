/* O VÍDEO DE PRIMEIRO USO (Build 145, pedido de 04/12: "quero que você faça o
 * vídeo também, com legenda").
 *
 * Cobra-se:
 *   [1] os arquivos existem: mp4, webm, capa e a legenda .vtt (texto, com os
 *       tempos em ordem);
 *   [2] a ferramenta oferece o vídeo na dica "1 de 3" e no menu de ajuda;
 *   [3] ele abre numa janela por cima, toca, tem entre 50 s e 2 min, e fechar
 *       pausa;
 *   [4] nas línguas que ainda não têm vídeo, o botão não aparece.
 * O vídeo sai de brand/gerar/tutorial.mjs + montar-tutorial.py.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const PUB = `${RAIZ_WS}/public`;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm', '.vtt': 'text/vtt', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = path.join(PUB, u);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(8742, r));
const br = await chromium.launch({ executablePath: CHROME_WS, args: ['--autoplay-policy=no-user-gesture-required'] });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  console.log('[1] os arquivos');
  const D = `${PUB}/demo`;
  ok('mp4, webm e capa', ['mp4', 'webm', 'jpg'].every((x) => fs.existsSync(`${D}/tutorial.pt.${x}`) && fs.statSync(`${D}/tutorial.pt.${x}`).size > 10000));
  const vtt = fs.readFileSync(`${D}/tutorial.pt.vtt`, 'utf8');
  const tempos = [...vtt.matchAll(/(\d\d):(\d\d):(\d\d\.\d{3}) --> (\d\d):(\d\d):(\d\d\.\d{3})/g)].map((m) => [(+m[2]) * 60 + +m[3], (+m[5]) * 60 + +m[6]]);
  ok('a legenda tem pelo menos dez falas, em ordem', vtt.startsWith('WEBVTT') && tempos.length >= 10 && tempos.every(([a, b], i) => b > a && (i === 0 || a >= tempos[i - 1][0])), String(tempos.length));
  ok('e fala de Gravar, Marcar e Gerar PDF', /Gravar a tela/.test(vtt) && /Marcar/.test(vtt) && /Gerar PDF/.test(vtt));

  const pg = await (await br.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8742/app.html?lang=pt'); await pg.waitForTimeout(800);
  console.log('\n[2] onde a ferramenta oferece');
  ok('na dica "1 de 3"', await pg.locator('#guia1 .tutorialBtn').isVisible());
  ok('e no menu de ajuda', (await pg.locator('#ajudaMenu #ajudaTutorial').count()) === 1);

  console.log('\n[3] tocar');
  await pg.locator('#guia1 .tutorialBtn').click();
  await pg.waitForFunction(() => { const v = document.getElementById('tutorialVid'); return v && v.readyState >= 2; }, null, { timeout: 20000 });
  await pg.waitForTimeout(1200);
  const v = await pg.evaluate(() => { const e = document.getElementById('tutorialVid'); return { dur: e.duration, t: e.currentTime, w: e.videoWidth, aberto: document.getElementById('tutorialDlg').open }; });
  ok('abre por cima e toca', v.aberto && v.t > 0.3, JSON.stringify(v));
  ok('entre 50 s e 2 min, em 1280×720', v.dur > 50 && v.dur < 120 && v.w === 1280, JSON.stringify(v));
  await pg.locator('#tutorialFechar').click(); await pg.waitForTimeout(200);
  ok('fechar pausa', await pg.evaluate(() => document.getElementById('tutorialVid').paused && !document.getElementById('tutorialDlg').open));
  ok('sem erro de JS', erros.length === 0, erros[0]);

  console.log('\n[4] as outras línguas');
  await pg.goto('http://localhost:8742/app.html?lang=en'); await pg.waitForTimeout(800);
  ok('sem vídeo em inglês ainda, sem botão', (await pg.locator('.tutorialBtn').count()) === 0);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nO vídeo de primeiro uso (Build 145): tudo passou.');
process.exit(falhas ? 1 : 0);
