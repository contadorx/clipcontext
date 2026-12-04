/**
 * O VÍDEO DE PRIMEIRO USO (Build 145): ~80 s, com legenda.
 *
 * Grava um "palco" de 1280×720 com o Playwright: uma janela de navegador com
 * duas abas — o Walkstamp DE VERDADE (public/app.html) e o sistema de treino
 * (public/demo/treino.html) —, a janelinha flutuando por cima, um cursor
 * desenhado e a legenda embaixo.
 *
 * Nada é encenado na ferramenta: a gravação, o Marcar, o Destacar, o conferir e
 * o PDF são os do app. O que o palco faz é o que o navegador de teste não tem:
 *   - a janelinha (documentPictureInPicture) vira um iframe no palco;
 *   - a "tela compartilhada" é um canvas pintado com a FOTO do sistema de
 *     treino depois de cada clique — então as telas do PDF são as do treino;
 *   - a janela "Escolha o que compartilhar" do Chrome é desenhada.
 *
 *   node brand/gerar/tutorial.mjs pt
 *   python3 brand/gerar/montar-tutorial.py pt
 *
 * Saem public/demo/tutorial.pt.{mp4,webm,vtt,jpg}.
 */
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { chromium } = createRequire(RAIZ + '/testes/x.js')('playwright');
const PUB = RAIZ + '/public';
const LANG = process.argv[2] || 'pt';
const SAIDA = `/tmp/tutorial-${LANG}`;
const jspdf = fs.readFileSync(RAIZ + '/vendor/jspdf.umd.min.js', 'utf8');

const L = {
  pt: {
    abaWs: 'Walkstamp', abaSis: 'Portal de Pedidos',
    selTit: 'Escolha o que compartilhar', selGuia: 'Guia do Chrome', selJanela: 'Janela', selTela: 'Tela inteira',
    selCancelar: 'Cancelar', selCompart: 'Compartilhar', selTela1: 'Tela 1',
    titulo: 'Aprovar o pedido de compra', detalhe: 'Abri o pedido 4500012345, conferi os itens e cliquei em Aprovar.',
    pdfTit: 'documento.pdf',
    leg: {
      ola: 'O Walkstamp transforma o que você faz na tela num passo a passo em PDF.',
      opcoes: 'Para começar simples: sem transcrição, e só as telas que você marcar.',
      gravar: 'Clique em Gravar a tela.',
      seletor: 'Na janela do Chrome, escolha Tela inteira e clique em Compartilhar.',
      janelinha: 'Vá para o sistema. A janelinha do Walkstamp fica por cima.',
      marcar1: 'Faça a ação e clique em Marcar: a tela vira um passo.',
      marcar2: 'Aprove o pedido e marque de novo.',
      destacar: 'Quer explicar o passo? Destacar abre a tela para apontar e escrever.',
      ampliar: 'Ampliar o texto dá espaço para descrever o que foi feito.',
      parar: 'Terminou? Clique em Parar.',
      conferir: 'As telas marcadas viram os passos. Dá para tirar, juntar e escrever.',
      titulo: 'Escreva um título no passo, se quiser.',
      telas: 'Escolha quantas telas por página e clique em Gerar PDF.',
      pdf: 'Pronto: o PDF sai na hora — título em cima, o que foi feito embaixo.',
      fim: 'Grátis e no seu navegador: nada sai do seu computador. walkstamp.com/app'
    }
  }
};
const T = L[LANG] || L.pt;

