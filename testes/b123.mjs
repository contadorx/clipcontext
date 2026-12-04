/* O CONFERIR COMO NA MOCK (Build 123, relato de 03/12).
 *
 * Esta régua importa o Playwright DIRETO, e não o `_navegador.mjs`: o que ela
 * cobra é justamente o estado recolhido que aquele atalho abre.
 *
 *   [1] a etapa 1 concluída é uma linha de resumo, com "Continuar a gravação",
 *       "Transcrever a fala" e "Trocar vídeo"; o cartão da fala sai de cena e
 *       volta pelo "Transcrever a fala";
 *   [2] o conferir é um título, os números e UMA barra: limpeza, conferir,
 *       descartar sem fala, juntar o mesmo app e "Organizar ▾";
 *   [3] o "Organizar ▾" abre o resto logo abaixo da barra, sem cobrir a grade,
 *       e "Documento" leva ao configurar, que fica fora de vista até ser pedido;
 *   [4] a fala e a identificação ficam recolhidas abaixo da grade.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8723, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8723/app.html?lang=pt'); await pg.waitForTimeout(500);
  await pg.locator('#tipoTrocar').click(); await pg.locator('#tipoChips button[data-v=evidencia]').click();
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.evaluate(() => document.body.classList.add('verFala'));   // o "Só extrair" mora no cartão da fala
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '6');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 6, null, { timeout: 40000 });
  await pg.evaluate(() => document.body.classList.remove('verFala'));
  await pg.waitForTimeout(1200);

  console.log('[1] a etapa 1 vira uma linha');
  ok('o resumo à vista', await pg.locator('#entradaResumo').isVisible());
  ok('os tipos e os caminhos fora de vista', await pg.locator('#tipoChips').isHidden() && await pg.locator('#viaArq').isHidden());
  ok('"Trocar vídeo" no resumo', (await pg.locator('#entradaMostrar').textContent()).trim() === 'Trocar vídeo');
  ok('"Continuar a gravação" mora no resumo', await pg.evaluate(() => !!document.querySelector('#entradaResumo #recCont')));
  ok('sem o cartão da fala', await pg.locator('#cardTr').isHidden());
  ok('"Transcrever a fala" à vista (não há fala)', await pg.locator('#entFala').isVisible());
  await pg.locator('#entFala').click(); await pg.waitForTimeout(300);
  ok('e ele traz o cartão da fala', await pg.locator('#cardTr').isVisible());
  await pg.evaluate(() => document.body.classList.remove('verFala')); await pg.waitForTimeout(800);

  console.log('\n[2] o cabeçalho e a barra');
  ok('o título é "Conferir as telas"', (await pg.locator('#h2Conferir').innerText()).trim() === 'Conferir as telas');
  ok('sem o resumo "Conferir os quadros" repetido', await pg.locator('#sb1 > summary').isHidden());
  const tops = await pg.evaluate(() => ['faxina', 'revisar', 'orgBtn'].map((id) => {
    const e = document.getElementById(id); return e && e.offsetParent && e.closest('#barraConf') ? Math.round(e.getBoundingClientRect().top) : null; }));
  ok('limpar, conferir e Mais numa fileira só (B137: o resto foi para o Mais)', tops.every((y) => y !== null) && Math.max(...tops) - Math.min(...tops) <= 4, JSON.stringify(tops));
  ok('a limpeza diz quantas telas', /\(\d+\)/.test(await pg.locator('#faxina').textContent()));

  console.log('\n[3] o Organizar');
  ok('nasce fechado', !(await pg.locator('#orgRed').evaluate((d) => d.open)) && await pg.locator('#dedup').isHidden());
  await pg.locator('#orgBtn').click(); await pg.waitForTimeout(200);
  ok('abre pelo botão', await pg.locator('#dedup').isVisible() && (await pg.locator('#orgBtn').getAttribute('aria-expanded')) === 'true');
  const cobre = await pg.evaluate(() => document.getElementById('orgRed').getBoundingClientRect().bottom > document.querySelector('#thumbs figure').getBoundingClientRect().top);
  ok('e não cobre a grade', !cobre);
  ok('configurar o documento fora de vista', await pg.locator('#orgCx').isHidden());
  await pg.locator('#orgDoc').click(); await pg.waitForTimeout(300);
  ok('"Documento" leva ao configurar', await pg.locator('#unidade, #orgCx .modelo').first().isVisible());
  await pg.keyboard.press('Escape');

  console.log('\n[4] o que fica recolhido abaixo da grade');
  const ab = await pg.evaluate(() => ['sb2', 'sb3'].map((id) => document.getElementById(id).open));
  ok('a fala e a identificação recolhidas', ab.every((x) => !x), JSON.stringify(ab));
  const abaixo = await pg.evaluate(() => { const g = [...document.querySelectorAll('#thumbs figure')].pop().getBoundingClientRect().bottom; return document.getElementById('sb2').getBoundingClientRect().top >= g; });
  ok('e abaixo da grade', abaixo);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nO conferir como na mock (Build 123): tudo passou.');
