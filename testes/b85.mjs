/* A REVISÃO (Build 85, análise de layout de 02/12).
 *
 *   [1] (8)  a configuração do documento mora depois da grade, recolhida; o
 *            lote (B111) fica aberto junto do conferir, antes da grade;
 *   [2] (5, B99) a limpeza vem antes da revisão; com sugestões, é o destaque;
 *   [3] (7)  numa gravação nova, os botões são manter / substituir / descartar;
 *   [4] (21) num passo com várias telas, o título diz "Passo N · tela X de Y";
 *   [5] (9)  concluir a revisão leva ao bloco de gerar;
 *   [6] (20) a miniatura diz a AÇÃO no nome ("Descartar — …").
 */
import { chromium } from 'playwright';    // direto: o bloco recolhido é o que se mede
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const AMOSTRA = '/tmp/amostra.webm';
if (!fs.existsSync(AMOSTRA)) { console.log('PULADO  ' + AMOSTRA + ' não existe. Rode testes/preparar.sh'); process.exit(0); }
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8701, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

try {
  const ctx = await br.newContext({ viewport: { width: 1366, height: 768 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.goto('http://localhost:8701/app.html?lang=pt');
  await pg.selectOption('#modelo', 'tutorial');
  await pg.setInputFiles('#file', AMOSTRA); await pg.waitForTimeout(2500);
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '4');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 4, null, { timeout: 40000 });
  await pg.waitForTimeout(400);

  console.log('[1] as imagens antes das ferramentas');
  const ordem = await pg.evaluate(() => {
    const pos = (id) => { const e = document.getElementById(id); return e ? e.compareDocumentPosition.bind(e) : null; };
    const g = document.getElementById('thumbs'), o = document.getElementById('orgCx');
    /* B111: o lote (reduzir, acrescentar) subiu para junto do conferir, a
       pedido; a configuração do documento continua depois da grade. */
    const r = document.getElementById('orgRed'), rev = document.getElementById('revisar');
    return { depois: !!(g && o && (g.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING)),
             dentro: !!(o && o.contains(document.getElementById('unNome'))),
             fechado: !!(o && !o.open),
             loteJunto: !!(r && r.contains(document.getElementById('dedup')) &&
               (rev.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING) &&
               (r.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING)) };
  });
  ok('a configuração do documento vem depois da grade', ordem.depois);
  ok('com o nome da unidade dentro dele', ordem.dentro);
  ok('e nasce recolhida', ordem.fechado);
  ok('o lote fica no Organizar, entre o conferir e a grade (B111; B123: menu da barra)', ordem.loteJunto);
  ok('a grade aparece sem rolar dentro do bloco', await pg.locator('#thumbs figure').first().isVisible());

  console.log('\n[2] a limpeza vem antes da revisão (B99)');
  /* B99: "coloque a limpeza das telas antes da revisão, pois já reviso com as
     limpezas". Com sugestões, limpar é o passo 1 e o destaque; sem elas, revisar
     é o primeiro gesto. */
  const dest = await pg.evaluate(() => {
    const f = document.getElementById('faxina'), r = document.getElementById('revisar');
    const temSug = !f.classList.contains('hide');
    return { temSug, faxDest: f.classList.contains('destaque'), revDest: r.classList.contains('destaque'),
             antes: !!(f.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  ok('a limpeza vem antes do revisar', dest.antes);
  if (dest.temSug) {
    ok('com sugestões, limpar é o destaque', dest.faxDest && !dest.revDest, JSON.stringify(dest));
  } else {
    ok('sem sugestões, revisar é o destaque', dest.revDest && !dest.faxDest, JSON.stringify(dest));
  }
  {
    // o caminho real: aplicar a limpeza; sem sugestões restantes, revisar volta a ser o destaque
    if (dest.temSug) { await pg.locator('#faxina').click(); await pg.waitForTimeout(400); }
    const d2 = await pg.evaluate(() => ({ fax: document.getElementById('faxina').classList.contains('hide'),
      rev: document.getElementById('revisar').classList.contains('destaque') }));
    // e devolve as telas, para o resto do teste
    if (dest.temSug) { await pg.locator('#faxinaDesfazer').click().catch(() => {}); await pg.waitForTimeout(300); }
    ok('depois de limpar, o passo some e revisar é o destaque', d2.fax && d2.rev, JSON.stringify(d2));
  }

  console.log('\n[3] gravação nova: manter, substituir, descartar');
  await pg.evaluate(() => { const q = window.__quadros(); q[1].junto = true; q[2].junto = true; });
  await pg.locator('#revisar').click(); await pg.waitForTimeout(500);
  const bt = async () => ({
    ig: (await pg.locator('#revIgual').textContent() || '').trim(),
    tr: (await pg.locator('#revTrocar').textContent() || '').trim(),
    fo: (await pg.locator('#revFora').textContent() || '').trim(),
    tit: (await pg.locator('#revTit').textContent() || '').trim() });
  let b = await bt();
  ok('Manter e próxima', /^Manter e próxima/.test(b.ig), b.ig);
  ok('Substituir imagem', /^Substituir imagem/.test(b.tr), b.tr);
  ok('Descartar tela', /^Descartar tela/.test(b.fo), b.fo);

  console.log('\n[4] o título separa passo de tela');
  ok('a primeira tela do passo 1 diz tela 1 de 3', /1 · tela 1 de 3/.test(b.tit), b.tit);
  await pg.locator('#revIgual').click(); await pg.waitForTimeout(250);
  b = await bt();
  ok('a segunda diz tela 2 de 3, ainda do passo 1', /1 · tela 2 de 3/.test(b.tit), b.tit);
  await pg.locator('#revIgual').click(); await pg.waitForTimeout(250);
  await pg.locator('#revIgual').click(); await pg.waitForTimeout(250);
  b = await bt();
  ok('o passo de uma tela só não fala em tela', /2$/.test(b.tit) && !/tela/.test(b.tit), b.tit);
  ok('e a última diz concluir', /concluir/i.test(b.ig), b.ig);

  console.log('\n[5] concluir leva ao bloco de gerar');
  await pg.locator('#revIgual').click(); await pg.waitForTimeout(1200);
  const fim = await pg.evaluate(() => {
    const sb4 = document.getElementById('sb4'); const r = sb4.getBoundingClientRect();
    return { aberto: sb4.open, naTela: r.top < innerHeight && r.bottom > 0,
             foco: document.activeElement && document.activeElement.id };
  });
  ok('o bloco de gerar está aberto', fim.aberto);
  ok('e na tela', fim.naTela);
  ok('com o foco no botão recomendado', fim.foco === 'recPrim', fim.foco);

  console.log('\n[6] a miniatura diz a ação');
  const nome = await pg.locator('#thumbs .toque').first().getAttribute('aria-label');
  ok('o nome começa por Descartar', /^Descartar — /.test(nome || ''), nome);
  ok('e não termina em "descartado"', !/descartado$/.test(nome || ''), nome);

  console.log('\n[7] cada tela diz se está dentro, sugerida ou fora (relato de 02/12)');
  await pg.evaluate(() => { const q = window.__quadros(); q[0].keep = false; q[0].motivoFora = 'repetida'; });
  await pg.locator('#thumbs .toque').nth(1).click(); await pg.locator('#thumbs .toque').nth(1).click();
  await pg.waitForTimeout(300);
  const selos = await pg.evaluate(() => [...document.querySelectorAll('#thumbs figure')].map((f) => {
    const s = f.querySelector('.estadoSelo');
    return { cls: s && s.className, txt: s && s.textContent, op: getComputedStyle(f).opacity,
             opSelo: s && getComputedStyle(s).opacity };
  }));
  ok('toda tela tem a etiqueta de estado', selos.every((x) => x.cls), JSON.stringify(selos.map((x) => x.txt)));
  ok('a descartada diz "Fora" e o motivo', /^Fora \(repetida\)$/.test(selos[0].txt), selos[0].txt);
  ok('e a etiqueta dela não fica apagada', selos[0].op === '1' && selos[0].opSelo === '1', selos[0].op);
  ok('as mantidas dizem que estão no documento',
     selos.slice(1).every((x) => /no documento|Sugestão/.test(x.txt)));
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally {
  await br.close(); srv.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nRevisão do Build 85: tudo passou.');
process.exit(falhas ? 1 : 0);
