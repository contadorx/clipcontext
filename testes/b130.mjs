/* A JANELINHA FORA DAS TELAS, NO MAC (Build 130, pedido de 03/12).
 *
 * O Chrome tira a janelinha da captura sozinho no Windows; no Mac, só com a
 * opção chrome://flags/#exclude-pip-from-screen-capture ligada. Uma página não
 * liga opção do navegador, então a ferramenta ensina e copia o endereço.
 *
 *   [1] no Mac, o aviso aparece no cartão de gravar, com o endereço e um botão
 *       que o copia de verdade;
 *       recolhido numa linha, com "Já liguei" para sumir de vez;
 *   [2] no Windows, nada aparece (lá já vem ligado);
 *   [3] o aviso do Meet (outra aba capturando a mesma tela) está nos ajustes.
 */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8729, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const comSistema = async (plat) => {
  const ctx = await br.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8729' });
  const pg = await ctx.newPage();
  await pg.addInitScript((plat) => {
    Object.defineProperty(navigator, 'platform', { get: () => plat === 'mac' ? 'MacIntel' : 'Win32' });
    Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: plat === 'mac' ? 'macOS' : 'Windows' }) });
  }, plat);
  await pg.goto('http://localhost:8729/app.html?lang=pt'); await pg.waitForTimeout(500);
  return pg;
};
try {
  console.log('[1] no Mac');
  const mac = await comSistema('mac');
  const erros = []; mac.on('pageerror', (e) => erros.push(e.message));
  ok('o aviso aparece no cartão de gravar', await mac.locator('#viaRec #pipMac').isVisible());
  await mac.locator('#pipMac > summary').click(); await mac.waitForTimeout(150);   // recolhido numa linha; abre os passos
  ok('com o endereço da opção', (await mac.locator('#pipMacEnd').textContent()).trim() === 'chrome://flags/#exclude-pip-from-screen-capture');
  await mac.locator('#pipMacCopiar').click(); await mac.waitForTimeout(200);
  const cop = await mac.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok('"Copiar o endereço" copia de verdade', cop === 'chrome://flags/#exclude-pip-from-screen-capture', cop);
  ok('e diz que copiou, com as teclas', /Copiado.*Cmd\+L, Cmd\+V e Enter/.test(await mac.locator('#pipMacMsg').textContent()));
  ok('os passos dizem Enabled e Relaunch', /Enabled/.test(await mac.locator('#pipMac').textContent()) && /Relaunch/.test(await mac.locator('#pipMac').textContent()));
  await mac.locator('#pipMacFeito').click(); await mac.waitForTimeout(150);
  ok('"Já liguei" tira o aviso', await mac.locator('#pipMac').isHidden());
  await mac.reload(); await mac.waitForTimeout(400);
  ok('e ele não volta', await mac.locator('#pipMac').isHidden());
  ok('sem erro de JS', erros.length === 0, erros[0]);

  console.log('\n[2] no Windows');
  const win = await comSistema('win');
  ok('nada aparece (o Chrome já tira a janelinha sozinho)', await win.locator('#pipMac').isHidden());

  console.log('\n[3] o aviso do Meet');
  await win.locator('#maisEntradaCx > summary').click();   // B137: os ajustes moram no "Mais opções"
  await win.locator('#maisAjustes').click(); await win.waitForTimeout(250);
  ok('nos ajustes da gravação, em qualquer sistema', /Meet/.test(await win.locator('#recAjustes .pipMeetNota').textContent()) && await win.locator('#recAjustes .pipMeetNota').isVisible());
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA janelinha fora das telas, no Mac (Build 130): tudo passou.');
process.exit(falhas ? 1 : 0);
