/* O CAMINHO PRINCIPAL À VISTA (Build 137, pedido de 04/12: "nas opções, telas
 * sem transcrição é uma opção forte, e manter somente gravadas também; esses
 * caminhos deveriam estar visíveis no gravar → marcar → conferir → baixar PDF,
 * o restante pode esconder... deixe o Word também"; e o tipo: "uma opção
 * inicial somente gravar telas e o restante ter os ajustes").
 *
 * Importa o Playwright DIRETO: o que se cobra é o que fica recolhido.
 *   [1] o tipo nasce "Genérico (só as telas)", numa linha, e os outros abrem
 *       no "Trocar o tipo";
 *   [2] "Sem transcrição" e "Só as que eu marcar" à vista; o resto da entrada
 *       no "Mais opções", fechado;
 *   [3] o conferir com limpar, conferir, baixar e "Mais"; descartar sem fala e
 *       juntar o mesmo app dentro do Mais;
 *   [4] o Baixar com PDF e Word à vista e o tipo trocável no fim; o prompt para
 *       IA só no tipo IA ou quando pedido.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8734, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
try {
  const pg = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8734/app.html?lang=pt'); await pg.waitForTimeout(900);

  console.log('[1] o tipo nasce genérico');
  ok('o select já vem com o genérico', (await pg.inputValue('#modelo')) === 'outro');
  ok('a linha diz "Genérico (só as telas)"', /Genérico \(só as telas\)/.test(await pg.locator('#tipoLinha').innerText()));
  ok('os outros tipos fora de vista', await pg.locator('#tipoChips').isHidden());
  await pg.locator('#tipoTrocar').click(); await pg.waitForTimeout(150);
  const chips = await pg.locator('#tipoChips button').allTextContents();
  ok('"Trocar o tipo" abre os tipos, o genérico primeiro', await pg.locator('#tipoChips').isVisible() && chips[0] === 'Genérico (só as telas)', JSON.stringify(chips));
  await pg.locator('#tipoChips button[data-v=tutorial]').click(); await pg.waitForTimeout(150);
  ok('escolher fecha a fileira e muda a linha', await pg.locator('#tipoChips').isHidden() && /Passo a passo/.test(await pg.locator('#tipoAtual').innerText()));
  await pg.locator('#tipoTrocar').click(); await pg.locator('#tipoChips button[data-v=outro]').click(); await pg.waitForTimeout(150);

  console.log('\n[2] as duas opções fortes à vista');
  ok('"Sem transcrição — só as telas" à vista', await pg.locator('#semTrCx').isVisible());
  ok('"Só as telas que eu marcar" à vista', await pg.locator('#soMarcCx').isVisible());
  await pg.locator('#semTrRec').check(); await pg.waitForTimeout(100);
  ok('marcar escolhe o "sem transcrição"', await pg.evaluate(() => document.getElementById('semTr').checked));
  await pg.locator('#semTrRec').uncheck(); await pg.waitForTimeout(100);
  ok('desmarcar volta a transcrever aqui', await pg.evaluate(() => document.getElementById('recTr').checked));
  ok('Drive, projeto, Meet e ajustes dentro do "Mais opções", fechado',
    await pg.locator('#maisEntradaCx > summary').isVisible() && await pg.locator('#maisMeet').isHidden() && await pg.locator('#maisProjeto').isHidden());
  await pg.locator('#maisEntradaCx > summary').click(); await pg.waitForTimeout(150);
  ok('e abrem pelo "Mais opções"', await pg.locator('#maisProjeto').isVisible());

  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.evaluate(() => document.body.classList.add('verFala'));
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '6');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 6, null, { timeout: 40000 });
  await pg.evaluate(() => document.body.classList.remove('verFala'));
  await pg.waitForTimeout(1200);

  console.log('\n[3] o conferir enxuto');
  const naBarra = await pg.evaluate(() => ['revisar', 'irBaixar', 'orgBtn', 'mute', 'agruparApp'].map((id) => !!document.querySelector('#barraConf #' + id)));
  ok('conferir, baixar e "Mais" na barra', naBarra[0] && naBarra[1] && naBarra[2], JSON.stringify(naBarra));
  ok('descartar sem fala e juntar mesmo app fora da barra', !naBarra[3] && !naBarra[4]);
  ok('o botão se chama "Mais"', /^Mais/.test((await pg.locator('#orgBtn').innerText()).trim()));
  await pg.locator('#orgBtn').click(); await pg.waitForTimeout(200);
  ok('e eles moram no Mais', await pg.locator('#orgRed #mute').isVisible() && await pg.locator('#orgRed #agruparApp').isVisible());
  ok('os passos do genérico se chamam "Passo"', /^Passo 1/.test((await pg.locator('#thumbs figure').first().innerText()).replace(/\s+/g, ' ').trim().replace(/^.*?(Passo 1)/, '$1')));

  console.log('\n[4] o Baixar');
  ok('Gerar PDF e Word à vista', /PDF/.test(await pg.locator('#recPrim').innerText()) && await pg.locator('#recSeg').isVisible() && /Word/.test(await pg.locator('#recSeg').innerText()));
  ok('o tipo trocável no fim', await pg.locator('#modeloBaixar').isVisible() && (await pg.inputValue('#modeloBaixar')) === 'outro');
  ok('o prompt para IA fora de vista no genérico', await pg.locator('#promptCard').isHidden());
  await pg.selectOption('#modeloBaixar', 'ia'); await pg.waitForTimeout(300);
  ok('trocar no Baixar troca o tipo do documento', (await pg.inputValue('#modelo')) === 'ia' && /Contexto para IA/.test(await pg.locator('#tipoAtual').textContent()));
  ok('e no tipo IA o prompt aparece', await pg.locator('#promptCard').isVisible());
  await pg.selectOption('#modeloBaixar', 'outro'); await pg.waitForTimeout(300);
  await pg.evaluate(() => { document.getElementById('opOutros').open = true; });
  await pg.locator('#verPromptBtn').click(); await pg.waitForTimeout(200);
  ok('"Prompt para IA", nos outros formatos, mostra o prompt', await pg.locator('#promptCard').isVisible());
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nO caminho principal à vista (Build 137): tudo passou.');
process.exit(falhas ? 1 : 0);
