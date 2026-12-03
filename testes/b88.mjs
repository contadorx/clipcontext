/* O ACABAMENTO (Build 88, análise de layout de 02/12).
 *
 *   [1] (14) nenhum texto manda a pessoa a uma "etapa 2/3" que não é a dela, e
 *            a queda do modelo de voz não promete transcrever um áudio que não
 *            foi guardado;
 *   [2] (18) o resultado do PDF, o reabrir e a posição da revisão são
 *            anunciados ao leitor de tela;
 *   [3] (19) os blocos recolhíveis mostram a seta;
 *   [4] (24) em tela larga, a revisão aberta ganha largura.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8703, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  console.log('[1] os textos apontam para o lugar certo');
  {
    const chaves = ['lockPrev', 'semTrOn', 'prontaOn', 'recTeto', 'recTetoPerto', 'recTrCaiu', 'saidaSemQuadros'];
    const ruins = [];
    for (const k of chaves) {
      const re = new RegExp(k + ":'([^']*)'", 'g'); let m;
      while ((m = re.exec(html))) if (/etapa [23]|step [23]|Schritt [23]|étape [23]/i.test(m[1])) ruins.push(k);
    }
    ok('nenhum deles manda a uma etapa 2 ou 3', ruins.length === 0, ruins.join(' '));
    const caiu = (html.match(/recTrCaiu:'([^']*)'/) || [])[1] || '';
    ok('a queda do modelo diz que o áudio não fica guardado', /não fica guardado/.test(caiu), caiu.slice(0, 90));
    ok('e não promete transcrever depois', !/transcrever depois/.test(caiu));
  }

  const ctx = await br.newContext({ viewport: { width: 1600, height: 950 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8703/app.html?lang=pt');
  await pg.waitForTimeout(400);

  console.log('\n[2] anúncios para o leitor de tela');
  const viva = await pg.evaluate(() => ['pdfStatus', 'reabrirMsg', 'revPos'].map((i) => {
    const e = document.getElementById(i);
    return i + ':' + (e && (e.getAttribute('aria-live') || (e.getAttribute('role') === 'status' ? 'polite' : '')));
  }));
  ok('os três têm região de anúncio', viva.every((v) => /polite$/.test(v)), viva.join(' '));

  console.log('\n[3] a seta dos blocos');
  const seta = await pg.evaluate(() => {
    const s = document.querySelector('#sb1 > summary');
    return s ? getComputedStyle(s, '::after').content : '';
  });
  ok('o título do bloco mostra a seta', /[▸▾]/.test(seta), seta);

  console.log('\n[4] a revisão larga em tela larga');
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '3');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 3, null, { timeout: 40000 });
  /* B116/B117: com telas, a página já tem 1240 px (o baixar fica ao lado). O
     que a revisão ganha agora é a largura do PAINEL ao lado: o conferir ocupa
     a página toda enquanto ela está aberta. Mede-se o cartão do conferir. */
  const larg = () => pg.evaluate(() => Math.round(document.getElementById('prevCard').getBoundingClientRect().width));
  const antes = await larg();
  await pg.locator('#revisar').click(); await pg.waitForTimeout(500);
  const durante = await larg();
  await pg.locator('#revSair').click(); await pg.waitForTimeout(300);
  const depois = await larg();
  ok('aberta, ela fica mais larga', durante > antes + 100, `${antes} → ${durante}`);
  ok('e volta ao fechar', depois === antes, `${durante} → ${depois}`);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close(); srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nAcabamento do Build 88: tudo passou.');
process.exit(falhas ? 1 : 0);
