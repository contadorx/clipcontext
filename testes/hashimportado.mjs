/* O HASH QUE VEM NO .json É CONFERIDO, E NÃO COPIADO (Build 76, A26).
 *
 * O diagnóstico de 02/12 trocou o `sha256` do primeiro quadro de um `.json`
 * por 64 zeros, reabriu e gerou o PDF com hashes: o anexo imprimiu os zeros.
 * O `reabrirJson` copiava o campo, e o `calcularHashes` pula quadro que já tem
 * hash. Uma evidência cuja impressão digital é o que o arquivo disse que ela
 * era não é impressão digital de nada.
 *
 *   [1] um .json íntegro volta sem aviso, com os mesmos hashes;
 *   [2] um .json com um hash adulterado volta com o hash medido da imagem, e a
 *       reabertura diz quantos não batiam.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const jspdf = fs.readFileSync(`${RAIZ_WS}/vendor/jspdf.umd.min.js`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }

const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8997, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1250, height: 950 } });

async function pagina() {
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.route('**/jspdf**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: jspdf }));
  await pg.goto('http://localhost:8997/app.html?lang=pt');
  await pg.waitForTimeout(400);
  return { pg, erros };
}

const ARQ = '/tmp/hashimportado.json';
let original = null;
try {
  console.log('[0] uma sessão com hashes, guardada em .json');
  {
    const { pg, erros } = await pagina();
    await pg.selectOption('#modelo', 'evidencia');
    await pg.setInputFiles('#file', AMOSTRA);
    await pg.waitForTimeout(2500);
    await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
    await pg.locator('#extract').click();
    await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
    await pg.locator('#evBox').evaluate((e) => (e.open = true));
    await pg.locator('#evHash').check();
    await pg.waitForTimeout(300);
    const dl = pg.waitForEvent('download', { timeout: 40000 });
    await pg.locator('#json').click();
    await (await dl).saveAs(ARQ);
    original = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
    const hashes = original.frames.map((f) => f.sha256);
    ok('o .json saiu com um hash por quadro', hashes.length >= 3 && hashes.every((h) => /^[0-9a-f]{64}$/.test(h || '')),
       hashes.map((h) => String(h).slice(0, 8)).join(' '));
    ok('sem erro de JS', erros.length === 0, erros[0]);
    await pg.close();
  }

  const reabrir = async (arquivo) => {
    const { pg, erros } = await pagina();
    await pg.setInputFiles('#reabrirArq', arquivo);
    await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 30000 });
    await pg.waitForTimeout(600);
    const msg = (await pg.locator('#reabrirMsg').textContent()) || '';
    const dl = pg.waitForEvent('download', { timeout: 40000 });
    await pg.locator('#json').click();
    const p = '/tmp/hashimportado-volta.json';
    await (await dl).saveAs(p);
    const volta = JSON.parse(fs.readFileSync(p, 'utf8')).frames.map((f) => f.sha256);
    await pg.close();
    return { msg, volta, erros };
  };

  console.log('\n[1] o .json íntegro volta sem aviso de hash');
  {
    const { msg, volta, erros } = await reabrir(ARQ);
    ok('nenhum aviso de impressão que não confere', !/não confere/.test(msg), msg.slice(0, 90));
    ok('os hashes são os mesmos', JSON.stringify(volta) === JSON.stringify(original.frames.map((f) => f.sha256)));
    ok('sem erro de JS', erros.length === 0, erros[0]);
  }

  console.log('\n[2] o .json com um hash adulterado');
  {
    const j = JSON.parse(JSON.stringify(original));
    j.frames[0].sha256 = '0'.repeat(64);
    const p = '/tmp/hashimportado-adulterado.json';
    fs.writeFileSync(p, JSON.stringify(j));
    const { msg, volta, erros } = await reabrir(p);
    ok('a reabertura avisa que 1 não conferia', /1 imagem\(ns\) chegaram com uma impressão digital que não confere/.test(msg),
       msg.slice(0, 120));
    ok('os 64 zeros NÃO sobrevivem', volta[0] !== '0'.repeat(64), String(volta[0]).slice(0, 16));
    ok('e o hash volta a ser o da imagem', volta[0] === original.frames[0].sha256, String(volta[0]).slice(0, 16));
    ok('os outros não mudam', JSON.stringify(volta.slice(1)) === JSON.stringify(original.frames.slice(1).map((f) => f.sha256)));
    ok('sem erro de JS', erros.length === 0, erros[0]);
  }
} finally {
  await br.close();
  srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nhash importado ok');
process.exit(falhas ? 1 : 0);
