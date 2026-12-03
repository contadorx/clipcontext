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

  console.log('\n[2] as duas ajudas no canto');
  const a = await pg.evaluate(() => {
    const kb = document.getElementById('abaKb'), av = document.getElementById('avisar');
    const r1 = kb.getBoundingClientRect(), r2 = av.getBoundingClientRect();
    const main = document.querySelector('main.wrap').getBoundingClientRect();
    return { duas: !!kb && !!av, embaixo: r1.bottom > innerHeight - 80 && r2.bottom > innerHeight - 80,
             redondas: getComputedStyle(kb).borderRadius === '50%' && getComputedStyle(av).borderRadius === '50%',
             foraDoConteudo: r1.left >= main.right - 4 || r1.top > innerHeight - 90,
             nomes: [kb.textContent.trim(), av.textContent.trim()] };
  });
  ok('continuam duas', a.duas);
  ok('no canto de baixo', a.embaixo, JSON.stringify(a));
  ok('redondas, sem aba vertical', a.redondas);
  ok('com nome para o leitor de tela', a.nomes.every((n) => n.length > 3), a.nomes.join(' | '));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nEntrada limpa e ajudas no canto (Build 120): tudo passou.');
process.exit(falhas ? 1 : 0);
