/* "GUARDADO" VALE PARA O QUE FOI GUARDADO (Build 76, A01).
 *
 * O diagnóstico de 02/12: antes de salvar o .json, fechar a aba pedia
 * confirmação; depois de salvar, não pedia — e continuava não pedindo depois
 * de editar o título e a transcrição. `projetoGuardado` virava verdadeiro e
 * nunca mais voltava. Quem salvava, editava e fechava perdia a edição.
 *
 *   [1] com quadros e nada salvo, sair pede confirmação;
 *   [2] logo depois de salvar o .json, não pede;
 *   [3] editar uma nota, a transcrição ou a identificação volta a pedir;
 *   [4] salvar de novo desarma outra vez.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }

const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8842, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1250, height: 950 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8842/app.html?lang=pt');
  await pg.waitForTimeout(400);
  /* O `beforeunload` de verdade abre um diálogo do navegador; aqui basta saber
     se a página PEDIU a confirmação — é o `preventDefault` dela. */
  const pede = () => pg.evaluate(() => {
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  });
  const salvar = async () => {
    const dl = pg.waitForEvent('download', { timeout: 40000 });
    await pg.locator('#json').click();
    await (await dl).saveAs('/tmp/projetosujo.json');
    await pg.waitForTimeout(300);
  };

  await pg.selectOption('#modelo', 'evidencia');
  await pg.setInputFiles('#file', AMOSTRA);
  await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  await pg.waitForTimeout(500);

  console.log('[1] com quadros e nada salvo');
  ok('sair pede confirmação', await pede());

  console.log('\n[2] logo depois de salvar o .json');
  await salvar();
  ok('sair não pede', !(await pede()));

  console.log('\n[3] editar depois de salvar');
  await pg.locator('#thumbs figure').nth(0).locator('input.nota').fill('nota escrita depois de salvar');
  await pg.waitForTimeout(200);
  ok('uma nota nova volta a pedir', await pede());
  await salvar();
  ok('salvar de novo desarma', !(await pede()));
  await pg.fill('#tr', 'WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nfala editada depois de salvar');
  await pg.dispatchEvent('#tr', 'input');
  await pg.waitForTimeout(200);
  ok('a transcrição editada volta a pedir', await pede());
  await salvar();
  await pg.locator('#evBox').evaluate((e) => (e.open = true));
  await pg.fill('#evCaso', 'UAT-99 alterado depois de salvar');
  await pg.dispatchEvent('#evCaso', 'input');
  await pg.waitForTimeout(200);
  ok('a identificação editada volta a pedir', await pede());

  console.log('\n[4] salvar de novo');
  await salvar();
  ok('desarma outra vez', !(await pede()));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nprojeto sujo ok');
process.exit(falhas ? 1 : 0);