const PALCO = `<!doctype html><html lang="${LANG}"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  body{margin:0;width:1280px;height:720px;overflow:hidden;background:linear-gradient(160deg,#253041,#151b24);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  #janela{position:absolute;left:20px;top:14px;width:1240px;height:612px;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.45)}
  .abas{position:absolute;left:0;right:0;top:0;height:36px;background:#dfe3e8;display:flex;align-items:flex-end;gap:2px;padding:0 10px}
  .aba{height:30px;padding:0 16px;display:flex;align-items:center;gap:8px;font-size:13px;color:#3a4350;border-radius:8px 8px 0 0}
  .aba.on{background:#fff;color:#111;font-weight:600}
  .aba i{width:14px;height:14px;border-radius:4px;background:#3a3f9e;display:inline-block}
  .aba.sis i{background:#1f2d3d}
  .end{position:absolute;left:0;right:0;top:36px;height:34px;background:#fff;border-bottom:1px solid #e1e5ea;display:flex;align-items:center;padding:0 14px}
  .end span{flex:1;height:24px;border-radius:12px;background:#f1f3f6;font-size:12.5px;color:#5b6675;display:flex;align-items:center;padding:0 12px}
  iframe.tela{position:absolute;left:0;top:70px;width:1240px;height:542px;border:0;background:#fff}
  #fSis{visibility:hidden}
  #legenda{position:absolute;left:0;right:0;bottom:0;height:82px;display:flex;align-items:center;justify-content:center;padding:0 60px;
    color:#fff;font-size:25px;font-weight:600;line-height:1.25;text-align:center;text-shadow:0 1px 2px rgba(0,0,0,.4);transition:opacity .25s}
  #cur{position:absolute;left:640px;top:360px;width:22px;height:22px;z-index:9999;pointer-events:none;transition:left .6s cubic-bezier(.4,0,.2,1),top .6s cubic-bezier(.4,0,.2,1)}
  #cur svg{width:22px;height:22px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
  #cur::after{content:'';position:absolute;left:-12px;top:-12px;width:24px;height:24px;border-radius:50%;background:rgba(10,110,209,.35);transform:scale(0);transition:transform .18s}
  #cur.clica::after{transform:scale(1.4)}
  #seletor{position:absolute;left:330px;top:96px;width:620px;background:#fff;border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.45);z-index:80;padding:18px 20px;font-size:14px;color:#202124}
  #seletor[hidden]{display:none}
  #seletor h3{margin:0 0 12px;font-size:17px;font-weight:600}
  #seletor .tabs{display:flex;gap:22px;border-bottom:1px solid #dadce0;margin-bottom:14px}
  #seletor .tabs span{padding:8px 2px;color:#5f6368}
  #seletor .tabs span.on{color:#1a73e8;border-bottom:3px solid #1a73e8;font-weight:600}
  #seletor .thumb{width:250px;border:2px solid transparent;border-radius:8px;padding:6px;font-size:12.5px;color:#3c4043}
  #seletor .thumb.on{border-color:#1a73e8;background:#e8f0fe}
  #seletor .thumb img{width:100%;border-radius:4px;display:block;margin-bottom:6px}
  #seletor .bts{display:flex;justify-content:flex-end;gap:10px;margin-top:16px}
  #seletor .bts span{padding:8px 18px;border-radius:18px;border:1px solid #dadce0;color:#1a73e8;font-weight:600}
  #seletor .bts span.prim{background:#1a73e8;color:#fff;border-color:#1a73e8}
  #pip{position:absolute;right:34px;top:96px;border:0;border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.55);z-index:60;background:#15181e;transition:width .3s,height .3s}
  #pdf{position:absolute;inset:14px 20px 98px;background:#525659;border-radius:10px;z-index:70;display:flex;flex-direction:column;overflow:hidden}
  #pdf[hidden]{display:none}
  #pdf .bar{height:38px;background:#323639;color:#fff;font-size:14px;display:flex;align-items:center;padding:0 16px}
  #pdf .pags{flex:1;display:flex;gap:26px;justify-content:center;align-items:flex-start;padding:16px;overflow:hidden}
  #pdf img{height:100%;max-height:540px;box-shadow:0 6px 20px rgba(0,0,0,.5);background:#fff}
</style></head><body>
<div id="janela">
  <div class="abas"><div class="aba on" id="abaWs"><i></i>${T.abaWs}</div><div class="aba sis" id="abaSis"><i></i>${T.abaSis}</div></div>
  <div class="end"><span id="end">walkstamp.com/app</span></div>
  <iframe class="tela" id="fApp" src="/app.html?lang=${LANG}"></iframe>
  <iframe class="tela" id="fSis" src="/demo/treino.html?lang=${LANG}"></iframe>
</div>
<div id="seletor" hidden><h3>${T.selTit}</h3>
  <div class="tabs"><span>${T.selGuia}</span><span>${T.selJanela}</span><span class="on" id="selAbaTela">${T.selTela}</span></div>
  <div class="thumb" id="selThumb"><img id="selImg" alt="">${T.selTela1}</div>
  <div class="bts"><span>${T.selCancelar}</span><span class="prim" id="selOk">${T.selCompart}</span></div></div>
<div id="pdf" hidden><div class="bar">${T.pdfTit}</div><div class="pags" id="pags"></div></div>
<div id="legenda"></div>
<div id="cur"><svg viewBox="0 0 24 24"><path d="M4 2l16 10-7 1.5L9.5 21z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg></div>
</body></html>`;

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.vtt': 'text/vtt', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/palco.html') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(PALCO); }
  const f = path.join(PUB, u);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(8880, r));

