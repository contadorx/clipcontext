/* A janelinha de controle: as duas que existem, e o tamanho delas.
 *
 * Ela fica POR CIMA da tela que está sendo gravada. Cada pixel dela é um pixel
 * a menos do trabalho que a pessoa está documentando — e ainda aparece nos
 * quadros capturados. Então o tamanho não é gosto: é o custo dela.
 *
 * ---- O QUE MUDOU NO BUILD 68, E POR QUE ESTA RÉGUA FOI REESCRITA ----
 *
 * Eram três janelas: a completa (uma pilha de 250×470), a fita (uma linha de
 * 560) e a mínima. O pedido: "são três telas, vamos racionalizar — na telinha
 * pequena coloque o botão parar, e faça uma junção entre a tela grande e a
 * tira, no menor formato possível". Ficaram duas, e as duas são a mesma fita:
 *
 *   - a JANELA: três fileiras estreitas — relógio, pausar, microfone, parar e
 *     o tamanho; marcar, mais tela, erro e apontar; e o passo do roteiro (ou a
 *     contagem de quadros) com a fileira de baixo inteira;
 *   - a MÍNIMA: ponto, marcar, apontar, parar e o tamanho.
 *
 * Esta régua media a completa em quatro blocos. A completa não existe mais, e
 * uma régua que mede um desenho que ninguém vê é verde sobre nada — os blocos
 * saíram, e o que eles cobravam e ainda vale (atalhos, nomes, desenhos, cores)
 * foi trazido para cá.
 *
 * ---- E O TAMANHO PASSOU A SER MEDIDO PELO PRODUTO, ANTES DE ABRIR ----
 *
 * A fita era pedida larga e encolhida por `resizeTo`. No Chromium 141 de
 * verdade o `resizeTo` de uma janela de picture-in-picture só é aceito logo
 * depois de um clique dentro dela: o encolher nunca funcionou na tela de
 * ninguém. Agora o produto monta a janela escondida na aba, mede, e pede já do
 * tamanho certo. Esta régua chama A MESMA função (`__medirJanelinha`) e depois
 * confere, num documento daquele tamanho, que nada fica para fora.
 *
 *   node testes/janelinha.mjs
 */
import { chromium } from 'playwright';
import fs from 'fs'; import http from 'http';

import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
const app = fs.readFileSync(`${RAIZ_WS}/public/app.html`, 'utf8');
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

/* O CSS e o corpo, tirados do arquivo gerado — não uma réplica escrita à mão. */
const css = app.slice(app.indexOf('const PIP_CSS = `') + 17).split('`;')[0];
ok('o CSS da janelinha foi encontrado', css.length > 400, String(css.length));
const corpoSrc = app.slice(app.indexOf('function corpoDaJanelinha()'));
const corpo = (corpoSrc.slice(0, corpoSrc.indexOf(';\n')).match(/'([^']*)'/g) || [])
  .map((x) => x.slice(1, -1)).join('');
ok('e o corpo também', /class="top"/.test(corpo) && /id="stop"/.test(corpo), corpo.slice(0, 60));

/* As reservas, para quando a medida falhar. Elas têm que caber no idioma mais
   comprido — senão a reserva é uma janela onde o alemão não cabe. */
const res = app.match(/const TAM_PIP = \{ w: (\d+), h: (\d+) \};/);
const resMin = app.match(/const TAM_PIP_MICRO = \{ w: (\d+), h: (\d+) \};/);
ok('a janela e a mínima declaram uma reserva', !!res && !!resMin,
   `${res && res.slice(1).join('×')}  ${resMin && resMin.slice(1).join('×')}`);
const [RW, RH] = res ? [+res[1], +res[2]] : [380, 104];
const [MW, MH] = resMin ? [+resMin[1], +resMin[2]] : [240, 52];

/* Os rótulos do DICIONÁRIO do app, em cada idioma: uma janela medida com
   palavras inventadas é uma janela de outro produto. */
const dic = (L, chave) => {
  const i = app.indexOf(`\n    ${L}: {`);
  if (i < 0) return '';
  const m = app.slice(i, i + 95000).match(new RegExp(chave + ":'([^']*)'"));
  return m ? m[1] : '';
};
/* id do botão → [chave curta, chave longa], como o `rotularPip` pinta. */
const ROTULOS = { marcar: ['pipCurtoMarcar', 'recMarkBtn'], maisTela: ['pipCurtoTela', 'recTelaBtn'],
                  erro: ['pipCurtoErro', 'recErroBtn'], anotar: ['pipCurtoAnotar', 'pipAnotar'],
                  pausa: ['pipCurtoPausa', 'recPauseBtn'], calar: ['pipCurtoCalar', 'micMudo'],
                  stop: ['pipCurtoParar', 'pipStop'] };
