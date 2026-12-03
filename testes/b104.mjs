/* O ERRO DO FIORI E A TARJA DO USUÁRIO (Build 104).
 *
 * O Fiori não tem barra de status: o erro aparece num diálogo no centro (o
 * fundo escurece) ou em vermelho (borda de campo, ícone). Com uma tela
 * simulada:
 *   [1] um diálogo de erro (fundo escurecido, caixa clara, vermelho) → a tela
 *       ganha a sugestão "parece erro";
 *   [2] um campo com borda vermelha que aparece → também;
 *   [3] um botão vermelho que já estava lá (ex.: "Rejeitar") → não;
 *   [4] a sugestão aparece na miniatura e no "Antes de gerar", e some quando a
 *       tela é marcada como erro;
 *   [5] "Tarjar o canto do usuário" tarja o canto superior direito de todas.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8706, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  const pg = await (await br.newContext({ viewport: { width: 1300, height: 950 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.addInitScript(() => {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const g = c.getContext('2d');
    let cena = 'base', botaoVermelho = false, n = 0;
    const desenhar = () => {
      g.fillStyle = '#f5f6f7'; g.fillRect(0, 0, 1280, 720);
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1280, 48);
      g.fillStyle = '#1d2d3e'; g.fillRect(20, 16, 160, 16);
      g.fillStyle = '#ffffff'; g.fillRect(60, 90, 1160, 560);
      g.fillStyle = '#d9dde2'; for (let y = 140; y < 600; y += 60) g.fillRect(100, y, 400, 30);
      g.fillStyle = '#556b82'; g.fillRect(100, 110, 300 + (n % 3) * 0, 12);
      if (botaoVermelho) { g.fillStyle = '#bb0000'; g.fillRect(1050, 600, 140, 36); }
      if (cena === 'campo') { g.strokeStyle = '#d00000'; g.lineWidth = 3; g.strokeRect(100, 260, 400, 30); g.fillStyle = '#c00000'; g.fillRect(100, 296, 220, 8); }
      if (cena === 'dialogo') {
        g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, 1280, 720);
        g.fillStyle = '#ffffff'; g.fillRect(420, 230, 440, 260);
        g.fillStyle = '#c00000'; g.fillRect(440, 250, 30, 30); g.fillRect(480, 258, 200, 14);
        g.fillStyle = '#1d2d3e'; g.fillRect(440, 300, 380, 10); g.fillRect(440, 320, 320, 10);
      }
    };
    setInterval(desenhar, 80);
    window.__cena = (x) => { cena = x; };
    window.__botao = (v) => { botaoVermelho = v; };
    navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(15);
    navigator.mediaDevices.getUserMedia = async () => { throw new Error('sem mic'); };
  });
  await pg.goto('http://localhost:8706/app.html?lang=pt');
  await pg.waitForTimeout(500);
  await pg.selectOption('#modelo', 'tutorial');
  await pg.locator('#semTr').check().catch(() => {});
  await pg.evaluate(() => window.__contagem && window.__contagem(1));
  await pg.locator('#rec').click();
  await pg.waitForSelector('#recStop:visible', { timeout: 40000 });
  await pg.waitForTimeout(1800);
  const marcar = async () => { await pg.locator('#recMark').click(); await pg.waitForTimeout(1300); };
  const ultimoManual = () => pg.evaluate(() => { const q = window.__quadros().filter((f) => f.manual); const f = q[q.length - 1]; return f ? { sug: f.sugErro || null, v: f.vermelho } : null; });

  console.log('[1] diálogo de erro');
  await marcar();
  await pg.evaluate(() => window.__cena('dialogo')); await pg.waitForTimeout(400);
  await marcar();
  let u = await ultimoManual();
  ok('a tela do diálogo ganhou "parece erro"', u && u.sug === 'dialogo', JSON.stringify(u));

  console.log('\n[2] campo com borda vermelha');
  await pg.evaluate(() => window.__cena('base')); await pg.waitForTimeout(400); await marcar();
  await pg.evaluate(() => window.__cena('campo')); await pg.waitForTimeout(400); await marcar();
  u = await ultimoManual();
  ok('a tela do campo vermelho ganhou "parece erro"', u && u.sug === 'vermelho', JSON.stringify(u));

  console.log('\n[3] botão vermelho que já estava lá');
  await pg.evaluate(() => { window.__cena('base'); window.__botao(true); }); await pg.waitForTimeout(400); await marcar();
  await pg.evaluate(() => window.__botao(true)); await pg.waitForTimeout(300); await marcar();
  u = await ultimoManual();
  ok('a segunda tela com o mesmo botão não é erro', u && !u.sug, JSON.stringify(u));

  await pg.locator('#recStop').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length > 0, null, { timeout: 20000 });
  await pg.waitForTimeout(800);

  console.log('\n[4] a sugestão na miniatura e no "Antes de gerar"');
  const selos = await pg.evaluate(() => [...document.querySelectorAll('#thumbs .estadoSelo.sugErro')].length);
  ok('as miniaturas dizem "parece erro"', selos >= 2, String(selos));
  const ag = await pg.evaluate(() => [...document.querySelectorAll('#agLista li span')].map((x) => x.textContent).join(' | '));
  ok('e o "Antes de gerar" conta', /parecem ter erro e não estão marcadas: [2-9]/.test(ag), ag);
  await pg.evaluate(() => { const f = window.__quadros().find((q) => q.sugErro); f.tipo = 'defeito';
    const t = document.querySelector('#thumbs .toque'); t.click(); t.click(); });
  await pg.waitForTimeout(400);
  const selos2 = await pg.evaluate(() => [...document.querySelectorAll('#thumbs .estadoSelo.sugErro')].length);
  ok('marcada como erro, a sugestão some daquela tela', selos2 === selos - 1, `${selos} → ${selos2}`);

  console.log('\n[5] tarjar o canto do usuário');
  await pg.locator('#tarjarCanto').click(); await pg.waitForTimeout(400);
  const tj = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).every((f) => (f.tarjas || []).some((t) => t.x >= 0.85 && t.y === 0)));
  ok('todas as telas mantidas ganharam a tarja do canto', tj);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nErro do Fiori e tarja do usuário (Build 104): tudo passou.');
process.exit(falhas ? 1 : 0);