fs.rmSync(SAIDA, { recursive: true, force: true });
const CHROME = fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
const br = await chromium.launch({ ...(CHROME ? { executablePath: CHROME } : {}), args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await br.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: SAIDA, size: { width: 1280, height: 720 } },
  colorScheme: 'light', acceptDownloads: true });
await ctx.route('**/jspdf**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: jspdf }));
/* A janelinha e a "tela compartilhada", só dentro do app. */
await ctx.addInitScript(() => {
  if (!/app\.html$/.test(location.pathname)) return;
  try { localStorage.setItem('Walkstamp.janelinhaModo', 'min'); } catch (e) {}
  const P = () => window.parent.document;
  /* defineProperty: no Chromium a API existe de verdade e é só-leitura. */
  const dpip = {
    window: null,
    requestWindow: async ({ width, height }) => {
      const velho = P().getElementById('pip');
      if (velho) { const w0 = velho.contentWindow; velho.id = 'pipVelho'; setTimeout(() => { try { w0.dispatchEvent(new Event('pagehide')); } catch (e) {} velho.remove(); }, 60); }
      const fr = P().createElement('iframe'); fr.id = 'pip';
      fr.style.width = width + 'px'; fr.style.height = height + 'px';
      P().body.appendChild(fr);
      const w = fr.contentWindow;
      w.document.open(); w.document.write('<!doctype html><html><head></head><body></body></html>'); w.document.close();
      w.resizeTo = (a, b) => { fr.style.width = a + 'px'; fr.style.height = b + 'px'; };
      w.close = () => { if (fr.dataset.f) return; fr.dataset.f = '1'; setTimeout(() => { try { w.dispatchEvent(new Event('pagehide')); } catch (e) {} fr.remove(); }, 60); };
      dpip.window = w;
      return w;
    }
  };
  Object.defineProperty(window, 'documentPictureInPicture', { value: dpip, configurable: true, writable: true });
  const c = document.createElement('canvas'); c.width = 1240; c.height = 542;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  window.__pintarTela = (url) => new Promise((ok) => { const im = new Image(); im.onload = () => { g.drawImage(im, 0, 0, c.width, c.height); ok(); }; im.src = url; });
  setInterval(() => { g.fillStyle = 'rgba(255,255,255,0.004)'; g.fillRect(0, 0, 1, 1); }, 200);   // mantém o stream vivo
  window.__seletor = null;
  navigator.mediaDevices.getDisplayMedia = () => new Promise((ok) => { window.__seletor = () => ok(c.captureStream(10)); });
  navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('sem mic', 'NotFoundError'); };
});

/* A CÓPIA DO SISTEMA, fora do palco e sem gravação: é dela que sai a foto da
   "tela compartilhada". Tirada do palco, a foto levava a janelinha junto. */
const ctxSis = await br.newContext({ viewport: { width: 1240, height: 542 }, colorScheme: 'light' });
const pgSis = await ctxSis.newPage();
await pgSis.goto(`http://localhost:8880/demo/treino.html?lang=${LANG}`);
const pg = await ctx.newPage();
pg.on('pageerror', (e) => console.log('ERRO:', e.message));
const T0 = Date.now();
const deixas = [];
await pg.goto('http://localhost:8880/palco.html');
await pg.waitForTimeout(1500);
const app = pg.frameLocator('#fApp'), sis = pg.frameLocator('#fSis'), pip = pg.frameLocator('#pip');
const fApp = () => pg.frames().find((f) => /app\.html/.test(f.url()));
const fSis = () => pg.frames().find((f) => /treino\.html/.test(f.url()));

