/* A DOBRA DA HOME (Build 101, refeita do zero).
 *
 * Até o Build 100 esta régua guardava a ilustração da dobra (SVG embutido,
 * sem cor fixa, rótulo por idioma). No Build 101 a dobra passou a ser a do
 * mock da comunidade: texto à esquerda e, à direita, a faixa de mensagem
 * "Sem servidor, sem conta" — a ilustração saiu da home. O que se cobra agora:
 *
 *   [1] nos cinco idiomas, a dobra tem a manchete, os dois botões e a faixa;
 *   [2] a ilustração e o tour antigo não estão na home;
 *   [3] no computador, a faixa fica à direita do texto;
 *   [4] no telefone, os botões cabem na primeira tela e a faixa vem depois deles.
 *
 * A figura continua em `src/figuras.json` (o `figuras.mjs` cuida dela), pronta
 * para voltar se um dia a dobra quiser um desenho de novo.
 */
import { chromium } from 'playwright';
import { exigirNext } from './proxy.mjs';
import { CHROME_WS } from './_caminhos.mjs';
const BASE = 'http://localhost:8802';
await exigirNext();
const IDIOMAS = [['pt', '?lang=pt'], ['en', '/en'], ['es', '/es'], ['de', '/de'], ['fr', '/fr']];
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const br = await chromium.launch({ executablePath: CHROME_WS });
const ctx = await br.newContext({ viewport: { width: 1366, height: 900 } });
const pg = await ctx.newPage();

console.log('[1] a dobra nos cinco idiomas');
for (const [L, cam] of IDIOMAS) {
  await pg.goto(BASE + (cam.startsWith('?') ? '/' + cam : cam));
  const d = await pg.evaluate(() => ({
    h1: !!document.querySelector('.heroDuo h1'),
    botoes: document.querySelectorAll('.heroDuo .ctas a.btn').length,
    faixa: (document.querySelector('.heroDuo .stripLado') || {}).textContent || '' }));
  ok(`${L}: manchete, dois botões e a faixa`, d.h1 && d.botoes === 2 && d.faixa.trim().length > 20, JSON.stringify({ ...d, faixa: d.faixa.slice(0, 40) }));
}

console.log('\n[2] sem a ilustração e sem o tour antigo');
await pg.goto(BASE + '/?lang=pt');
ok('a ilustração saiu', (await pg.locator('.figDobra').count()) === 0);
ok('o tour antigo também', (await pg.locator('.tour video').count()) === 0);

console.log('\n[3] no computador, a faixa à direita');
{
  const t = await pg.locator('.heroDuo .heroTxt').boundingBox();
  const f = await pg.locator('.heroDuo .stripLado').boundingBox();
  ok('a faixa começa depois do texto', f.x >= t.x + t.width - 2, `texto até ${Math.round(t.x + t.width)}, faixa em ${Math.round(f.x)}`);
}

console.log('\n[4] no telefone');
{
  const tel = await br.newContext({ viewport: { width: 390, height: 667 } });
  const pt = await tel.newPage();
  await pt.goto(BASE + '/?lang=pt');
  const b = await pt.locator('.heroDuo .ctas').boundingBox();
  const f = await pt.locator('.heroDuo .stripLado').boundingBox();
  ok('os botões cabem na primeira tela', b.y + b.height < 667, `terminam em ${Math.round(b.y + b.height)}`);
  ok('e a faixa vem depois deles', f.y >= b.y + b.height - 2);
  ok('uma coluna só', (await pt.evaluate(() => getComputedStyle(document.querySelector('.heroDuo')).gridTemplateColumns.split(' ').length)) === 1);
  await tel.close();
}
await br.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nDobra principal: tudo passou.');
process.exit(falhas ? 1 : 0);
