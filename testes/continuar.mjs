/* CONTINUAR A GRAVAÇÃO, E REABRIR SEM PERDER NADA (Build 79, A27 e A13).
 *
 * A reclamação de uso: gravar de novo apagava o documento aberto
 * (`trocarQuadros([])`), e quem esqueceu um passo regravava tudo. E o
 * diagnóstico de 02/12: reabrir o .json perdia a duração (virava "último
 * instante + 1"), a resolução ("—"), as marcações e as assinaturas da limpeza.
 *
 *   [1] gravar, marcar, parar: aparece "Continuar a gravação";
 *   [2] continuar não pergunta "perder o trabalho?", mantém os quadros, e os
 *       novos entram DEPOIS do último instante;
 *   [3] o .json guarda "marcado" e "assinatura"; reaberto e salvo de novo,
 *       duração, resolução, marcados e assinaturas são os mesmos.
 */
import { chromium } from './_navegador.mjs';   // abre a gaveta das saídas, onde mora o .json
import http from 'http'; import fs from 'fs';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8945, r));

let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const br = await chromium.launch({ executablePath: CHROME_WS, args: ['--autoplay-policy=no-user-gesture-required'] });

try {
  const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1200, height: 950 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  const dialogos = []; pg.on('dialog', (d) => { dialogos.push(d.message()); d.accept(); });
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
  await pg.goto('http://localhost:8945/app.html?lang=pt');
  await pg.selectOption('#modelo', 'tutorial').catch(() => {});
  await pg.waitForTimeout(600);
  await pg.locator('#semTr').check();
  await pg.evaluate(() => window.__contagem(1));

  const gravar = async (botao, marcas) => {
    await pg.locator(botao).click();
    await pg.waitForSelector('#recStop:visible', { timeout: 40000 });
    await pg.waitForTimeout(1500);
    const jn = ctx.pages().find((p) => p !== pg);
    for (let i = 0; i < marcas; i++) { await jn.locator('#marcar').click(); await pg.waitForTimeout(900); }
    await pg.locator('#recStop').click();
    await pg.waitForFunction(() => !document.querySelector('#recStop:not(.hide)'), null, { timeout: 40000 }).catch(() => {});
    await pg.waitForTimeout(2500);
  };
  const quadros = () => pg.evaluate(() => (window.__quadros() || []).map((f) => ({ t: f.t, manual: !!f.manual })));

  console.log('[1] gravar, marcar e parar');
  await gravar('#rec', 2);
  const q1 = await quadros();
  ok('a primeira gravação deixou quadros', q1.length >= 2, q1.length + ' quadros');
  ok('aparece "Continuar a gravação"', await pg.locator('#recCont').isVisible());

  console.log('\n[2] continuar');
  const antesDialogos = dialogos.length;
  await gravar('#recCont', 1);
  const q2 = await quadros();
  const ultimoAntes = Math.max(...q1.map((f) => f.t));
  ok('não perguntou se podia apagar', dialogos.length === antesDialogos, dialogos.slice(antesDialogos).join(' | '));
  ok('os quadros da primeira gravação continuam lá',
     q1.every((f, i) => q2[i] && Math.abs(q2[i].t - f.t) < 0.01), `${q1.length} → ${q2.length}`);
  ok('e vieram quadros novos', q2.length > q1.length, `${q1.length} → ${q2.length}`);
  ok('os novos entram DEPOIS do último instante',
     q2.slice(q1.length).every((f) => f.t > ultimoAntes), q2.slice(q1.length).map((f) => f.t.toFixed(1)).join(',') + ' > ' + ultimoAntes.toFixed(1));
  ok('as marcações das duas gravações somam', q2.filter((f) => f.manual).length === 3,
     q2.filter((f) => f.manual).length + ' marcados');

  console.log('\n[3] salvar, reabrir e salvar de novo');
  const salvar = async (p) => {
    const dl = pg.waitForEvent('download', { timeout: 40000 });
    await pg.locator('#json').click();
    await (await dl).saveAs(p);
    await pg.waitForTimeout(300);
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  };
  const j1 = await salvar('/tmp/continuar-1.json');
  ok('o .json diz quais foram marcados', j1.frames.filter((f) => f.marcado).length === 3);
  ok('e guarda a assinatura de cada quadro', j1.frames.every((f) => typeof f.assinatura === 'string' && f.assinatura.length > 100));
  const pg2 = await ctx.newPage();
  pg2.on('pageerror', (e) => erros.push(e.message));
  await pg2.goto('http://localhost:8945/app.html?lang=pt');
  await pg2.waitForTimeout(500);
  await pg2.setInputFiles('#reabrirArq', '/tmp/continuar-1.json');
  await pg2.waitForFunction((n) => document.querySelectorAll('#thumbs figure').length >= n, j1.frames.length, { timeout: 30000 });
  await pg2.waitForTimeout(600);
  const dl = pg2.waitForEvent('download', { timeout: 40000 });
  await pg2.locator('#json').click();
  await (await dl).saveAs('/tmp/continuar-2.json');
  const j2 = JSON.parse(fs.readFileSync('/tmp/continuar-2.json', 'utf8'));
  ok('a duração volta a mesma', Math.abs(j2.video.duracaoSegundos - j1.video.duracaoSegundos) < 0.05,
     `${j1.video.duracaoSegundos} → ${j2.video.duracaoSegundos}`);
  ok('a resolução volta a mesma', j2.video.largura === j1.video.largura && j2.video.altura === j1.video.altura,
     `${j1.video.largura}×${j1.video.altura} → ${j2.video.largura}×${j2.video.altura}`);
  ok('os marcados voltam', JSON.stringify(j2.frames.map((f) => !!f.marcado)) === JSON.stringify(j1.frames.map((f) => !!f.marcado)));
  ok('as assinaturas voltam', JSON.stringify(j2.frames.map((f) => f.assinatura)) === JSON.stringify(j1.frames.map((f) => f.assinatura)));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\ncontinuar e reabrir ok');
process.exit(falhas ? 1 : 0);
