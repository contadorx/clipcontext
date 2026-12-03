/* OS CONSERTOS RÁPIDOS DO LAYOUT (Build 84, análise de layout de 02/12).
 *
 *   [1] (1)  na anotação da lente, "p" e as setas são texto, não atalho;
 *   [2] (3)  "Revisar tela por tela" abre no quadro, com o foco no botão
 *            principal;
 *   [3] (2)  "Parar a revisão" diz INTERROMPIDA, com a conta, não "concluída";
 *   [4] (16) capturada não é conferida: o subpasso 1 só fica verde depois;
 *   [5] (4)  no Passo a passo, o "Pronto" do subpasso 1 leva a baixar;
 *   [6] (6)  na janelinha, o "Apontar" diz que cria um passo novo.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8700, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  const ctx = await br.newContext({ viewport: { width: 1366, height: 768 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8700/app.html?lang=pt');
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '4');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 4, null, { timeout: 40000 });
  await pg.waitForTimeout(400);

  console.log('[1] na anotação da lente, as teclas são texto');
  await pg.locator('#thumbs figure .editar').first().click();
  await pg.waitForTimeout(300);
  const pos0 = (await pg.locator('#lentePos').textContent() || '').trim();
  await pg.locator('#lenteNota').fill('');
  await pg.locator('#lenteNota').focus();
  await pg.keyboard.type('passo para');
  await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('ArrowLeft');
  await pg.keyboard.type('X');
  const nota = await pg.locator('#lenteNota').inputValue();
  const pos1 = (await pg.locator('#lentePos').textContent() || '').trim();
  ok('o texto saiu inteiro, com os "p"', nota.replace('X', '') === 'passo para', nota);
  ok('a seta moveu o cursor, não a tela', nota === 'passo paXra', nota);
  ok('e a lente continua na mesma tela', pos0 === pos1, pos0 + ' → ' + pos1);
  await pg.locator('#lenteFechar').click();
  await pg.waitForTimeout(300);

  console.log('\n[2] a revisão abre no quadro');
  await pg.evaluate(() => window.scrollTo(0, 0));
  await pg.locator('#revisar').click();
  await pg.waitForTimeout(900);
  const quadro = await pg.evaluate(() => {
    const r = document.getElementById('revBox').getBoundingClientRect();
    return { topo: Math.round(r.top), visivel: r.top < innerHeight && r.bottom > 0,
             foco: document.activeElement && document.activeElement.id };
  });
  ok('o quadro de revisão está na tela', quadro.visivel, 'topo em ' + quadro.topo);
  ok('com o foco no botão principal', quadro.foco === 'revIgual', quadro.foco);

  console.log('\n[3] parar no meio é "interrompida"');
  await pg.locator('#revIgual').click(); await pg.waitForTimeout(300);
  await pg.locator('#revSair').click(); await pg.waitForTimeout(300);
  const msg = (await pg.locator('#movMsg').textContent() || '').trim();
  ok('a frase diz interrompida', /interrompida/i.test(msg), msg);
  ok('com a conta de conferidas', /1 de 4/.test(msg), msg);
  ok('e não diz concluída', !/conclu/i.test(msg), msg);

  console.log('\n[4] capturada não é conferida');
  const est = async () => ({ txt: (await pg.locator('#sbEst1').textContent() || '').trim(),
                             verde: await pg.locator('#sb1').evaluate((e) => e.classList.contains('feito')) });
  let e1 = await est();
  ok('depois de interromper, o subpasso 1 não está verde', !e1.verde, e1.txt);
  ok('e diz capturadas', /capturadas/.test(e1.txt), e1.txt);
  await pg.locator('#revisar').click(); await pg.waitForTimeout(400);
  for (let i = 0; i < 4; i++) { await pg.locator('#revIgual').click(); await pg.waitForTimeout(250); }
  e1 = await est();
  ok('revisão até o fim: verde', e1.verde, e1.txt);
  ok('e diz conferidas', /conferidas/.test(e1.txt), e1.txt);

  console.log('\n[5] no Passo a passo, o Pronto leva a baixar');
  await pg.locator('#sb1').evaluate((e) => (e.open = true));
  const b1 = pg.locator('#sb1 .sbOk');
  ok('o botão diz ir para baixar', /baixar/i.test(await b1.textContent()), await b1.textContent());
  await b1.evaluate((e) => e.click()); await pg.waitForTimeout(600);   // B123: o "Pronto" saiu de vista (mock); o caminho continua
  ok('o bloco de gerar abriu', await pg.locator('#sb4').evaluate((e) => e.open));
  /* Os subpassos nascem abertos (ux.mjs); o que muda é para ONDE a página vai. */
  ok('e a página foi até ele', await pg.locator('#sb4').evaluate((e) => {
    const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }));
  await pg.selectOption('#modelo', 'evidencia'); await pg.waitForTimeout(300);
  ok('na evidência, o caminho segue pela fala', /fala/i.test(await b1.textContent()), await b1.textContent());

  console.log('\n[6] o "Apontar" diz o que faz');
  const fonte = html;
  ok('o rótulo curto é Destacar', /pipCurtoAnotar:'Destacar'/.test(fonte));
  ok('e a dica diz que cria um passo novo e pausa', /pipAnotar:'Novo passo com destaque: [^']*pausa/.test(fonte));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close(); srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nConsertos do Build 84: tudo passou.');
process.exit(falhas ? 1 : 0);
