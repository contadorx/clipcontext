/* O TEXTO PARADO NA JANELINHA (Build 128, relato de 03/12: "a janelinha fica
 * com o texto se mexendo, então coloca um formato fixo, talvez duas linhas").
 *
 * Mede o CSS e o corpo DE VERDADE da janelinha (o mesmo jeito do b121.mjs):
 *   [1] o texto do meio tem DUAS linhas de altura, sempre;
 *   [2] trocar o texto (curto, longo, muito longo) não move nenhum botão;
 *   [3] o relógio tem largura fixa: de 0:09 para 10:00 nada anda.
 */
import { chromium } from 'playwright';
import fs from 'fs'; import http from 'http';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const app = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const css = app.slice(app.indexOf('const PIP_CSS = `') + 17).split('`;')[0];
const corpoSrc = app.slice(app.indexOf('function corpoDaJanelinha()'));
const corpo = (corpoSrc.slice(0, corpoSrc.indexOf(';\n')).match(/'([^']*)'/g) || []).map((x) => x.slice(1, -1)).join('');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(app); });
await new Promise((r) => srv.listen(8726, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
try {
  const pa = await br.newPage();
  await pa.goto('http://localhost:8726/app.html?lang=pt'); await pa.waitForTimeout(200);
  const M = await pa.evaluate(() => { localStorage.setItem('Walkstamp.janelinhaDica', 'ok'); return window.__medirJanelinha('min'); });
  const pg = await (await br.newContext()).newPage();
  await pg.setViewportSize({ width: M.w, height: M.h });
  await pg.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${corpo}</body></html>`);
  await pg.evaluate(() => {
    document.body.className = 'min gravando';
    const R = { marcar: 'Marcar', maisTela: '+ Tela', erro: 'Erro', anotar: 'Destacar', pausa: 'Pausar', stop: 'Parar', desfazer: '↶' };
    for (const [id, t] of Object.entries(R)) { const b = document.getElementById(id); b.textContent = t; b.disabled = false; }
    document.getElementById('calar').classList.remove('hide');
    document.getElementById('rel').textContent = '0:09';
  });
  const foto = () => pg.evaluate(() => {
    const r = (id) => { const q = document.getElementById(id).getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top)].join(','); };
    return { txt: Math.round(document.getElementById('txt').getBoundingClientRect().height),
             lh: parseFloat(getComputedStyle(document.getElementById('txt')).lineHeight),
             pos: ['pausa', 'calar', 'stop', 'tam', 'marcar', 'erro', 'anotar'].map(r).join(' ') };
  });
  const textos = ['2 passos', '14 quadros · 3 marcados', 'Marcado ✓ — passo 4: conferir o fornecedor do pedido antes de aprovar',
                  'Um texto bem comprido que não caberia nem em duas linhas desta janela tão estreita, e que precisa terminar em reticências sem empurrar nada para lugar nenhum'];
  const fotos = [];
  for (const tx of textos) { await pg.evaluate((tx) => { document.getElementById('txt').textContent = tx; }, tx); await pg.waitForTimeout(40); fotos.push(await foto()); }

  console.log('[1] duas linhas fixas');
  ok('o texto tem a altura de duas linhas', fotos.every((f) => Math.abs(f.txt - 2 * f.lh) <= 2), fotos.map((f) => f.txt).join(','));
  console.log('\n[2] os botões não andam');
  ok('com texto curto, longo ou muito longo, nada se move', new Set(fotos.map((f) => f.pos)).size === 1, fotos.map((f) => f.pos)[0]);
  console.log('\n[3] o relógio');
  const a = await foto();
  await pg.evaluate(() => { document.getElementById('rel').textContent = '10:00'; }); await pg.waitForTimeout(40);
  const b = await foto();
  ok('de 0:09 para 10:00, nada anda', a.pos === b.pos, `${a.pos} | ${b.pos}`);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nO texto parado na janelinha (Build 128): tudo passou.');
process.exit(falhas ? 1 : 0);
