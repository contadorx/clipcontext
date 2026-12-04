/* A ESPERA DA TRANSCRIÇÃO COM TEMPO (Build 140, item 5 da avaliação de 04/12:
 * "mostrar o progresso da transcrição em tempo, e deixar claro que dá para
 * conferir as telas enquanto ela roda").
 *
 * A previsão de tempo já existia, mas só entrava depois de o ritmo ser medido
 * duas vezes: antes disso a linha dizia só a porcentagem. Cobra-se:
 *   [1] antes da previsão, a faixa diz que está calculando o tempo;
 *   [2] depois, "faltam ~N";
 *   [3] com telas na mesa, a faixa diz que dá para conferir enquanto isso;
 *   [4] e o aviso sai quando a transcrição acaba.
 * A transcrição é a falsa do espera.mjs (um trecho a cada 400 ms), num vídeo de dois minutos.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { execFileSync } from 'child_process';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
/* Dois minutos com som: seis janelas de 20 s, o bastante para a previsão ser
   medida. Feito aqui, com o ffmpeg, se ainda não existe (leva ~4 s). */
const VIDEO = '/tmp/medio.webm';
if (!fs.existsSync(VIDEO)) {
  try { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=2:duration=120',
    '-f', 'lavfi', '-i', 'sine=frequency=300:duration=120', '-c:v', 'libvpx', '-b:v', '200k', '-c:a', 'libopus', '-shortest', VIDEO]); }
  catch (e) { console.log('PULADO  sem ffmpeg para fazer ' + VIDEO); process.exit(0); }
}
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => {
  if (q.url.startsWith('/_vercel/')) { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(''); }
  r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html);
});
await new Promise((r) => srv.listen(8738, r));
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const LIB = `
export const env = { allowLocalModels:true, allowRemoteModels:true,
  backends:{ onnx:{ wasm:{ numThreads:1, wasmPaths:undefined } } } };
let n = 0;
export async function pipeline(t, m, o){
  if ((o||{}).device === 'webgpu') throw new Error('sem webgpu (falso)');
  const p = async () => { await new Promise(r => setTimeout(r, 400)); n++;
    return { text:'trecho ' + n, chunks:[{ timestamp:[0,2], text:'trecho ' + n }] }; };
  p.dispose = async () => {};
  return p;
}`;
const br = await chromium.launch({ executablePath: CHROME_WS });
try {
  const pg = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', (e) => erros.push(e.message));
  await pg.route('**/@huggingface/transformers**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: LIB }));
  await pg.goto('http://localhost:8738/app.html?lang=pt');
  await pg.setInputFiles('#file', VIDEO);
  await pg.waitForFunction(() => !document.getElementById('extract').disabled, null, { timeout: 90000 });
  await pg.selectOption('#mode', 'scene');
  await pg.evaluate(() => {
    window.__vi = { calc: 0, falta: 0, dica: 0, dicaFim: null };
    setInterval(() => {
      const f = document.getElementById('faixa'); if (!f || f.classList.contains('hide') || f.classList.contains('pronta')) return;
      const tx = document.getElementById('faixaTxt').textContent || '';
      if (/calculando o tempo/.test(tx)) window.__vi.calc++;
      if (/faltam ~/.test(tx)) window.__vi.falta++;
      const d = document.getElementById('faixaDica');
      if (d && !d.classList.contains('hide') && d.offsetParent) window.__vi.dica++;
    }, 50);
  });
  await pg.locator('#auto').click();
  await pg.waitForFunction(() => /trechos|pronta/i.test(document.getElementById('astatus').textContent || ''), null, { timeout: 240000 });
  await pg.waitForTimeout(400);
  const vi = await pg.evaluate(() => ({ ...window.__vi, telas: document.querySelectorAll('#thumbs figure').length,
    dicaAgora: !document.getElementById('faixaDica').classList.contains('hide') }));
  console.log('     ' + JSON.stringify(vi));
  ok('antes da previsão, "calculando o tempo que falta…"', vi.calc > 0);
  ok('depois, "faltam ~N"', vi.falta > 0);
  ok('com telas na mesa, "Pode conferir as telas enquanto isso."', vi.telas > 0 && vi.dica > 0);
  ok('e o aviso sai quando a transcrição acaba', !vi.dicaAgora);
  ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nA espera com tempo (Build 140): tudo passou.');
process.exit(falhas ? 1 : 0);