/* ---- legenda, cursor e abas ---- */
let atual = null;
const legenda = async (k) => {
  const agora = (Date.now() - T0) / 1000;
  if (atual) atual.fim = agora;
  atual = { ini: agora, fim: null, txt: T.leg[k] };
  deixas.push(atual);
  await pg.evaluate((s) => { document.getElementById('legenda').textContent = s; }, T.leg[k]);
};
const centro = async (loc, frameSel) => {
  const b = await loc.boundingBox();
  return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
};
const mover = async (loc) => {
  const p = await centro(loc); if (!p) return null;
  await pg.evaluate(({ x, y }) => { const c = document.getElementById('cur'); c.style.left = (x - 3) + 'px'; c.style.top = (y - 2) + 'px'; }, p);
  await pg.waitForTimeout(700);
  return p;
};
const clicar = async (loc, opts = {}) => {
  await mover(loc);
  await pg.evaluate(() => { const c = document.getElementById('cur'); c.classList.add('clica'); setTimeout(() => c.classList.remove('clica'), 220); });
  await pg.waitForTimeout(160);
  await loc.click(opts);
};
const digitar = async (loc, txt) => { await loc.click(); for (const ch of txt) { await loc.type(ch); await pg.waitForTimeout(28); } };
const aba = async (qual) => {
  await pg.evaluate((q) => {
    document.getElementById('fApp').style.visibility = q === 'ws' ? 'visible' : 'hidden';
    document.getElementById('fSis').style.visibility = q === 'sis' ? 'visible' : 'hidden';
    document.getElementById('abaWs').classList.toggle('on', q === 'ws');
    document.getElementById('abaSis').classList.toggle('on', q === 'sis');
    document.getElementById('end').textContent = q === 'ws' ? 'walkstamp.com/app' : 'portal.acme.example/pedidos';
  }, qual);
  await pg.waitForTimeout(350);
};
const fotoDoSistema = async () => {
  const buf = await pgSis.screenshot({ type: 'jpeg', quality: 85 });
  const url = 'data:image/jpeg;base64,' + buf.toString('base64');
  await fApp().evaluate((u) => window.__pintarTela(u), url);
  return url;
};

/* ---- 1. o Walkstamp ---- */
await aba('ws');
await legenda('ola');
await pg.waitForTimeout(3600);
await legenda('opcoes');
await clicar(app.locator('#semTrRec'));
await pg.waitForTimeout(500);
await clicar(app.locator('#soMarcRec'));
await pg.waitForTimeout(1400);

/* ---- 2. gravar e o seletor ---- */
const urlLista = await fotoDoSistema();
await legenda('gravar');
await clicar(app.locator('#rec'));
await fApp().waitForFunction(() => !!window.__seletor, null, { timeout: 15000 });
await pg.evaluate((u) => { document.getElementById('selImg').src = u; document.getElementById('seletor').hidden = false; }, urlLista);
await legenda('seletor');
await pg.waitForTimeout(1200);
await clicar(pg.locator('#selAbaTela'));
await pg.evaluate(() => document.getElementById('selThumb').classList.add('on'));
await pg.waitForTimeout(500);
await clicar(pg.locator('#selThumb'));
await pg.waitForTimeout(400);
await clicar(pg.locator('#selOk'));
await pg.evaluate(() => { document.getElementById('seletor').hidden = true; });
await fApp().evaluate(() => window.__seletor());
await pg.waitForTimeout(1500);

/* ---- 3. o percurso no sistema ---- */
await aba('sis');
await legenda('janelinha');
await pg.waitForTimeout(800);
await pip.locator('#dicaOk').click({ timeout: 3000 }).catch(() => {});
await pg.waitForTimeout(1600);
await legenda('marcar1');
await clicar(sis.locator('#linhas tr').first());
await pgSis.locator('#linhas tr').first().click();
await pg.waitForTimeout(500);
await fotoDoSistema();
await pg.waitForTimeout(1400);
await clicar(pip.locator('#marcar'));
await pg.waitForTimeout(1800);
await legenda('marcar2');
await clicar(sis.locator('#aprovar'));
await pgSis.locator('#aprovar').click();
await pg.waitForTimeout(500);
await fotoDoSistema();
await pg.waitForTimeout(1400);
await clicar(pip.locator('#marcar'));
await pg.waitForTimeout(1800);

