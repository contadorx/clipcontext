/* A ENTRADA COMO NA MOCK (Build 122, relato de 03/12: "novamente o app não
 * está organizado como a mock").
 *
 *   [1] o assistente é a primeira coisa abaixo do topo, com a próxima ação na
 *       mesma linha das etapas;
 *   [2] o tipo é uma fileira de botões sem rótulo à vista;
 *   [3] gravar tem o botão e as linhas da transcrição e do roteiro, cada uma
 *       com a ação na mesma linha; usar um arquivo tem o arraste e a linha do
 *       exemplo;
 *   [4] a linha "Também:" leva ao que saiu da vista (transcrição de reunião,
 *       ajustes, projeto), e a escolha da transcrição só aparece quando pedida;
 *   [5] sem material, não há cartão vazio da etapa 2 nem "Recomeçar";
 *   [6] no celular, nada passa da largura.
 */
/* Playwright direto: o `_navegador.mjs` abre justamente o que esta régua cobra fechado. */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8722, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8722/app.html?lang=pt'); await pg.waitForTimeout(600);
  await pg.locator('#tipoTrocar').click(); await pg.locator('#tipoChips button[data-v=evidencia]').click(); await pg.waitForTimeout(200);
  const box = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, b: r.bottom, w: r.width }; }, sel);

  console.log('[1] o assistente no alto');
  const et = await box('#etapas'), px = await box('#proxAcao'), lead = await box('#conteudo > p.lead');
  ok('acima da manchete', et && lead && et.b <= lead.y, JSON.stringify([et && et.b, lead && lead.y]));
  ok('com a próxima ação na mesma linha', et && px && Math.abs(et.y - px.y) < 24, JSON.stringify([et && et.y, px && px.y]));

  console.log('\n[2] o tipo');
  ok('sem rótulo à vista', await pg.evaluate(() => document.getElementById('cenLblTit').getBoundingClientRect().width <= 1));
  const tops = await pg.evaluate(() => [...document.querySelectorAll('#tipoChips button')].map((b) => Math.round(b.getBoundingClientRect().top)));
  ok('os seis numa fileira só', tops.length === 6 && new Set(tops).size === 1, JSON.stringify(tops));

  console.log('\n[3] os dois caminhos');
  const ordem = await pg.evaluate(() => ['rec', 'roteiroBloco', 'semTrCx'].map((id) => { const e = document.getElementById(id); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top) : -1; }));
  ok('gravar: botão, roteiro, "sem transcrição" (B137)', ordem.every((y) => y >= 0) && ordem[0] < ordem[1] && ordem[1] < ordem[2], JSON.stringify(ordem));
  const linha = async (cx, bt) => { const a = await box(cx), b = await box(bt); return a && b && b.y >= a.y && b.b <= a.b && (b.b - b.y) < 28 && (a.b - a.y) < 70; };
  /* B137: a linha "Vai transcrever… Trocar" deu lugar à caixa "Sem transcrição". */
  ok('a linha da transcrição dá lugar à caixa', await pg.locator('#trEstadoFicha').isHidden() && await pg.locator('#semTrCx').isVisible());
  ok('"Colar os passos" na linha do roteiro', await linha('#roteiroBloco', '#roteiroAbrir'));
  ok('o exemplo é uma linha com "Usar"', await linha('#linhaDemo', '#demo'));
  const rec = await box('#viaRec'), arq = await box('#viaArq');
  ok('gravar à esquerda, arquivo à direita', rec && arq && rec.x < arq.x && Math.abs(rec.y - arq.y) < 4);

  console.log('\n[4] a linha "Também:" e o que ela abre');
  /* B137: a linha "Também:" mora no "Mais opções", fechado. */
  ok('o "Também:" nasce dentro do "Mais opções", fechado', await pg.locator('#maisMeet').isHidden() && await pg.locator('#maisEntradaCx > summary').isVisible());
  await pg.locator('#maisEntradaCx > summary').click(); await pg.waitForTimeout(200);
  const vis = await pg.evaluate(() => ['maisDrive', 'maisProjeto', 'maisMeet', 'maisAjustes'].map((id) => !!document.getElementById(id).offsetParent));
  ok('projeto, transcrição de reunião e ajustes à vista', vis[1] && vis[2] && vis[3], JSON.stringify(vis));
  ok('a escolha da transcrição fechada', await pg.locator('#opcoesVias').isHidden());
  ok('os ajustes da gravação fechados', await pg.locator('#recOpts').isHidden());
  await pg.locator('#maisMeet').click(); await pg.waitForTimeout(250);
  ok('"Usar transcrição do Meet…" abre a escolha', await pg.locator('#opcoesVias').isVisible());
  ok('e marca a transcrição pronta', await pg.locator('#usarPronta').isChecked());
  await pg.locator('#recTr').check(); await pg.waitForTimeout(150);
  await pg.locator('#maisAjustes').click(); await pg.waitForTimeout(250);
  ok('"Ajustes da gravação" abre os ajustes', await pg.locator('#recOpts').isVisible() && await pg.locator('#recAjustes').evaluate((d) => d.open));
  ok('e o cartão com o idioma e o modelo da fala', await pg.locator('#cardTr').isVisible());
  const [esc] = await Promise.all([pg.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null), pg.locator('#maisProjeto').click()]);
  ok('"Abrir projeto" abre a escolha de arquivo', !!esc);

  console.log('\n[5] sem material');
  const p2 = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  await p2.goto('http://localhost:8722/app.html?lang=pt'); await p2.waitForTimeout(500);
  ok('sem o cartão da fala vazio', await p2.locator('#cardTr').isHidden());
  ok('sem "Recomeçar"', await p2.locator('#reset').isHidden());

  console.log('\n[6] no celular');
  const p3 = await (await br.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  await p3.goto('http://localhost:8722/app.html?lang=pt'); await p3.waitForTimeout(500);
  const larg = await p3.evaluate(() => document.documentElement.scrollWidth);
  ok('nada passa da largura', larg <= 390, String(larg));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA entrada como na mock (Build 122): tudo passou.');
process.exit(falhas ? 1 : 0);
