/* Medição, lista de aviso e a manchete nova.
   O que este teste protege, em ordem de gravidade se quebrar:
     1. o build offline continuar mudo;
     2. a medição continuar FORA — os marcos de uso saíram no Build 69 e a
        contagem de visitas da Vercel no Build 75, com a mudança para a
        HostGator. Desde então nenhuma página do site e nem a ferramenta
        carregam script de medição de audiência, e a política diz isso;
     3. a lista de aviso continuar FORA — ela saiu por decisão, e uma régua
        apagada junto com o recurso deixa o caminho livre para ele voltar. */
import { chromium } from './_navegador.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { criarProxy, exigirNext } from './proxy.mjs';
import { RAIZ_WS, CHROME_WS } from './_caminhos.mjs';
await exigirNext();

const ROOT = `${RAIZ_WS}/public`;
const T = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml',
  '.ico':'image/x-icon','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4','.webm':'video/webm','.vtt':'text/vtt'};
/* O site virou Next.js: as páginas não existem mais como arquivo em public/.
   O servidorzinho estático daqui virou um encaminhador para o Next — mesma
   porta, mesmas URLs no teste, e quem responde é o produto de verdade. */
const srv = criarProxy();
await new Promise(r => srv.listen(8877, r));

const br = await chromium.launch({ executablePath: CHROME_WS });
let falhas = 0;
/* Endereços de medição de audiência conhecidos. O da Vercel está aqui de
   propósito: ele existiu até o Build 74, e é o primeiro que voltaria. */
const MEDICAO = /_vercel\/insights|vitals\.vercel|googletagmanager|google-analytics|gtag\/js|plausible\.io|static\.hotjar|clarity\.ms|matomo|stats\.wp\.com|pixel\.wp\.com/;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };

/** Página com o Supabase e qualquer medição interceptados; devolve o que foi
    enviado. `medicao` junta todo pedido a endereço de medição de audiência
    conhecido — inclusive o da Vercel, que saiu no Build 75 e não pode voltar. */
async function pagina(url, opts = {}) {
  const ctx = await br.newContext();
  const pg = await ctx.newPage();
  const eventos = [], listas = [], medicao = [], scripts = [];
  const erros = []; pg.on('pageerror', e => erros.push(e.message));

  /* A PORTA DE SERVIÇO DA MEDIÇÃO. O produto passou a calar a medição quando a
     página vem de `localhost` ou de rede local — sem isso a esteira desta
     máquina entrava na base de produção como gente, e entrou: numa noite, 43
     marcos, dois deles em inglês, num funil que ninguém conseguia separar
     depois. Este arquivo é o único que precisa ver o envio ACONTECER, porque é
     ele que cobra o que vai dentro; por isso é o único que abre a porta.
     `opts.mudo` existe para o caso simétrico — provar que sem a porta aberta
     não sai nada. */
  if (!opts.mudo) await pg.addInitScript(() => { window.__medirDaqui = true; });
  if (opts.dnt) await pg.addInitScript(() => {
    Object.defineProperty(navigator, 'doNotTrack', { get: () => '1' });
  });
  if (opts.gpc) await pg.addInitScript(() => {
    Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true });
  });

  await pg.route('**/rpc/walkstamp_evento', r => {
    eventos.push(JSON.parse(r.request().postData() || '{}'));
    r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'null' });
  });
  await pg.route('**/rpc/walkstamp_interesse', r => {
    listas.push(JSON.parse(r.request().postData() || '{}'));
    r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*',
      'content-type': 'application/json' }, body: JSON.stringify(opts.resposta ?? 'ok') });
  });
  pg.on('request', r => { if (MEDICAO.test(r.url())) medicao.push(r.url()); });
  await pg.route('**/_vercel/insights/**', r => r.fulfill({ status: 200, body: '' }));
  // o modelo de transcrição nunca é baixado nestes testes
  await pg.route('**/@huggingface/transformers**', r => r.fulfill({ status: 200,
    headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' },
    body: 'export const env={backends:{onnx:{wasm:{}}}};export async function pipeline(){return async()=>({chunks:[]})}' }));

  await pg.goto(url);
  // o cenário de uso passou a ser obrigatório: sem ele o Gravar cobra a escolha
  if (!opts.site) await pg.selectOption('#modelo', 'ia').catch(() => {});
  await pg.waitForTimeout(500);
  scripts.push(...await pg.locator('script').evaluateAll(ss => ss.map(s => (s.src || '') + ' ' + s.textContent.slice(0, 200))));
  return { pg, ctx, eventos, listas, medicao, scripts, erros };
}

