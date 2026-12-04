/* A AJUDA DO SELETOR DE TELA (Build 143, pedido de 04/12: "a primeira
 * utilização é difícil").
 *
 * O ponto em que a primeira gravação trava é a janela do Chrome "Escolha o que
 * compartilhar". Cobra-se:
 *   [1] enquanto ela está aberta, a página mostra embaixo o que escolher
 *       (Tela inteira) e onde clicar (Compartilhar);
 *   [2] cancelar diz o que houve e como tentar de novo, e a ajuda volta;
 *   [3] depois da primeira gravação que dá certo, ela não aparece mais.
 * O seletor é falso e fica aberto até a régua mandar responder.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8740, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const ctx = await br.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript(() => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360;
    const g = c.getContext('2d'); setInterval(() => { g.fillStyle = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'); g.fillRect(0, 0, 640, 360); }, 500);
    window.__seletor = null;
    navigator.mediaDevices.getDisplayMedia = () => new Promise((ok, nao) => { window.__seletor = { ok: () => ok(c.captureStream(5)), nao: () => nao(new DOMException('cancelado', 'NotAllowedError')) }; });
    navigator.mediaDevices.getUserMedia = async () => { throw new Error('sem mic'); };
  });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('dialog', (d) => d.accept());
  await pg.goto('http://localhost:8740/app.html?lang=pt'); await pg.waitForTimeout(800);
  await pg.locator('#semTrRec').check();

  console.log('[1] com o seletor aberto');
  ok('fechada antes de gravar', await pg.locator('#antesSeletor').isHidden());
  await pg.locator('#rec').click();
  await pg.waitForFunction(() => !!window.__seletor, null, { timeout: 15000 });
  await pg.waitForTimeout(200);
  ok('a ajuda aparece enquanto a janela do Chrome está aberta', await pg.locator('#antesSeletor').isVisible());
  if (process.env.FOTO) await pg.screenshot({ path: process.env.FOTO });
  const tx = await pg.locator('#antesSeletor').innerText();
  ok('diz o que escolher e onde clicar', /Tela inteira/.test(tx) && /Compartilhar/.test(tx), tx.replace(/\s+/g, ' ').slice(0, 120));
  const pos = await pg.evaluate(() => { const r = document.getElementById('antesSeletor').getBoundingClientRect(); return { baixo: innerHeight - r.bottom, alt: r.height }; });
  ok('embaixo, fora do meio onde o Chrome abre a janela', pos.baixo < 40 && pos.alt < 260, JSON.stringify(pos));

  console.log('\n[2] cancelar');
  await pg.evaluate(() => window.__seletor.nao());
  await pg.waitForTimeout(600);
  ok('a ajuda sai', await pg.locator('#antesSeletor').isHidden());
  ok('e a tela diz como tentar de novo', /escolha Tela inteira e clique em Compartilhar/.test(await pg.locator('#recMsg').innerText()));

  console.log('\n[3] a primeira que dá certo');
  await pg.evaluate(() => { window.__seletor = null; });
  await pg.locator('#rec').click();
  await pg.waitForFunction(() => !!window.__seletor, null, { timeout: 15000 });
  ok('depois de cancelar, a ajuda volta', await pg.locator('#antesSeletor').isVisible());
  await pg.evaluate(() => window.__seletor.ok());
  await pg.waitForSelector('#recStop:visible', { timeout: 20000 });
  ok('compartilhou: a ajuda sai', await pg.locator('#antesSeletor').isHidden());
  await pg.waitForTimeout(1500);
  await pg.locator('#recStop').click(); await pg.waitForTimeout(1500);
  await pg.reload(); await pg.waitForTimeout(800);
  await pg.locator('#semTrRec').check();
  await pg.locator('#rec').click();
  await pg.waitForFunction(() => !!window.__seletor, null, { timeout: 15000 });
  ok('e na próxima gravação não aparece mais', await pg.locator('#antesSeletor').isHidden());
  await pg.evaluate(() => window.__seletor.nao());
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA ajuda do seletor de tela (Build 143): tudo passou.');
process.exit(falhas ? 1 : 0);