const IDIOMAS = ['pt', 'en', 'es', 'de', 'fr'];

/* O produto de verdade, para chamar a medida dele. */
const PORTA = 8886;
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u.startsWith('/_vercel/') || u === '/sw.js') {
    r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end('');
  }
  r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(app);
});
await new Promise((r) => srv.listen(PORTA, r));
const br = await chromium.launch({ executablePath: CHROME_WS });
const pApp = await br.newPage();
const erros = []; pApp.on('pageerror', (e) => erros.push(e.message));
const MEDIDA = {};
for (const L of IDIOMAS) {
  await pApp.goto(`http://localhost:${PORTA}/app.html?lang=${L}`);
  await pApp.waitForTimeout(150);
  MEDIDA[L] = await pApp.evaluate(() => window.__medirJanelinha
    ? { min: window.__medirJanelinha('min'), micro: window.__medirJanelinha('micro') } : null);
}

/* Um documento do tamanho que o produto pediria, com o corpo e o CSS dele, e
   os rótulos que ele pinta. */
const pg = await (await br.newContext({ viewport: { width: 400, height: 200 } })).newPage();
const montar = async (L, classe, tam) => {
  await pg.setViewportSize({ width: tam.w, height: tam.h });
  await pg.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head>` +
                      `<body>${corpo}</body></html>`);
  await pg.evaluate(({ classe, rot }) => {
    document.body.className = classe;
    for (const [id, [curto, longo]] of Object.entries(rot)) {
      const b = document.getElementById(id);
      if (b) { b.textContent = curto; b.setAttribute('aria-label', longo); b.title = longo; b.disabled = false; }
    }
    /* O MICROFONE ACESO: ele só existe para quem grava com microfone — que é
       o caso que este produto vende — e é a fileira dele que cresce. */
    document.getElementById('calar').classList.remove('hide');
    document.getElementById('rel').textContent = '12:34';
    document.getElementById('txt').textContent = '14 quadros · 3 marcados';
  }, { classe, rot: Object.fromEntries(Object.entries(ROTULOS)
         .map(([id, [c, l]]) => [id, [dic(L, c), dic(L, l)]])) });
  await pg.waitForTimeout(60);
};
/* O que fica para fora da janela — pela direita ou por baixo. */
const fora = () => pg.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => {
  const s = getComputedStyle(e);
  if (s.display === 'none' || e.getBoundingClientRect().width === 0) return false;
  const q = e.getBoundingClientRect();
  return q.right > innerWidth + 1 || q.bottom > innerHeight + 1;
}).map((e) => e.id || e.className || e.tagName));
/* A fileira de cada elemento: o CENTRO vertical arredondado. O topo não
   serve — o relógio é mais baixo que um botão e fica centrado na fileira, e
   pelo topo ele pareceria estar em outra. */
const fileiras = () => pg.evaluate(() => {
  const vis = (e) => e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
  const meio = (e) => { const q = e.getBoundingClientRect(); return Math.round(q.top + q.height / 2); };
  const f = {};
  for (const id of ['marcar', 'maisTela', 'erro', 'anotar', 'pausa', 'calar', 'stop', 'tam', 'txt', 'rot']) {
    const e = document.getElementById(id);
    f[id] = vis(e) ? meio(e) : null;
  }
  const t = document.querySelector('.top');
  f.relogio = vis(t) ? meio(t) : null;
  return f;
});
const mesma = (ys) => ys.every((y) => y != null && Math.abs(y - ys[0]) <= 4);

console.log('\n[1] o tamanho é medido pelo produto, antes de abrir');
{
  ok('a medida do produto responde nos cinco idiomas',
     IDIOMAS.every((L) => MEDIDA[L] && MEDIDA[L].min && MEDIDA[L].micro),
     JSON.stringify(MEDIDA).slice(0, 160));
  ok('o pedido usa a medida, e a reserva só se ela falhar',
     /medirJanelinha\(pipModo\(\)\) \|\|/.test(app));
  /* O ENCOLHER DEPOIS DE ABRIR SAIU, e não pode voltar: o Chrome recusa o
     `resizeTo` sem clique dentro da janelinha. Uma volta dele seria o mesmo
     verde sobre nada de antes. */
  ok('e ninguém mais tenta encolher a janela depois de aberta',
     !/function encolherFita/.test(app) && !/encolherFita\(\)/.test(app));
  /* Sobra UM `resizeTo`, o do editor: ele também é recusado pelo Chrome, mas
     é ele que agenda a medida do que veio para o diagnóstico. Um segundo —
     no roteiro, numa troca de idioma — seria a volta do encolher. */
  const resizes = (app.match(/\.resizeTo\(/g) || []).length;
  ok('nem crescer quando o roteiro chega: sobra só o do editor', resizes === 1, `${resizes} chamadas`);
}

console.log('\n[2] a janela: duas fileiras estreitas, nos cinco idiomas (B121)');
{
  /* TETOS, E NÃO LARGURAS EXATAS (Build 80). A régua escrevia a largura de
     cada idioma em pixels, medida com DejaVu Sans; numa máquina com outra
     fonte (Inter, aqui) ela reprovava sem nada estar errado, e uma régua que
     falha sempre ensina a ignorar a régua. O que importa para quem grava é
     que nada fique para fora e que a janela não CRESÇA sem ninguém decidir:
     os tetos abaixo são a fita do Build 80 (zoom de 1,2, botão de desfazer)
     com folga de fonte. Crescer além deles aparece aqui, com o idioma. */
  const TETO_L = 460, TETO_A = 150, PISO_L = 250;
  for (const L of IDIOMAS) {
    const tam = MEDIDA[L] && MEDIDA[L].min;
    if (!tam) { ok(`${L}: medida`, false, '(sem medida)'); continue; }
    await montar(L, 'min gravando', tam);
    const vaza = await fora();
    const f = await fileiras();
    const cabe = tam.w >= PISO_L && tam.w <= TETO_L && tam.h <= TETO_A;
    ok(`${L}: ${tam.w}×${tam.h}, e nada fica para fora`, cabe && vaza.length === 0,
       (cabe ? '' : `fora de ${PISO_L}–${TETO_L} × até ${TETO_A}; `) + (vaza.length ? 'para fora: ' + vaza.join(' ') : ''));
    if (L === 'pt' || L === 'de') {
      /* AS FILEIRAS DEPOIS DO RELATO "o passo na parte de baixo que sobra":
         os comandos da gravação junto do relógio, os gestos de captura no
         meio, e o passo (ou a contagem) com a fileira de baixo inteira. */
      /* B121 (mock-janelinha.html, aprovada em 03/12): DUAS fileiras. Em
         cima, o relógio, ONDE a pessoa está (a contagem ou o passo) e os
         comandos pequenos; embaixo, os gestos de captura. */
      const linha1 = ['relogio', 'txt', 'pausa', 'calar', 'stop', 'tam'].map((i) => f[i]);
      const linha2 = ['marcar', 'maisTela', 'erro', 'anotar'].map((i) => f[i]);
      ok(`  ${L}: relógio, contagem, pausar, microfone, parar e tamanho na primeira fileira`, mesma(linha1),
         JSON.stringify(f));
      ok(`  ${L}: marcar, mais tela, erro e apontar na segunda`, mesma(linha2) && linha2[0] > linha1[0]);
    }
  }
  /* A RESERVA tem que caber no idioma mais comprido, e ser estreita. */
  const maior = Math.max(...IDIOMAS.map((L) => (MEDIDA[L] && MEDIDA[L].min.w) || 0));
  const maisAlta = Math.max(...IDIOMAS.map((L) => (MEDIDA[L] && MEDIDA[L].min.h) || 0));
  ok('a reserva cobre o idioma mais largo', RW >= maior && RH >= maisAlta, `${RW}×${RH} para ${maior}×${maisAlta}`);
  /* "O MENOR FORMATO POSSÍVEL": duas fileiras (três só com a dica da
     primeira gravação). Passou do teto, alguém empilhou mais uma. */
  ok('e ela continua estreita, e não uma pilha', maisAlta <= TETO_A && maior <= TETO_L,
     `${maior}×${maisAlta}`);

  /* O DETALHE DOS COMANDOS, medido em português. */
  await montar('pt', 'min gravando', MEDIDA.pt.min);
  const baixo = await pg.evaluate(() => {
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    const cs = getComputedStyle(document.body);
    const icone = (id) => {
      const m = getComputedStyle(document.getElementById(id), '::before');
      return /svg/i.test(m.maskImage || m.webkitMaskImage || '');
    };
    return {
      tamNoCanto: Math.abs(innerWidth - parseFloat(cs.paddingRight) - r('tam').right) <= 2,
      pausaSoDesenho: parseFloat(getComputedStyle(document.getElementById('pausa')).fontSize) === 0 &&
                      r('pausa').width <= 34 * (parseFloat(getComputedStyle(document.body).zoom) || 1) && icone('pausa'),
      calarSoDesenho: parseFloat(getComputedStyle(document.getElementById('calar')).fontSize) === 0 &&
                      r('calar').width <= 34 * (parseFloat(getComputedStyle(document.body).zoom) || 1) && icone('calar'),
      pararDesenho: parseFloat(getComputedStyle(document.getElementById('stop')).fontSize) === 0 && icone('stop') &&
                    (document.getElementById('stop').getAttribute('aria-label') || '').length > 2,
      marcarAzul: getComputedStyle(document.getElementById('marcar')).backgroundColor === 'rgb(10, 110, 209)',
      alvos: ['marcar', 'maisTela', 'erro', 'anotar', 'pausa', 'calar', 'stop', 'tam']
        .every((i) => r(i).width >= 28 && r(i).height >= 28),
    };
  });
  ok('o tamanho fecha a fileira de cima, no canto direito', baixo.tamNoCanto);
  ok('pausar e microfone são só desenho, como o pedido', baixo.pausaSoDesenho && baixo.calarSoDesenho,
     JSON.stringify(baixo));
  /* B121: o parar vira desenho, com o nome para o leitor de tela, e o
     irreversível é guardado por CONFIRMAÇÃO no próprio botão ("Parar?"). */
  ok('o parar é desenho, com nome para o leitor de tela', baixo.pararDesenho, JSON.stringify(baixo));
  ok('e pede confirmação: o texto dela existe nos cinco idiomas, e o produto o usa',
     IDIOMAS.every((L) => dic(L, 'pipPararConf').length > 2) && /pipFrames\.textContent = t\('pipPararConf'\)/.test(app));
  ok('marcar é o principal, no azul do app', baixo.marcarAzul);
  ok('e todo alvo se acerta sem mirar', baixo.alvos);
  ok('o medidor de som e a caixa de anotação ficaram de fora, como escolhido',
     await pg.evaluate(() => ['.vus', '.notaCx'].every((s) => getComputedStyle(document.querySelector(s)).display === 'none')));
  ok('e o botão escondido está mesmo escondido',
     await pg.evaluate(() => {
       const c = document.getElementById('calar');
       c.classList.add('hide');
       const escondido = c.offsetParent === null;
       c.classList.remove('hide');
       return escondido;
     }));
}

console.log('\n[3] com roteiro colado: o passo entra na primeira fileira, na mesma altura');
{
  /* O roteiro não muda o tamanho: o passo mora na primeira fileira, no lugar
     da contagem de quadros. Medido no pior caso que ele aceita — uma frase
     inteira —, ele corta com reticências e não empurra nada. */
  for (const L of ['pt', 'de']) {
    await montar(L, 'min gravando comRoteiro', MEDIDA[L].min);
    await pg.evaluate(() => {
      document.getElementById('rot').classList.remove('hide');
      document.getElementById('rotN').textContent = '3/12';
      document.getElementById('rotT').textContent =
        'Abrir a ME21N e conferir se o campo de centro de custo aceita o valor colado da planilha anterior';
    });
    const vaza = await fora();
    const r = await pg.evaluate(() => {
      const t = document.getElementById('rotT'), rot = document.getElementById('rot');
      const m = document.getElementById('marcar').getBoundingClientRect();
      const q = rot.getBoundingClientRect();
      return { corta: t.scrollWidth > t.clientWidth,
               emCima: q.bottom <= m.top + 1,
               largura: Math.round(q.width), janela: innerWidth,
               contagem: getComputedStyle(document.getElementById('txt')).display };
    });
    ok(`${L}: nada fica para fora, com o passo mais comprido`, vaza.length === 0, vaza.join(' '));
    /* A FILEIRA DE BAIXO INTEIRA: era o pedido, e é o que dá ao passo o
       triplo do texto que caberia no vão ao lado do parar. */
    /* B121: o passo sobe para a primeira fileira, ao lado do relógio, no
       lugar da contagem; corta com reticências e não empurra nada. */
    ok(`  ${L}: o passo fica em cima, ao lado do relógio, e corta com reticências`,
       r.emCima && r.corta, JSON.stringify(r));
    ok(`  ${L}: e a contagem de quadros sai, para o passo ter o lugar`, r.contagem === 'none');
  }
}

console.log('\n[4] a mínima: ponto, marcar (com o nome), apontar, pausar, parar e o tamanho');
{
  /* O PEDIDO, em dois tempos: "uma janela muito minúscula, com somente o
     botão marcar" (Build 67) e "na telinha pequena coloque o botão parar"
     (Build 68). */
  ok('o botão de tamanho alterna entre as duas, e só entre elas',
     /min:\s+\['micro', 'pipVirarMinima'\]/.test(app) &&
     /micro: \['min',\s+'pipVirarJanela'\]/.test(app) && !/completa: \[/.test(app));
  ok('quem tinha guardado a completa ou a fita abre na janela',
     /localStorage\.getItem\(PIP_MODO_CHAVE\) === 'micro' \? 'micro' : 'min'/.test(app));
  ok('a mínima abre com a classe dela', /d\.body\.classList\.add\('micro'\)/.test(app));
  const larguras = {};
  for (const L of IDIOMAS) {
    const tam = MEDIDA[L].micro;
    larguras[L] = tam.w;
    await montar(L, 'min micro gravando', tam);
    const r = await pg.evaluate(() => {
      const vis = (id) => { const e = document.getElementById(id);
        return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; };
      const ve = {}; for (const i of ['marcar', 'anotar', 'stop', 'tam', 'maisTela', 'erro', 'pausa', 'calar', 'rel', 'txt']) ve[i] = vis(i);
      const icone = (id) => { const m = getComputedStyle(document.getElementById(id), '::before');
                              return /url\(/.test(m.maskImage || m.webkitMaskImage || ''); };
      const q = (id) => document.getElementById(id).getBoundingClientRect();
      return { ve, icones: icone('marcar') && icone('anotar') && icone('stop'),
               nomes: ['marcar', 'anotar', 'stop'].every((i) =>
                 (document.getElementById(i).getAttribute('aria-label') || '').length > 2 &&
                 (document.getElementById(i).textContent || '').trim().length > 0),
               marcarPalavra: parseFloat(getComputedStyle(document.getElementById('marcar')).fontSize) >= 11,
               pararLonge: q('stop').left - q('marcar').right > 40,
               ponto: getComputedStyle(document.querySelector('.dot')).animationName };
    });
    const vaza = await fora();
    if (L === 'pt') {
      /* B87 (11): o PAUSAR voltou, só desenho — sem ele a mínima não pausava. */
      ok('na tela ficam marcar, apontar, PAUSAR, PARAR e o tamanho — e só eles',
         r.ve.marcar && r.ve.anotar && r.ve.pausa && r.ve.stop && r.ve.tam &&
         !r.ve.maisTela && !r.ve.erro && !r.ve.calar && !r.ve.rel && !r.ve.txt,
         JSON.stringify(r.ve));
      ok('  e o ponto, que pisca', r.ponto === 'pulsa', r.ponto);
      ok('os três têm desenho, e o nome para o leitor de tela', r.icones && r.nomes);
      /* B121: na mínima o Marcar mostra a palavra (quem chega não lê um ícone sozinho). */
      ok('e o marcar mostra a palavra', r.marcarPalavra);
      ok('o parar fica longe do marcar, que se aperta quarenta vezes', r.pararLonge);
    }
    ok(`  ${L}: ${tam.w}×${tam.h}, e nada fica para fora`, vaza.length === 0, vaza.join(' '));
  }
  const ls = Object.values(larguras);
  /* B121: com o Marcar escrito, a largura muda com o idioma; o que se cobra
     é que ela continue pequena e que a reserva cubra o idioma mais largo. O
     mínimo do Chrome (240×52, Chromium 141) continua sendo o piso. */
  ok('a mínima continua pequena em todo idioma', Math.max(...ls) <= 300, JSON.stringify(larguras));
  ok('a reserva da mínima cobre a medida, e não fica abaixo do mínimo do Chrome',
     MW >= 240 && MH === 52 && Math.max(...ls) <= MW, `${MW}×${MH} para ${Math.max(...ls)}`);

  /* ANTES DE GRAVAR: a frase volta, os botões saem, o ponto para e fica cinza. */
  await montar('pt', 'min micro', { w: MW, h: MH });
  const antes = await pg.evaluate(() => {
    const t = document.getElementById('txt'); t.textContent = 'Preparando…';
    const vis = (id) => getComputedStyle(document.getElementById(id)).display !== 'none';
    const d = getComputedStyle(document.querySelector('.dot'));
    return { texto: vis('txt'), larg: Math.round(t.getBoundingClientRect().width),
             marcar: vis('marcar'), anotar: vis('anotar'), stop: vis('stop'),
             pisca: d.animationName, cor: d.backgroundColor };
  });
  ok('antes de gravar, a frase aparece e tem onde caber', antes.texto && antes.larg >= 120, `${antes.larg}px`);
  ok('  e os botões apagados saem da frente', !antes.marcar && !antes.anotar && !antes.stop);
  ok('  e o ponto fica parado e cinza', antes.pisca === 'none' && !/239, 132, 132/.test(antes.cor));

  /* O desenho do tamanho diz para onde ele leva: da janela, encolher; da
     mínima, crescer. */
  const setas = await pg.evaluate(() => {
    const m = () => { const s2 = getComputedStyle(document.getElementById('tam'), '::before');
                      return s2.maskImage || s2.webkitMaskImage; };
    document.body.className = 'min gravando'; const jan = m();
    document.body.className = 'min micro gravando'; const mic = m();
    return { jan, mic };
  });
  ok('o desenho do tamanho: encolher na janela, crescer na mínima',
     setas.jan !== setas.mic && /url\(/.test(setas.mic));
}

console.log('\n[5] contando: o número aparece, grande, e o parar continua');
{
  for (const [modo, classe, tam, px] of [['janela', 'min contando', MEDIDA.pt.min, 24],
                                         ['mínima', 'min micro contando', MEDIDA.pt.micro, 20]]) {
    await montar('pt', classe, tam);
    const r = await pg.evaluate(() => {
      const t = document.getElementById('txt'); t.textContent = '3'; t.classList.add('contando');
      const vis = (s) => { const e = document.querySelector(s);
        return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; };
      const st = getComputedStyle(document.getElementById('stop'), '::before');
      return { numero: vis('#txt'), px: parseFloat(getComputedStyle(t).fontSize),
               parar: vis('#stop'), desenhoDoParar: st.display !== 'none',
               escondidos: ['#marcar', '#anotar', '#pausa', '.top'].filter(vis) };
    });
    const vaza = await fora();
    ok(`${modo}: o número aparece, com ${px}px ou mais`, r.numero && r.px >= px, `${r.px}px`);
    ok(`  ${modo}: o parar vale desde o primeiro segundo`, r.parar);
    ok(`  ${modo}: o resto sai`, r.escondidos.length === 0, r.escondidos.join(' '));
    ok(`  ${modo}: e nada fica para fora`, vaza.length === 0, vaza.join(' '));
    if (modo === 'mínima') {
      /* Na mínima o parar é só desenho, e a regra da contagem escondia o
         desenho dele: sobrava um quadrado vermelho vazio. */
      ok('  mínima: o parar mostra o desenho dele na contagem', r.desenhoDoParar);
    }
  }
}

console.log('\n[5b] a ordem do teclado é a ordem da tela (B87, item 22)');
{
  await montar('pt', 'min gravando', MEDIDA.pt.min);
  const o = await pg.evaluate(() => {
    const ids = ['pausa', 'stop', 'tam', 'marcar', 'maisTela', 'erro', 'anotar', 'desfazer'];
    const dom = [...document.querySelectorAll('button')].map((b) => b.id).filter((i) => ids.includes(i));
    const vis = ids.map((i) => { const r = document.getElementById(i).getBoundingClientRect();
                                 return { i, y: Math.round(r.top / 10), x: r.left }; })
                   .sort((a, b) => a.y - b.y || a.x - b.x).map((v) => v.i);
    return { dom: dom.join(), vis: vis.join() };
  });
  ok('o Tab percorre os botões na ordem em que o olho os lê', o.dom === o.vis, `${o.dom}  ×  ${o.vis}`);
  await montar('pt', 'min micro gravando pausado', MEDIDA.pt.micro);
  const pz = await pg.evaluate(() => {
    const d = getComputedStyle(document.querySelector('.dot'));
    return { cor: d.backgroundColor, anima: d.animationName };
  });
  ok('pausado, o ponto fica amarelo e parado', /216, 189, 99/.test(pz.cor) && pz.anima === 'none', JSON.stringify(pz));
  await montar('pt', 'min gravando comRoteiro pausado', MEDIDA.pt.min);
  const rt = await pg.evaluate(() => getComputedStyle(document.getElementById('txt')).display);
  ok('com roteiro, a pausa continua escrita (B87, item 25)', rt !== 'none', rt);
}

console.log('\n[6] a hierarquia dos botões, que é lida de relance');
{
  await montar('pt', 'min gravando', MEDIDA.pt.min);
  const b = await pg.evaluate(() => {
    const g = (id) => { const e = document.getElementById(id), cs = getComputedStyle(e);
      return { fundo: cs.backgroundColor, cor: cs.color }; };
    return { marcar: g('marcar'), maisTela: g('maisTela'), anotar: g('anotar'),
             erro: g('erro'), stop: g('stop'), pausa: g('pausa') };
  });
  /* MARCAR É O ACESO: entre botões iguais, o que se aperta quarenta vezes é
     achado sem procurar. Mais tela e apontar são da família, e mais claros. */
  /* B121: o azul é o do app (#0a6ed1), e não mais o lilás. */
  const azul = (c) => { const m = (c.match(/\d+/g) || []).map(Number); return m.length >= 3 && m[0] < 60 && m[1] >= 95 && m[1] <= 135 && m[2] >= 195; };
  ok('marcar é o azul cheio', azul(b.marcar.fundo), b.marcar.fundo);
  ok('mais tela e apontar ficam neutros, sem competir com o marcar',
     b.maisTela.fundo !== b.marcar.fundo && b.anotar.fundo !== b.marcar.fundo && !azul(b.maisTela.fundo), b.maisTela.fundo);
  const vermelho = (c) => { const m = c.match(/\d+/g) || []; return +m[0] > 170 && +m[1] < 80 && +m[2] < 80; };
  /* B87 (23): o erro é um marcador, o parar é o irreversível. Eram o mesmo
     vermelho cheio; agora o vermelho cheio é só do parar, e o erro é da
     família pelo contorno e pelo texto. */
  /* B121: o parar é desenho vermelho; o vermelho CHEIO é a confirmação. */
  const vermelhoClaro = (c) => { const m = (c.match(/\d+/g) || []).map(Number); return m[0] > 200 && m[1] < 160 && m[2] < 150; };
  ok('parar é o desenho vermelho', vermelhoClaro(b.stop.cor), b.stop.cor);
  ok('e o vermelho cheio fica para a confirmação', await pg.evaluate(() => {
    const e = document.getElementById('stop'); e.classList.add('conf');
    const f = getComputedStyle(e).backgroundColor; e.classList.remove('conf');
    const m = f.match(/\d+/g).map(Number); return m[0] > 170 && m[1] < 80 && m[2] < 80; }));
  ok('erro é da família vermelha, mas sem o fundo cheio',
     !vermelho(b.erro.fundo) && /255, 180, 171|255, 179, 179|239, 132, 132/.test(b.erro.cor + b.erro.fundo), `${b.erro.fundo} / ${b.erro.cor}`);
  ok('e o pausar fica fora das duas famílias', !azul(b.pausa.fundo) && !vermelho(b.pausa.fundo), b.pausa.fundo);
  /* O desenho vem da cor do próprio texto: pausado, ele fica vermelho junto. */
  ok('o desenho toma a cor do texto do botão',
     await pg.evaluate(() => {
       const e = document.getElementById('pausa');
       const c1 = getComputedStyle(e, '::before').backgroundColor;
       e.classList.add('off');
       const c2 = getComputedStyle(e, '::before').backgroundColor;
       e.classList.remove('off');
       return c1 !== c2;
     }));
  /* Pausado ele oferece o oposto, e o desenho vira a seta — o nome também
     virou "Retomar". Duas barras num botão que retoma mentem. */
  ok('pausado, o desenho vira a seta de retomar',
     await pg.evaluate(() => {
       const e = document.getElementById('pausa');
       const antes = getComputedStyle(e, '::before').maskImage;
       e.classList.add('off');
       const depois = getComputedStyle(e, '::before').maskImage;
       e.classList.remove('off');
       return antes !== depois;
     }));
}

console.log('\n[7] a palavra curta é para os olhos; o nome é a frase inteira');
{
  /* ---- OS ATALHOS DA JANELINHA ----
     Atalho global não existe para uma página — sem foco, o navegador não
     entrega tecla. Mas a janelinha É uma janela, recebe foco com um clique e
     fica sempre por cima: a partir daí a mão fica no teclado em vez de mirar
     um alvo de 32px quarenta vezes por sessão. */
  ok('a janelinha escuta o teclado', /pipWin\.document\.addEventListener\('keydown'/.test(app));
  ok('e ignora quem está digitando num campo',
     /alvo\.tagName === 'INPUT' \|\| alvo\.tagName === 'TEXTAREA'/.test(app));
  for (const [letra, alvo] of [["'m'", 'pipMarcar'], ["'t'", 'pipTela'], ["'p'", 'pipPausa'],
                               ["'s'", 'pipFrames'], ["'e'", 'pipErro'], ["'a'", 'pipAnotar']]) {
    ok(`  ${letra} aciona ${alvo}`,
       new RegExp("k === " + letra + "\\) apertar\\(" + alvo).test(app));
  }
  ok('e o m da aba continua sendo o mesmo gesto', /k === 'm' && liveOn/.test(app));
  ok('a letra aparece no nome do botão, senão ninguém a descobre',
     /btn\.title = longo \+ \(letra \? '  \(' \+ letra \+ '\)' : ''\)/.test(app));
  ok('os botões são rotulados por uma função só', /function rotularPip\(btn, chaveLonga, chaveCurta\)/.test(app));
  ok('o texto visível é sempre o curto: as duas janelas são fita', /btn\.textContent = curto;/.test(app));
  ok('e o nome acessível é sempre a frase inteira, sem a letra',
     /btn\.setAttribute\('aria-label', longo\)/.test(app) && /btn\.title = longo \+/.test(app));
  ok('o botão de tamanho tem nome, porque ele é só desenho',
     /btn\.setAttribute\('aria-label', t\(vira\)\)/.test(app) &&
     /const vira = CICLO_PIP\[pipModo\(\)\]\[1\]/.test(app));
  /* OS NOMES NASCEM COM A JANELA: antes de gravar ela já tem o tamanho dos
     botões rotulados, e um botão vazio ali é uma pílula sem palavra. */
  ok('e os nomes são pintados na abertura, e não só gravando',
     /rotularPip\(pipMarcar, 'recMarkBtn', 'pipCurtoMarcar'\);\n\s+rotularPip\(d\.getElementById\('erro'\)/.test(app));
  for (const chave of ['pipCurtoMarcar', 'pipCurtoTela', 'pipCurtoParar', 'pipCurtoErro',
                       'pipCurtoAnotar', 'pipCurtoPausa', 'pipVirarJanela', 'pipVirarMinima']) {
    const n = (app.match(new RegExp(chave + ":'", 'g')) || []).length;
    ok(`  ${chave}: existe nos cinco idiomas`, n === 5, n === 5 ? '' : String(n));
  }
  ok('e os nomes dos tamanhos que acabaram não sobraram',
     !/pipVirarFita:|pipVirarCompleta:/.test(app));
}

console.log('\n[8] o nome do segundo botão, nos cinco idiomas');
{
  /* "Mais uma tela deste passo" virou "Tela adicional a este passo", e no
     Build 77 (A16) virou a frase que diz o que o botão FAZ — e o que não faz:
     não abre passo novo. Um nome que muda em um idioma só é a forma mais
     barata de o produto passar a dizer duas coisas diferentes. */
  const ESPERADO = {
    pt: 'Mais uma tela no mesmo passo (não abre passo novo)',
    en: 'One more screen in the same step (does not start a new step)',
    es: 'Una pantalla más en el mismo paso (no abre un paso nuevo)',
    de: 'Noch ein Bildschirm im selben Schritt (kein neuer Schritt)',
    fr: 'Un écran de plus dans la même étape (sans nouvelle étape)',
  };
  for (const [L, txt] of Object.entries(ESPERADO)) {
    const achou = app.includes(`recTelaBtn:'${txt}'`);
    ok(`${L}: ${txt}`, achou, achou ? '' : '(não achei)');
  }
  ok('e o nome anterior não sobrou em lugar nenhum',
     !/recTelaBtn:'(Tela adicional|Additional screen|Pantalla adicional|Zusätzlicher Bildschirm|Écran supplémentaire)/
       .test(app));
}

console.log('\n[9] nenhum erro de página ao medir');
ok('sem erro de página', erros.length === 0, erros.slice(0, 2).join(' | '));

await br.close(); srv.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nJanelinha de controle: tudo passou.');
process.exit(falhas ? 1 : 0);
