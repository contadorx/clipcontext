/* REGRAVAR UMA TELA SÓ (Build 139, pedido de 04/12, item 4 da avaliação:
 * "atualizar só uma tela — um botão Regravar esta tela no conferir").
 *
 * Monta a gravação e a janelinha como o edicaoaovivo.mjs e cobra:
 *   [1] cada cartão tem "Regravar esta tela";
 *   [2] ele abre a gravação; o Marcar da janelinha troca A IMAGEM daquele
 *       passo, no mesmo lugar, com o mesmo título, e a gravação para sozinha;
 *   [3] nada além disso entra no documento, e a escolha da transcrição volta
 *       ao que era;
 *   [4] parar sem marcar não muda nada.
 */
import { chromium } from './_navegador.mjs';   // B122/B123: o que a mock recolhe, aberto
import http from 'http'; import fs from 'fs'; import path from 'path';
import { CHROME_WS } from './_caminhos.mjs';
import { garantirPortaLivre } from './_porta.mjs';

const PORTA = 8737;
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
const app = fs.readFileSync(RAIZ + '/app.html', 'utf8');

let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

await garantirPortaLivre(PORTA, 'edicaoaovivo.mjs');
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u.startsWith('/_vercel/')) { r.writeHead(200, {'Content-Type':'text/javascript'}); return r.end(''); }
  if (u === '/sw.js') { r.writeHead(200, {'Content-Type':'text/javascript'}); return r.end(''); }
  r.writeHead(200, { 'Content-Type':'text/html' }); r.end(app);
});
await new Promise(r => srv.listen(PORTA, r));

/* ---------------------------------------------------------------- [1] ----
   O que se pode afirmar sem abrir navegador: os rótulos das cinco línguas, e
   que nenhum deles é o rótulo de outro botão da mesma fita. */
console.log('\n[1] o botão existe nas cinco línguas, e não repete o rótulo de outro');
{
  const curtos = [...app.matchAll(/pipCurtoAnotar:'([^']*)'/g)].map(m => m[1]);
  ok('as cinco línguas têm o rótulo curto', curtos.length === 5, `achei ${curtos.length}`);
  const longos = [...app.matchAll(/pipAnotar:'([^']*)'/g)].map(m => m[1]);
  ok('e as cinco têm o rótulo inteiro', longos.length === 5, `achei ${longos.length}`);
  /* A colisão é POR IDIOMA: os rótulos curtos saem na mesma ordem em que os
     idiomas aparecem no arquivo, então a comparação é posição a posição. */
  const marcar = [...app.matchAll(/pipCurtoMarcar:'([^']*)'/g)].map(m => m[1]);
  const tela   = [...app.matchAll(/pipCurtoTela:'([^']*)'/g)].map(m => m[1]);
  const erro   = [...app.matchAll(/pipCurtoErro:'([^']*)'/g)].map(m => m[1]);
  const parar  = [...app.matchAll(/pipCurtoParar:'([^']*)'/g)].map(m => m[1]);
  let colisao = '';
  curtos.forEach((c, i) => {
    const vizinhos = [marcar[i], tela[i], erro[i], parar[i]];
    if (vizinhos.some(v => v && v.toLowerCase() === c.toLowerCase())) {
      colisao += `${c} (idioma ${i + 1}) `;
    }
  });
  ok('e nenhum é igual ao de marcar, tela, erro ou parar', !colisao, colisao);
  console.log('     ' + curtos.join(' · '));
}

/* ---- O NAVEGADOR DE TESTE NÃO TEM `documentPictureInPicture` ----
 *
 * Então ele é montado aqui — e montado de forma que o produto não perceba: o
 * pedido devolve uma janela DE VERDADE (a de um iframe), com documento próprio,
 * `close()` que dispara `pagehide` como a de verdade dispara, e `resizeTo` que
 * muda o tamanho. É a única forma de o arrasto ser um arrasto de mouse sobre a
 * figura, e não um evento fabricado que prova só que o `addEventListener`
 * existe.
 *
 * O tamanho PEDIDO fica guardado em `__pedido`: é ele que diz se a janela de
 * edição foi pedida maior que a fita, que é metade do recurso. */
