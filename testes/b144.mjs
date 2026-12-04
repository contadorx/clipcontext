/* O SISTEMA DE TREINO (Build 144, pedido de 04/12: "a primeira utilização é
 * difícil").
 *
 * Um sistema de mentira, em demo/treino.html, para a primeira gravação
 * acontecer num lugar seguro. Cobra-se:
 *   [1] a ferramenta aponta para ele na dica "1 de 3" e no menu de ajuda, numa
 *       aba nova e no idioma da ferramenta;
 *   [2] o treino tem o roteiro de três passos, com o da vez em destaque;
 *   [3] abrir o pedido, aprovar e ver a mensagem de sucesso funcionam, e o
 *       fim diz como voltar ao Walkstamp;
 *   [4] fala os cinco idiomas, e não busca nada de fora.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const PUB = `${RAIZ_WS}/public`;
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = u === '/app.html' ? `${PUB}/app.html` : path.join(PUB, u);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(8741, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8741/app.html?lang=pt'); await pg.waitForTimeout(800);

  console.log('[1] a ferramenta aponta para o treino');
  const l = pg.locator('#guia1 a.treinoLink');
  ok('na dica "1 de 3"', await l.isVisible() && /treino/.test(await l.textContent()));
  ok('numa aba nova, no idioma da ferramenta', (await l.getAttribute('target')) === '_blank' && /demo\/treino\.html\?lang=pt$/.test(await l.getAttribute('href')));
  ok('e no menu de ajuda', (await pg.locator('#ajudaMenu #ajudaTreino').count()) === 1);
  const [aba] = await Promise.all([ctx.waitForEvent('page'), l.click()]);
  await aba.waitForLoadState(); await aba.waitForTimeout(300);
  const fora = []; aba.on('request', (q) => { if (!q.url().startsWith('http://localhost:8741/')) fora.push(q.url()); });

  console.log('\n[2] o roteiro');
  ok('abre o "Portal de Pedidos"', /Portal de Pedidos/.test(await aba.title()));
  ok('três passos, o primeiro em destaque', (await aba.locator('.treino li').count()) === 3 && await aba.locator('#p1').evaluate((e) => e.classList.contains('agora')));

  console.log('\n[3] o percurso');
  await aba.locator('#linhas tr', { hasText: '4500012345' }).click(); await aba.waitForTimeout(150);
  ok('abrir o pedido mostra o detalhe, e o passo 2 vira o da vez', await aba.locator('#detalhe').isVisible() && await aba.locator('#p2').evaluate((e) => e.classList.contains('agora')));
  await aba.locator('#aprovar').click(); await aba.waitForTimeout(150);
  ok('aprovar mostra a mensagem de sucesso', await aba.locator('#ok').isVisible() && /aprovado/.test(await aba.locator('#ok').innerText()));
  ok('os três passos feitos', (await aba.locator('.treino li.feito').count()) === 3);
  ok('e o fim diz como voltar ao Walkstamp', /Parar/.test(await aba.locator('#fim').innerText()));
  await aba.locator('#dVoltar').click(); await aba.waitForTimeout(100);
  ok('na lista, o pedido aparece aprovado', /Aprovado/.test(await aba.locator('#linhas tr', { hasText: '4500012345' }).innerText()));

  console.log('\n[4] idiomas e rede');
  for (const [lg, palavra] of [['en', 'Approve'], ['es', 'Aprobar'], ['de', 'Genehmigen'], ['fr', 'Approuver']]) {
    await aba.goto(`http://localhost:8741/demo/treino.html?lang=${lg}`);
    ok(`em ${lg}`, (await aba.locator('#aprovar').textContent()) === palavra);
  }
  ok('nada buscado fora', fora.length === 0, fora[0]);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nO sistema de treino (Build 144): tudo passou.');
process.exit(falhas ? 1 : 0);
