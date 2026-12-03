/* O RECORTE DA BORDA VAZIA E O AVISO DE TEMA ESCURO (Build 109).
 *
 *   [1] "Cortar a borda vazia" corta só a margem lisa comum a TODAS as telas:
 *       o conteúdo de qualquer tela continua inteiro;
 *   [2] sem borda comum, diz que não há o que cortar e não mexe;
 *   [3] com tarjas, não corta (o corte desfaria as tarjas) e diz por quê;
 *   [4] "Desfazer o corte" devolve o tamanho original;
 *   [5] telas escuras mostram o aviso junto da leitura do texto; claras, não.
 * As telas são desenhadas no teste: conteúdo claro com faixa preta em volta.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8711, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8711/app.html?lang=pt');
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(400);
  await pg.locator('#orgCx').evaluate((e) => (e.open = true));

  /* Troca a imagem de cada tela por uma desenhada: 1280×720, faixa preta de
     128 px nas laterais e 72 px em cima e embaixo; o conteúdo muda de lugar
     de tela para tela, para provar que a UNIÃO é o que fica. */
  const desenhar = (escuro) => pg.evaluate(async (escuro) => {
    const q = window.__quadros().filter((f) => f.keep);
    const caixas = [[200, 120, 300, 80], [700, 500, 300, 100], [140, 300, 1000, 40]];
    for (let i = 0; i < q.length; i++) {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
      const g = c.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720);
      g.fillStyle = escuro ? '#1d232a' : '#f5f6f7'; g.fillRect(128, 72, 1024, 576);
      g.fillStyle = escuro ? '#e0e0e0' : '#0a6ed1'; g.fillRect(...caixas[i]);
      const url = c.toDataURL('image/png');
      const im = { url, w: 1280, h: 720, pronta: Promise.resolve() };
      q[i].img = im; q[i].orig = null; q[i].tarjas = [];
      // a assinatura 32×18 também, como o vídeo daria
      const s = document.createElement('canvas'); s.width = 32; s.height = 18;
      const sg = s.getContext('2d'); sg.drawImage(c, 0, 0, 32, 18);
      const d = sg.getImageData(0, 0, 32, 18).data; const sig = new Uint8Array(32 * 18 * 3);
      for (let k = 0, j = 0; k < d.length; k += 4) { sig[j++] = d[k]; sig[j++] = d[k + 1]; sig[j++] = d[k + 2]; }
      q[i].sig = sig;
    }
  }, escuro);

  console.log('[3] com tarjas, não corta');
  await desenhar(false);
  await pg.evaluate(() => { window.__quadros().filter((f) => f.keep)[0].tarjas = [{ x: 0.3, y: 0.3, w: 0.1, h: 0.1 }]; });
  await pg.locator('#cortarBorda').click(); await pg.waitForTimeout(800);
  let msg = (await pg.locator('#movMsg').textContent() || '').trim();
  ok('explica que o corte desfaria as tarjas', /corte a borda antes de tarjar/.test(msg), msg);
  ok('e a tarja continua lá', await pg.evaluate(() => window.__quadros().filter((f) => f.keep)[0].tarjas.length === 1));
  await pg.evaluate(() => { window.__quadros().forEach((f) => (f.tarjas = [])); });

  console.log('\n[1] corta só a margem comum');
  const r = await pg.evaluate(() => window.__cortarBorda());
  ok('cortou', r.feito, JSON.stringify(r));
  const a = r.area || {};
  ok('a área começa perto da faixa preta (x≈0,1, y≈0,1)',
     Math.abs(a.x - 0.1) < 0.02 && Math.abs(a.y - 0.1) < 0.02, JSON.stringify(a));
  ok('e cobre o conteúdo inteiro (≈80% de cada lado)', Math.abs(a.w - 0.8) < 0.03 && Math.abs(a.h - 0.8) < 0.03, JSON.stringify(a));
  const tam = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).map((f) => [f.img.w, f.img.h]));
  ok('as imagens ficaram menores', tam.every(([w, h]) => w < 1100 && h < 620), JSON.stringify(tam));

  console.log('\n[4] desfazer volta tudo');
  await pg.evaluate(() => document.getElementById('cropTirar').click()); await pg.waitForTimeout(1200);
  const tam2 = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).map((f) => [f.img.w, f.img.h]));
  ok('de volta a 1280×720', tam2.every(([w, h]) => w === 1280 && h === 720), JSON.stringify(tam2));

  console.log('\n[2] sem borda comum, não mexe');
  await pg.evaluate(() => { const q = window.__quadros().filter((f) => f.keep);
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d');
    // conteúdo encostado nas quatro bordas: não há margem lisa nenhuma
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#0a6ed1';
    g.fillRect(0, 0, 200, 100); g.fillRect(1080, 0, 200, 100); g.fillRect(0, 620, 200, 100); g.fillRect(1080, 620, 200, 100);
    q[0].img = { url: c.toDataURL('image/png'), w: 1280, h: 720, pronta: Promise.resolve() }; q[0].orig = null; });
  await pg.locator('#cortarBorda').click(); await pg.waitForTimeout(1200);
  msg = (await pg.locator('#movMsg').textContent() || '').trim();
  ok('diz que não há borda comum', /Não há borda vazia/.test(msg), msg);

  console.log('\n[5] o aviso de tema escuro');
  await pg.locator('#thumbs .toque').nth(0).click(); await pg.locator('#thumbs .toque').nth(0).click(); await pg.waitForTimeout(300);
  ok('telas claras: sem aviso', await pg.locator('#ocrEscuro').isHidden());
  await desenhar(true);
  await pg.locator('#thumbs .toque').nth(0).click(); await pg.locator('#thumbs .toque').nth(0).click(); await pg.waitForTimeout(300);
  ok('telas escuras: o aviso aparece', await pg.locator('#ocrEscuro').isVisible());
  const av = (await pg.locator('#ocrEscuro').textContent() || '').trim();
  ok('e fala em tema escuro', /tema escuro/.test(av), av);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nRecorte e tema escuro (Build 109): tudo passou.');
process.exit(falhas ? 1 : 0);