console.log('\n[M1] a ferramenta não manda marco nenhum — nem com a porta aberta');
{
  /* Até o Build 68 este bloco cobrava os três marcos anônimos (abriu, carregou
     vídeo, baixou saída) e o que ia dentro deles. No 69 a medição da
     ferramenta saiu inteira, junto com o servidor. O que se cobra agora é o
     silêncio — e com a porta de serviço ABERTA, que é o caso em que a versão
     antiga mandava: uma volta da medição apareceria aqui primeiro. */
  const { pg, ctx, eventos, medicao, scripts, erros } = await pagina('http://localhost:8877/app.html?lang=pt');
  const pedidos = [];
  pg.on('request', r => pedidos.push(r.url()));
  /* Até o Build 74 esta linha cobrava o contrário: que o snippet do Vercel
     carregasse. Ele saiu no Build 75, e a régua passou a cobrar a ausência. */
  ok('nenhum script de medição de audiência na ferramenta',
     !scripts.some(t => MEDICAO.test(t) || /window\.va\b/.test(t)),
     scripts.filter(t => MEDICAO.test(t) || /window\.va\b/.test(t))[0]);
  ok('e nenhum pedido de medição ao abrir', medicao.length === 0, medicao[0]);
  await pg.setInputFiles('#file', '/tmp/amostra.webm');
  await pg.waitForFunction(() => !document.getElementById('auto').disabled, null, { timeout: 20000 });
  await pg.selectOption('#mode', 'count'); await pg.fill('#count', '2');
  await pg.locator('#extract').click();
  await pg.waitForFunction(() => document.querySelectorAll('#thumbs figure').length >= 2,
                           null, { timeout: 40000 });
  await pg.locator('#json').click();
  await pg.waitForTimeout(800);
  ok('abrir, carregar e baixar não mandam marco nenhum', eventos.length === 0,
     eventos.length + ' enviados: ' + JSON.stringify(eventos).slice(0, 120));
  const nossos = pedidos.filter(u => /supabase|\/api\/|rpc\//.test(u));
  ok('e nenhum pedido a servidor nosso', nossos.length === 0, nossos.join(' | ').slice(0, 160));
  ok('nem de medição, depois de usar', medicao.length === 0, medicao[0]);
  ok('sem erro de JS', erros.length === 0, erros.join(' | ').slice(0, 160));
  await ctx.close();
}

console.log('\n[M2] o site não conta visitas: nenhuma página carrega script de medição');
{
  /* A CONTAGEM DE VISITAS SAIU NO BUILD 75. O site foi para um WordPress na
     HostGator e o Vercel Web Analytics deixou de existir — a política passou a
     dizer "não contamos visitas". Esta régua é o que impede a frase de virar
     mentira: se um script de medição voltar a alguma página, aparece aqui.
     O arquivo construído da ferramenta é conferido também, sem navegador. */
  for (const arq of [`${RAIZ_WS}/public/app.html`, `${RAIZ_WS}/dist/hostgator/app/index.html`]) {
    if (!fs.existsSync(arq)) { ok(`${path.relative(RAIZ_WS, arq)} existe`, false, 'rode python3 build.py'); continue; }
    const h = fs.readFileSync(arq, 'utf8');
    ok(`${path.relative(RAIZ_WS, arq)}: sem snippet de medição`,
       !/_vercel\/insights|window\.va=/.test(h) && !MEDICAO.test(h),
       (h.match(/_vercel\/insights|window\.va=/) || h.match(MEDICAO) || [''])[0]);
  }
  for (const rota of ['/?lang=pt', '/en?lang=en', '/es?lang=es', '/privacidade.html', '/ajuda']) {
    const { ctx, medicao, scripts, erros } = await pagina('http://localhost:8877' + rota, { mudo: true, site: true });
    const achado = scripts.filter(t => MEDICAO.test(t) || /window\.va\b/.test(t));
    ok(`${rota}: nenhum script de medição`, achado.length === 0, achado[0]);
    ok(`${rota}: e nenhum pedido de medição`, medicao.length === 0, medicao[0]);
    ok(`${rota}: sem erro de JS`, erros.length === 0, erros.join(' | ').slice(0, 160));
    await ctx.close();
  }
}

console.log('\n[M3] o arquivo offline é mudo');
{
  const off = fs.readFileSync(`${RAIZ_WS}/offline/walkstamp-offline.html`, 'utf8');
  ok('sem endereço do Supabase no arquivo', !/supabase/i.test(off));
  ok('sem snippet do Vercel no arquivo', !/_vercel\/insights/.test(off));

  const ctx = await br.newContext();
  const pg = await ctx.newPage();
  const externos = [];
  pg.on('request', r => { if (!r.url().startsWith('file:')) externos.push(r.url()); });
  const erros = []; pg.on('pageerror', e => erros.push(e.message));
  await pg.goto(`file://${RAIZ_WS}/offline/walkstamp-offline.html`);
  /* TRÊS SEGUNDOS, E NÃO NOVECENTOS MILISSEGUNDOS.
     A antecipação do modelo dispara num `setTimeout` de 1200 ms — quer dizer
     que esta régua media a janela ANTES do único pedido que ela existe para
     pegar, e passava verde enquanto o pacote "mudo" chamava o jsDelivr 1,7 s
     depois de abrir. Três segundos cobrem a antecipação com folga; medido, o
     pedido saía em 1,7 s. */
  await pg.waitForTimeout(3000);
  ok('abrindo o arquivo, nenhum pedido sai da máquina', externos.length === 0, externos.join(' | ').slice(0,160));
  ok('e ele funciona: a interface montou', await pg.locator('#drop').isVisible());
  ok('sem erro de JS', erros.length === 0, erros.join(' | ').slice(0, 160));
  await ctx.close();
}

console.log('\n[M4] a lista de aviso SAIU, e não volta sem alguém decidir');
{
  /* A RÉGUA VIROU DO AVESSO — 23/08, DEC-16 decidida.
   *
   * Ela cobrava que o formulário existisse. Ele já não existia em corpo de
   * página nenhum desde a rodada de preços: sobravam 76 linhas de JavaScript
   * morto servidas em toda página, um painel com uma aba que ninguém podia mais
   * alimentar, e este bloco reprovando com a frase "o formulário existe" — como
   * se o produto tivesse quebrado.
   *
   * A decisão foi: fica só o plano. Quem quer o produto vai ao checkout.
   *
   * Então esta régua passa a cobrar a AUSÊNCIA, que é o mesmo movimento que o
   * `paginas.mjs` já fez com o bloco de apoio: apagar a régua junto com o
   * recurso deixaria o caminho livre para ele voltar por descuido, e aí a
   * página de preços teria de novo duas portas competindo pela mesma pessoa.
   *
   * O que ela NÃO cobra: a tabela `walkstamp.interesse` e a aba do painel, que
   * continuam de pé guardando os leads que já entraram. Tirar a captura não é
   * apagar quem já se cadastrou. */
  const script = fs.readFileSync(`${RAIZ_WS}/public/support.js`, 'utf8');
  ok('o support.js não carrega mais o código da lista',
     !/listaForm|listaEmail|listaBtn/.test(script),
     (script.match(/lista[A-Za-z]+/g) || []).slice(0, 4).join(' '));
  ok('nem chama a função de interesse do banco',
     !/walkstamp_interesse/.test(script));

  /* E nenhuma página do site pede e-mail para uma lista de espera. A `/precos`
     hospedava o formulário e saiu no Build 71; a home é onde ele voltaria. */
  const { pg, ctx, erros } = await pagina('http://localhost:8877/?lang=pt');
  ok('a home não tem formulário de lista',
     (await pg.locator('#listaForm').count()) === 0,
     String(await pg.locator('#listaForm').count()));
  ok('e nenhum campo de e-mail de espera sobrou',
     (await pg.locator('#listaEmail').count()) === 0);
  ok('sem erro de JS', erros.length === 0, erros.join(' | ').slice(0, 160));
  await ctx.close();
}

console.log('\n[M6] a manchete nova, nos três idiomas');
{
  /* A MANCHETE MUDOU DE CATEGORIA, e esta lista mudou junto.
   *
   * "Você percorre a tela. Ele carimba cada passo." tem personalidade e não é
   * pesquisável: quem faz QA não lê ali "caso de teste", "evidência" nem
   * "planilha", e o lead abria dois produtos com o mesmo peso. A manchete passou
   * a dizer o trabalho — executar os casos e organizar a prova —, e "gravação
   * vira documento" virou o mecanismo, que é o que ele sempre foi.
   *
   * O que continua cobrado aqui: os 3.600 quadros (o número concreto que faz a
   * comparação ser memorizável) e os dois casos de uso, que desceram na
   * hierarquia mas não sumiram. E a voz antiga sobrevive como subtítulo mais
   * abaixo — o que esta lista NÃO cobra é ela na manchete. */
  const esperado = {
    /* O "roteiro de casos" saiu da manchete no Build 71, com a conta que o
       guardava. No lugar dele, o link que abre a ferramenta com o caso. */
    /* B92: o site virou da comunidade, e a manchete diz o uso principal —
       gravar os passos e entregar a evidência em PDF. Continuam cobrados os
       3.600 quadros e os casos de uso, que seguem na página. */
    /* B101: os casos viraram atalhos; os 3.600 quadros ficaram nas páginas dos casos. */
    '/':   ['Grave os passos da tela', 'evidência em PDF', 'projetos SAP', 'Evidência de teste', 'Contexto para IA'],
    '/en': ['Record the steps on screen', 'evidence as a PDF', 'SAP projects', 'Test evidence', 'Context for AI'],
    '/es': ['Graba los pasos de la pantalla', 'evidencia en PDF', 'proyectos SAP', 'Evidencia de prueba', 'Contexto para IA'],
  };
  for (const [rota, termos] of Object.entries(esperado)) {
    const ctx = await br.newContext(); const pg = await ctx.newPage();
    await pg.goto('http://localhost:8877' + rota + '?lang=' + (rota === '/' ? 'pt' : rota.slice(1)));
    const txt = await pg.locator('body').innerText();
    /* innerText devolve as etiquetas já em caixa alta (text-transform no CSS),
       então a comparação ignora caixa. */
    const baixo = txt.toLowerCase();
    for (const termo of termos) ok(`${rota}: "${termo}"`, baixo.includes(termo.toLowerCase()));
    ok(`${rota}: a frase que expira saiu da manchete`,
       !/não assistem vídeo|do not watch video|no ven vídeo/.test(await pg.locator('h1, .lead').first().innerText()));
    await ctx.close();
  }
}

console.log('\n[M7] a política de privacidade conta o que existe');
{
  /* Até o Build 70 ela contava os marcos de uso gravados no Supabase, a lista
     de aviso e o Do Not Track que eles respeitavam. Os marcos saíram no Build
     69 e o banco no 71. Até o Build 74 sobrava a contagem de visitas da
     Vercel, e esta régua cobrava que a política a nomeasse. No Build 75 ela
     saiu, com a mudança para a HostGator: a política tem de dizer que não
     contamos visitas, nomear a HostGator como hospedagem e não citar mais a
     Vercel nem a contagem que existia. */
  for (const [rota, termos] of Object.entries({
    '/privacidade.html':    ['Não contamos visitas', 'HostGator', 'WordPress'],
    '/en/privacidade.html': ['We do not count visits', 'HostGator', 'WordPress'],
    '/es/privacidade.html': ['No contamos visitas', 'HostGator', 'WordPress'],
  })) {
    const ctx = await br.newContext(); const pg = await ctx.newPage();
    await pg.goto('http://localhost:8877' + rota);
    const txt = await pg.locator('body').innerText();
    for (const t of termos) ok(`${rota}: "${t}"`, txt.includes(t));
    ok(`${rota}: não cita mais a Vercel`, !/Vercel/.test(txt), (txt.match(/.{0,40}Vercel.{0,40}/) || [''])[0]);
    ok(`${rota}: nem uma contagem de visitas como atual`,
       !/contagem agregada|aggregate count|recuento agregado|Web Analytics/i.test(txt));
    await ctx.close();
  }
}

await br.close(); srv.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nMedição: tudo passou.');
process.exit(falhas ? 1 : 0);