const shimPip = () => {
  window.__pipPedidos = [];
  window.__pipResizes = [];
  /* ---- O `pagehide` CHEGA DEPOIS, COMO NO CHROME DE VERDADE ----
   *
   * Este remendo disparava o `pagehide` DENTRO do `close()`, na mesma linha.
   * No Chrome não é assim: fechar uma janela agenda o fechamento, e o
   * `pagehide` dela chega numa tarefa seguinte — depois de o produto já ter
   * pedido a janela nova e guardado a referência dela.
   *
   * Essa diferença escondeu um defeito por TRÊS builds. Os dois `pagehide` da
   * janelinha zeravam `pipWin` sem conferir de quem era o evento; com o
   * `pagehide` síncrono, o zero acontecia ANTES da troca e não fazia mal. No
   * Chrome ele chega DEPOIS e zera a referência da janela NOVA: o salvar passa
   * a não fechar nada, e o apontar deixa de abrir. Foi exatamente o que chegou
   * do campo, duas vezes, com esteira verde.
   *
   * A janela velha sai do seletor `#pipFake` na hora — para a régua achar a
   * nova — mas continua na tela até o `pagehide`, como a de verdade continua
   * no monitor até o sistema apagá-la. */
  window.__pipAtrasoPagehide = 80;
  window.fecharDeVerdade = (w, fr) => {
    if (fr.dataset.fechando) return;
    fr.dataset.fechando = '1';
    fr.id = 'pipFechando';
    setTimeout(() => {
      try { w.dispatchEvent(new Event('pagehide')); } catch (e) {}
      fr.remove();
    }, window.__pipAtrasoPagehide);
  };
  window.__pipOpcoes = [];
  window.__pipTeto = null;
  const dpip = {
    requestWindow: async (opcoes) => {
      const { width, height } = opcoes;
      window.__pipOpcoes.push(opcoes);
      /* ---- UM NAVEGADOR QUE RECUSA, e não um que obedece a tudo ----
         O Chrome tem teto próprio para janela de picture-in-picture, e recusar
         é um comportamento que o remendo precisa saber imitar: sem isso, o
         caminho em que a fita já foi fechada e a janela nova não abre nunca é
         exercitado — e é justamente onde a pessoa fica sem janelinha nenhuma no
         meio de uma gravação. */
      if (window.__pipTeto && (width > window.__pipTeto.w || height > window.__pipTeto.h)) {
        throw new Error('teto-do-navegador');
      }
      /* Pedir uma janela nova com outra aberta FECHA a outra — é o que o Chrome
         faz, e com o mesmo `pagehide` atrasado de um `close()`. A versão
         anterior deste remendo apagava o iframe velho em silêncio, sem
         `pagehide` nenhum: descrevia um navegador que não existe. */
      const velho = document.getElementById('pipFake');
      if (velho && velho.contentWindow) fecharDeVerdade(velho.contentWindow, velho);
      const fr = document.createElement('iframe');
      fr.id = 'pipFake';
      fr.style.cssText = 'position:fixed;right:0;bottom:0;z-index:2147483647;border:0;background:#0b0d11';
      /* O NAVEGADOR PODE DEVOLVER MENOS DO QUE FOI PEDIDO — é o que o Chrome
         faz quando restaura o tamanho que a pessoa deixou. `__pipEncolhe` deixa
         a régua reproduzir isso: sem ele o remendo obedece a tudo, e um remendo
         obediente nunca prova o caso em que o produto precisa avisar. */
      const enc = window.__pipEncolhe || 1;
      fr.style.width = Math.round(width * enc) + 'px';
      fr.style.height = Math.round(height * enc) + 'px';
      document.documentElement.appendChild(fr);
      const w = fr.contentWindow;
      w.document.open();
      w.document.write('<!doctype html><html><head></head><body></body></html>');
      w.document.close();
      window.__pipPedidos.push({ width, height });
      /* ---- SUMIR COM UM ELEMENTO, COMO UM DESENHO QUEBRADO FARIA ----
         O sintoma relatado foi um botão VISÍVEL que não fazia nada — e é isso
         que acontece quando a montagem estoura no meio: tudo dali para baixo
         nasce sem `onclick`, e a tela não diz nada. Um `getElementById` que
         devolve nulo para um id é a forma mais fiel de reproduzir isso sem
         pôr um gancho de teste dentro do produto. */
      if (window.__pipSemId) {
        const achar = w.document.getElementById.bind(w.document);
        w.document.getElementById = (id) => (id === window.__pipSemId ? null : achar(id));
      }
      w.close = () => fecharDeVerdade(w, fr);
      /* O NAVEGADOR DE VERDADE PODE IGNORAR O TAMANHO PEDIDO NA ABERTURA — o
         Chrome guarda o da janela de picture-in-picture por site e reabre no
         que a pessoa deixou. Por isso o produto manda um `resizeTo` depois de
         aberta, e por isso o remendo anota as chamadas: é o que a régua tem
         para afirmar que ele mandou, e com que números. */
      /* O `__pipEncolhe` vale AQUI TAMBÉM. Um navegador que restaura o tamanho
         lembrado na abertura costuma recusar o `resizeTo` junto — e um remendo
         que obedece ao segundo depois de desobedecer ao primeiro descreve um
         navegador que não existe. Foi o que fez a primeira versão deste bloco
         dar verde sobre nada. */
      /* ---- E O `resizeTo` EXIGE UM CLIQUE DENTRO DELA ----
         Medido no Chromium 141 de verdade, no Build 68: o `resizeTo` de uma
         janela de picture-in-picture é RECUSADO sem ativação do usuário
         naquela janela — "resizeTo() requires user activation". Este remendo
         obedecia sempre, e foi assim que a fita "encolhia até o conteúdo" em
         todas as esteiras e em nenhuma tela de verdade. Um clique do
         Playwright dentro da janela dá a ativação, como um clique de gente. */
      w.resizeTo = (a, b) => {
        if (!(w.navigator.userActivation && w.navigator.userActivation.isActive)) {
          window.__pipResizesRecusados = (window.__pipResizesRecusados || 0) + 1;
          throw new Error("Failed to execute 'resizeTo' on 'Window': resizeTo() requires user activation in document picture-in-picture");
        }
        const enc2 = window.__pipEncolhe || 1;
        fr.style.width = Math.round(a * enc2) + 'px';
        fr.style.height = Math.round(b * enc2) + 'px';
        window.__pipResizes.push({ w: a, h: b });
      };
      return w;
    },
  };
  Object.defineProperty(window, 'documentPictureInPicture', { value: dpip, configurable: true });
};

