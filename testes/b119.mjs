/* O PAINEL DE BAIXAR PLANO, COM O PROMPT (Build 119, relato de 03/12).
 *
 *   [1] o prompt para a IA mora no painel, logo depois do baixar;
 *   [2] "Antes de gerar" e o recomendado não são caixas dentro da caixa;
 *   [3] os outros formatos são um link, e o fim da etapa continua levando ao
 *       prompt.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8719, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8719/app.html?lang=pt'); await pg.waitForTimeout(500);
  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '4');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 4, null, { timeout: 40000 });
  await pg.waitForTimeout(800);
  const r = await pg.evaluate(() => {
    const lado = document.getElementById('ladoBaixar'), pr = document.getElementById('promptCard'), cb = document.getElementById('cardBaixar');
    const bord = (e) => { const s = getComputedStyle(e); return s.borderLeftWidth + ' ' + s.borderRightWidth; };
    const rec = document.getElementById('recCx'), ag = document.getElementById('antesGerar');
    return { dentro: lado.contains(pr), depois: !!(cb.compareDocumentPosition(pr) & Node.DOCUMENT_POSITION_FOLLOWING),
             agBorda: bord(ag), recBorda: bord(rec), todosLink: getComputedStyle(document.getElementById('recTodos')).borderTopWidth,
             fim: !!document.querySelector('#cardBaixar .sbOk[data-sb="4"]') };
  });
  console.log('[1] o prompt no painel');
  ok('mora no painel do baixar', r.dentro);
  ok('logo depois do baixar', r.depois);
  console.log('\n[2] sem caixa dentro de caixa');
  ok('"Antes de gerar" é um painel próprio (B125, mock)', r.agBorda === '1px 1px', r.agBorda);
  ok('o recomendado também', r.recBorda === '0px 0px', r.recBorda);
  console.log('\n[3] os outros formatos e o fim');
  ok('"Ver todos os formatos" é um link', r.todosLink === '0px', r.todosLink);
  ok('o "Pronto" do fim saiu de vista (B125: a mock não tem), e o caminho continua no DOM', r.fim && await pg.locator('#cardBaixar .sbOk[data-sb="4"]').isHidden());
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nPainel de baixar plano (Build 119): tudo passou.');
process.exit(falhas ? 1 : 0);
