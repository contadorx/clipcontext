/* A LISTA DO BLOG COM A CAPA (Build 113, mock Fiori aprovado em 03/12).
 *
 * O HTML é o que o `index.php` do tema escreve DE VERDADE, rodado pelo arnês
 * `_wptema.php` sobre o `conteudo.json` que o `gerar.py` monta; a folha é o
 * `public/site.css` e o filtro é o `js/blog.js` do tema.
 *
 *   [1] cada linha leva a capa do seu post;
 *   [2] o mais recente abre em destaque, maior, com "Mais recente";
 *   [3] filtrar por tema esconde o resto, conta de novo, e o primeiro que
 *       sobra vira o destaque;
 *   [4] busca sem resultado diz que não há guia;
 *   [5] no telefone, nada rola para o lado e a capa fica pequena ao lado.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { execFileSync } from 'child_process';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const CONT = path.join(RAIZ_WS, 'dist/wordpress/tema/walkstamp/conteudo.json');
if (!fs.existsSync(CONT)) { console.log('PULADO  ' + CONT + ' não existe. Rode wordpress/gerar.py'); process.exit(0); }
try { execFileSync('php', ['-v']); } catch (e) { console.log('PULADO  sem php nesta máquina'); process.exit(0); }
const html = execFileSync('php', [path.join(RAIZ_WS, 'testes/_wptema.php'), CONT, 'lista', 'pt'], { encoding: 'utf8' });
const posts = JSON.parse(fs.readFileSync(CONT, 'utf8')).posts.filter((p) => p.lang === 'pt');
const TIPOS = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  let arq = null;
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(html); }
  if (u === '/js/blog.js') arq = path.join(RAIZ_WS, 'wordpress/tema/js/blog.js');
  else if (u === '/tema/style.css') arq = path.join(RAIZ_WS, 'wordpress/tema/style.css');
  else arq = path.join(RAIZ_WS, 'public', u);
  if (!arq.startsWith(RAIZ_WS) || !fs.existsSync(arq)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); r.end(fs.readFileSync(arq));
});
await new Promise((r) => srv.listen(8713, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8713/'); await pg.waitForTimeout(500);

  console.log('[1] cada linha com a capa');
  const linhas = await pg.evaluate(() => [...document.querySelectorAll('.bRow')].map((a) => {
    const im = a.querySelector('.bCapa img');
    return { src: im && im.getAttribute('src'), carregou: !!(im && im.naturalWidth > 0), t: a.querySelector('.t').textContent };
  }));
  ok(`${posts.length} linhas, uma por post`, linhas.length === posts.length, String(linhas.length));
  ok('toda linha tem a capa do post', linhas.every((l) => l.src && posts.some((p) => p.capa === l.src)), JSON.stringify(linhas.map((l) => l.src)));
  ok('e as capas carregam', linhas.filter((l) => l.carregou).length >= 1);

  console.log('\n[2] o mais recente em destaque');
  const d = await pg.evaluate(() => {
    const rs = [...document.querySelectorAll('.bRow')];
    const h = (e) => e.getBoundingClientRect().height;
    const dest = document.querySelector('.bRow.bDest');
    return { n: document.querySelectorAll('.bRow.bDest').length, alto: h(dest), outra: h(rs.find((r) => !r.classList.contains('bDest'))),
             novo: getComputedStyle(dest.querySelector('.bNovo')).display !== 'none', novoTxt: dest.querySelector('.bNovo').textContent,
             outraNovo: getComputedStyle(rs.find((r) => !r.classList.contains('bDest')).querySelector('.bNovo')).display };
  });
  const recente = [...posts].sort((a, b) => b.publicado.localeCompare(a.publicado))[0];
  ok('um destaque só', d.n === 1);
  ok('é o mais recente', linhas[0].t === recente.titulo, linhas[0].t);
  ok('e é bem maior que as outras linhas', d.alto > d.outra * 1.6, `${Math.round(d.alto)} × ${Math.round(d.outra)}`);
  ok('com "Mais recente" só nele', d.novo && d.novoTxt === 'Mais recente' && d.outraNovo === 'none');

  console.log('\n[3] o filtro por tema');
  const tema = await pg.evaluate(() => { const c = document.querySelector('.chips .chipf'); return c && c.getAttribute('data-tema'); });
  await pg.locator('.chips .chipf').first().click(); await pg.waitForTimeout(200);
  const f = await pg.evaluate((tema) => {
    const vis = [...document.querySelectorAll('.bRow')].filter((r) => !r.hidden);
    return { n: vis.length, todos: vis.every((r) => (r.getAttribute('data-temas') || '').split('|').includes(tema)),
             dest: vis[0] && vis[0].classList.contains('bDest'), umDest: document.querySelectorAll('.bRow.bDest:not([hidden])').length,
             conta: document.getElementById('blogConta').textContent };
  }, tema);
  const esperado = posts.filter((p) => JSON.stringify(p.tags).includes(tema)).length;
  ok(`o tema "${tema}" deixa ${esperado}`, f.n === esperado && f.todos, JSON.stringify(f));
  ok('a contagem acompanha', f.conta === `(${f.n})`, f.conta);
  ok('e o primeiro que sobra é o destaque', f.dest && f.umDest === 1);

  console.log('\n[4] busca sem resultado');
  await pg.locator('#fLimpar').click();
  await pg.fill('#fBusca', 'zzzz-nada'); await pg.waitForTimeout(200);
  ok('o aviso de vazio aparece', await pg.locator('#blogVazio').isVisible());
  await pg.locator('#fLimpar').click(); await pg.waitForTimeout(200);
  ok('limpar devolve todas', (await pg.evaluate(() => [...document.querySelectorAll('.bRow')].filter((r) => !r.hidden).length)) === posts.length);
  ok('sem erro de JS', erros.length === 0, erros[0]);

  console.log('\n[5] no telefone');
  const tel = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await tel.goto('http://localhost:8713/'); await tel.waitForTimeout(400);
  const t = await tel.evaluate(() => ({ larg: document.documentElement.scrollWidth,
    capa: Math.round(document.querySelector('.bRow:not(.bDest) .bCapa').getBoundingClientRect().width) }));
  ok('nada rola para o lado', t.larg <= 390, String(t.larg));
  ok('a capa fica pequena ao lado do título', t.capa > 60 && t.capa < 130, String(t.capa));
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nLista do blog com capa (Build 113): tudo passou.');
process.exit(falhas ? 1 : 0);
