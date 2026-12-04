/* A ABERTURA E A SAÍDA (Build 86, análise de layout de 02/12).
 *
 *   [1] (10) a abertura fala do uso principal: gravar os passos e baixar o PDF;
 *   [2] (17) a caixa se chama "Tipo de documento";
 *   [3] (26) o tipo escolhido fica lembrado para a próxima visita (e só ele);
 *   [4] (13) com telas na mesa, "Continuar a gravação" é o principal, e o
 *            outro diz "Começar outro documento";
 *   [5] (12) o "Documento pronto" mora no cartão de baixar, antes do convite.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8702, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1366, height: 768 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8702/app.html?lang=pt');
  await pg.waitForTimeout(400);

  console.log('[1] a abertura fala do uso principal');
  /* B90: a primeira frase virou a manchete (p.lead), como no mock. */
  const lead = (await pg.locator('p.lead[data-i18n="subLead"]').textContent() || '').trim();
  const sub = (await pg.locator('p.sub[data-i18n="sub"]').textContent() || '').trim();
  ok('a manchete é gravar os passos e baixar o PDF', /^Grave os passos da tela e baixe um PDF/.test(lead), lead);
  ok('e ela é grande', await pg.locator('p.lead').evaluate((e) => parseFloat(getComputedStyle(e).fontSize) >= 20));
  ok('e não promete mais "entregar a uma IA" na primeira linha', !/entregar a uma IA/.test(sub));

  console.log('\n[2] tipo de documento');
  const lbl = (await pg.locator('label[for="modelo"]').textContent() || '').trim();
  ok('a caixa se chama Tipo de documento', lbl === 'Tipo de documento', lbl);
  ok('na primeira visita ela vem no genérico (B137)', (await pg.locator('#modelo').inputValue()) === 'outro');

  console.log('\n[3] o tipo fica lembrado');
  await pg.selectOption('#modelo', 'tutorial');
  ok('a escolha foi guardada', (await pg.evaluate(() => localStorage.getItem('ws_cenario'))) === 'tutorial');
  await pg.reload(); await pg.waitForTimeout(600);
  ok('e volta na próxima visita', (await pg.locator('#modelo').inputValue()) === 'tutorial',
     await pg.locator('#modelo').inputValue());
  const chaves = await pg.evaluate(() => Object.keys(localStorage).filter((k) => /cenario/.test(k)));
  ok('guardando só a escolha', chaves.length === 1, chaves.join());

  console.log('\n[4] com telas, continuar é o principal');
  ok('sem telas, Gravar é o principal', !(await pg.locator('#rec').evaluate((e) => e.classList.contains('ghost'))));
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(500);
  const bt = await pg.evaluate(() => ({
    rec: document.getElementById('rec').textContent.trim(),
    recFraco: document.getElementById('rec').classList.contains('ghost'),
    contForte: !document.getElementById('recCont').classList.contains('ghost'),
    contVisivel: !document.getElementById('recCont').classList.contains('hide') }));
  ok('o continuar aparece e é o principal', bt.contVisivel && bt.contForte);
  ok('o gravar do zero fica secundário', bt.recFraco);
  ok('e diz que começa outro documento', bt.rec === 'Começar outro documento', bt.rec);

  console.log('\n[5] o fim do trabalho no cartão de baixar');
  const pos = await pg.evaluate(() => {
    const f = document.getElementById('fimCx'), c = document.getElementById('compCx');
    return { noCartao: document.getElementById('cardBaixar').contains(f),
             antesDoConvite: !!(f.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  ok('o "Documento pronto" está no cartão de baixar', pos.noCartao);
  ok('antes do convite para divulgar', pos.antesDoConvite);
  const dl = pg.waitForEvent('download', { timeout: 40000 });
  await pg.locator('#md').click();
  await dl; await pg.waitForTimeout(600);
  ok('e aparece depois de gerar', await pg.locator('#fimCx').isVisible());
  ok('com "baixar de novo" e "guardar projeto"',
     (await pg.locator('#fimDeNovo').isVisible()) && (await pg.locator('#fimProjeto').isVisible()));

  console.log('\n[6] o layout do mock (B90)');
  await pg.goto('http://localhost:8702/app.html?lang=pt'); await pg.waitForTimeout(600);
  const ent = await pg.evaluate(() => {
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    /* B115 (mock do app): em tela larga, gravar e usar um arquivo ficam LADO A
       LADO, e gravar é o maior dos dois e vem primeiro. */
    return { arqAbaixo: r('viaArq').left >= r('viaRec').right - 1 && Math.abs(r('viaArq').top - r('viaRec').top) < 4,
             largura: Math.round(r('viaRec').width), cartao: Math.round(r('viaArq').width),
             roteiroNoGravar: document.getElementById('viaRec').contains(document.getElementById('roteiroBloco')),
             gravarNaTela: r('rec').bottom <= innerHeight || document.getElementById('rec').classList.contains('hide') };
  });
  ok('gravar é o maior dos dois caminhos', ent.largura > ent.cartao, `${ent.largura} × ${ent.cartao}`);
  ok('e usar um arquivo fica ao lado, à direita', ent.arqAbaixo);
  ok('o roteiro mora no cartão de gravar', ent.roteiroNoGravar);
  ok('o botão Gravar aparece sem rolar, em 1366×768', ent.gravarNaTela);
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(500);
  const res = await pg.evaluate(() => ({
    prog: document.getElementById('resumoProg').textContent,
    noResumo: ['revisar', 'irBaixar'].every((i) => document.getElementById('barraConf').contains(document.getElementById(i))),   // B123: a barra do conferir
    atencao: !!document.querySelector('.etapa.atencao') }));
  ok('o resumo diz quantas telas foram conferidas', /0 de 3 telas conferidas/.test(res.prog), res.prog);
  ok('com revisar e ir para baixar lado a lado', res.noResumo);
  ok('e a barra não acusa "!" pela limpeza', !res.atencao);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close(); srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nAbertura e saída do Build 86: tudo passou.');
process.exit(falhas ? 1 : 0);
