/* A DOBRA DA HOME (Build 101, refeita do zero; Build 112, a ilustração volta).
 *
 * Até o Build 100 esta régua guardava a ilustração da dobra (SVG embutido,
 * sem cor fixa, rótulo por idioma). No Build 101 a dobra passou a ser a do
 * mock da comunidade: texto à esquerda e, à direita, a faixa de mensagem
 * "Sem servidor, sem conta" — a ilustração saiu da home. O que se cobra agora:
 *
 * B112 (mock Fiori aprovado em 03/12): a ilustração do PRODUTO volta à
 * direita — um app Fiori, a janelinha por cima, o passo destacado e a página
 * do PDF —, e três fatos ficam no lugar da faixa.
 *
 *   [1] nos cinco idiomas: manchete, dois botões, três fatos e a ilustração
 *       com rótulo no idioma da página;
 *   [2] o tour antigo não está na home;
 *   [3] no computador, a ilustração fica à direita do texto;
 *   [4] no telefone, os botões cabem na primeira tela e a ilustração vem depois.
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
const rotulos = [];
for (const [L, cam] of IDIOMAS) {
  await pg.goto(BASE + (cam.startsWith('?') ? '/' + cam : cam));
  const d = await pg.evaluate(() => ({
    h1: !!document.querySelector('.heroDuo h1'),
    botoes: document.querySelectorAll('.heroDuo .ctas a.btn').length,
    fatos: document.querySelectorAll('.heroDuo .fatos dt').length,
    il: (document.querySelector('.heroDuo .heroIl svg') || { getAttribute: () => '' }).getAttribute('aria-label') || '' }));
  ok(`${L}: manchete, dois botões, três fatos e a ilustração`, d.h1 && d.botoes === 2 && d.fatos === 3 && d.il.length > 30, JSON.stringify({ ...d, il: d.il.slice(0, 40) }));
  rotulos.push(d.il);
}

ok('o rótulo da ilustração muda com o idioma', new Set(rotulos).size === IDIOMAS.length, String(new Set(rotulos).size));

console.log('\n[2] sem o tour antigo');
await pg.goto(BASE + '/?lang=pt');
ok('o tour antigo também', (await pg.locator('.tour video').count()) === 0);

console.log('\n[3] no computador, a ilustração à direita');
{
  const t = await pg.locator('.heroDuo .heroTxt').boundingBox();
  const f = await pg.locator('.heroDuo .heroIl').boundingBox();
  ok('a ilustração começa depois do texto', f.x >= t.x + t.width - 2, `texto até ${Math.round(t.x + t.width)}, ilustração em ${Math.round(f.x)}`);
  ok('e cabe na primeira tela', f.y + f.height <= 900, `termina em ${Math.round(f.y + f.height)}`);
}

console.log('\n[4] no telefone');
{
  const tel = await br.newContext({ viewport: { width: 390, height: 667 } });
  const pt = await tel.newPage();
  await pt.goto(BASE + '/?lang=pt');
  const b = await pt.locator('.heroDuo .ctas').boundingBox();
  const f = await pt.locator('.heroDuo .heroIl').boundingBox();
  ok('os botões cabem na primeira tela', b.y + b.height < 667, `terminam em ${Math.round(b.y + b.height)}`);
  ok('e a ilustração vem depois deles', f.y >= b.y + b.height - 2);
  ok('sem rolagem para o lado', await pt.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  ok('uma coluna só', (await pt.evaluate(() => getComputedStyle(document.querySelector('.heroDuo')).gridTemplateColumns.split(' ').length)) === 1);
  await tel.close();
}
await br.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nDobra principal: tudo passou.');
process.exit(falhas ? 1 : 0);
