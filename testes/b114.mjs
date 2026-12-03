/* O ARTIGO COMO ARTIGO (Build 114, mock Fiori aprovado em 03/12).
 *
 * HTML do `index.php` do tema DE VERDADE, pelo arnês `_wptema.php` (ver b113).
 *
 *   [1] o começo é o cabeçalho de um texto: título, resumo, quem escreve, data,
 *       leitura e temas — sem a ficha de atributos e sem a barra de seções;
 *   [2] no computador, a capa fica AO LADO do título; no telefone, acima;
 *   [3] a lateral é estreita: índice das seções, convite curto, relacionados
 *       com miniatura e só um link de apoio;
 *   [4] a doação mora no FIM do texto, numa faixa inteira, com o QR do Pix
 *       quando a chave existe e um coração quando não;
 *   [5] o índice marca a seção que está na tela;
 *   [6] o artigo em inglês fala inglês.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { execFileSync } from 'child_process';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const CONT = path.join(RAIZ_WS, 'dist/wordpress/tema/walkstamp/conteudo.json');
if (!fs.existsSync(CONT)) { console.log('PULADO  ' + CONT + ' não existe. Rode wordpress/gerar.py'); process.exit(0); }
try { execFileSync('php', ['-v']); } catch (e) { console.log('PULADO  sem php nesta máquina'); process.exit(0); }
const posts = JSON.parse(fs.readFileSync(CONT, 'utf8')).posts;
const CHAVE = 'o-que-o-print-perde';
const gerar = (lang, pix) => execFileSync('php', [path.join(RAIZ_WS, 'testes/_wptema.php'), CONT, 'post', CHAVE, lang],
  { encoding: 'utf8', env: { ...process.env, WS_PIX: pix ? '1' : '' } });
const PAGS = { '/pt': gerar('pt', true), '/sempix': gerar('pt', false), '/en': posts.some((p) => p.chave === CHAVE && p.lang === 'en') ? gerar('en', false) : '' };
const TIPOS = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (PAGS[u] !== undefined) { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(PAGS[u]); }
  const arq = u.startsWith('/js/') ? path.join(RAIZ_WS, 'wordpress/tema', u)
    : u === '/tema/style.css' ? path.join(RAIZ_WS, 'wordpress/tema/style.css') : path.join(RAIZ_WS, 'public', u);
  if (!arq.startsWith(RAIZ_WS) || !fs.existsSync(arq)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); r.end(fs.readFileSync(arq));
});
await new Promise((r) => srv.listen(8714, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const post = posts.find((p) => p.chave === CHAVE && p.lang === 'pt');
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8714/pt'); await pg.waitForTimeout(600);

  console.log('[1] o começo é o cabeçalho de um texto');
  const c = await pg.evaluate(() => {
    const cab = document.querySelector('.aCab');
    return { h1: (cab.querySelector('h1') || {}).textContent, lead: (cab.querySelector('.lead') || {}).textContent || '',
             byline: (cab.querySelector('.aByline') || {}).textContent || '', tags: cab.querySelectorAll('.aTags a').length,
             ficha: !!document.querySelector('.attrs'), barra: !!document.querySelector('nav.anchor'),
             leadNoTexto: !!document.querySelector('article .lead') };
  });
  ok('o título', c.h1 === post.titulo, c.h1);
  ok('o resumo logo abaixo', c.lead.trim() === post.resumo.trim(), c.lead.slice(0, 50));
  ok('quem escreve, a data e a leitura', /Comunidade Walkstamp/.test(c.byline) && /\d{2}\/\d{2}\/\d{4}/.test(c.byline) && /min de leitura/.test(c.byline), c.byline);
  ok('os temas como links', c.tags >= 1, String(c.tags));
  ok('sem a ficha de atributos', !c.ficha);
  ok('sem a barra de seções no alto', !c.barra);
  ok('e o resumo não se repete no texto', !c.leadNoTexto);

  console.log('\n[2] a capa ao lado do título');
  const cp = await pg.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return { capa: r('.aCapa'), tx: r('.aCabTx'), cab: r('.aCab'), src: document.querySelector('.aCapa').getAttribute('src') };
  });
  ok('é a capa do post', cp.src === post.capa, cp.src);
  ok('à direita do texto', cp.capa.left >= cp.tx.right - 2, `${Math.round(cp.tx.right)} → ${Math.round(cp.capa.left)}`);
  ok('e o cabeçalho cabe na primeira tela', cp.cab.bottom < 900, String(Math.round(cp.cab.bottom)));

  console.log('\n[3] a lateral estreita');
  const l = await pg.evaluate(() => {
    const lado = document.querySelector('aside.lado');
    const h2 = [...document.querySelectorAll('.postCorpo h2')].map((h) => h.id);
    const idx = [...lado.querySelectorAll('.aIndice a')].map((a) => a.getAttribute('href').slice(1));
    return { larg: Math.round(lado.getBoundingClientRect().width), h2, idx,
             rel: lado.querySelectorAll('.aRel li').length, relImg: lado.querySelectorAll('.aRel img').length,
             convite: !!lado.querySelector('.ladoCx .btn'), apoioTexto: /Um Pix de qualquer valor/.test(lado.textContent),
             coracao: !!lado.querySelector('a.aCoracao[href="/apoiar"]') };
  });
  ok('cabe em até 280 px', l.larg <= 280, String(l.larg));
  ok('o índice lista as seções do texto, na ordem', l.idx.length >= 2 && l.idx.join() === l.h2.join(), `${l.idx.length} de ${l.h2.length}`);
  ok('o convite para a ferramenta', l.convite);
  ok('relacionados com miniatura', l.rel >= 1 && l.relImg === l.rel, `${l.relImg}/${l.rel}`);
  ok('a doação não está mais na lateral', !l.apoioTexto);
  ok('só um link de apoio', l.coracao);

  console.log('\n[4] a doação no fim do texto');
  const a = await pg.evaluate(() => {
    const f = document.querySelector('article .aApoio');
    if (!f) return null;
    const corpo = document.querySelector('.postCorpo'), part = document.getElementById('partilhar');
    const depois = (x, y) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { depoisCorpo: depois(corpo, f), depoisPartilhar: depois(part, f), qr: !!f.querySelector('.pixQr svg'),
             btn: (f.querySelector('a.btn') || {}).getAttribute && f.querySelector('a.btn').getAttribute('href'),
             larg: Math.round(f.getBoundingClientRect().width), artigo: Math.round(document.querySelector('article.post').getBoundingClientRect().width) };
  });
  ok('existe, dentro do artigo', !!a);
  ok('depois do texto e do compartilhar', a && a.depoisCorpo && a.depoisPartilhar);
  ok('ocupa a largura do texto', a && a.larg > a.artigo * 0.8, a && `${a.larg} de ${a.artigo}`);
  ok('com o QR do Pix desenhado', a && a.qr);
  ok('e o botão leva à página de apoio', a && a.btn === '/apoiar', a && a.btn);
  {
    const p2 = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
    await p2.goto('http://localhost:8714/sempix'); await p2.waitForTimeout(300);
    const s = await p2.evaluate(() => ({ qr: !!document.querySelector('.aApoio .pixQr'), cor: !!document.querySelector('.aApoio > svg') }));
    ok('sem chave Pix, um coração no lugar do QR', !s.qr && s.cor, JSON.stringify(s));
  }

  console.log('\n[5] o índice acompanha a leitura');
  const alvo = l.h2[1];
  await pg.evaluate((id) => document.getElementById(id).scrollIntoView(), alvo); await pg.waitForTimeout(500);
  const on = await pg.evaluate(() => (document.querySelector('.aIndice a.on') || { getAttribute: () => '' }).getAttribute('href'));
  ok('a seção na tela fica marcada', on === '#' + alvo, `${on} × #${alvo}`);
  ok('sem erro de JS', erros.length === 0, erros[0]);

  console.log('\n[6] telefone e inglês');
  const tel = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await tel.goto('http://localhost:8714/pt'); await tel.waitForTimeout(400);
  const t = await tel.evaluate(() => ({ larg: document.documentElement.scrollWidth,
    capaAcima: document.querySelector('.aCapa').getBoundingClientRect().top < document.querySelector('.aCab h1').getBoundingClientRect().top }));
  ok('nada rola para o lado', t.larg <= 390, String(t.larg));
  ok('a capa vem acima do título', t.capaAcima);
  if (PAGS['/en']) {
    const en = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
    await en.goto('http://localhost:8714/en'); await en.waitForTimeout(300);
    const e = await en.evaluate(() => document.querySelector('.aByline').textContent + ' | ' + document.querySelector('.aApoio h2').textContent);
    ok('o artigo em inglês fala inglês', /min read/.test(e) && /Was this guide useful/.test(e), e);
  } else console.log('  BLOCO PULADO  sem versão em inglês deste post');
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nO artigo (Build 114): tudo passou.');
process.exit(falhas ? 1 : 0);
