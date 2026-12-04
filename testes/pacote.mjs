/* O PACOTE DA HOSTGATOR — a ferramenta fora da Vercel (Build 73, DEC-25).
 *
 * O site vai para um WordPress, e a ferramenta vai para `/app/`, ao lado dele,
 * enviada pelo gerenciador de arquivos do cPanel. Não há Next, não há
 * `next.config.mjs`: quem põe os cabeçalhos é o `.htaccess` da pasta, e quem
 * responde é o Apache.
 *
 * Esta régua serve `dist/hostgator/` com os cabeçalhos ESCRITOS NO .htaccess
 * (lidos dele, linha a linha, e não copiados daqui) e abre a ferramenta num
 * navegador de verdade. O que ela afirma:
 *
 *   [1] o pacote existe e o .htaccess tem os cabeçalhos de `cabecalhos.json`,
 *       com as marcas de bloco fechadas (um `<IfModule>` aberto derruba a
 *       pasta inteira com erro 500 no Apache);
 *   [2] a página fica isolada (`crossOriginIsolated`), que é o que deixa a
 *       transcrição usar mais de um núcleo;
 *   [3] nada do próprio domínio é pedido FORA de `/app/`: lá fora está o
 *       WordPress, e um `/jspdf.umd.min.js` na raiz seria um 404;
 *   [4] o service worker fica em `/app/`, e o da raiz é o que desliga o antigo;
 *   [5] os links para o site só usam páginas em pt e en, mesmo com a
 *       ferramenta em alemão;
 *   [6] a CONFERENCIA.txt bate com o disco.
 *
 * O QUE ELA NÃO PROVA: que a HostGator aplica o `.htaccess`. Isso só se vê no
 * ar, com `node testes/conferir-no-ar.mjs https://walkstamp.com`.
 */
import { chromium } from 'playwright';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';

let falhas = 0;
const ok = (n, c, e) => {
  console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : ''));
  if (!c) falhas++;
};

const BASE = path.join(RAIZ_WS, 'dist', 'hostgator');
const APP = path.join(BASE, 'app');

/* ---- [1] o pacote e o .htaccess ---------------------------------------- */
console.log('[1] o pacote existe, e o .htaccess é o de cabecalhos.json');
if (!fs.existsSync(path.join(APP, 'index.html'))) {
  ok('dist/hostgator/app/index.html existe (rode: python3 build.py)', false);
  process.exit(1);
}
const ht = fs.readFileSync(path.join(APP, '.htaccess'), 'utf8');
const cab = JSON.parse(fs.readFileSync(path.join(RAIZ_WS, 'src', 'cabecalhos.json'), 'utf8'));
const CSP = cab.csp.join('; ');
const HEAD = {};
for (const m of ht.matchAll(/^\s*Header always set (\S+) "([^"]*)"\s*$/gm)) HEAD[m[1]] = m[2];
for (const c of cab.cabecalhos) {
  const v = c.value === '__CSP__' ? CSP : c.value;
  ok(`o .htaccess põe ${c.key}`, HEAD[c.key] === v, (HEAD[c.key] || '(ausente)').slice(0, 60));
}
for (const tag of ['IfModule', 'FilesMatch']) {
  const abre = (ht.match(new RegExp(`<${tag}\\b`, 'g')) || []).length;
  const fecha = (ht.match(new RegExp(`</${tag}>`, 'g')) || []).length;
  ok(`<${tag}> abre e fecha o mesmo número de vezes`, abre === fecha && abre > 0, `${abre} × ${fecha}`);
}
ok('a pasta não lista arquivos', /^Options -Indexes$/m.test(ht));
ok('e abre o index.html', /^DirectoryIndex index\.html$/m.test(ht));

/* ---- um Apache de bolso -------------------------------------------------- */
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.vtt': 'text/vtt', '.jpg': 'image/jpeg' };
const pedidos = [];
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  pedidos.push(u.pathname === '/' && u.search === '?rest_route=/walkstamp/v1/pix' ? '/?rest_route=/walkstamp/v1/pix' : u.pathname);
  let arq = null;
  if (u.pathname === '/app') { res.writeHead(301, { Location: '/app/' }); return res.end(); }
  if (u.pathname.startsWith('/app/')) {
    // o `DirectoryIndex index.html` do .htaccess: pasta pede o index dela
    const rel = decodeURIComponent(u.pathname.slice('/app/'.length));
    arq = path.join(APP, rel.endsWith('/') || rel === '' ? rel + 'index.html' : rel);
  } else if (u.pathname === '/sw.js') arq = path.join(BASE, 'raiz', 'sw.js');
  if (!arq || !arq.startsWith(BASE) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404 (o WordPress)');
  }
  const h = { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' };
  if (u.pathname.startsWith('/app/')) Object.assign(h, HEAD);
  res.writeHead(200, h);
  fs.createReadStream(arq).pipe(res);
});
await new Promise((r) => srv.listen(8971, r));
const ORIGEM = 'http://localhost:8971';

