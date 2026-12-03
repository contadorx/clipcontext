/* ESPERAR A TELA PARAR E DESTACAR O QUE MUDOU (Build 102, primeiro pacote de
 * inteligência, pensado para o Fiori).
 *
 *   [1] marcar depois de mudar uma região: a tela sai com um destaque
 *       automático em volta da região que mudou;
 *   [2] marcar no meio de uma animação (o "carregando" do Fiori): a captura
 *       espera a tela parar e guarda o estado final, e não o meio;
 *   [3] com a opção desligada, a tela sai sem destaque automático;
 *   [4] o destaque automático não conta como trabalho a perder.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8704, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  const ctx = await br.newContext({ viewport: { width: 1250, height: 950 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.addInitScript(() => {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const g = c.getContext('2d');
    let fundo = '#ffffff', caixas = [], anima = null, i = 0;
    const pintar = () => {
      // animação sem período: duas amostras nunca caem na mesma cor por acaso
      g.fillStyle = anima ? `hsl(${(i++ * 47) % 360},70%,${35 + (i * 13) % 30}%)` : fundo; g.fillRect(0, 0, 1280, 720);
      if (!anima) caixas.forEach((b) => { g.fillStyle = b.cor; g.fillRect(b.x * 1280, b.y * 720, b.w * 1280, b.h * 720); });
    };
    setInterval(pintar, 60);
    window.__caixa = (x, y, w, h, cor) => { caixas.push({ x, y, w, h, cor: cor || '#111111' }); };
    window.__animar = (on) => { anima = on; };
    window.__fundo = (f) => { fundo = f; caixas = []; };
    navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(15);
    navigator.mediaDevices.getUserMedia = async () => { throw new Error('sem mic'); };
  });
  await pg.goto('http://localhost:8704/app.html?lang=pt');
  await pg.waitForTimeout(500);
  await pg.selectOption('#modelo', 'tutorial');
  await pg.locator('#semTr').check().catch(() => {});
  await pg.evaluate(() => window.__contagem && window.__contagem(1));
  await pg.locator('#rec').click();
  await pg.waitForSelector('#recStop:visible', { timeout: 40000 });
  await pg.waitForTimeout(1800);
  // a última tela MARCADA À MÃO (a captura automática também guarda telas)
  const ultimo = () => pg.evaluate(() => { const q = window.__quadros(); const ms = q.filter((x) => x.manual); const f = ms[ms.length - 1];
    let g = 0, n = 0; if (f && f.sig) for (let k = 0; k < f.sig.length; k += 3) { g += f.sig[k + 1]; n++; }
    return { n: q.length, manual: !!(f && f.manual), marcas: f && f.marcas || [], verde: n ? g / n : 0 }; });

  console.log('[1] a região que mudou vira destaque');
  await pg.evaluate(() => window.__caixa(0.6, 0.25, 0.2, 0.15));
  await pg.waitForTimeout(400);
  const n0 = (await ultimo()).n;
  await pg.locator('#recMark').click();
  await pg.waitForTimeout(1200);
  const u1 = await ultimo();
  const m = u1.marcas[0] || {};
  ok('a tela marcada foi capturada', u1.n > n0 && u1.manual, `${n0} → ${u1.n}`);
  ok('com um destaque automático', u1.marcas.length === 1 && m.auto === true && m.tipo === 'ret', JSON.stringify(u1.marcas));
  ok('em volta da região que mudou', m.x <= 0.6 && m.x + m.w >= 0.8 && m.y <= 0.25 && m.y + m.h >= 0.4 && m.w < 0.4,
     JSON.stringify(m));

  console.log('\n[2] no meio de uma animação, espera parar');
  await pg.evaluate(() => window.__animar(true));
  await pg.waitForTimeout(300);
  const n1 = (await ultimo()).n;
  await pg.locator('#recMark').click();
  await pg.waitForTimeout(500);
  await pg.evaluate(() => { window.__fundo('#20c040'); window.__animar(false); });
  await pg.waitForTimeout(1600);
  const u2 = await ultimo();
  ok('a tela marcada foi capturada', u2.n > n1 && u2.manual, `${n1} → ${u2.n}`);
  ok('e é o estado final (verde), e não o meio da animação', u2.verde > 150, `verde médio ${Math.round(u2.verde)}`);

  console.log('\n[3] com a opção desligada, sem destaque');
  await pg.evaluate(() => { const c = document.getElementById('recDestAuto'); if (c) c.checked = false; });
  await pg.evaluate(() => window.__caixa(0.1, 0.6, 0.15, 0.15));
  await pg.waitForTimeout(400);
  await pg.locator('#recMark').click();
  await pg.waitForTimeout(1200);
  ok('a tela sai sem destaque', (await ultimo()).marcas.length === 0);

  console.log('\n[4] o destaque automático não é trabalho a perder');
  const fonte = html;
  ok('a conta do trabalho ignora o automático', /f\.marcas\.some\(m => !m\.auto\)/.test(fonte));
  await pg.locator('#recStop').click();
  await pg.waitForTimeout(1500);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close(); srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nEsperar e destacar (Build 102): tudo passou.');
process.exit(falhas ? 1 : 0);
