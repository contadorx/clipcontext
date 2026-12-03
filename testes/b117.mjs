/* A REVISÃO COM A IMAGEM GRANDE (Build 117, mock do app aprovado em 03/12).
 *
 *   [1] a revisão ocupa a largura toda (o painel do baixar sai de cena) e a
 *       imagem é grande;
 *   [2] as ações ficam numa barra que gruda no rodapé da tela: o principal à
 *       direita, descartar em vermelho, e o foco começa no principal;
 *   [3] a fita mostra todas as telas, marca a atual e as conferidas, e um
 *       clique nela leva à tela;
 *   [4] o teclado: → mantém e avança, ← volta, D descarta, Esc para;
 *       digitando na anotação, as teclas são texto.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8717, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8717/app.html?lang=pt'); await pg.waitForTimeout(500);
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '6');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 6, null, { timeout: 40000 });
  await pg.waitForTimeout(800);
  const n = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).length);
  await pg.locator('#revisar').click(); await pg.waitForTimeout(800);

  console.log('[1] a largura toda e a imagem grande');
  const l = await pg.evaluate(() => ({ lado: document.getElementById('ladoBaixar').offsetParent !== null,
    caixa: Math.round(document.getElementById('revBox').getBoundingClientRect().width),
    img: Math.round(document.getElementById('revImg').getBoundingClientRect().width) }));
  ok('o painel do baixar sai de cena', !l.lado);
  ok('a revisão passa de 1100 px', l.caixa > 1100, String(l.caixa));
  ok('e a imagem ocupa a maior parte', l.img > l.caixa * 0.6, `${l.img} de ${l.caixa}`);

  console.log('\n[2] a barra no rodapé');
  const b = await pg.evaluate(() => {
    const r = (i) => document.getElementById(i).getBoundingClientRect();
    return { igualDir: r('revIgual').left > r('revFora').left && r('revIgual').left > r('revTrocar').left,
             sairEsq: r('revSair').left < r('revFora').left, posicao: getComputedStyle(document.getElementById('revBarra')).position,
             foco: document.activeElement && document.activeElement.id,
             fora: getComputedStyle(document.getElementById('revFora')).color };
  });
  ok('"Manter e próxima" à direita, "Parar" à esquerda', b.igualDir && b.sairEsq, JSON.stringify(b));
  ok('a barra gruda no rodapé (B126: presa na janela)', b.posicao === 'sticky' || b.posicao === 'fixed', b.posicao);
  ok('o foco começa no principal', b.foco === 'revIgual', b.foco);
  ok('descartar em vermelho', /rgb\((1[5-9]\d|2\d\d), 0, 0\)/.test(b.fora), b.fora);
  await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(200);
  await pg.evaluate(() => document.getElementById('revBox').scrollIntoView({ block: 'start' })); await pg.waitForTimeout(200);
  ok('com a revisão no alto da tela, a barra continua visível', await pg.evaluate(() => {
    const r = document.getElementById('revBarra').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top < innerHeight; }));

  console.log('\n[3] a fita');
  const f0 = await pg.evaluate(() => ({ n: document.querySelectorAll('#revFita button').length,
    atual: [...document.querySelectorAll('#revFita button')].findIndex((x) => x.getAttribute('aria-current') === 'true') }));
  ok(`uma miniatura por tela (${n})`, f0.n === n, String(f0.n));
  ok('a primeira é a atual', f0.atual === 0);
  await pg.locator('#revIgual').click(); await pg.waitForTimeout(250);
  ok('a conferida ganha o ✓', await pg.evaluate(() => document.querySelectorAll('#revFita button')[0].classList.contains('ok')));
  await pg.locator('#revFita button').nth(4).click(); await pg.waitForTimeout(250);
  ok('um clique na fita leva à tela', /^(Tela )?5 de/.test(await pg.locator('#revPos').textContent()), await pg.locator('#revPos').textContent());

  console.log('\n[4] o teclado');
  await pg.evaluate(() => document.activeElement && document.activeElement.blur());
  await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(200);
  ok('← volta uma tela', /^(Tela )?4 de/.test(await pg.locator('#revPos').textContent()), await pg.locator('#revPos').textContent());
  await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(200);
  ok('→ mantém e avança', /^(Tela )?5 de/.test(await pg.locator('#revPos').textContent()) &&
     await pg.evaluate(() => window.__quadros().filter((f) => f.keep)[3].conferida === true));
  await pg.locator('#revNotaEd').focus(); await pg.keyboard.type('dado'); await pg.keyboard.press('ArrowLeft');
  ok('digitando na anotação, as teclas são texto', (await pg.inputValue('#revNotaEd')).endsWith('dado') && /^(Tela )?5 de/.test(await pg.locator('#revPos').textContent()));
  await pg.evaluate(() => document.activeElement.blur());
  const antes = await pg.evaluate(() => window.__quadros().filter((f) => f.keep).length);
  await pg.keyboard.press('d'); await pg.waitForTimeout(250);
  ok('D descarta a tela', (await pg.evaluate(() => window.__quadros().filter((f) => f.keep).length)) === antes - 1);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  ok('Esc para a revisão', !(await pg.locator('#revBox').isVisible()));
  ok('e o painel do baixar volta', await pg.locator('#ladoBaixar').isVisible());
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA revisão com a imagem grande (Build 117): tudo passou.');
process.exit(falhas ? 1 : 0);
