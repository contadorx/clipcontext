/* A ENTRADA NUMA TELA (Build 115, mock do app aprovado em 03/12).
 *
 *   [1] o tipo de documento é uma fileira de botões, e ela e o select (que
 *       guarda o valor) dizem sempre a mesma coisa, nos dois sentidos;
 *   [2] gravar e usar um arquivo ficam lado a lado, e a transcrição mostra a
 *       nota só da opção marcada;
 *   [3] sem material, os cartões das etapas 2 e 3 não aparecem vazios; com
 *       vídeo, aparecem;
 *   [4] com telas na mesa, a etapa 1 recolhe num resumo (tipo, arquivo,
 *       duração, telas), e "Mostrar a entrada" abre e fecha de novo;
 *   [5] no telefone, nada rola para o lado.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8715, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8715/app.html?lang=pt'); await pg.waitForTimeout(800);
  await pg.evaluate(() => { const c = document.getElementById('cardVideo'); if (c) c.classList.add('verTr', 'verAjustes'); document.body.classList.add('verDrive'); }).catch(() => {});  // B122: o que a linha "Também:" e o "Trocar" abrem

  console.log('[1] o tipo como fileira de botões');
  const chips = await pg.locator('#tipoChips button').allTextContents();
  ok('um botão por tipo', chips.length === 6 && chips[1] === 'Evidência de teste' /* B137: o genérico vem primeiro */, JSON.stringify(chips));
  ok('o select sai de vista e do teclado', await pg.evaluate(() => { const s = document.getElementById('modelo');
    return s.tabIndex === -1 && s.getAttribute('aria-hidden') === 'true' && getComputedStyle(s).opacity === '0'; }));
  await pg.locator('#tipoChips button', { hasText: 'Passo a passo' }).click(); await pg.waitForTimeout(150);
  ok('clicar no botão escolhe o tipo', (await pg.inputValue('#modelo')) === 'tutorial');
  await pg.selectOption('#modelo', 'ata'); await pg.waitForTimeout(150);
  ok('mudar o select marca o botão', (await pg.locator('#tipoChips button[aria-checked=true]').textContent()) === 'Ata de reunião');
  await pg.locator('#tipoChips button[aria-checked=true]').focus(); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(150);
  ok('as setas andam entre os tipos', (await pg.inputValue('#modelo')) === 'usabilidade');
  await pg.selectOption('#modelo', 'evidencia');

  console.log('\n[2] os dois caminhos lado a lado');
  const lado = await pg.evaluate(() => { const r = (i) => document.getElementById(i).getBoundingClientRect();
    return { mesmaAltura: Math.abs(r('viaRec').top - r('viaArq').top) < 4, aDireita: r('viaArq').left > r('viaRec').right - 1 }; });
  ok('gravar à esquerda, arquivo à direita', lado.mesmaAltura && lado.aDireita, JSON.stringify(lado));
  const notas = await pg.evaluate(() => ['recTrNote', 'prontaNote', 'semTrNote'].filter((id) => document.getElementById(id).offsetParent !== null));
  ok('a transcrição mostra a nota só da marcada', notas.length === 1, notas.join());

  console.log('\n[3] sem material, sem cartões vazios');
  const vis = () => pg.evaluate(() => ['prevCard', 'cardBaixar', 'promptCard'].map((i) => document.getElementById(i).offsetParent !== null));
  ok('Conferir, Baixar e Prompt não aparecem', (await vis()).every((v) => !v), JSON.stringify(await vis()));
  ok('a fala e as telas continua (o modelo de voz vale para a gravação)', await pg.locator('#cardTr').isVisible());
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  ok('com vídeo, os cartões voltam', (await vis()).every((v) => v), JSON.stringify(await vis()));

  console.log('\n[4] com telas, a etapa 1 recolhe');
  /* A varredura automática pode já ter trazido telas; o que se cobra é a
     regra: recolhida SÓ quando há telas. */
  const est = await pg.evaluate(() => ({ n: window.__quadros().length, rec: document.getElementById('cardVideo').classList.contains('recolhida') }));
  ok('recolhida só quando há telas', est.rec === (est.n > 0), JSON.stringify(est));
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(900);
  const r = await pg.evaluate(() => ({ rec: document.getElementById('cardVideo').classList.contains('recolhida'),
    res: document.getElementById('entradaResumo').offsetParent !== null, txt: document.getElementById('entradaResumo').textContent,
    arq: document.getElementById('viaArq').offsetParent !== null, player: document.getElementById('playerBox').offsetParent !== null,
    cont: document.getElementById('recCont').offsetParent !== null, alt: Math.round(document.getElementById('cardVideo').getBoundingClientRect().height) }));
  ok('recolhida', r.rec);
  ok('o resumo diz tipo, arquivo, duração e telas', r.res && /Evidência de teste/.test(r.txt) && /amostra\.webm/.test(r.txt) && /\d\d:\d\d/.test(r.txt) && /3 telas capturadas/.test(r.txt), r.txt);
  ok('o arquivo e o vídeo saem de vista', !r.arq && !r.player);
  ok('e continuar a gravação fica à mão', r.cont);
  ok('a etapa 1 encolheu', r.alt < 520, String(r.alt));
  await pg.locator('#entradaMostrar').click(); await pg.waitForTimeout(200);
  ok('"Mostrar a entrada" abre tudo de novo', await pg.locator('#viaArq').isVisible() && await pg.locator('#playerBox').isVisible());
  ok('e o botão vira "Recolher"', /Recolher/.test(await pg.locator('#entradaMostrar').textContent()));
  await pg.waitForTimeout(900);
  ok('e continua aberta até a pessoa recolher', await pg.locator('#viaArq').isVisible());
  await pg.locator('#entradaMostrar').click(); await pg.waitForTimeout(200);
  ok('recolher fecha de novo', !(await pg.locator('#viaArq').isVisible()));
  ok('sem erro de JS', erros.length === 0, erros[0]);

  console.log('\n[5] no telefone');
  const tel = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await tel.goto('http://localhost:8715/app.html?lang=pt'); await tel.waitForTimeout(600);
  await tel.evaluate(() => { const c = document.getElementById('cardVideo'); if (c) c.classList.add('verTr', 'verAjustes'); document.body.classList.add('verDrive'); }).catch(() => {});  // B122: o que a linha "Também:" e o "Trocar" abrem
  ok('nada rola para o lado', (await tel.evaluate(() => document.documentElement.scrollWidth)) <= 390);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA entrada numa tela (Build 115): tudo passou.');
process.exit(falhas ? 1 : 0);
