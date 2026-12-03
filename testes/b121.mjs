/* A JANELINHA APROVADA (Build 121, mock-janelinha.html de 03/12).
 *
 * Mede o CSS e o corpo DE VERDADE da janelinha, num documento do tamanho que
 * o produto pediria (o mesmo jeito do janelinha.mjs), e a medida do produto.
 *
 *   [1] duas fileiras: em cima o relógio, a contagem e os comandos pequenos;
 *       embaixo os gestos, com Marcar no azul do app;
 *   [2] a dica da primeira gravação só existe com body.primeira, e a medida
 *       do produto reserva a altura dela só enquanto ela não foi dispensada;
 *   [3] a mínima: Marcar com a palavra, Destacar, Pausar, Parar e o tamanho;
 *   [4] o parar pede confirmação no produto (o texto e a ligação existem).
 */
import { chromium } from 'playwright';
import fs from 'fs'; import http from 'http';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const app = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const css = app.slice(app.indexOf('const PIP_CSS = `') + 17).split('`;')[0];
const corpoSrc = app.slice(app.indexOf('function corpoDaJanelinha()'));
const corpo = (corpoSrc.slice(0, corpoSrc.indexOf(';\n')).match(/'([^']*)'/g) || []).map((x) => x.slice(1, -1)).join('');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(app); });
await new Promise((r) => srv.listen(8721, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
try {
  const pa = await br.newPage();
  await pa.goto('http://localhost:8721/app.html?lang=pt'); await pa.waitForTimeout(200);
  const M = await pa.evaluate(() => {
    const com = window.__medirJanelinha('min');
    localStorage.setItem('Walkstamp.janelinhaDica', 'ok');
    const sem = window.__medirJanelinha('min'), micro = window.__medirJanelinha('micro');
    localStorage.removeItem('Walkstamp.janelinhaDica');
    return { com, sem, micro };
  });
  const pg = await (await br.newContext()).newPage();
  const montar = async (classe, tam) => {
    await pg.setViewportSize({ width: tam.w, height: tam.h });
    await pg.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${corpo}</body></html>`);
    await pg.evaluate((classe) => {
      document.body.className = classe;
      const R = { marcar: 'Marcar', maisTela: '+ Tela', erro: 'Erro', anotar: 'Destacar', pausa: 'Pausar', stop: 'Parar', desfazer: '↶' };
      for (const [id, t] of Object.entries(R)) { const b = document.getElementById(id); b.textContent = t; b.setAttribute('aria-label', t); b.disabled = false; }
      document.getElementById('calar').classList.remove('hide');
      document.getElementById('rel').textContent = '02:14';
      document.getElementById('txt').textContent = '14 quadros · 3 marcados';
      document.getElementById('dicaTx').textContent = 'Faça a ação e clique em Marcar.';
      document.getElementById('dicaOk').textContent = 'Entendi';
    }, classe);
    await pg.waitForTimeout(60);
  };
  const meio = (id) => pg.evaluate((id) => { const q = document.getElementById(id).getBoundingClientRect(); return Math.round(q.top + q.height / 2); }, id);

  console.log('[1] duas fileiras');
  await montar('min gravando', M.sem);
  const y = {}; for (const i of ['rel', 'txt', 'pausa', 'stop', 'tam', 'marcar', 'maisTela', 'erro', 'anotar']) y[i] = await meio(i);
  const um = ['rel', 'txt', 'pausa', 'stop', 'tam'].every((i) => Math.abs(y[i] - y.rel) <= 5);
  const dois = ['maisTela', 'erro', 'anotar'].every((i) => Math.abs(y[i] - y.marcar) <= 5) && y.marcar > y.rel + 20;
  ok('relógio, contagem e comandos pequenos em cima', um, JSON.stringify(y));
  ok('os gestos embaixo', dois);
  ok('e só duas: a altura fica pequena', M.sem.h <= 110, `${M.sem.w}×${M.sem.h}`);
  ok('marcar no azul do app', (await pg.evaluate(() => getComputedStyle(document.getElementById('marcar')).backgroundColor)) === 'rgb(10, 110, 209)');
  ok('a casca é a escura do Fiori', (await pg.evaluate(() => getComputedStyle(document.body).backgroundColor)) === 'rgb(29, 45, 62)');
  ok('sem a dica fora da primeira vez', await pg.evaluate(() => getComputedStyle(document.getElementById('dica')).display === 'none'));

  console.log('\n[2] a dica da primeira gravação');
  await montar('min gravando primeira', M.com);
  ok('com body.primeira, ela aparece numa linha embaixo', await pg.evaluate(() => {
    const d = document.getElementById('dica'), m = document.getElementById('marcar').getBoundingClientRect();
    return getComputedStyle(d).display !== 'none' && d.getBoundingClientRect().top >= m.bottom - 1; }));
  ok('e a medida reserva a altura dela só enquanto não foi dispensada', M.com.h > M.sem.h && M.com.w - M.sem.w < 20, `${M.com.h} × ${M.sem.h}`);
  ok('o "Entendi" grava a escolha neste navegador', /localStorage\.setItem\(PIP_DICA_CHAVE, 'ok'\)/.test(app));
  ok('e a dica explica o botão sob o mouse', /d\.addEventListener\('mouseover', explicar\)/.test(app));

  console.log('\n[3] a mínima');
  await montar('min micro gravando', M.micro);
  const v = await pg.evaluate(() => {
    const vis = (id) => { const e = document.getElementById(id); return getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; };
    return { marcar: vis('marcar'), anotar: vis('anotar'), pausa: vis('pausa'), stop: vis('stop'), tam: vis('tam'),
             tela: vis('maisTela'), erro: vis('erro'), palavra: parseFloat(getComputedStyle(document.getElementById('marcar')).fontSize) >= 11 };
  });
  ok('marcar, destacar, pausar, parar e tamanho', v.marcar && v.anotar && v.pausa && v.stop && v.tam && !v.tela && !v.erro, JSON.stringify(v));
  ok('com a palavra no marcar', v.palavra);
  ok('e pequena', M.micro.w <= 280 && M.micro.h <= 52, `${M.micro.w}×${M.micro.h}`);

  console.log('\n[4] parar pede confirmação');
  ok('o primeiro clique vira "Parar?" por 3 s', /pipFrames\.classList\.add\('conf'\)/.test(app) && /setTimeout\(desarmarParar, 3000\)/.test(app));
  ok('na contagem antes de gravar, um clique cancela, como sempre', /const gravandoJa = d\.body\.classList\.contains\('gravando'\)/.test(app));
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA janelinha aprovada (Build 121): tudo passou.');
process.exit(falhas ? 1 : 0);
