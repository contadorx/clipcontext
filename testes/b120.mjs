/* A ENTRADA LIMPA E OS BOTÕES DE AJUDA (Build 120, relato de 03/12).
 *
 *   [1] a entrada não repete o assistente: o "1 Entrada" sai de vista (mas
 *       continua para o leitor de tela e para o foco), e saem a frase azul do
 *       tipo, a etiqueta "COMECE POR AQUI" e o parágrafo longo do arquivo;
 *   [2] as duas ajudas continuam DUAS ("como funciona?" e "falar com a
 *       gente"), mas como botões redondos no canto de baixo, sem cobrir o
 *       conteúdo, e com nome para o leitor de tela.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8720, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8720/app.html?lang=pt'); await pg.waitForTimeout(700);

  console.log('[1] a entrada limpa');
  const e = await pg.evaluate(() => {
    const h = document.getElementById('h2Entrada'), r = h.getBoundingClientRect();
    const vis = (sel) => [...document.querySelectorAll(sel)].some((x) => x.offsetParent !== null && x.getBoundingClientRect().width > 2);
    h.focus(); const foco = document.activeElement === h;
    return { pequeno: r.width <= 1 && r.height <= 1, texto: h.textContent.trim(), foco,
             dica: vis('#cenDica'), tag: vis('#viaRec > .vtag'), arqP: vis('#viaArq > p') };
  });
  ok('"1 Entrada" fora de vista', e.pequeno);
  ok('mas continua no documento, com texto e foco', e.texto.length > 0 && e.foco, e.texto);
  ok('sem a frase azul do tipo', !e.dica);
  ok('sem a etiqueta "COMECE POR AQUI"', !e.tag);
  ok('sem o parágrafo longo do arquivo', !e.arqP);

  console.log('\n[2] a ajuda no canto (B125: um "?" só, como na mock)');
  const a = await pg.evaluate(() => {
    const b = document.getElementById('ajudaBtn'), r = b.getBoundingClientRect();
    return { embaixo: r.bottom > innerHeight - 80 && r.right > innerWidth - 80, redondo: getComputedStyle(b).borderRadius === '50%',
             fechado: document.getElementById('ajudaMenu').hidden };
  });
  ok('um botão redondo no canto de baixo', a.embaixo && a.redondo, JSON.stringify(a));
  ok('com o menu fechado', a.fechado);
  await pg.locator('#ajudaBtn').click(); await pg.waitForTimeout(150);
  const nomes = await pg.evaluate(() => ['abaKb', 'avisar'].map((id) => { const e = document.getElementById(id); return e.offsetParent ? e.textContent.trim() : ''; }));
  ok('que abre as duas perguntas, com nome', nomes.every((n) => n.length > 3), nomes.join(' | '));
  await pg.keyboard.press('Escape');
  ok('e fecha com Esc', await pg.locator('#ajudaMenu').isHidden());
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nEntrada limpa e ajudas no canto (Build 120): tudo passou.');
process.exit(falhas ? 1 : 0);