const br = await chromium.launch({ executablePath: CHROME_WS });
try {
  /* ---- [2] a [4]: a ferramenta aberta ----------------------------------- */
  console.log('\n[2] a ferramenta abre de /app/, isolada');
  const ctx = await br.newContext();
  const pg = await ctx.newPage();
  const erros = [];
  pg.on('pageerror', (e) => erros.push(String(e.message || e)));
  await pg.goto(`${ORIGEM}/app/?lang=pt`, { waitUntil: 'load' });
  await pg.waitForTimeout(1500);
  ok('crossOriginIsolated é verdadeiro', await pg.evaluate(() => self.crossOriginIsolated === true));
  ok('sem erro de página', erros.length === 0, erros[0]);

  console.log('\n[3] nada do próprio domínio é pedido fora de /app/');
  // o jsPDF e o exemplo são pedidos sob demanda: pede os dois de propósito
  const pdf = await pg.evaluate(async () => {
    const r = await fetch('/app/jspdf.umd.min.js'); return r.status;
  });
  ok('o jsPDF responde em /app/', pdf === 200, pdf);
  /* `/favicon.ico` na raiz o NAVEGADOR pede sozinho, a ferramenta não: no ar,
     quem responde é o WordPress, com o ícone do tema. */
  /* B131: o app pede ao próprio site o código Pix público (o tema responde em
     `/?rest_route=/walkstamp/v1/pix`). É o único pedido fora de /app/, e de propósito. */
  const fora = [...new Set(pedidos.filter((p) => !p.startsWith('/app/') && p !== '/app' &&
                                              p !== '/favicon.ico' && p !== '/?rest_route=/walkstamp/v1/pix'))];
  ok('nenhum pedido ao domínio fora de /app/', fora.length === 0, fora.join(' '));
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  ok('sem a contagem de visitas da Vercel', !/_vercel\/insights/.test(html));
  /* Build 82: o publicado vai sem os comentários de desenvolvimento. */
  const fonte = fs.readFileSync(path.join(RAIZ_WS, 'public', 'app.html'), 'utf8');
  ok('o publicado é bem menor que a fonte (sem os comentários)', html.length < fonte.length * 0.75,
     `${Math.round(html.length / 1024)} KB contra ${Math.round(fonte.length / 1024)} KB`);
  ok('e não sobrou comentário de bloco longo no código',
     !/\/\*[^*]{400,}\*\//.test(html.replace(/'(?:[^'\\\n]|\\.)*'|`[^`]*`/g, '')));
  for (const r of ["'/app/jspdf.umd.min.js'", "register('/app/sw.js'", "'/app/demo/'",
                   'href="/app/manifest.webmanifest"']) {
    ok(`o app cita ${r}`, html.includes(r));
  }

  console.log('\n[4] o service worker fica em /app/');
  const escopo = await pg.evaluate(() => Promise.race([
    navigator.serviceWorker.ready.then((r) => r.scope),
    new Promise((r) => setTimeout(() => r('(não registrou em 10 s)'), 10000)),
  ]));
  ok('o escopo é /app/', escopo === `${ORIGEM}/app/`, escopo);
  const raiz = fs.readFileSync(path.join(BASE, 'raiz', 'sw.js'), 'utf8');
  ok('o sw.js da raiz se desliga sozinho', /registration\.unregister\(\)/.test(raiz));
  ok('e não apaga o cache da ferramenta', /walkstamp-app-/.test(raiz));
  const man = JSON.parse(fs.readFileSync(path.join(APP, 'manifest.webmanifest'), 'utf8'));
  ok('o manifesto começa e fica em /app/', man.start_url.startsWith('/app/') && man.scope === '/app/',
     `${man.start_url} · ${man.scope}`);
  ok('e os ícones vêm de /app/', man.icons.every((i) => i.src.startsWith('/app/')));
  await ctx.close();

  /* ---- [5] os links para o site, em alemão ------------------------------- */
  console.log('\n[5] em alemão, os links levam a páginas que existem (pt ou en)');
  const ctx2 = await br.newContext();
  const pg2 = await ctx2.newPage();
  await pg2.goto(`${ORIGEM}/app/?lang=de`, { waitUntil: 'load' });
  await pg2.waitForTimeout(1200);
  const links = await pg2.evaluate(() =>
    [...document.querySelectorAll('a[href^="https://walkstamp.com"]')].map((a) => a.getAttribute('href')));
  ok('há links para o site', links.length >= 10, links.length);
  const ruins = links.filter((h) => /^https:\/\/walkstamp\.com\/(de|es|fr)(\/|$)/.test(h));
  ok('nenhum aponta para /de, /es ou /fr', ruins.length === 0, ruins.slice(0, 3).join(' '));
  ok('e eles vão para o inglês', links.some((h) => /^https:\/\/walkstamp\.com\/en(\/|$)/.test(h)),
     links.slice(0, 3).join(' '));
  await ctx2.close();
} finally {
  await br.close();
  srv.close();
}

/* ---- [6] a conferência -------------------------------------------------- */
console.log('\n[6] a CONFERENCIA.txt bate com o disco');
const conf = fs.readFileSync(path.join(BASE, 'CONFERENCIA.txt'), 'utf8');
const linhas = [...conf.matchAll(/^([0-9a-f]{64})  (.+)$/gm)];
const noDisco = [];
const andar = (d, pre = '') => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    if (f.isDirectory()) andar(path.join(d, f.name), pre + f.name + '/');
    else noDisco.push(pre + f.name);
  }
};
andar(APP);
ok('um SHA-256 para cada arquivo', linhas.length === noDisco.length, `${linhas.length} × ${noDisco.length}`);
const diferem = linhas.filter(([, h, rel]) =>
  crypto.createHash('sha256').update(fs.readFileSync(path.join(APP, rel))).digest('hex') !== h);
ok('e todos batem', diferem.length === 0, diferem.map((l) => l[2]).join(' '));

console.log(falhas ? `\n${falhas} falha(s)` : '\npacote ok');
process.exit(falhas ? 1 : 0);
