/* SÓ AS TELAS QUE EU MARCAR (Build 129, pedido de 03/12: "dar opção somente
 * de telas marcadas no início, e na revisão, que fica escondido; eu, por
 * exemplo, somente uso tela marcada").
 *
 *   [1] a opção está à vista no cartão de gravar, e é lembrada;
 *   [2] gravando com ela, as telas marcadas entram e as automáticas ficam
 *       guardadas FORA do documento, com o motivo "não marcada";
 *   [3] a grade abre mostrando só o que está no documento;
 *   [4] no conferir, "Manter só as marcadas" fica na barra, à vista.
 */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const html = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); });
await new Promise((r) => srv.listen(8728, r));
const br = await chromium.launch({ executablePath: CHROME_WS, args: ['--autoplay-policy=no-user-gesture-required'] });
let falhas = 0;
const ok = (n, c, extra) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (extra ? '  → ' + extra : '')); if (!c) falhas++; };
try {
const ctx = await br.newContext({ viewport: { width: 1100, height: 900 } });
const pg = await ctx.newPage();
const erros = [];
pg.on('pageerror', e => erros.push(e.message));

const FAKE = `
export const env = { allowLocalModels:true, allowRemoteModels:true, version:'3-falso',
                     backends:{ onnx:{ wasm:{} } } };
export async function pipeline(){
  let n = 0;
  return async () => { n++; return { chunks: [{ timestamp:[0,2], text:'fala ' + n }] }; };
}
`;
await pg.route('**/@huggingface/transformers**', r => r.fulfill({
  status: 200, headers: {'content-type':'text/javascript','access-control-allow-origin':'*'}, body: FAKE }));
await pg.route('**/onnxruntime-web**', r => r.fulfill({
  status: 200, headers: {'content-type':'application/wasm','access-control-allow-origin':'*'}, body: 'x' }));

await pg.addInitScript(() => {
  function tela(){
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const g = c.getContext('2d'); let i = 0;
    setInterval(() => { i++; g.fillStyle = ['#123','#eee','#567','#fa0','#0af'][i%5]; g.fillRect(0,0,1280,720); }, 800);
    const s = c.captureStream(12);
    // som do computador mudo de propósito: gera a nota de canal parado
    const ac = new AudioContext(), o = ac.createOscillator(), gain = ac.createGain(), d = ac.createMediaStreamDestination();
    gain.gain.value = 0; o.connect(gain); gain.connect(d); o.start();
    d.stream.getAudioTracks().forEach(t => s.addTrack(t));
    return s;
  }
  function mic(){
    const ac = new AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination();
    o.frequency.value = 300; o.connect(d); o.start();
    return d.stream;
  }
  navigator.mediaDevices.getDisplayMedia = async () => tela();
  navigator.mediaDevices.getUserMedia = async () => mic();
});

await pg.goto('http://localhost:8728/app.html?lang=pt');
await pg.selectOption('#modelo', 'ia').catch(() => {});
await pg.waitForTimeout(500);

console.log('[1] a opção no cartão de gravar');
ok('à vista, desmarcada de saída', await pg.locator('#soMarcRec').isVisible() && !(await pg.locator('#soMarcRec').isChecked()));
await pg.locator('#soMarcRec').check();
await pg.reload(); await pg.waitForTimeout(500);
await pg.selectOption('#modelo', 'ia').catch(() => {});
ok('e lembrada depois de recarregar', await pg.locator('#soMarcRec').isChecked());
await pg.locator('#semTr').check().catch(() => {});

console.log('\n[2] gravando: duas marcadas, o resto fora');
await pg.locator('#rec').click();
await pg.waitForSelector('#recStop:visible', { timeout: 40000 });
await pg.waitForTimeout(3500);
await pg.locator('#recMark').click(); await pg.waitForTimeout(2500);
await pg.locator('#recMark').click(); await pg.waitForTimeout(3000);
await pg.locator('#recStop').click();
await pg.waitForFunction(() => (document.getElementById('rec').offsetParent !== null || document.getElementById('entradaResumo').offsetParent !== null), null, { timeout: 60000 });
await pg.waitForTimeout(1200);
const q = await pg.evaluate(() => window.__quadros().map((f) => ({ keep: f.keep, manual: !!f.manual, motivo: f.motivoFora || '' })));
const dentro = q.filter((f) => f.keep), fora = q.filter((f) => !f.keep);
ok('só as marcadas no documento', dentro.length === 2 && dentro.every((f) => f.manual), JSON.stringify(q));
ok('as automáticas guardadas fora, com o motivo', fora.length >= 1 && fora.every((f) => !f.manual && /não marcada/.test(f.motivo)), String(fora.length));

console.log('\n[3] a grade');
ok('abre mostrando só o que está no documento', (await pg.locator('#thumbs').getAttribute('data-filtro')) === 'dentro');

console.log('\n[4] no conferir');
const b = await pg.evaluate(() => { const e = document.getElementById('soMarcados'); return { naBarra: !!e.closest('#barraConf'), vis: !!e.offsetParent, txt: e.textContent }; });
ok('"Manter só as marcadas" na barra, à vista', b.naBarra && b.vis, JSON.stringify(b));
ok('sem erro de JS', erros.length === 0, erros[0]);
} finally { await br.close(); srv.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\nSó as telas que eu marcar (Build 129): tudo passou.');
process.exit(falhas ? 1 : 0);