/* ---- 4. destacar e ampliar o texto ---- */
await legenda('destacar');
await clicar(pip.locator('#anotar'));
await pg.waitForTimeout(1600);
const pipEd = pg.frameLocator('#pip');
await legenda('ampliar');
await clicar(pipEd.locator('#edAmpliar'));
await pg.waitForTimeout(500);
await digitar(pipEd.locator('#nota'), T.titulo);
await pg.waitForTimeout(300);
await digitar(pipEd.locator('#edDetalhe'), T.detalhe);
await pg.waitForTimeout(900);
await clicar(pipEd.locator('#edSalvar'));
await pg.waitForTimeout(1800);

/* ---- 5. parar ---- */
await legenda('parar');
await clicar(pg.frameLocator('#pip').locator('#stop'));
await pg.waitForTimeout(400);
await pg.frameLocator('#pip').locator('#stop').click({ timeout: 2000 }).catch(() => {});
await fApp().waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 2, null, { timeout: 30000 });
await aba('ws');
await pg.waitForTimeout(600);

/* ---- 6. conferir ---- */
await fApp().evaluate(() => { const g = document.getElementById('guia3'); if (g) g.classList.add('hide'); document.getElementById('h2Conferir').scrollIntoView({ block: 'start' }); });
await legenda('conferir');
await pg.waitForTimeout(3600);
await legenda('titulo');
const campo = app.locator('#thumbs figure input.nota').first();
await mover(campo);
await pg.waitForTimeout(2200);

/* ---- 7. baixar ---- */
await fApp().evaluate(() => document.getElementById('cardBaixar').scrollIntoView({ block: 'center' }));
await pg.waitForTimeout(600);
await legenda('telas');
await clicar(app.locator('#layoutSel'));
await fApp().evaluate(() => { const s = document.getElementById('layoutSel'); s.value = 'full'; s.dispatchEvent(new Event('change', { bubbles: true })); });
await pg.waitForTimeout(900);
const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 60000 }), clicar(app.locator('#recPrim'))]);
const pdfArq = `${SAIDA}/doc.pdf`;
await dl.saveAs(pdfArq);
execFileSync('pdftoppm', ['-png', '-r', '110', pdfArq, `${SAIDA}/pag`]);
/* As páginas com as telas são as mais pesadas; a capa e o índice são texto. */
const todas = fs.readdirSync(SAIDA).filter((n) => /^pag.*\.png$/.test(n)).sort();
const maiores = [...todas].sort((a, b) => fs.statSync(`${SAIDA}/${b}`).size - fs.statSync(`${SAIDA}/${a}`).size).slice(0, 2);
const pags = todas.filter((n) => maiores.includes(n)).map((n) => 'data:image/png;base64,' + fs.readFileSync(`${SAIDA}/${n}`).toString('base64'));
console.log('páginas do PDF:', todas.length, '→ mostradas', todas.filter((n) => maiores.includes(n)));
await pg.evaluate((ps) => { const c = document.getElementById('pags'); ps.forEach((u) => { const i = document.createElement('img'); i.src = u; c.appendChild(i); }); document.getElementById('pdf').hidden = false; }, pags);
await legenda('pdf');
await pg.evaluate(() => { document.getElementById('cur').style.left = '1300px'; });
await pg.waitForTimeout(4600);
await legenda('fim');
await pg.waitForTimeout(4200);
atual.fim = (Date.now() - T0) / 1000;

const video = pg.video();
await ctx.close(); await ctxSis.close(); await br.close(); srv.close();
const bruto = await video.path();
fs.copyFileSync(bruto, `/tmp/tutorial-bruto-${LANG}.webm`);
fs.writeFileSync(`/tmp/tutorial-deixas-${LANG}.json`, JSON.stringify(deixas, null, 1));
console.log(`bruto: /tmp/tutorial-bruto-${LANG}.webm  (${deixas.length} legendas, ${atual.fim.toFixed(1)} s)`);