/* A TELA FALSA MUDA E DEPOIS FICA PARADA, e isso não é detalhe: o modelo de
   evidência guarda um quadro quando a tela MUDA e volta a parar (`parar: 1`),
   com piso de 1,5s entre quadros. Uma tela que pisca sem parar não produz
   quadro nenhum antes dos 10s da válvula — foi o que a primeira versão desta
   régua fez, e a linha de base saiu zero. Aí "não entrou quadro com o editor
   aberto" era verdade e não provava nada. */
const telaFalsa = () => {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 720;
  const g = c.getContext('2d'); let i = 0;
  setInterval(() => { i++;
    g.fillStyle = `hsl(${(i * 47) % 360} 70% ${28 + (i % 40)}%)`;
    g.fillRect(0, 0, 1280, 720);
    g.fillStyle = '#fff'; g.font = '140px sans-serif'; g.fillText(String(i), 60, 300);
  }, 2200);
  navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(12);
  navigator.mediaDevices.getUserMedia = async () => { throw new Error('sem mic'); };
};

const br = await chromium.launch({ executablePath: CHROME_WS,
  args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await br.newContext({ viewport: { width: 1280, height: 1000 } });
/* OS REMENDOS VÃO NO CONTEXTO, e não na primeira página: o bloco [9] abre uma
   SEGUNDA página, e ela precisa da mesma tela falsa e da mesma janelinha. Presos
   à primeira, a segunda subia sem tela para gravar e o teste morria com um
   tempo esgotado que não dizia nada sobre o produto. */
await ctx.route('**/rpc/*stamp_*', r => r.fulfill({ status: 200, headers: {'access-control-allow-origin':'*'}, body: 'null' }));
/* ---- A ÁREA DE TRANSFERÊNCIA, ESPIADA E NÃO SIMULADA ----
   O Chromium de teste não dá permissão de escrita na área de transferência sem
   gesto de confiança, e pedir permissão aqui testaria o Playwright e não o
   produto. Então `write` é substituído por um espião que GUARDA o que recebeu —
   os tipos, e o blob de verdade, resolvido da promessa. É o que permite afirmar
   o que foi copiado, e não só que alguém chamou a função.
   `__copiaFalha` faz o navegador recusar, como um sem foco faria. */
await ctx.addInitScript(() => {
  window.__copias = [];
  window.__copiaFalha = '';
  try {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        write: async (itens) => {
          if (window.__copiaFalha) throw new Error(window.__copiaFalha);
          const it = itens[0];
          const tipos = it.types.slice();
          const b = await it.getType(tipos[0]);
          const buf = new Uint8Array(await b.arrayBuffer());
          window.__copias.push({ tipos, bytes: buf.length,
            /* A assinatura do PNG: 89 50 4E 47. Afirmar sobre o TIPO declarado
               provaria só que alguém escreveu a string certa. */
            png: buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 });
          return true;
        },
        writeText: async () => true,
      },
    });
  } catch (e) {}
});
await ctx.addInitScript(shimPip);
await ctx.addInitScript(telaFalsa);
const pg = await ctx.newPage();
const erros = []; pg.on('pageerror', e => erros.push(e.message));
pg.on('dialog', d => d.accept());
/* A FITA, E NÃO A JANELA COMPLETA. É na fita que o rótulo curto aparece e é
   nela que a largura é apertada — e ela é o modo que este recurso tem de
   caber. Sem esta linha o teste rodava na janela completa e aprovava um rótulo
   que a fita nunca mostra. */
await pg.addInitScript(() => {
  try { localStorage.setItem('Walkstamp.janelinhaModo', 'min'); } catch (e) {}
});
await pg.goto(`http://localhost:${PORTA}/app.html?lang=pt`);
await pg.selectOption('#modelo', 'evidencia').catch(() => {});
await pg.locator('#semTr').check();
await pg.evaluate(() => window.__contagem(1));
await pg.locator('#rec').click();
await pg.waitForSelector('#recStop:visible', { timeout: 40000 });
await pg.waitForTimeout(1500);

const fita = () => pg.frameLocator('#pipFake');
console.log('\n[B139] regravar uma tela');
{
  const marcar = async () => { await fita().locator('#marcar').click(); await pg.waitForTimeout(2600); };
  await pg.waitForTimeout(2400); await marcar(); await marcar();
  await pg.locator('#recStop').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 2, null, { timeout: 30000 });
  await pg.waitForTimeout(1200);
  const antes = await pg.evaluate(() => {
    const q = window.__quadros(); const i = q.findIndex((f) => f.keep && f.manual);
    q[i].nota = 'Abrir o pedido'; q[i].detalhe = 'Cliquei em Pedidos.'; window.__alvo = q[i];
    return { n: q.length, dentro: q.filter((f) => f.keep).length, i, sig: String(q[i].sig), t: q[i].t };
  });
  await pg.evaluate(() => { document.getElementById('recTr').checked = true; window.__render && window.__render(); });
  await pg.evaluate(() => { const f = document.getElementById('tipoChips'); });
  await pg.evaluate(() => window.dispatchEvent(new Event('resize')));
  await pg.waitForTimeout(900);
  const bt = pg.locator(`#thumbs .regravar[data-i="${antes.i}"]`);
  ok('o cartão tem "Regravar esta tela"', (await bt.count()) === 1 && (await bt.getAttribute('title')) === 'Regravar esta tela');
  await bt.click({ force: true });
  await pg.waitForSelector('#recStop:visible', { timeout: 30000 });
  ok('abre a gravação', true);
  ok('sem transcrição nesta gravação', await pg.evaluate(() => document.getElementById('semTr').checked));
  await pg.waitForTimeout(2600);
  await fita().locator('#marcar').click();
  await pg.waitForFunction(() => !document.querySelector('#recStop:not([hidden])') || !document.querySelector('#recStop').offsetParent, null, { timeout: 20000 });
  await pg.waitForTimeout(1500);
  const depois = await pg.evaluate(() => { const q = window.__quadros(); return { n: q.length, dentro: q.filter((f) => f.keep).length,
    mesmo: q.indexOf(window.__alvo), sig: String(window.__alvo.sig), nota: window.__alvo.nota, det: window.__alvo.detalhe,
    reg: !!window.__alvo.regravada, t: window.__alvo.t, tr: document.getElementById('recTr').checked }; });
  ok('a gravação para sozinha depois do Marcar', await pg.locator('#recStop').isHidden());
  ok('a imagem do passo é a nova', depois.reg && depois.sig !== antes.sig, JSON.stringify({ a: antes.sig.slice(0, 20), d: depois.sig.slice(0, 20) }));
  ok('no mesmo lugar e no mesmo tempo do vídeo', depois.mesmo === antes.i && depois.t === antes.t);
  ok('com o mesmo título e o mesmo texto', depois.nota === 'Abrir o pedido' && depois.det === 'Cliquei em Pedidos.');
  ok('nada além disso entrou', depois.n === antes.n && depois.dentro === antes.dentro, JSON.stringify({ antes: antes.n, depois: depois.n }));
  ok('a transcrição volta ao que era', depois.tr);

  await pg.locator(`#thumbs .regravar[data-i="${antes.i}"]`).click({ force: true });
  await pg.waitForSelector('#recStop:visible', { timeout: 30000 });
  await pg.waitForTimeout(2600);
  await pg.locator('#recStop').click();
  await pg.waitForTimeout(2000);
  const fim = await pg.evaluate(() => ({ n: window.__quadros().length, sig: String(window.__alvo.sig) }));
  ok('parar sem marcar não muda nada', fim.n === antes.n && fim.sig === depois.sig, JSON.stringify(fim.n));
  ok('e avisa', /documento ficou como estava/.test(await pg.locator('body').innerText()));
  ok('sem erro de JS', erros.length === 0, erros[0]);
}
await br.close(); srv.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nRegravar uma tela (Build 139): tudo passou.');
process.exit(falhas ? 1 : 0);
