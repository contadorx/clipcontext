  /* ================= transcrição automática ================= */
  const st = (m, c) => { $('astatus').innerHTML = c ? `<span class="${c}">${m}</span>` : m; };

  /* ---- A LINHA DE ESTADO, EM CINCO PARTES ----

     `st()` escreve uma frase. Isto escreve as partes com nome: ETAPA (o que
     está acontecendo), PROGRESSO (quanto já foi) e PREVISÃO (quanto falta) no
     `#astatus`, MOTOR na gaveta logo abaixo, e a AÇÃO no botão de parar, que é
     o `#cancel` de sempre.

     Continua sendo UM elemento com o texto inteiro dentro: a faixa fixa lê o
     `textContent` do `#astatus` para se descrever, e um segundo lugar com a
     mesma frase seria uma segunda verdade para manter — este projeto já sabe o
     preço disso. */
  function stTr(pct, feitos, total, restaSeg){
    const partes = [`<span class="trEtapa">${esc(t('trEtapaFala'))}</span>`,
                    `<span class="trPct">${esc(t('trPct', pct.toFixed(0)))}</span>`];
    if (restaSeg) partes.push(`<span class="trEta">${esc(t('trFalta', duracao(restaSeg)))}</span>`);
    /* B140: antes de o ritmo ser medido, dizer que a conta está sendo feita —
       uma linha sem previsão nenhuma parece espera sem fim. */
    else if (pct < 100) partes.push(`<span class="trEta">${esc(t('trCalculando'))}</span>`);
    /* Separador de verdade entre as partes, e não margem de CSS: quem lê o
       `textContent` — a faixa fixa, e um leitor de tela que caia aqui — tem de
       receber três fatos separados, e não uma palavra só. */
    $('astatus').innerHTML = partes.join('<span class="trSep"> · </span>');
    pintarMotorTr(feitos, total);
  }

  /* O MOTOR, RECOLHIDO. É a resposta para "por que está demorando" — uma
     pergunta que se faz uma vez, e não a cada olhada na tela. A gaveta guarda
     o que a pessoa escolheu: quem abriu quer acompanhar, e fechá-la a cada
     trecho seria arrancar da mão dela o que ela acabou de abrir. */
  let motorAberto = false;
  function pintarMotorTr(feitos, total){
    const linha = $('trMotorLinha'); if (!linha) return;
    linha.classList.remove('hide');
    $('trMotorBtn').textContent = t('trMotorVer');
    $('trMotorBtn').setAttribute('aria-expanded', motorAberto ? 'true' : 'false');
    const naPlaca = !!($('gpu') && $('gpu').checked);
    const modelo = ($('model') && $('model').selectedOptions[0]
                    && $('model').selectedOptions[0].textContent.trim()) || '';
    $('trMotorCx').textContent =
      t('trMotorLinha', t(naPlaca ? 'trMotorGpu' : 'trMotorCpu'), modelo, feitos, total);
    $('trMotorCx').classList.toggle('hide', !motorAberto);
  }
  function esconderMotorTr(){
    if ($('trMotorLinha')) $('trMotorLinha').classList.add('hide');
  }
  if ($('trMotorBtn')) $('trMotorBtn').onclick = () => {
    motorAberto = !motorAberto;
    $('trMotorBtn').setAttribute('aria-expanded', motorAberto ? 'true' : 'false');
    $('trMotorCx').classList.toggle('hide', !motorAberto);
  };

  /* ---- O QUE O LEITOR DE TELA OUVE, E O QUE ELE NÃO OUVE ----

     `#astatus` não é região viva de propósito: ele muda a cada trecho, e um
     leitor lendo "47%… 48%… 49%" em voz alta durante quarenta minutos não
     informa — atropela o que a pessoa está fazendo em outro lugar da tela.

     Esta função é o único canal falado da transcrição, e ela só recebe quatro
     classes de notícia: começou, mudou de verdade (troca de modo, pedido de
     parada, cada quarto do caminho), deu erro, acabou. E ela nunca repete a
     mesma frase: um `role="status"` reescrito com o mesmo texto é anunciado de
     novo em alguns leitores, e "transcrição em 50%" duas vezes seguidas soa
     como se algo tivesse acontecido. */
  let ultimaFalada = '';
  function dizerFala(txt){
    const el = $('trFala'); if (!el || !txt || txt === ultimaFalada) return;
    ultimaFalada = txt;
    el.textContent = txt;
  }
  /* Os quartos do caminho, e só eles. `quartoDito` volta a zero a cada
     transcrição para que a segunda também seja anunciada. */
  let quartoDito = 0;
  function dizerProgresso(pct){
    const q = Math.floor(pct / 25);
    if (q <= quartoDito || q >= 4) return;
    quartoDito = q;
    dizerFala(t('trDizMeio', String(q * 25)));
  }

  /* ---- o relógio da espera cega ----

     A barra listrada diz "estou trabalhando". Ela NÃO diz há quanto tempo, e é
     essa a pergunta de quem está esperando: montar o modelo de voz leva de
     quinze a sessenta segundos numa máquina comum, sem nenhum sinal de vida no
     meio, e uma tela parada por quarenta segundos é indistinguível de uma tela
     travada. O segundo que passa é a prova de que não travou.

     E ele SAI DE CIMA de quem chegar depois: o progresso do download escreve na
     mesma linha, e dois donos para a mesma frase seria a briga de sempre. Se o
     texto na tela deixou de ser o que este relógio escreveu, ele para sozinho —
     quem escreveu por último manda. */
  let tiqueEspera = null, ultimaEspera = '';
  function esperando(base){
    pararEspera();
    const t0 = performance.now();
    const pinta = () => {
      if (ultimaEspera && $('astatus').innerHTML !== ultimaEspera) return pararEspera();
      const s = Math.round((performance.now() - t0) / 1000);
      st(base + (s >= 2 ? ' ' + t('esperaSeg', s) : ''));
      ultimaEspera = $('astatus').innerHTML;
    };
    pinta();
    tiqueEspera = setInterval(pinta, 1000);
  }
  function pararEspera(){
    if (tiqueEspera) { clearInterval(tiqueEspera); tiqueEspera = null; }
    ultimaEspera = '';
  }
  /* Três estados, e o mesmo vocabulário do `progRec` do passo 1 — antes esta
     função tinha só dois, e o que faltava era justamente o do meio:

       prog(null) — some;
       prog('?')  — aparece LISTRADA, andando. É o "estou trabalhando e ainda
                    não sei quanto falta". Antes este caso virava `0%` escrito
                    na tela, e ficava lá parado por quase um minuto enquanto o
                    modelo montava — a pior das três respostas possíveis, porque
                    parece travado, e não desconhecido. A diferença entre "não
                    sei" e "zero" é a diferença entre esperar e recarregar a
                    página, que neste produto significa perder o trabalho;
       prog(37)   — aparece com 37% de largura. */
  const prog = p => {
    const w = $('abarWrap'), b = $('abar'); if (!w || !b) return;
    if (p == null) { w.classList.add('hide'); w.classList.remove('indef'); return; }
    w.classList.remove('hide');
    w.classList.toggle('indef', p === '?');
    if (p !== '?') b.style.width = Math.max(0, Math.min(100, p)) + '%';
  };

  /* A barra do passo 1, para o que acontece ANTES de gravar.

     Três estados, e o do meio é o que faltava:
       progRec(false)  — some;
       progRec(null)   — aparece LISTRADA, andando. É o "estou baixando e ainda
                         não sei quanto falta". Antes este caso virava `0%`
                         escrito na tela, que é a pior das três respostas
                         possíveis: parece travado, e não desconhecido;
       progRec(37)     — aparece com 37% de largura.

     A diferença entre "não sei" e "zero" é a diferença entre esperar e
     recarregar a página. */
  const progRec = p => {
    const w = $('recBarWrap'), b = $('recBar'); if (!w || !b) return;
    if (p === false) { w.classList.add('hide'); w.classList.remove('indef'); return; }
    w.classList.remove('hide');
    w.classList.toggle('indef', p == null);
    if (p != null) b.style.width = Math.max(0, Math.min(100, p)) + '%';
  };
  /* Endereço da biblioteca, com alternativas — pelo mesmo motivo dos endereços
     do wasm logo abaixo. Uma versão fixada que sai do ar (ou que nunca existiu,
     depois de um erro de digitação) faz TODOS os degraus da fila falharem
     identicamente, com a rede aparentando estar perfeita no diagnóstico. Foi
     por isso que este ponto passou a ser testado e relatado, e não só usado. */
  /* ---- A LISTA VEM DO `src/versoes.json`, E TODAS AS VERSÕES SÃO EXATAS ----
   *
   * A ordem é resultado de medição, não de preferência pelo novo: numa máquina
   * Windows/Chrome 151 real a 4.2.0 falhava em TODA configuração com
   * `MatMulNBits Missing required scale`, e a 3.x montou de primeira com o
   * mesmo arquivo. A justificativa mora no manifesto, junto dos números.
   *
   * DUAS DAS TRÊS ENTRADAS FLUTUAVAM. A primeira era `@3` — um `major` aberto,
   * e o motor de voz DESTE produto: qualquer 3.9 publicada no CDN passaria a
   * rodar aqui sem um commit. A terceira não tinha versão nenhuma: `latest`, o
   * que o CDN estiver publicando no dia, inclusive um `major` novo. Era a
   * entrada de último recurso, acionada justamente quando tudo o mais já
   * falhou — a pior hora possível para estrear uma biblioteca.
   *
   * E ela nem era um salva-vidas: `latest` resolve hoje para a MESMA 4.2.0 da
   * segunda linha. Três tentativas, dois arquivos. Agora são três versões
   * diferentes, todas exatas.
   *
   * Fixar não mudou o que roda hoje — `@3` já entregava 3.8.1. Mudou quem
   * decide: a atualização virou escolha com aviso (`testes/versoes.mjs`
   * consulta o npm e reprova quando há versão mais nova) em vez de acidente. */
  const TJS_BASES = __TJSBASES__;
  let tjsEmUso = null, tjsMod = null, tjsErros = [];

  async function importarTjs(){
    if (tjsMod) return tjsMod;
    tjsErros = [];
    for (const u of TJS_BASES) {
      try { const m = await import(u); tjsEmUso = u; return (tjsMod = m); }
      catch (e) { tjsErros.push(u.replace(/^https:\/\//, '') + ' -> ' + ((e && e.message) || e)); }
    }
    throw new Error(tjsErros.join('  |  '));
  }

  function vttTime(s){
    const h = Math.floor(s/3600), m = Math.floor(s%3600/60), sec = s%60;
    return `${pad2(h)}:${pad2(m)}:${sec.toFixed(3).padStart(6,'0')}`;
  }

  /* ---- O ÁUDIO QUE VAI PARA O MODELO ----

     O Whisper quer 16 kHz, um canal. Uma gravação de tela chega em 48 kHz
     estéreo: seis vezes mais bytes para a mesma fala. Numa hora de vídeo é a
     diferença entre 110 MB e 660 MB, e é por isso que o corte é feito NA
     DECODIFICAÇÃO — o contexto nasce a 16 kHz e o navegador reamostra enquanto
     decodifica.

     A ordem importa e é contraintuitiva: decodificar no padrão do navegador e
     encolher depois aloca o buffer grande E o pequeno, com os dois vivos ao
     mesmo tempo no instante da conversão. Pedir 16 kHz na criação do contexto
     nunca aloca o grande. */
  async function decodeTo16k(file){
    const tLeitura = performance.now();
    const buf = await file.arrayBuffer();
    /* A LEITURA DO DISCO, separada da decodificação. São custos de naturezas
       diferentes — um é I/O, o outro é CPU — e somados viram um número que não
       diz o que fazer com ele. */
    marco('arquivo.lido', { ms_leitura: Math.round(performance.now() - tLeitura),
                            bytes: (file && file.size) || null });
    const tDec = performance.now();
    const AC = window.AudioContext || window.webkitAudioContext;
    let ctx;
    /* Nem todo navegador aceita a opção; o que não aceita, joga. */
    try { ctx = new AC({ sampleRate: SR_ASR }); } catch (e) { ctx = new AC(); }
    const dec = await ctx.decodeAudioData(buf);
    try { ctx.close(); } catch (e) {}
    const canal = misturarCanais(dec);
    /* `sampleRate` no construtor é um PEDIDO, não uma ordem — o Safari o ignorou
       por anos, e um navegador que o ignore devolve 48 kHz sem erro nenhum. O
       modelo receberia a fala três vezes mais rápida e o defeito chegaria como
       "a transcrição veio errada", que manda procurar no lugar errado. Conferir
       custa uma comparação; supor custou transcrições inteiras em outros
       projetos. */
    const pronto = (dec.sampleRate === SR_ASR) ? canal
                 : await reamostrar(canal, dec.sampleRate, SR_ASR);
    /* `taxaDecodificada`, e nao `taxaOriginal`: o que `dec.sampleRate` diz e a
       taxa em que o audio SAIU do decodificador, que e 16 kHz quando o navegador
       atende o pedido do construtor e 48 kHz quando o ignora. Chamar isso de
       "original" mediria o arquivo e leria o navegador — e as duas coisas so
       coincidem no navegador que ignora. Ela entra junto porque decide se houve
       reamostragem, e a reamostragem e o pedaco caro. */
    marco('audio.decodificado', { taxaDecodificada: dec.sampleRate,
                                  reamostrou: dec.sampleRate !== SR_ASR,
                                  ms_decodificacao: Math.round(performance.now() - tDec) });
    numero('segundosDeAudio', pronto.length / SR_ASR);
    return pronto;
  }

  /* A mistura soma TODOS os canais, e não os dois primeiros.
     Num 5.1 a fala mora no canal do meio (índice 2): pegar só esquerda e direita
     entregaria ao modelo a trilha e o ambiente, sem o diálogo — e o sintoma
     seria "ele não transcreveu quase nada", que não parece um erro de mistura.

     E soma NO PRIMEIRO CANAL, no lugar. Um terceiro array do tamanho do áudio
     custaria mais 110 MB numa hora de vídeo, e existiria só para ser lido uma
     vez. O `AudioBuffer` é descartado logo em seguida; a view continua válida
     enquanto alguém a segurar. */
  function misturarCanais(dec){
    const n = dec.numberOfChannels;
    if (n === 1) return dec.getChannelData(0);
    const out = dec.getChannelData(0);
    for (let c = 1; c < n; c++) {
      const x = dec.getChannelData(c);
      for (let i = 0; i < out.length; i++) out[i] += x[i];
    }
    for (let i = 0; i < out.length; i++) out[i] /= n;
    return out;
  }

  /* A queda, para o navegador que ignorou o pedido de 16 kHz. Ela aloca o buffer
     grande e o pequeno ao mesmo tempo — é cara, e é por isso que é queda e não
     caminho: aqui ela roda em vez de a transcrição sair errada. */
  async function reamostrar(dados, de, para){
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC || !de || de === para) return dados;
    const n = Math.max(1, Math.round(dados.length * para / de));
    const off = new OAC(1, n, para);
    const b = off.createBuffer(1, dados.length, de);
    b.copyToChannel(dados, 0);
    const src = off.createBufferSource();
    src.buffer = b;
    src.connect(off.destination);
    src.start();
    return (await off.startRendering()).getChannelData(0);
  }

  /* Espelhos para a régua (`testes/audio.mjs`). Medir uma cópia da função aqui
     mediria a cópia. */
  try {
    window.__audio16k = decodeTo16k;
    window.__misturarCanais = misturarCanais;
    window.__planoJanelas = (dados, win) => {
      const q = quadrosDe(dados), l = limiarDe(nivelAlto(q));
      return escolherJanelas(dados, q, l, win || 30 * SR_ASR);
    };
    window.__materializar = materializar;
    window.__tempoReal = tempoReal;
    window.__arquivoAtual = () => currentFile;
  } catch (e) {}

  // Endereços alternativos do runtime, para o caso do endereço de fábrica sair
  // do ar. NÃO são o caminho padrão: a versão que a biblioteca traz é a que
  // combina com ela, e trocá-la por fora foi o que produziu "Missing required
  // scale" em todos os degraus de uma máquina com a rede perfeita. Só o último
  // degrau da fila usa isto.
  const WASM_BASES = [
    'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.26.0-dev.20260416-b7804b056c/dist/',
    'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.0/dist/',
    'https://cdn.jsdelivr.net/npm/onnxruntime-web/dist/'
  ];
  const WASM_PROBE = 'ort-wasm-simd-threaded.jsep.wasm';
  let wasmBase;

  async function findWasmBase(){
    if (wasmBase !== undefined) return wasmBase;
    for (const b of WASM_BASES) {
      try {
        const r = await fetch(b + WASM_PROBE, { headers:{ Range:'bytes=0-16' } });
        if (r.ok || r.status === 206) { wasmBase = b; return b; }
      } catch (e) {}
    }
    wasmBase = null;              // nenhum respondeu: deixa o padrão da biblioteca
    return null;
  }

  /* Quantas linhas o runtime pode usar no processador.

     Mais de uma exige SharedArrayBuffer, que o navegador só entrega a páginas
     isoladas entre origens — e isolamento se pede por cabeçalho de resposta,
     no vercel.json, não por código. Onde os cabeçalhos não chegarem
     (Safari hoje ignora `credentialless`), `crossOriginIsolated` é falso e
     isto devolve 1: não há como quebrar, só como não melhorar.

     O teto de quatro não é timidez. O ganho achata depois disso, e aqui a
     transcrição pode estar dividindo a máquina com uma captura de tela
     acontecendo — tomar todos os núcleos faria a captura engasgar. */
  function quantasLinhas(nucleos, isolado){
    if (!isolado) return 1;
    return Math.max(1, Math.min(4, (nucleos || 2) - 1));
  }
  const linhasDoWasm = () =>
    quantasLinhas(navigator.hardwareConcurrency, !!self.crossOriginIsolated);

  /* O endereço de wasm que a biblioteca traz de fábrica, guardado antes de
     qualquer troca. Ele é o certo por definição: cada versão do transformers.js
     é publicada contra uma versão específica do onnxruntime-web, e o pacote já
     aponta para ela.

     Trocar esse endereço por fora — que era o que esta função fazia sempre —
     é montar um runtime de uma versão com a cola de outra. O sintoma que isso
     produziu numa máquina real: os TRÊS degraus falhando com a mesma linha,
     `TransposeDQWeightsForMatMulNBits Missing required scale`, enquanto o
     diagnóstico mostrava rede perfeita, WebGPU disponível e os 78,6 MB do peso
     baixando sem erro. O erro não vinha do arquivo do modelo nem da rede: vinha
     do otimizador de grafo do runtime trocado.

     A sondagem continua existindo, mas virou plano B: só entra se o endereço
     de fábrica falhar. */
  let wasmPadrao;

  async function loadLib(){
    const mod = await importarTjs();
    mod.env.allowLocalModels = false;
    mod.env.allowRemoteModels = true;
    try {
      const w = mod.env.backends && mod.env.backends.onnx && mod.env.backends.onnx.wasm;
      if (w) {
        if (wasmPadrao === undefined) wasmPadrao = w.wasmPaths;
        w.numThreads = linhasDoWasm();
      }
    } catch (e) {}
    return mod;
  }

  /* Tamanho real do download, conferido arquivo por arquivo no repositório de
     cada modelo. O caminho da placa de vídeo baixa o codificador SEM compressão
     (fp32), porque as versões comprimidas produzem texto quebrado em parte das
     máquinas — por isso ele é 2,4x maior. A tela mostrava «~50 MB» e «~200 MB»
     para os dois, o que era mentira nos dois casos. */
  const TAMANHOS = {
    'onnx-community/whisper-base':  { cpu: 77,  gpu: 206 },
    'onnx-community/whisper-small': { cpu: 249, gpu: 586 },
    'onnx-community/whisper-large-v3-turbo': { cpu: 843, gpu: 1620 }
  };

  /* Repositório de reserva do MESMO modelo. As exportações do `onnx-community`
     são novas e usam quantização QDQ de 4 bits (`MatMulNBits`); as do `Xenova`
     são as antigas, sem essa operação. Numa máquina onde toda configuração
     falha com a mesma linha de `MatMulNBits`, trocar o arquivo é a única
     variável que ainda não tinha sido mexida. */
  const MODELO_RESERVA = {
    'onnx-community/whisper-base':  'Xenova/whisper-base',
    'onnx-community/whisper-small': 'Xenova/whisper-small'
    /* O turbo não tem reserva: o `Xenova` é anterior a ele. Se falhar na
       máquina de alguém, o caminho é escolher o small — que está escrito na
       dica do seletor, e não escondido num degrau da fila de montagem. */
  };
  let modeloEmUso = null;
  const usaPlaca = () => !!($('gpu') && $('gpu').checked);

  /* A pergunta "quer transcrição?" agora é respondida no passo 1, antes de
     qualquer download — e é isso que permite gravar sem baixar nada. */
  /* ---- O RESUMO DA GAVETA ----
     Ele existe para que fechar não seja esconder: o `<summary>` diz o que está
     valendo lá dentro, e quem não vai mexer não precisa abrir para saber.
     Composto dos controles DE VERDADE, e não de um texto guardado à parte —
     senão a gaveta diria "45 min" com 90 escrito no campo, que é pior do que
     não dizer nada. */
  function pintarAjustesRec(){
    const est = $('recAjustesEst');
    if (!est) return;
    const partes = [];
    if ($('recAuto') && $('recAuto').checked) {
      const min = Math.max(1, Math.min(240, +($('recAutoMin') || {}).value || 45));
      partes.push(t('recAjustesPara', min));
    } else {
      partes.push(t('recAjustesNaoPara'));
    }
    if ($('recClipe') && $('recClipe').checked) partes.push(t('recAjustesClipe'));
    if ($('recCam') && $('recCam').checked) partes.push(t('recAjustesCam'));
    est.textContent = partes.join(' · ');
  }
  for (const id of ['recAuto', 'recAutoMin', 'recClipe', 'recCam']) {
    const el = $(id);
    if (el) el.addEventListener(id === 'recAutoMin' ? 'input' : 'change', pintarAjustesRec);
  }

  function notaTr(){
    /* O que fica ao lado da caixa é "recomendado", e não os megabytes.

       O número existia para a pessoa não ser surpreendida por um download
       depois de clicar em Gravar. Essa surpresa acabou: o download começa
       sozinho ao abrir a página e corre em paralelo com o seletor de tela, e a
       barra do passo 1 mostra o andamento. Sobrou o susto sem a causa —
       megabytes escritos ao lado de uma caixa marcada, que é o lugar onde eles
       fazem desmarcar.

       O número continua na ajuda do "?" ao lado, para quem quiser saber o que
       vai baixar antes de deixar marcado. */
    /* ---- O SELO TEM DONO, E O DONO É O CENÁRIO ----
       "recomendado" estava em DUAS das três opções ao mesmo tempo, e um selo em
       dois lugares não recomenda nada: ele vira enfeite. Qual das duas é a
       recomendada não é gosto — depende de a pessoa ter, ou não, um arquivo de
       transcrição pronto. E a tela sabe disso melhor do que parecia: quem
       escolheu o cenário `ata` está documentando uma REUNIÃO, e reunião no
       Meet, no Teams ou no Zoom já sai transcrita de lá, de graça e melhor (com
       o nome de quem falou). Nos outros cenários — evidência, tutorial,
       usabilidade — não existe transcrição pronta para trazer.
       "Só as telas" nunca leva selo: ela é o caminho de quem não tem fala para
       documentar, e recomendar isso a quem tem seria vender a menos. */
    const daReuniao = $('modelo') && $('modelo').value === 'ata';
    const mb = $('optTr');
    if (mb) mb.textContent = daReuniao ? '' : t('recomendado');
    const pb = $('optPronta');
    if (pb) pb.textContent = daReuniao ? t('recomendado') : '';
    const el = $('recTrNote'); if (!el) return;
    const querTr = $('recTr') && $('recTr').checked;
    el.textContent = querTr ? t('recTrOn', tamanhoModelo()) : t('recTrOff');
    const pn = $('prontaNote');
    if (pn) pn.textContent = ($('usarPronta') && $('usarPronta').checked)
      ? t('prontaOn') : t('prontaOff');
    const sn = $('semTrNote');
    if (sn) sn.textContent = ($('semTr') && $('semTr').checked)
      ? t('semTrOn') : t('semTrOff');
    /* ---- SÓ A NOTA DA ESCOLHIDA ----
       As três apareciam ao mesmo tempo: 286px de explicação para uma pergunta
       de uma linha, e três parágrafos disputando a leitura de quem já tinha
       escolhido. A nota da opção escolhida é resposta; as outras duas são
       argumento de venda de um caminho que a pessoa não pegou.
       O texto das outras continua escrito e continua correto — ele volta no
       instante em que a escolha muda. Esconder não é apagar. */
    for (const [r, nota] of [['recTr', 'recTrNote'], ['usarPronta', 'prontaNote'],
                             ['semTr', 'semTrNote']]) {
      const cx = $(nota), botao = $(r);
      if (cx && botao) cx.classList.toggle('hide', !botao.checked);
    }

    /* ---- E A MESMA VERDADE, DENTRO DA FICHA DE GRAVAR ----
       Pintada AQUI, e não numa função própria: `notaTr()` já é o único lugar
       que lê qual rádio está marcado. Uma segunda função lendo o mesmo rádio
       seria a segunda lista de sempre — e o dia em que ela discordasse desta é
       o dia em que a ficha diria "não transcreve" enquanto 206 MB desciam. */
    const est = $('trEstadoTxt');
    if (est) {
      const custo = $('trEstadoCusto');
      if (querTr) {
        est.textContent = t('fichaTrAuto');
        if (custo) custo.textContent = t('fichaTrCusto', tamanhoModelo());
      } else {
        est.textContent = ($('usarPronta') && $('usarPronta').checked)
          ? t('fichaTrPronta') : t('fichaTrNada');
        if (custo) custo.textContent = '';
      }
      /* NO PACOTE OFFLINE ELA FICA, e a primeira versão desta linha a escondia.
         Lá a escolha de transcrever não é oferecida e `usarPronta` é a marcada
         — então a linha diz "você vai trazer a transcrição pronta", que é
         verdade e é exatamente o que quem abriu o arquivo precisa saber antes
         de gravar. Esconder tiraria informação certa por causa de uma regra
         que era sobre a outra opção. */
    }
  }

  const tamanhoModelo = () => {
    const t2 = TAMANHOS[$('model').value];
    return t2 ? (usaPlaca() ? t2.gpu : t2.cpu) : '?';
  };

  function mostrarTamanho(){
    const t2 = TAMANHOS[$('model').value];
    if (!t2) { $('modelSize').textContent = ''; return; }
    $('modelSize').textContent = t('dlSize', usaPlaca() ? t2.gpu : t2.cpu);
    notaTr();                 // o tamanho anunciado no passo 1 acompanha o modelo escolhido
  }

  /* Sempre transcrever, nunca traduzir na origem. O Whisper sabe traduzir para
     inglês enquanto ouve, e havia uma caixa para isso ao lado do botão — mas
     era uma decisão pedida ANTES de qualquer texto existir, e traduzir antes de
     ler é escolher no escuro. A tradução ficou onde pertence: na revisão, sobre
     o texto pronto, e para o idioma que a pessoa quiser. */
  const tarefaAsr = () => 'transcribe';

  /* ---- AS MEDIDAS, NUM LUGAR SÓ ----
   *
   * O arquivo tinha 39 `performance.now()` espalhados, e ZERO `performance.mark()`.
   * A diferença não é de estilo: um `now()` avulso calcula uma diferença, mostra
   * numa frase e joga fora. O número existe no instante e some. Não dá para
   * comparar duas execuções, nem duas máquinas, nem a mesma máquina antes e
   * depois de uma mudança — e sem isso, trocar janela, modelo ou runtime é
   * palpite com cara de decisão.
   *
   * `performance.mark()` custa o mesmo e resolve os dois: ele aparece na linha
   * do tempo do navegador de graça, e fica guardado aqui num formato que uma
   * régua consegue ler.
   *
   * NADA DISTO SAI DA MÁQUINA. Não é telemetria: é um bloco de números que o
   * `window.__medidas()` devolve para quem estiver medindo. A medição que sai
   * daqui continua sendo a de sempre — três eventos, sem identificador. */
  const MEDIDAS = { versao: 1, marcos: [], numeros: {} };

  /* ---- O PICO DE MEMORIA, E ONDE ELE ACONTECE ----
   *
   * A escada de degraus agora protege a maquina que fica sem memoria (build 6),
   * mas proteger nao e a mesma coisa que entender. A pergunta que decide o que
   * otimizar depois e OUTRA: o pico e a leitura do arquivo, o buffer de audio
   * decodificado, ou a sessao do modelo? Cada resposta manda mexer num lugar
   * diferente, e ate hoje ninguem tinha o numero.
   *
   * `performance.memory` e do Chrome e mais ninguem. Em vez de fingir que isso
   * e um problema, a medida diz `null` onde a informacao nao existe — um zero
   * ali seria pior, porque se soma e se compara com os zeros de verdade.
   *
   * A amostragem acontece DENTRO do `marco()`: as fronteiras que a regua ja
   * marca sao exatamente os instantes em que o pico pode ter mudado, entao nao
   * ha um relogio a mais correndo por conta disso. */
  const memoria = { pico: 0, onde: null, limite: 0, amostras: 0 };
  function amostrarMemoria(onde){
    try {
      const m = performance.memory;
      if (!m || !m.usedJSHeapSize) return;
      memoria.amostras++;
      memoria.limite = m.jsHeapSizeLimit || memoria.limite;
      if (m.usedJSHeapSize > memoria.pico) {
        memoria.pico = m.usedJSHeapSize;
        memoria.onde = onde || memoria.onde;
      }
    } catch (e) {}
  }
  const emMB = (b) => b ? Math.round(b / 1048576) : null;
  /* `extra` entra ANTES do nome e do carimbo, e nao depois. Escrito ao
     contrario, um marco que carregasse um campo `ms` proprio — e o da escada de
     degraus carregava — sobrescrevia o instante com uma DURACAO, e a linha do
     tempo passava a andar para tras. Apanhei disso: o teste da ordem reprovou. */
  function marco(nome, extra){
    try { performance.mark('ws:' + nome); } catch (e) {}
    amostrarMemoria(nome);
    MEDIDAS.marcos.push(Object.assign({}, extra || {},
                                      { nome, ms: Math.round(performance.now()) }));
  }
  /* `numero`, e nao `medida`: ha um `medida` local no montador de PDF que
     mede imagem. Ele ganha do global no escopo dele — mas dois nomes iguais
     com significados diferentes no mesmo arquivo e armadilha de leitura. */
  function numero(chave, valor){
    if (valor !== null && valor !== undefined && valor === valor) MEDIDAS.numeros[chave] = valor;
  }
  /* O primeiro de um nome, e não todos: "quando saiu o primeiro texto" é uma
     pergunta com uma resposta só, e registrá-la a cada janela transformaria a
     medida em ruído do tamanho do vídeo. */
  const marcosUnicos = new Set();
  function marcoUmaVez(nome, extra){
    if (marcosUnicos.has(nome)) return;
    marcosUnicos.add(nome); marco(nome, extra);
  }

  /* Relógio do modelo: segundos de áudio que entraram, contra tempo de parede
     gasto. O download não entra na conta — é outra medida, e misturar as duas
     esconderia justamente o que se quer ver. */
  const relogio = { audio: 0, ms: 0 };
  let motorEmUso = null;

  function desempenho(){
    return { motor: motorEmUso, linhas: linhasDoWasm(),
             isolado: !!self.crossOriginIsolated,
             audio: relogio.audio, segundos: relogio.ms / 1000,
             vezes: relogio.ms > 0 ? relogio.audio / (relogio.ms / 1000) : null };
  }

  /* Tudo o que foi medido, num objeto só, para quem estiver comparando.
   *
   * `enviadoSobreOriginal` é a razão que o plano pedia por último e a mais
   * difícil de obter de outro jeito: quantos segundos de áudio o modelo REALMENTE
   * recebeu, divididos pelos segundos que o vídeo tinha. Ela é o que diz se a
   * compactação de silêncio está fazendo diferença — e é a conta que precisa
   * existir ANTES de alguém mexer nas margens dela. */
  /* A escada de degraus, somada. O `degraus` que ja existia serve ao
     diagnostico — ele conta a HISTORIA de cada tentativa, com o erro inteiro.
     Aqui a pergunta e outra e cabe em quatro numeros: quantos degraus a
     maquina desceu antes de montar, quanto disso foi rede, quanto foi sessao,
     e quantos megabytes custou. E o par que decide se a proxima mudanca deve
     mexer na ORDEM da escada ou no tamanho do arquivo. */
  function escadaSomada(){
    const ds = MEDIDAS.marcos.filter(m => m.nome === 'modelo.degrau');
    if (!ds.length) return {};
    const soma = c => ds.reduce((x, m) => x + (m[c] || 0), 0);
    const venceu = ds.filter(m => m.ok).pop() || null;
    /* MAIS DE UMA CONSTRUCAO NA MESMA ABA e o caso normal, e nao a excecao: a
       cortesia adianta o modelo enquanto a pessoa ainda escolhe o arquivo, e
       trocar de modelo na tela monta outro. A regua mostrou duas escadas
       inteiras numa carga so. Por isso o relogio da escada e o da ULTIMA — a
       que produziu o modelo em uso —, e o numero de construcoes vai junto:
       somar as duas responderia uma pergunta que ninguem fez. */
    const inicios = MEDIDAS.marcos.filter(m => m.nome === 'modelo.inicio');
    const ini = inicios[inicios.length - 1] || null;
    const pronto = MEDIDAS.marcos.filter(m => m.nome === 'modelo.pronto').pop();
    /* O que a classificacao POUPOU. E o numero que o build 6 existe para
       produzir: sem ele, "a escada ficou mais esperta" e uma frase. */
    const pulos = MEDIDAS.marcos.filter(m => m.nome === 'modelo.pulou');
    return {
      degrausPulados: pulos.length,
      mbPoupados: pulos.reduce((x, m) => x + (m.poupou || 0), 0),
      construcoes: inicios.length,
      desistencias: MEDIDAS.marcos.filter(m => m.nome === 'modelo.desistiu').length,
      degrausTentados: ds.length,
      degrausDesperdicados: ds.filter(m => !m.ok).length,
      degrauQueVenceu: venceu ? venceu.rotulo : null,
      msDaEscada: (ini && pronto) ? pronto.ms - ini.ms : null,
      msBaixando: soma('ms_download'),
      msMontandoSessao: soma('ms_sessao'),
      /* Os bytes de TODOS os degraus, inclusive os que falharam. Foi assim que
         uma maquina real gastou 353 MB antes de uma sessao subir: o numero que
         importa nao e o do arquivo que venceu, e a soma do caminho. */
      mbBaixados: +(soma('bytes') / 1048576).toFixed(1),
    };
  }

  try {
    window.__medidas = () => {
      const d = desempenho();
      const orig = MEDIDAS.numeros.segundosDeAudio;
      return JSON.parse(JSON.stringify(Object.assign({}, MEDIDAS, {
        numeros: Object.assign({}, MEDIDAS.numeros, escadaSomada(), {
          /* `null`, e nao zero, quando o navegador nao conta: um zero aqui se
             somaria e se compararia com os zeros de verdade. */
          picoDeMemoriaMB: memoria.amostras ? emMB(memoria.pico) : null,
          picoOnde: memoria.amostras ? memoria.onde : null,
          tetoDoHeapMB: memoria.amostras ? emMB(memoria.limite) : null,
          /* A SOBRA SAI DOS DOIS NÚMEROS ARREDONDADOS, e não dos bytes.
             Era `emMB(limite - pico)`, e `emMB` arredonda: `round(a) - round(b)`
             e `round(a - b)` diferem em 1 sempre que as duas partes fracionárias
             caem em lados opostos do meio. Os três números aparecem juntos, e um
             de cada três olhares via 4085 onde o teto menos o pico dava 4084 —
             a medição contradizendo a si mesma na mesma linha.
             Foi assim que `marcos.mjs` ficou intermitente: ele cobra
             `sobra === teto - pico`, que é a coisa certa a cobrar. Quem estava
             errado era o produto. */
          sobrouNoPicoMB: memoria.amostras && memoria.limite
            ? emMB(memoria.limite) - emMB(memoria.pico) : null,
          motor: d.motor, linhasDoWasm: d.linhas, isolado: d.isolado,
          audioInferido: d.audio, paredeDaInferencia: d.segundos, vezesTempoReal: d.vezes,
          enviadoSobreOriginal: (orig > 0 && d.audio > 0) ? d.audio / orig : null,
        }),
      })));
    };
  } catch (e) {}

  /* A frase que aparece junto do resultado. As linhas entram no texto de
     propósito: quando a hospedagem deixa de mandar os cabeçalhos de isolamento
     o número cai para 1 sem nenhum erro na tela, e sem dizer aqui a
     configuração perdida ficaria invisível — voltaria como "está lento". */
  function contarDesempenho(){
    const d = desempenho();
    if (!d.vezes || d.audio < 5) return '';
    const n = x => x < 10 ? x.toFixed(1) : x.toFixed(0);
    const linhas = (d.motor === 'processador' && d.linhas > 1) ? t('perfLinhas', d.linhas) : '';
    return ' ' + t('perf', d.motor || '?', linhas, n(d.audio), n(d.segundos), n(d.vezes)) +
           (d.vezes < 1 ? ` <span class="err">${t('perfLento')}</span>` : '');
  }

  /* O que está guardado na Cache Storage, endereço por endereço. Foi escrito
     para responder uma pergunta que eu vinha respondendo por teoria: QUAL
     arquivo o runtime está abrindo? Seis degraus com configurações diferentes
     falhando com a mesma linha só faz sentido se o arquivo aberto for o mesmo
     nos seis — e um arquivo guardado errado explica isso melhor que qualquer
     hipótese sobre versão de runtime. */
  async function listarCacheModelo(){
    const achados = [];
    try {
      if (!self.caches) return achados;
      for (const n of await caches.keys()) {
        if (!/transformers/i.test(n)) continue;
        const c = await caches.open(n);
        for (const r of await c.keys()) {
          let tam = null;
          try { const resp = await c.match(r); const b2 = await resp.clone().blob(); tam = b2.size; }
          catch (e) {}
          achados.push({ cache: n, url: r.url, bytes: tam });
        }
      }
    } catch (e) {}
    return achados;
  }

  /* Apagar o que está guardado. Um arquivo truncado ou de outra variante fica
     no cache para sempre — o navegador não revalida o que já tem —, e o sintoma
     é justamente um erro que não muda por mais que se mude a configuração. */
  async function limparCacheModelo(){
    let n = 0;
    try {
      if (!self.caches) return 0;
      for (const nome of await caches.keys()) {
        if (!/transformers/i.test(nome)) continue;
        const c = await caches.open(nome);
        for (const r of await c.keys()) { await c.delete(r); n++; }
        await caches.delete(nome);
      }
    } catch (e) {}
    return n;
  }

  /* O modelo já está guardado neste navegador? O transformers.js usa a Cache
     Storage, que dá para perguntar antes de começar. Serve para não escrever
     "baixando" quando não há download nenhum — a queixa era justamente essa. */
  async function modeloEmCache(modelId){
    try {
      if (!self.caches) return false;
      const nomes = await caches.keys();
      for (const n of nomes) {
        if (!/transformers/i.test(n)) continue;
        const c = await caches.open(n);
        const chaves = await c.keys();
        if (chaves.some(r => r.url.includes(modelId))) return true;
      }
    } catch (e) {}
    return false;
  }

  /* Máquinas que não abrem o arquivo de 4 bits são uma classe conhecida, e o
     erro só aparece DEPOIS de baixar o arquivo grande. Guardar a falha na aba
     evita repetir esse download a cada transcrição — que foi a queixa de
     "mesmo depois de baixar, ele baixa de novo". */
  /* "placa de vídeo · decodificador q4" — o rótulo que aparece no diagnóstico.
     Sem ele, quatro linhas dizendo só "processador" seriam indistinguíveis. */
  function rotuloTentativa(tent){
    const dt = tent.opcoes.dtype;
    const tipo = typeof dt === 'string' ? dt : (dt && dt.decoder_model_merged) || '?';
    return (tent.opcoes.device || 'automático') + ' · decod. ' + tipo +
           (tent.semOtim ? ' · sem otimização' : '') +
           (tent.sondar  ? ' · runtime reserva' : '') +
           (tent.limpar  ? ' · cache limpo' : '') +
           (tent.modelo  ? ' · ' + tent.modelo : '');
  }

  /* A combinação que funcionou nesta máquina, guardada para a próxima vez.

     Sem isto, a fila inteira é refeita a cada visita: numa máquina onde os
     primeiros degraus falham, isso significou **353 MB** de variantes baixadas
     antes de uma subir. Os arquivos ficam no cache, mas as sessões que falham
     são refeitas do zero toda vez, e a primeira transcrição de cada visita
     volta a demorar minutos.

     O que fica guardado é uma configuração — nomes de biblioteca, de runtime e
     de arquivo. Nada do vídeo, do áudio ou do texto, que continuam sem tocar em
     disco. Está descrito na política de privacidade junto do idioma. */
  /* ---- A LICENÇA SAIU NO BUILD 69 ----
     Aqui morava a conferência da chave do plano pago (Ed25519, offline). O
     Walkstamp passou a ser inteiramente grátis: não há o que destravar, então
     não há chave para conferir. O que ela destravava — a marca do cliente, a
     classificação, o emissor e a contagem de erros — vale para todo mundo. */

  const MOTOR_OK = '__MARCA__.motorOk';
  function lembrarMotor(obj){
    try { localStorage.setItem(MOTOR_OK, JSON.stringify(obj)); } catch (e) {}
  }
  /* A versão do formato. Quando a fila de ambientes ganha um degrau NOVO e
     melhor — foi o caso do `proxy`, que tira a inferência do fio principal —,
     quem já tinha uma combinação guardada ficaria preso na antiga para sempre,
     sem nunca experimentar a nova. Subir este número descarta o que foi
     guardado antes e faz a escada correr uma vez mais. */
  const MOTOR_VER = 2;
  function motorLembrado(modelId){
    try {
      const j = JSON.parse(localStorage.getItem(MOTOR_OK) || 'null');
      return (j && j.v === MOTOR_VER && j.modelId === modelId) ? j : null;
    } catch (e) { return null; }
  }
  const esquecerMotor = () => { try { localStorage.removeItem(MOTOR_OK); } catch (e) {} };

  const MOTOR_CHAVE = '__MARCA__.semQ4';
  const semQ4 = () => { try { return sessionStorage.getItem(MOTOR_CHAVE) === '1'; } catch (e) { return false; } };
  const marcarSemQ4 = () => { try { sessionStorage.setItem(MOTOR_CHAVE, '1'); } catch (e) {} };
  /* A PLACA JÁ REPROVOU NESTA SESSÃO.

     O último degrau da escada é um resgate pela placa de vídeo — "só entra
     quando a alternativa é ficar sem transcrição". A regra é boa, e vira uma
     armadilha quando a escada foi chamada JUSTAMENTE porque a placa acabou de
     estourar na inferência: o resgate devolveria a pessoa ao motor que a
     trouxe até aqui. Uma lembrança de sessão, como a do q4, fecha essa porta —
     e só essa. */
  const PLACA_CHAVE = '__MARCA__.placaCaiu';
  const placaCaiu = () => { try { return sessionStorage.getItem(PLACA_CHAVE) === '1'; } catch (e) { return false; } };
  const marcarPlacaCaiu = () => { try { sessionStorage.setItem(PLACA_CHAVE, '1'); } catch (e) {} };

  /* O que aconteceu em cada degrau da última montagem. É isto que o
     diagnóstico imprime — antes ele só dizia que a rede estava boa, o que numa
     máquina onde a rede ESTÁ boa e o modelo não abre não ajuda ninguém. */
  let degraus = [], ultimoErroModelo = '';
  /* Ver o comentário em `capturar`. Fica no escopo do módulo porque o
     diagnóstico e a mensagem de fim o leem depois que a gravação acabou.

     E vai para o sessionStorage porque quem grava, vê que deu errado e recarrega
     a página perderia justamente o relatório que veio buscar. Morre com a aba,
     como o resto: são contadores de tela, não conteúdo. */
  const FRAMES_CHAVE = '__MARCA__.ultimaCaptura';
  let obsTarefas = null;
  let motivosFrame = (() => {
    try { return JSON.parse(sessionStorage.getItem(FRAMES_CHAVE) || 'null'); }
    catch (e) { return null; }
  })();
  const guardarMotivos = () => {
    try { sessionStorage.setItem(FRAMES_CHAVE, JSON.stringify(motivosFrame)); } catch (e) {}
  };

  /* Um MÓDULO novo a cada chamada, e é isso que faz esta função existir.

     O onnxruntime-web instancia o .wasm uma vez por módulo e guarda a
     instância. Depois disso, mexer em `wasmPaths` não troca runtime nenhum —
     o binário já está na memória. Foi exatamente por isso que o degrau
     "runtime reserva" da rodada anterior não mudou uma vírgula do erro: ele
     trocava o endereço com o runtime já carregado, e o import seguinte
     devolvia o mesmo módulo do cache do navegador.

     Um parâmetro diferente na URL do `import()` devolve um módulo NOVO, com um
     onnxruntime novo, que lê o `wasmPaths` do zero. É a única forma de trocar
     de runtime dentro da mesma aba. */
  let contadorModulo = 0;
  async function importarFresco(url){
    const sep = url.includes('?') ? '&' : '?';
    const mod = await import(url + sep + 'ws=' + (++contadorModulo));
    mod.env.allowLocalModels = false;
    mod.env.allowRemoteModels = true;
    return mod;
  }

  /* A versão do onnxruntime que o módulo carregou. É o dado que faltava para
     parar de discutir versão por dedução. */
  function versaoOrt(mod){
    const partes = [];
    try {
      const e = mod.env || {};
      /* Cada versão da biblioteca guarda isto num lugar. A 3.x expõe
         `env.version`; a 4.x, `env.versions`; e o onnxruntime carrega a sua
         própria em `backends.onnx.versions`. Procurar nos três é mais barato
         que descobrir de novo em cada rodada. */
      if (e.version) partes.push('transformers=' + e.version);
      const v = e.versions;
      if (v && typeof v === 'object') for (const k in v) partes.push(k + '=' + v[k]);
      const ort = e.backends && e.backends.onnx;
      if (ort) {
        if (ort.version) partes.push('ort=' + ort.version);
        if (ort.versions && typeof ort.versions === 'object')
          for (const k in ort.versions) partes.push('ort.' + k + '=' + ort.versions[k]);
      }
    } catch (e) {}
    return partes.length ? partes.join(' ') : '?';
  }

  /* Os ambientes de execução, do mais provável ao mais improvável. Cada um é
     uma combinação de BIBLIOTECA e RUNTIME, e cada um precisa de um módulo
     fresco — ver `importarFresco`. Esta é a variável que nunca tinha sido
     trocada de verdade: oito degraus, dois repositórios de modelo, quatro
     `dtype` e duas placas produziram um erro idêntico byte a byte, o que só
     acontece quando o que executa é sempre o mesmo. */
  function ambientes(){
    /* `proxy` primeiro, e é o que resolve a caixa "Página sem resposta".

       Sem ele, a inferência roda no FIO PRINCIPAL: cada janela de áudio bloqueia
       a página por segundos, nada é pintado, nenhum clique é atendido, e o
       navegador oferece "sair da página" no meio de uma gravação que está dando
       certo. Com `env.wasm.proxy = true`, o onnxruntime cria um worker próprio e
       o fio principal fica livre — a barra anda, os botões respondem.

       Ele não é o único degrau porque pode falhar: o worker é criado a partir de
       um blob e, sob isolamento entre origens, alguns navegadores barram. Se
       falhar, o degrau seguinte é exatamente o comportamento de antes — mais
       lento de usar, mas funcionando. */
    const lista = [{ lib: TJS_BASES[0], runtime: 'de fábrica', proxy: true }];
    TJS_BASES.forEach(lib => lista.push({ lib, runtime: 'de fábrica' }));
    /* O runtime sondado por último: ele resolve o caso em que o endereço de
       fábrica saiu do ar, e causa o caso em que a versão não bate com a da
       biblioteca. */
    lista.push({ lib: TJS_BASES[0], runtime: 'sondado' });
    return lista;
  }

  const curto = u => u.replace(/^https?:\/\/cdn\.jsdelivr\.net\/npm\//, '');

  async function buildPipe(modelId){
    degraus = [];
    /* ---- POR QUE ISTO SE ZERA A CADA TENTATIVA ----
     *
     * `buildPipe` nao faz UM download: ele desce uma escada de tentativas
     * (placa de video, processador, modelo reserva...). Cada degrau pede
     * arquivos diferentes, e um degrau que falha e refeito do zero.
     *
     * O acumulador era um so para a escada inteira, e o efeito na tela foi
     * relatado assim: "o relogio ficou louco, subindo e descendo e alterando o
     * que baixava". Estava certo. Ao trocar de degrau, arquivo novo entrava no
     * total e a porcentagem CAIA; ao refazer um arquivo, o `loaded` voltava a
     * zero e ela caia de novo; e o nome na tela trocava porque o degrau
     * seguinte baixa outro modelo.
     *
     * Agora cada degrau tem contagem propria, relogio proprio e um piso: a
     * porcentagem mostrada nunca desce dentro do mesmo degrau. E quando a
     * escada troca de degrau, a tela DIZ que trocou, em vez de deixar o numero
     * andar para tras sem explicacao. */
    let arquivos = {};
    let t0 = performance.now();
    let pisoPct = 0;
    let degrauN = 0;
    /* ---- OS TRES TEMPOS DE UM DEGRAU ----

       Um degrau lento e ambiguo: rede ruim e maquina ruim rendem o mesmo
       cronometro, e a decisao que sai de cada uma e oposta — uma pede arquivo
       menor, a outra pede outra sessao. Por isso o degrau guarda TRES tempos:
       o que gastou ate o ultimo byte chegar, o que gastou DEPOIS dele (montar
       a sessao do ONNX Runtime), e o total. Num cache quente o primeiro e
       zero, e o degrau inteiro e sessao. */
    let ultimoProgresso = 0, bytesDoDegrau = 0;
    const novoDegrau = () => {
      arquivos = {}; t0 = performance.now(); pisoPct = 0; degrauN++;
      ultimoProgresso = 0; bytesDoDegrau = 0;
    };
    const marcarDegrau = (rotulo, ok, alvo) => {
      const fim = performance.now();
      marco('modelo.degrau', { n: degrauN, rotulo, ok, alvo: alvo || null,
        ms_total: Math.round(fim - t0),
        ms_download: ultimoProgresso ? Math.round(ultimoProgresso - t0) : 0,
        ms_sessao: Math.round(fim - (ultimoProgresso || t0)),
        bytes: bytesDoDegrau });
    };
    /* Quais arquivos o degrau pediu de verdade. Sem isto, dizer "o degrau fp32
       falhou" não diz se ele chegou a pedir o arquivo fp32 — e não chegava. */
    let pedidos = new Set();
    let baixouModelo = false;   // do MODELO de voz — nada a ver com a bolinha 4
    const mb = b => (b / 1048576).toFixed(0);
    /* Percentual por BYTES, e não a média das porcentagens de cada arquivo: a
       média fazia o número saltar para 50% assim que o menor arquivo terminava,
       e depois travar. E com os megabytes na tela dá para decidir se dá tempo. */
    /* O relógio do download, para poder dizer quanto FALTA. Uma porcentagem
       sozinha responde "quanto já foi"; quem está parado esperando para gravar
       quer saber outra coisa — se dá tempo de buscar um café. Ele mora lá em
       cima, junto do acumulador, porque os dois se zeram juntos. */
    const progress_callback = p => {
      if (!p.file) return;
      pedidos.add(p.file);
      if (p.status === 'progress' || p.status === 'download') {
        baixouModelo = true;
        arquivos[p.file] = { loaded: p.loaded || 0, total: p.total || 0 };
        let l = 0, tt = 0;
        for (const k in arquivos) { l += arquivos[k].loaded; tt += arquivos[k].total; }
        /* Antes do desvio de `tt === 0`: um degrau que baixou sem o servidor
           dizer o tamanho baixou do mesmo jeito, e sem carimbar aqui ele
           apareceria na regua como se fosse cache quente. */
        ultimoProgresso = performance.now(); bytesDoDegrau = l;

        /* `tt === 0` quer dizer "o servidor ainda não disse o tamanho". Isto
           virava `pct = 0`, e a tela escrevia **0%** — que se lê como travado,
           e não como desconhecido. São coisas diferentes e merecem telas
           diferentes: aqui vai barra listrada andando e a frase honesta. */
        if (!tt) {
          prog('?'); progRec(null);
          const msg = t('modelDlInicio', mb(l));
          st(msg);
          if ($('recMsg') && !liveOn) $('recMsg').textContent = msg;
          return;
        }

        /* O piso. Dentro de um degrau a porcentagem so sobe: um arquivo
           refeito faz `l` cair, e um numero que anda para tras le-se como
           defeito. O que muda de verdade — a troca de degrau — e dita em
           palavras, e nao por um salto no numero. */
        const cru = Math.min(100, l / tt * 100);
        const pct = Math.max(pisoPct, cru);
        pisoPct = pct;
        const seg = (performance.now() - t0) / 1000;
        const taxa = seg > 1.5 ? l / seg : 0;                 // bytes por segundo
        const restam = taxa > 0 ? (tt - l) / taxa : 0;
        const eta = restam > 3 ? ' ' + t('modelDlFalta', duracao(restam)) : '';
        prog(pct); progRec(pct);
        /* E na janelinha, se ela já estiver aberta: é para lá que a pessoa
           olha quando a gravação está a caminho. */
        controle('baixando', { pct });
        const msg = t('modelDl2', pct.toFixed(0), mb(l), mb(tt)) + eta;
        st(msg);
        /* E no passo 1, que é para onde a pessoa está olhando depois de clicar
           em Gravar. Só enquanto não há captura rolando: durante a gravação
           esta linha pertence ao relógio e à contagem de quadros. */
        if ($('recMsg') && !liveOn) $('recMsg').textContent = msg;
      }
    };

    const cacheQuente = await modeloEmCache(modelId);
    marco('modelo.inicio', { modelo: modelId, cacheQuente });
    numero('cacheQuente', cacheQuente);
    if (cacheQuente) { prog('?'); st(t('modelCache')); }

    /* Sem isto o navegador trata o modelo baixado como cache descartável e o
       apaga quando o disco aperta — e o próximo vídeo baixa tudo de novo. */
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); }
    catch (e) {}

    let ultimo = null;

    /* O atalho. Se esta máquina já montou o modelo alguma vez, a combinação que
       funcionou vem na frente de tudo — sem refazer a escada de sessões que
       falham. Se ela não funcionar mais (biblioteca atualizada, cache limpo),
       é esquecida e a escada normal corre em seguida. */
    const lembrado = motorLembrado(modelId);
    if (lembrado) {
      st(t('motorGuardado'));
      try {
        const mod0 = await importarFresco(lembrado.lib);
        const w0 = (mod0.env.backends && mod0.env.backends.onnx && mod0.env.backends.onnx.wasm) || null;
        if (w0) {
          w0.numThreads = linhasDoWasm();
          w0.proxy = !!lembrado.proxy;
          if (lembrado.runtime === 'sondado') { const b0 = await findWasmBase(); if (b0) w0.wasmPaths = b0; }
        }
        pedidos = new Set();
        novoDegrau();
        const pp = await mod0.pipeline('automatic-speech-recognition', lembrado.alvo,
          Object.assign({ progress_callback }, lembrado.opcoes));
        libMod = mod0; tjsEmUso = lembrado.lib;
        motorEmUso = lembrado.motor; modeloEmUso = lembrado.alvo;
        marcarDegrau('combinação lembrada', true, lembrado.alvo);
        marco('modelo.pronto', { motor: motorEmUso, alvo: modeloEmUso,
                                 degraus: degrauN, cacheQuente });
        degraus.push({ rotulo: 'combinação lembrada', ok: true, alvo: lembrado.alvo,
                       amb: curto(lembrado.lib) + ' · runtime ' + lembrado.runtime +
                            (lembrado.proxy ? ' · fora do fio principal' : ''),
                       ort: versaoOrt(mod0), linhas: linhasDoWasm(), arqs: [...pedidos] });
        return pp;
      } catch (e) {
        marcarDegrau('combinação lembrada', false, lembrado.alvo);
        degraus.push({ rotulo: 'combinação lembrada', ok: false, alvo: lembrado.alvo,
                       amb: curto(lembrado.lib) + ' · runtime ' + lembrado.runtime +
                            (lembrado.proxy ? ' · fora do fio principal' : ''),
                       linhas: linhasDoWasm(), erro: (e && e.message) || String(e),
                       arqs: [...pedidos] });
        esquecerMotor();
      }
    }

    const ambs = ambientes();

    for (let a = 0; a < ambs.length; a++) {
      const amb = ambs[a];
      let mod;
      try {
        if (a > 0) st(t('trocandoMotor'));
        /* A biblioteca que nao carrega e um degrau como os outros — e numa
           maquina sem saida para o CDN e o UNICO que existe. Sem contar aqui, a
           medicao dessa maquina sairia com a escada vazia, que se le como "nem
           tentou" em vez de "tentou tres e nenhuma chegou". */
        novoDegrau();
        mod = await importarFresco(amb.lib);
      } catch (e) {
        marcarDegrau('biblioteca ' + curto(amb.lib), false, null);
        degraus.push({ rotulo: 'biblioteca ' + curto(amb.lib), ok: false,
                       erro: (e && e.message) || String(e), linhas: 0, arqs: [] });
        continue;
      }
      libMod = mod;
      tjsEmUso = amb.lib;

      const wasm = (mod.env.backends && mod.env.backends.onnx && mod.env.backends.onnx.wasm) || null;
      if (wasm) {
        try {
          wasm.numThreads = linhasDoWasm();
          /* Como o wasmPaths: só ANTES da primeira sessão deste módulo isto tem
             efeito — daí cada ambiente precisar de um módulo fresco. */
          wasm.proxy = !!amb.proxy;
          if (amb.runtime === 'sondado') {
            const b = await findWasmBase();
            if (b) wasm.wasmPaths = b;
          }
        } catch (e) {}
      }
      const ambRot = curto(amb.lib) + ' · runtime ' + amb.runtime +
                     (amb.proxy ? ' · fora do fio principal' : '');

      /* Os degraus dentro de um ambiente. No PRIMEIRO ambiente vale a fila
         inteira; nos seguintes, só os dois que importam — se o ambiente for a
         causa, o primeiro degrau já resolve, e repetir seis variações em cada
         um só gastaria a paciência de quem espera. */
      const tentativas = [];
      if (a === 0) {
        if (usaPlaca() && !semQ4()) tentativas.push({ motor: 'placa de vídeo', q4: true,
          opcoes: { device:'webgpu', dtype:{ encoder_model:'fp32', decoder_model_merged:'q4' } } });
        if (usaPlaca()) tentativas.push({ motor: 'placa de vídeo',
          opcoes: { device:'webgpu', dtype:{ encoder_model:'fp32', decoder_model_merged:'fp32' } } });
      }
      /* `device:'wasm'` explícito: sem isso a biblioteca pode escolher a placa
         de vídeo sozinha quando ela existe, e os degraus "de processador"
         correm pelo mesmo caminho que acabou de falhar. */
      /* A ordem daqui para baixo é por CUSTO DE DOWNLOAD, e não por elegância.
         Uma máquina real gastou 353 MB antes de uma sessão subir, porque o
         degrau `fp32` (~200 MB) vinha antes das alternativas de 8 bits (~73 MB
         cada). Tudo que não baixa nada vem primeiro; o caro fica no fim. */
      tentativas.push({ motor: 'processador', opcoes: { device:'wasm', dtype:'q8' } });
      if (a === 0) {
        /* Custo zero: mesmo arquivo, outra configuração de sessão. */
        tentativas.push({ motor: 'processador', semOtim: true,
          opcoes: { device:'wasm', dtype:'q8',
                    session_options:{ graphOptimizationLevel:'disabled' } } });
      }
      /* ~73 MB: outro repositório do mesmo modelo, em 8 bits. */
      if (MODELO_RESERVA[modelId]) tentativas.push({ motor: 'processador', caro: 73,
        modelo: MODELO_RESERVA[modelId], opcoes: { device:'wasm', dtype:'q8' } });
      if (a === 0) {
        /* ~73 MB de novo: apagar o guardado e rebaixar, para o caso de arquivo
           truncado no cache. */
        tentativas.push({ motor: 'processador', limpar: true, caro: 73,
          opcoes: { device:'wasm', dtype:'q8' } });
      }
      /* ~200 MB: sem compressão nenhuma. É o degrau que não depende de operação
         quantizada, e o mais caro do caminho do processador. */
      tentativas.push({ motor: 'processador', caro: 200, opcoes: { device:'wasm', dtype:'fp32' } });
      /* ~206 MB: resgate pela placa de vídeo, se a máquina tiver e a pessoa não
         tiver marcado. Último de todos: só entra quando a alternativa é ficar
         sem transcrição. */
      if (a === 0 && !usaPlaca() && !placaCaiu() && navigator.gpu) tentativas.push({ motor: 'placa de vídeo', caro: 206,
        opcoes: { device:'webgpu', dtype:{ encoder_model:'fp32', decoder_model_merged:'fp32' } } });

      /* A causa da ultima queda DESTE ambiente. Ela decide quais degraus abaixo
         nao valem a descida — ver `pularDegrau`. */
      let causa = null;
      for (let i = 0; i < tentativas.length; i++) {
        const tent = tentativas[i];
        if (pularDegrau(causa, tent)) {
          /* Pulado entra na medicao como pulado, e nao some. Um degrau que
             desaparece do registro faz a escada parecer mais curta do que foi,
             e a proxima pessoa a ler o diagnostico nao entende por que a
             maquina desistiu tao cedo. */
          degraus.push({ rotulo: rotuloTentativa(tent), pulado: true, causa,
                         amb: ambRot, alvo: tent.modelo || modelId });
          marco('modelo.pulou', { rotulo: rotuloTentativa(tent), causa,
                                  poupou: tent.caro || 0 });
          continue;
        }
        if (tent.limpar) { st(t('modelLimpando')); await limparCacheModelo(); }
        /* Dizer antes, e não durante. Ver a barra reiniciar num número maior
           sem explicação é o que faz a pessoa achar que travou. */
        if (tent.caro) st(t('tentandoCaro', tent.caro));
        const alvo = tent.modelo || modelId;
        /* Degrau de linhas, dentro de cada tentativa. Isolamento entre origens
           libera SharedArrayBuffer, o runtime passa a querer o wasm com linhas,
           e para isso precisa criar um Worker de OUTRA origem — o CDN. Sob COEP
           é justamente o que o navegador barra. Em vez de escolher entre
           velocidade e funcionar, tenta com linhas e refaz com uma só. */
        for (let passe = 0; passe < 2; passe++) {
          pedidos = new Set();
          /* Contagem nova para cada passe, e nao so para cada tentativa: um
             passe repete os MESMOS arquivos do zero, e sem zerar aqui o
             `loaded` voltando a zero derrubava a porcentagem. */
          novoDegrau();
          try {
            const pp = await mod.pipeline('automatic-speech-recognition', alvo,
              Object.assign({ progress_callback }, tent.opcoes));
            motorEmUso = tent.motor;
            modeloEmUso = alvo;
            lembrarMotor({ v: MOTOR_VER, modelId, lib: amb.lib, runtime: amb.runtime, proxy: !!amb.proxy,
                           alvo, opcoes: tent.opcoes, motor: tent.motor });
            marcarDegrau(rotuloTentativa(tent), true, alvo);
            /* A VERSAO QUE REALMENTE SUBIU entra na medicao, e nao so no
               relatorio de diagnostico que alguem precisa abrir a mao.
               `TJS_BASES` comeca num `@3` FLUTUANTE: um lancamento 3.x do CDN
               troca a biblioteca do produto sem ninguem tocar em nada, e hoje
               nao ha registro de qual versao rodou em cada medicao — entao dois
               numeros de desempenho podem ser de bibliotecas diferentes sem que
               isso apareca. Fixar a versao e o passo seguinte, e ele precisa de
               uma conferencia no CDN que nao da para fazer daqui; registrar
               qual subiu e o que torna essa conferencia possivel. */
            marco('modelo.pronto', { motor: tent.motor, alvo, degraus: degrauN, cacheQuente,
                                     versoes: versaoOrt(mod), lib: curto(amb.lib) });
            numero('versoes', versaoOrt(mod));
            degraus.push({ rotulo: rotuloTentativa(tent), ok: true, amb: ambRot,
                           ort: versaoOrt(mod), linhas: passe ? 1 : linhasDoWasm(),
                           alvo, arqs: [...pedidos] });
            return pp;
          } catch (e) {
            ultimo = (e && e.message) || String(e);
            causa = classificarQueda(ultimo);
            marcarDegrau(rotuloTentativa(tent), false, alvo);
            degraus.push({ rotulo: rotuloTentativa(tent), ok: false, amb: ambRot,
                           ort: versaoOrt(mod), linhas: passe ? 1 : linhasDoWasm(),
                           erro: ultimo, alvo, arqs: [...pedidos] });
            if (tent.q4 && ERRO_SESSAO.test(ultimo)) marcarSemQ4();
            if (passe === 0 && wasm && wasm.numThreads > 1) {
              wasm.numThreads = 1;
              st(t('linhasCairam'));
              continue;
            }
            break;
          }
        }
        if (tentativas[i+1]) st(t('motorCaiu', tent.motor));
      }
    }

    /* A mensagem amigável NUNCA substitui a técnica: ela vem na frente, e o
       texto do runtime vai junto entre parênteses. */
    marco('modelo.desistiu', { degraus: degrauN, cacheQuente });
    ultimoErroModelo = ultimo || 'não consegui montar o modelo';
    if (ERRO_SESSAO.test(ultimo || '')) throw new Error(t('erroSessao') + ' (' + ultimo + ')');
    throw new Error(ultimoErroModelo);
  }

  let pipe = null, pipeId = null, pipeDev = null, libMod = null;

  /* ---- SOLTAR O MODELO DA MEMÓRIA ----

     `pipe = null` não solta nada. As sessões do ONNX Runtime não vivem no heap
     JavaScript: elas vivem na memória linear do WebAssembly e, no caminho da
     placa, na VRAM. O coletor de lixo não alcança nenhuma das duas — ele libera
     o objeto de 200 bytes que apontava para 250 MB e considera o trabalho feito.

     Três caminhos deste arquivo trocavam de pipeline sem soltar o anterior, e
     nos três a pessoa ficava com DOIS modelos residentes:

       1. trocar de modelo (base → small);
       2. a queda da placa para o processador, que monta um pipeline novo com o
          da placa ainda vivo — o pior dos três, porque acontece justamente na
          máquina que já estava com problema;
       3. "apagar o modelo de voz baixado", que apagava o CACHE em disco e
          deixava o modelo carregado na memória. O botão dizia que tinha
          liberado; não tinha.

     O que NÃO é feito aqui, de propósito: soltar ao fim de cada transcrição.
     Quem transcreve três vídeos seguidos pagaria a montagem inteira três vezes
     — e montar é o passo lento, não o de gastar memória. A decisão certa depende
     de um número que esta máquina não tem (o modelo não sobe aqui); ele está no
     Diagnóstico, na quebra por tipo da memória, e sai da máquina de quem usa. */
  /* Quantas inferências estão correndo agora. Uma inferência em curso segura o
     pipeline numa variável local: soltar a sessão por baixo dela derruba a
     transcrição com uma linha de C++, e o gesto que causa isso é inocente —
     clicar em "apagar o modelo de voz" enquanto a barra anda. Esperar é a única
     coisa correta, e é curto: o que se espera é UMA janela de 20 segundos. */
  let usandoPipe = 0;

  /* ---- ONDE O MOTOR ESTA, DITO POR UM NOME SO ----
   *
   * O estado do motor morava em sete variaveis que podiam se contradizer:
   * `pipe`, `montando`, `usandoPipe`, `adiantando`, `trocaPedida`,
   * `ultimoErroModelo` e o meio-termo de soltar. Cada protecao contra
   * concorrencia foi escrita separado — a fila do `trocarPipe`, o laco de
   * drenagem do `soltarPipe` —, e cada uma resolve o seu caso sem que exista um
   * lugar que diga onde a coisa esta.
   *
   * ELE E DERIVADO, e nao guardado. Um campo `estado = 'inferindo'` escrito a
   * mao seria a oitava variavel a se contradizer com as outras sete, e a
   * primeira a ficar para tras num caminho de erro. A mesma decisao da barra de
   * etapas: quem deriva nao dessincroniza.
   *
   * `soltando` e a unica peca nova, e ela existe porque era o unico estado sem
   * nome: entre `pipe = null` e o `dispose()` terminar ha uma janela em que o
   * motor nao esta pronto, nao esta montando e nao esta inferindo — e uma
   * montagem que comecasse ali alocaria o novo com o velho ainda vivo. */
  let soltando = null;

  const ESTADOS_ASR = ['ocioso', 'montando', 'pronto', 'inferindo', 'soltando', 'caido'];
  function estadoAsr(){
    if (soltando)          return 'soltando';
    if (montando)          return 'montando';
    if (usandoPipe > 0)    return 'inferindo';
    if (pipe)              return 'pronto';
    if (ultimoErroModelo)  return 'caido';
    return 'ocioso';
  }

  /* A transicao entra na regua so quando MUDA. Marcar a cada consulta encheria
     a medicao de repeticao — e o que se quer ver e o caminho, nao a frequencia
     com que alguem perguntou. */
  let estadoAnterior = null;
  function anotarEstado(){
    const agora = estadoAsr();
    if (agora === estadoAnterior) return agora;
    marco('asr.estado', { de: estadoAnterior, para: agora });
    estadoAnterior = agora;
    return agora;
  }
  try { window.__estadoAsr = () => estadoAsr(); } catch (e) {}

  async function soltarPipe(){
    const velho = pipe;
    pipe = null; pipeId = null; pipeDev = null;
    if (!velho) return false;
    let pronto;
    soltando = new Promise((r) => { pronto = r; });
    anotarEstado();
    try {
      return await soltarDeVerdade(velho);
    } finally {
      soltando = null; pronto();
      anotarEstado();
    }
  }

  async function soltarDeVerdade(velho){
    for (let i = 0; usandoPipe > 0 && i < 600; i++) {
      await new Promise(r => setTimeout(r, 100));
    }
    try {
      if (typeof velho.dispose === 'function') await velho.dispose();
      else if (velho.model && typeof velho.model.dispose === 'function') await velho.model.dispose();
      else return false;
    } catch (e) { return false; }
    try { window.__soltou = (window.__soltou || 0) + 1; } catch (e) {}
    return true;
  }

  /* Qual pipeline serve para o que se quer AGORA. A placa entra na conta porque
     a caixa "usar a placa de vídeo" não mudava nada depois do primeiro modelo
     montado: `pipeId !== modelId` era falso, o pipeline antigo era reusado, e a
     caixa virava enfeite até alguém trocar de modelo. */
  const devDesejado = () => usaPlaca() ? 'gpu' : 'cpu';
  const pipeServe = modelId => !!pipe && pipeId === modelId && pipeDev === devDesejado();

  /* ---- MONTA TROCANDO, E UMA DE CADA VEZ ----

     Solta o que estava antes de alocar o novo, e não depois: ao contrário faz
     os dois coexistirem no pico, que é exatamente o instante em que a máquina
     fraca desiste.

     `trocarPipe` é chamado de quatro lugares — o adiantamento da caixa
     "transcrever ao vivo", o clique em Gravar, o passo 2 e a troca de modo no
     meio da transcrição — e nada impedia dois deles de correrem juntos. Quando
     isso acontece, o estrago é o pior que este arquivo conhece: cada um chama
     `soltarPipe()` enquanto `pipe` ainda é nulo, não solta nada, monta o seu, e
     o último a terminar escreve por cima do outro. Dois modelos residentes, um
     deles sem ninguém que saiba soltá-lo — o mesmo vazamento da décima primeira
     rodada, por outra porta.

     E não era teórico: a régua `testes/modelo.mjs` pegava dois vivos em quatro
     corridas de cinco. Um defeito de corrida que aparece em oitenta por cento
     das vezes e some nas outras vinte é justamente o que não se conserta
     olhando — conserta-se tirando a corrida do desenho.

     A regra: a montagem que já está correndo é esperada, e não duplicada. Se o
     que se pede é o MESMO alvo, a promessa em curso é devolvida como está; se é
     outro, ele entra na fila atrás dela — e pergunta de novo, ao chegar a sua
     vez, se ainda precisa montar. */
  let montando = null, montandoAlvo = null;

  function trocarPipe(modelId){
    const alvo = modelId + '|' + devDesejado();
    if (montando && montandoAlvo === alvo) return montando;
    const anterior = montando;
    const p = (async () => {
      if (anterior) { try { await anterior; } catch (e) {} }
      if (pipeServe(modelId)) return pipe;
      await soltarPipe();
      const novo = await buildPipe(modelId);
      pipe = novo; pipeId = modelId; pipeDev = devDesejado();
      return novo;
    })();
    montando = p; montandoAlvo = alvo;
    anotarEstado();
    /* Limpo por último, e só se ainda for o meu: uma montagem que entrou na
       fila depois desta já é a atual, e apagá-la aqui reabriria a porta. */
    p.then(() => {}, () => {}).then(() => {
      if (montando === p) { montando = null; montandoAlvo = null; }
      anotarEstado();
    });
    return p;
  }

  /* O passo 2 esperando o ADIANTAMENTO.

     `adiantarModelo()` começa a baixar o modelo no instante em que a caixa
     "transcrever ao vivo" é marcada, e o clique em Gravar espera essa promessa.
     O passo 2 não esperava: perguntava `pipeServe()`, ouvia "não" — porque
     `pipe` só é atribuído no FIM da montagem — e pedia a sua. Medido com o
     modelo falsificado (`testes/plano.mjs`), com o conserto desligado: duas
     montagens começando com 1,5 s de diferença, que numa máquina de verdade é o
     download inteiro duas vezes.

     A fila do `trocarPipe` já impediria os dois modelos residentes; esperar
     aqui evita a segunda montagem inteira, que é o que custa. */
  async function garantirPipe(modelId){
    /* ESPERAR QUEM ESTA SOLTANDO, e nao so quem esta montando. A fila do
       `trocarPipe` cobria montagem contra montagem; a janela entre `pipe = null`
       e o `dispose()` terminar ficava de fora — e uma montagem que comecasse ali
       alocaria o modelo novo com o velho ainda residente. E o mesmo vazamento da
       decima primeira rodada, pela porta que tinha sobrado. */
    if (soltando) { try { await soltando; } catch (e) {} }
    if (adiantando) { try { await adiantando; } catch (e) {} }
    if (pipeServe(modelId)) return pipe;
    return await trocarPipe(modelId);
  }

  /* O erro que o arquivo de 4 bits produz quando a máquina não consegue abri-lo.
     Ele NÃO acontece ao montar o pipeline: acontece na primeira inferência,
     depois de o catch de buildPipe já ter passado. Sem este degrau a
     transcrição inteira morre e o usuário fica com uma linha de C++. */
  const ERRO_SESSAO = /session|Missing required scale|MatMulNBits|DequantizeLinear|ERROR_CODE/i;

  /* ---- POR QUE ESTE DEGRAU CAIU ----
   *
   * A escada descia INTEIRA, degrau por degrau, qualquer que fosse o motivo da
   * queda. Isso e caro de trÊs jeitos diferentes, e o terceiro e o pior:
   *
   *   - custa TEMPO: seis tentativas onde uma bastava;
   *   - custa BANDA: uma maquina real gastou 353 MB antes de uma sessao subir;
   *   - e custa a ULTIMA CHANCE. Numa maquina sem memoria, insistir e subir
   *     para o degrau de 200 MB e garantir que ela morra com o arquivo maior
   *     na mao, depois de ter baixado tudo.
   *
   * A classificacao e por SINTOMA, e nao por adivinhacao: cada padrao aqui saiu
   * de uma mensagem que apareceu em maquina de verdade. O que nao casa com
   * nenhum volta `null`, e ai a escada desce como sempre desceu — nao saber a
   * causa nao pode ser motivo para tentar menos. */
  const ERRO_MEMORIA = /out of memory|allocation failed|Array buffer allocation|RangeError|OOM|insufficient memory/i;
  const ERRO_REDE    = /Failed to fetch|NetworkError|ERR_(NAME|CONNECTION|INTERNET|NETWORK)|CORS|Load failed|net::/i;
  const ERRO_RUNTIME = /WebAssembly|magic word|wasm|Aborted\(|no available backend|backend not found/i;
  const ERRO_FALTA   = /\b404\b|Could not locate|not found|Unauthorized|\b40[13]\b/i;

  function classificarQueda(msg) {
    const m = String(msg || '');
    /* A ORDEM IMPORTA, e ela e por CONSEQUENCIA: memoria primeiro porque e a
       unica que muda a decisao para PARAR de subir. Uma mensagem que fala de
       memoria E de sessao e um problema de memoria — a sessao so nao subiu
       porque nao havia onde. */
    if (ERRO_MEMORIA.test(m)) return 'memoria';
    if (ERRO_REDE.test(m))    return 'rede';
    if (ERRO_FALTA.test(m))   return 'falta';
    if (ERRO_RUNTIME.test(m)) return 'runtime';
    if (ERRO_SESSAO.test(m))  return 'sessao';
    return null;
  }

  /* O que NAO adianta tentar depois de uma queda dessas. Devolve `true` para
     pular o degrau. Ele so pula o que e comprovadamente inutil: na duvida,
     tenta — um salto errado tira da pessoa a configuracao que teria funcionado,
     e isso e pior do que esperar. */
  function pularDegrau(causa, tent) {
    if (!causa) return false;
    switch (causa) {
      /* MEMORIA: nada maior vai caber. Tudo que baixa mais que o anterior sai
         da fila, e o que resta e o que ja era barato. */
      case 'memoria': return !!tent.caro;
      /* REDE: o repositorio nao respondeu. Trocar o TIPO do arquivo no MESMO
         repositorio pede a mesma maquina de novo; o unico degrau que muda
         alguma coisa e o que troca de repositorio. */
      case 'rede':    return !tent.modelo && !tent.limpar;
      /* FALTA: o arquivo nao existe naquele endereco. Mesmo raciocinio da rede,
         e com mais razao: 404 nao melhora na segunda vez. */
      case 'falta':   return !tent.modelo;
      /* RUNTIME quebrado: nao e o modelo, e o motor. Trocar dtype seis vezes no
         mesmo runtime e seis vezes a mesma queda — quem resolve e o ambiente
         seguinte, entao a escada DESTE ambiente acaba aqui. */
      case 'runtime': return true;
      default:        return false;
    }
  }

  /* ================= O MODO RÁPIDO, OFERECIDO COM O NÚMERO NA FRENTE =========

     O RELATO: 40 minutos de reunião levaram 40 minutos para transcrever. A
     causa eram dois padrões somados — o modelo maior no processador —, e os
     dois já foram trocados. Mas o padrão só ajuda quem começa depois dele:
     quem escolheu o modelo preciso de propósito, ou cuja placa não deu conta,
     continua esperando, e continua sem saber quanto.

     Esta oferta usa o RITMO MEDIDO, e não uma tabela: depois de duas janelas o
     aplicativo já sabe quanto tempo cada uma custa nesta máquina, com este
     áudio. Quando isso projeta uma espera longa e existe uma configuração mais
     rápida ainda não usada, ele diz a previsão e oferece a troca.

     O QUE ELA NÃO FAZ: prometer um múltiplo. "Três vezes mais rápido" seria um
     número que eu não medi na máquina de quem está lendo, e a previsão se
     corrige sozinha assim que a primeira janela do modo novo termina — o que é
     melhor do que qualquer promessa.

     E ela NÃO recomeça. A troca vale da janela seguinte em diante; o que já foi
     transcrito fica. Recomeçar seria cobrar de novo o tempo que a pessoa já
     pagou, exatamente no momento em que ela reclamou do tempo. */
  let trocaPedida = null;

  /* A configuração mais rápida que ainda não está em uso. Derivada do estado,
     e não de uma lista de casos: primeiro a placa (ganho maior, sem custo de
     precisão), depois o modelo menor. */
  function modoMaisRapido(){
    if (navigator.gpu && $('gpu') && !$('gpu').checked) return { gpu: true, rotulo: 'placa' };
    if ($('model') && $('model').value !== 'onnx-community/whisper-base')
      return { modelo: 'onnx-community/whisper-base', rotulo: 'modelo' };
    return null;
  }

  function oferecerTroca(segundosRestantes){
    const cx = $('trocaOferta'); if (!cx) return;
    const alvo = (segundosRestantes > 300) ? modoMaisRapido() : null;
    cx.classList.toggle('hide', !alvo);
    if (!alvo) return;
    $('trocaTxt').textContent =
      t(alvo.rotulo === 'placa' ? 'trocaPlaca' : 'trocaModelo', duracao(segundosRestantes));
    $('trocaBtn').textContent = t('trocaBtn');
    $('trocaBtn').onclick = () => {
      /* A troca é PEDIDA, e aplicada pelo laço entre uma janela e outra. Trocar
         o motor no meio de uma inferência que está correndo é como puxar a
         toalha da mesa posta. */
      trocaPedida = alvo;
      if (alvo.gpu && $('gpu')) { $('gpu').checked = true; $('gpu').dataset.mao = '1'; }
      if (alvo.modelo && $('model')) $('model').value = alvo.modelo;
      mostrarTamanho();
      $('trocaBtn').disabled = true;
      $('trocaTxt').textContent = t('trocaIndo');
    };
  }

  async function transcrever(dados, opts){
    const seg = dados.length / 16000;
    const t0 = performance.now();
    /* ---- A CONTAGEM COBRE A INFERÊNCIA, E SÓ ELA ----

       `usandoPipe` existe para que ninguém solte a sessão por baixo de uma
       inferência em curso: `soltarPipe()` espera enquanto ele for maior que
       zero. Só que a queda da placa é tratada AQUI DENTRO, no `catch`, e o
       decremento morava no `finally` — quer dizer, depois. A recuperação
       chamava `soltarPipe()` estando ela mesma contada como ativa, e a função
       esperava por si própria: 600 ciclos de 100 ms, um minuto parado, na
       máquina que acabou de falhar e no instante mais caro do fluxo, logo
       depois do download.

       Uma inferência que estourou TERMINOU — com erro, mas terminou. Encerrar
       a contagem ao entrar no `catch` é o que diz isso; a bandeira garante que
       o `finally` não desconte duas vezes. */
    let contada = true;
    const encerrarConta = () => {
      if (contada) { contada = false; usandoPipe--; anotarEstado(); }
    };
    usandoPipe++;
    anotarEstado();
    try {
      const r = await pipe(dados, opts);
      relogio.audio += seg; relogio.ms += performance.now() - t0;
      /* O pico pode acontecer NO MEIO da inferencia, entre dois marcos. Uma
         amostra por trecho custa nada e cobre a janela em que o modelo esta
         com o maior numero de tensores vivos. */
      amostrarMemoria('inferencia');
      /* O PRIMEIRO TEXTO. É a medida que descreve a espera de quem está
         olhando: o resto do vídeo pode levar quarenta minutos, mas o que decide
         se a pessoa fecha a aba é quanto tempo a tela ficou muda. */
      marcoUmaVez('texto.primeiro', { ms_desdeOInicio: Math.round(performance.now()) });
      return r;
    } catch (e) {
      const msg = (e && e.message) || String(e);
      if (!(motorEmUso === 'placa de vídeo' && ERRO_SESSAO.test(msg) && libMod)) throw e;
      encerrarConta();
      st(t('motorQuebrou'));
      const idAntes = pipeId;
      /* Não tentar de novo nesta sessão — e marcar como DECIDIDO, senão a
         próxima repintura devolve o padrão "marcada" por cima da placa que
         acabou de falhar, e a queda vira um laço. Isto vem ANTES da troca de
         propósito: é `$('gpu').checked` que o `devDesejado()` lê, então
         desmarcar aqui é o que faz a montagem seguinte nascer de processador
         em vez de repetir o caminho quebrado. */
      if ($('gpu')) { $('gpu').checked = false; $('gpu').dataset.mao = '1'; }
      marcarPlacaCaiu();
      /* ---- E ESQUECER A COMBINAÇÃO LEMBRADA ----

         O atalho do `buildPipe` guarda a combinação que MONTOU — e a queda que
         estamos tratando acontece na INFERÊNCIA, bem depois. Quer dizer: a
         máquina lembrava de um caminho que sobe e morre, e toda recuperação
         seguia o atalho de volta para ele. A régua flagrou isto na fita:
         `soltou webgpu` e, no passo seguinte, `montou webgpu` de novo — a
         placa desmarcada não adiantava nada, porque a escada de degraus nem
         chegava a correr.

         Montar não é funcionar. Uma memória que só sabe da montagem tem que
         ser apagada quando o que falha é o uso. */
      esquecerMotor();
      /* ---- PELA PORTA ÚNICA, E NÃO POR UMA SEGUNDA ----

         Antes, a recuperação montava o pipeline à mão, com `{ dtype:'q8' }` e
         SEM `device:'wasm'` — e o comentário do `buildPipe` explica há muito
         por que isso não pode faltar: sem ele a biblioteca pode escolher a
         placa sozinha quando ela existe, e o degrau "de processador" corre
         pelo mesmo caminho que acabou de falhar. Além do device, esse atalho
         pulava a fila de montagem, a escada de degraus por custo de download,
         o modelo reserva, as opções de threads e o diagnóstico.

         `trocarPipe` já solta o velho antes de alocar o novo e já enfileira —
         é a mesma porta por onde passam os outros quatro chamadores. Aqui não
         havia nada a inventar: havia uma porta a usar. */
      await trocarPipe(idAntes);
      const t1 = performance.now();
      contada = true; usandoPipe++;
      try {
        const r = await pipe(dados, opts);         // o MESMO pedido, uma vez só
        relogio.audio += seg; relogio.ms += performance.now() - t1;
        amostrarMemoria('inferencia');
        return r;
      } finally { encerrarConta(); }
    } finally { encerrarConta(); }
  }
  /* Ligado só pelo botão "Ambos". Sem ele, "Só transcrever" varria os frames
     por conta própria e a escolha da pessoa virava enfeite. */
  let juntarFrames = false;

  /* O "Ambos" morreu de causa natural: ele existia porque as telas dependiam de
     um clique. Agora elas vêm sozinhas quando o vídeo entra, e "transcrever a
     fala" traz as que faltarem junto — que é o que o "Ambos" fazia. Uma escolha
     a menos para quem chega, e nenhum caminho perdido. */

  $('auto').onclick = async () => {
    if (!currentFile) return;
    /* SEMPRE junta. Antes isto dependia do botão "Ambos"; hoje o único jeito de
       chegar aqui sem telas é a varredura automática ter sido cancelada ou ter
       falhado — e nesses dois casos trazer as telas junto é exatamente o que a
       pessoa quer. */
    const juntar = true; juntarFrames = false;
    const modelId = $('model').value, lang = $('lang').value;

    /* Varrer os frames JUNTO, e não depois.

       Os dois trabalhos não disputam nada: a transcrição lê o áudio do arquivo
       pelo AudioContext e, com o proxy ligado, roda num worker do runtime; a
       varredura busca posições no elemento <video> e desenha num canvas. São
       decodificadores diferentes e não há trava entre eles — só a numeração dos
       passos 2 e 3 sugeria uma fila que nunca existiu.

       O ganho é aproximadamente o menor dos dois tempos: num vídeo longo, onde
       a transcrição domina, a varredura sai de graça.

       Regras de bom senso: só dispara se ainda não houver frames (não refaz o
       que a pessoa já fez, nem apaga escolhas dela) e só se a varredura não
       estiver em curso. Se falhar, falha sozinha — a transcrição não pode cair
       por causa de uma varredura em segundo plano. */
    if (juntar && !frames.length && !$('extract').disabled && !liveDur) {
      $('status').textContent = t('extraJunto');
      Promise.resolve().then(() => $('extract').click()).catch(() => {});
    }
    /* O botão desabilitado e mudo deixava a pessoa sem saber se algo estava
       acontecendo — e a transcrição de um vídeo longo leva minutos. Agora ele
       diz o que está fazendo, e a linha ao lado diz o que ela pode fazer. */
    $('auto').disabled = true;
    transcrevendoPct = 0;
    $('auto').textContent = t('autoIndo');
    $('autoDica').textContent = t('autoEspere');
    /* O pedido de parada é DESTA transcrição. Sem zerar aqui, um pedido feito
       na anterior mataria a próxima no primeiro trecho — e a pessoa veria a
       ferramenta desistir sozinha de um trabalho que ela acabou de mandar
       começar. `quartoDito` volta junto, para que a segunda transcrição
       também seja anunciada de quarto em quarto. */
    pararPedido = false; quartoDito = 0; falaParcial = false;
    trabalhando(true, 'transcricao');
    dizerFala(t('trDizIni'));
    relogio.audio = 0; relogio.ms = 0;
    try {
      /* ---- OS DOIS COMEÇAM JUNTOS ----

         Antes: extrair o áudio, e SÓ ENTÃO montar o modelo. Os dois são longos
         — a extração de uma hora de vídeo leva dezenas de segundos, e a
         montagem do modelo leva de segundos (em cache) a um minuto (baixando)
         — e nenhum dos dois precisa do outro. Um é o decodificador de áudio do
         navegador; o outro é rede e compilação de WebAssembly. Somá-los era
         cobrar duas esperas por uma.

         É a mesma conta que já valia para a varredura de quadros, logo acima:
         trabalhos que não disputam nada correm juntos, e o custo é o maior dos
         dois, não a soma.

         O aviso na tela é o da MONTAGEM quando ela existe, e não o da extração:
         entre "extraindo o áudio" e "baixando 77 MB", quem espera precisa ver o
         que explica a espera. */
      let montagem = null;
      if (!pipeServe(modelId) || adiantando) {
        /* O ponto em que a tela ficava em 0% por quase um minuto. */
        esperando(await modeloEmCache(modelId) ? t('modelCache') : t('modelLoad'));
        prog('?');
        montagem = garantirPipe(modelId);
      } else {
        esperando(t('audioExtract')); prog('?');
      }
      /* Os erros são colhidos abaixo, um de cada vez e na ordem certa. Sem
         estes dois `catch` o que perder a corrida vira rejeição sem dono e o
         navegador imprime um aviso que não é sobre nada que a pessoa fez. */
      const audio = decodeTo16k(currentFile).then(d => ({ d }), e => ({ e }));
      if (montagem) montagem = montagem.then(() => null, e => e);

      const rAudio = await audio;
      const eMontagem = montagem ? await montagem : null;
      if (rAudio.e) throw new Error(t('audioFail'));
      if (eMontagem) throw eMontagem;
      const data = rAudio.d;
      if (!data.length) throw new Error(t('noAudio'));
      pararEspera();

      const SR = 16000, WIN = 30 * SR, out = [];
      const inicio = performance.now();
      /* DOIS RELÓGIOS, e é a troca de modo que os separa. `inicio` mede o
         trabalho inteiro — é o que a mensagem do fim conta. `inicioModo` mede
         só o modo em uso, e é dele que sai a previsão: depois de trocar, a
         média dos dois modos descreveria um ritmo que não existe mais e a
         previsão levaria minutos para se corrigir, justo quando a pessoa está
         olhando para ver se a troca adiantou. */
      let inicioModo = inicio, feitosNoModo = 0;

      /* Peneira de silêncio: o Whisper processa SEMPRE 30 segundos, com ou sem
         fala dentro. Uma janela muda custa o mesmo que uma cheia — e ainda
         convida o modelo a inventar texto sobre nada.

         `escolherJanelas` decide entre as janelas retas e as compactadas, e
         devolve as duas no mesmo formato. Ver o comentário longo em
         `planoDeJanelas`. */
      const quadros = quadrosDe(data);
      const limiar = limiarDe(nivelAlto(quadros));
      const escolha = escolherJanelas(data, quadros, limiar, WIN);
      const janelas = escolha.janelas, total = janelas.length;
      const pulados = escolha.mudas;
      let ultimaChave = null;
      /* Em que trecho a pessoa mandou parar. `null` é "foi até o fim", e é o
         que separa uma transcrição completa de uma parcial em todo o resto da
         tela — o texto do fim, o aviso na aba e a linha da fala no painel de
         conclusão. */
      let parouNoMeio = null;
      try { window.__ultimoPlano = { compacta: escolha.compacta, total, retas: escolha.retas,
                                     mudas: escolha.mudas, silencio: escolha.silencio }; } catch (e) {}

      for (let i = 0; i < total; i++) {
        /* A TROCA DE MODO ACONTECE AQUI, entre uma janela e a seguinte.
           `out` não é tocado: as janelas já transcritas continuam valendo, e o
           relógio é zerado para a previsão passar a descrever o modo novo em
           vez da média dos dois. */
        if (trocaPedida) {
          const alvo = trocaPedida; trocaPedida = null;
          const idNovo = alvo.modelo || $('model').value;
          esperando(await modeloEmCache(idNovo) ? t('modelCache') : t('modelLoad'));
          prog('?');
          try { await trocarPipe(idNovo); } catch (e) { st(t('trErr', (e && e.message) || e), 'err'); }
          pararEspera();
          relogio.audio = 0; relogio.ms = 0;
          feitosNoModo = 0; inicioModo = performance.now();
          if ($('trocaOferta')) $('trocaOferta').classList.add('hide');
          if ($('trocaBtn')) $('trocaBtn').disabled = false;
          dizerFala(t('trDizTroca'));
        }
        /* ---- AQUI É ONDE SE PARA ----

           Entre um trecho e o seguinte, no mesmo lugar em que a troca de modo
           acontece e pela mesma razão: cortar uma inferência no meio não é
           possível, e fingir que é seria uma promessa que a tela não cumpre.
           O que já foi transcrito está em `out` e continua valendo — parar
           aqui é ficar com ele, que é o nome do botão. */
        if (pararPedido) { parouNoMeio = i; break; }
        /* As janelas mudas já ficaram de fora na hora de escolher: aqui só
           chega o que vale a viagem ao modelo. */
        const jan = janelas[i], seg = materializar(data, jan);
        const opts = { return_timestamps: true, task: tarefaAsr() };
        if (lang) opts.language = lang;
        const r = await transcrever(seg, opts);
        const chunks = (r && r.chunks && r.chunks.length) ? r.chunks
          : [{ timestamp: [0, seg.length / SR], text: (r && r.text) || '' }];
        chunks.forEach(c => {
          const t = semGagueira((c.text || '').trim()); if (!t) return;
          /* Pelo mapa de volta, e não por uma soma: com o silêncio compactado,
             `base + t` apontaria para o minuto errado da gravação. */
          const a = tempoReal(jan, c.timestamp[0] ?? 0);
          const b = tempoReal(jan, c.timestamp[1] ?? (c.timestamp[0] ?? 0) + 2);
          /* Mesma repetição do caminho ao vivo, mesma regra. Ver o comentário
             em `bombearAsr`. */
          const ch = chaveFala(t);
          if (ultimaChave && ultimaChave.ch === ch && a - ultimaChave.a < 30) return;
          ultimaChave = { ch, a };
          out.push(`${vttTime(a)} --> ${vttTime(Math.max(b, a + 0.4))}\n${t}`);
        });
        /* O TEXTO APARECE ENQUANTO SAI, e não só no fim.

           Antes, `$('tr').value` era escrito uma única vez, depois da última
           janela: numa transcrição de meia hora a pessoa olhava para uma barra
           andando sobre um campo vazio. O texto já existia — 40 das 120 janelas
           prontas — e nada dele estava na tela.

           Ver a fala chegando é a diferença entre esperar e acompanhar. E é o
           mesmo conteúdo: no fim o campo é reescrito com o total, então nada
           depende deste trecho estar certo pela metade. */
        escreverParcial(out);
        const feitos = i + 1, pct = feitos / total * 100;
        feitosNoModo++;
        transcrevendoPct = pct;
        pintarSaidas();
        prog(pct);
        // previsão a partir do ritmo medido NESTE MODO, não de estimativa fixa
        const resta = (performance.now() - inicioModo) / feitosNoModo * (total - feitos) / 1000;
        const sabePrever = feitosNoModo >= 2 && resta > 3;
        if (feitosNoModo >= 2) oferecerTroca(resta);
        /* Cinco lugares em vez de uma frase só: ver `stTr`. A previsão entra
           zerada enquanto o ritmo ainda não foi medido duas vezes neste modo —
           uma previsão feita sobre uma amostra só é chute, e chute sobre
           espera é o que faz alguém desistir de uma coisa que ia ser rápida. */
        stTr(pct, feitos, total, sabePrever ? resta : 0);
        dizerProgresso(pct);
      }
      pararEspera();
      if ($('trocaOferta')) $('trocaOferta').classList.add('hide');
      $('tr').value = 'WEBVTT\n\n' + out.join('\n\n');
      $('tr').readOnly = false;
      refreshTr(); prog(100);
      if (parouNoMeio == null) {
        st(t('trDone', out.length) + (pulados ? ' ' + t('trPulou', pulados) : '') +
           contarDesempenho(), 'ok');
        dizerFala(t('trDizFim', String(out.length)));
        /* O aviso sai daqui, do caminho de SUCESSO, e não do `finally`: um
           "pronto" piscando na aba depois de a transcrição morrer no meio manda
           a pessoa voltar correndo para ler um erro. */
        avisarPronto(t('avisoAbaTr'), t('avisoTr', out.length, duracao((performance.now() - inicio) / 1000)));
      } else {
        /* ---- O QUE FALTA, EM MINUTOS DE GRAVAÇÃO ----

           "Pode sair incompleto" não é informação: não dá para decidir nada com
           ela. O que decide é quanto de gravação ficou de fora, e este número é
           exato — `tempoReal` devolve o instante da gravação em que o primeiro
           trecho não transcrito começa, com o silêncio compactado já desfeito.
           A conta pela contagem de janelas erraria justamente nos áudios em que
           a compactação trabalhou mais.

           Se a parada caiu no último trecho, não falta nada, e dizer que falta
           seria inventar uma perda para assustar quem não perdeu nada. */
        falaParcial = true;
        const ateOnde = tempoReal(janelas[parouNoMeio], 0);
        const inteiro = data.length / SR;
        const resto = Math.max(0, inteiro - ateOnde);
        st(t('trParouOk', out.length) +
           (resto > 20 ? t('trParouFalta', duracao(resto)) : t('trParouFim')) +
           (pulados ? ' ' + t('trPulou', pulados) : ''), 'ok');
        dizerFala(t('trDizParou', String(out.length)));
        avisarPronto(t('avisoAbaTr'), t('avisoTrParcial', out.length));
      }
    } catch (e) {
      prog(null);
      st(t('trErr', (e && e.message ? e.message : e)), 'err');
      dizerFala(t('trDizErro'));
    } finally {
      /* O relógio da espera para aqui de qualquer jeito: se a transcrição
         morrer no meio, um contador que continua andando sobre uma mensagem de
         erro diz que ainda há trabalho onde já não há. */
      pararEspera();
      $('auto').disabled = false;
      $('auto').textContent = t('autoBtn');
      $('autoDica').textContent = '';
      /* Destravado no `finally` e não só no caminho feliz: uma transcrição que
         morre no meio deixaria o campo somente-leitura para sempre, e o texto
         parcial que está lá dentro é justamente o que a pessoa quer salvar. */
      $('tr').readOnly = false;
      transcrevendoPct = null;
      /* A BARRA CHEIA SAI DA TELA. Ela ficava ali, azul e em 100%, dizendo
         nada — é o mesmo defeito que a varredura já tinha corrigido do lado
         dela, e agora ele custava mais: a faixa fixa lê as barras vivas para
         saber se há trabalho correndo, e uma barra parada em 100% a deixava
         acesa para sempre. O fim é dito em palavras, na linha de status. */
      prog(null);
      pintarSaidas();
      sincAmbos();
      /* A gaveta do motor é da transcrição: sem trabalho correndo ela fala de
         um motor que não está fazendo nada. O que a pessoa escolheu — aberta
         ou fechada — fica em `motorAberto` e volta assim na próxima. */
      esconderMotorTr();
      /* O pedido morre com o trabalho que ele pediu para parar. Deixá-lo de pé
         travaria o botão da próxima transcrição em "parando". */
      pararPedido = false;
      trabalhando(false, 'transcricao');
    }
  };

  /* O texto parcial no campo, estrangulado como as miniaturas e pelo mesmo
     motivo — `refreshTr()` reanalisa a transcrição inteira a cada chamada.

     E o campo fica SOMENTE-LEITURA enquanto corre: quem começasse a corrigir o
     que está escrito perderia a correção na próxima janela, que reescreve o
     campo. Um texto que se desfaz enquanto se digita é pior do que um campo
     vazio. Ele destrava no fim, que é quando corrigir passa a valer. */
  let ultimoTexto = 0, jaLevouAoTexto = false;
  function escreverParcial(out){
    const agora2 = performance.now();
    if (agora2 - ultimoTexto < 900) return;
    ultimoTexto = agora2;
    const campo = $('tr');
    if (!campo) return;
    /* ---- E A PESSOA PRECISA ESTAR VENDO O CAMPO ----

       O texto enchia, e ninguém via: `#tr` mora no passo 3, e quem aperta
       "Transcrever a fala" está olhando para o passo 2. Enquanto as telas ainda
       dependiam de um clique, o primeiro quadro levava a página para baixo e o
       campo vinha junto por acidente — mas depois que a varredura passou a
       acontecer sozinha, esse empurrão já tinha acontecido ANTES de a
       transcrição começar, e ela ficava enchendo um campo fora da tela.

       Uma vez só, e pela mesma regra do primeiro quadro: rolar a página por
       baixo de quem está lendo é a coisa mais irritante que uma tela faz. */
    if ($('prevCard')) $('prevCard').classList.remove('hide');
    if (!jaLevouAoTexto) { jaLevouAoTexto = true; irPara('prevCard', true); }
    campo.readOnly = true;
    campo.value = 'WEBVTT\n\n' + out.join('\n\n');
    /* Rolado para o fim: o que interessa é a linha que acabou de chegar. */
    try { campo.scrollTop = campo.scrollHeight; } catch (e) {}
    refreshTr();
  }

  /* A caixa da placa de vídeo some onde não há WebGPU: oferecer um atalho que
     a máquina não tem é só uma forma de fazer a pessoa tentar e não entender o
     resultado.

     ELA NASCE MARCADA quando a máquina tem placa — e por muito tempo nasceu
     desmarcada, com este comentário defendendo a escolha assim: "o caminho da
     placa baixa 206 MB contra 77 MB do processador, e encarecer o primeiro uso
     de todo mundo para acelerar alguns seria pagar no lugar errado".

     O argumento estava certo e a conta estava errada, porque comparava a placa
     com o modelo BASE enquanto o padrão que saía era o SMALL. O que o produto
     realmente entregava era 249 MB no processador — mais download que a placa
     com o base (206 MB) e várias vezes mais lento. A pessoa pagava os dois
     preços.

     Com o base como padrão, marcar a placa custa 206 MB contra 77 MB, e compra
     a diferença entre 40 minutos e alguns. O relato que trouxe isto: uma
     reunião de 40 minutos transcrevendo por 40 minutos.

     `dataset.mao` guarda quem MEXEU. Sem ele, a repintura devolveria o padrão
     por cima da escolha de quem desmarcou de propósito — e a escolha da pessoa
     tem que ganhar do padrão em qualquer repintura. É o mesmo mecanismo do nome
     dos canais de áudio. */
  if ($('gpu')) {
    const cx = $('gpu');
    cx.closest('label').classList.toggle('hide', !navigator.gpu);
    if (!cx.dataset.mao && navigator.gpu) cx.checked = true;
    cx.onchange = () => { cx.dataset.mao = '1'; mostrarTamanho(); };
  }
  $('model').onchange = mostrarTamanho;
  mostrarTamanho();

  /* ================= OS PADRÕES, NESTE NAVEGADOR =================
   *
   * Até o Build 68 os modelos de documento e os padrões do time moravam na
   * conta, num servidor, e chegavam aqui por um link mágico. No 69 o Walkstamp
   * ficou inteiramente grátis e sem servidor — não há conta para guardar nada.
   *
   * Então os modelos ficam NESTE NAVEGADOR (`localStorage`), e o que era "o
   * padrão do time" vira um ARQUIVO: quem configura exporta, o time importa.
   * É o mesmo gesto de mandar um modelo de Word por e-mail, e não exige que
   * nada nosso fique no meio.
   *
   * O que entra no arquivo é configuração — nome e logotipo do cliente, quem
   * emite, a classificação e os modelos. Nada de gravação, de tela ou de
   * texto transcrito. */
  const MODELOS_CHAVE = '__MARCA__.modelos';
  /* UM ESCAPADOR DAQUI. O `esc` do produto é declarado lá embaixo, no bloco
     das saídas, e esta lista é pintada na carga: com um modelo guardado, chamar
     `esc` aqui seria ler um `const` antes da declaração — exceção, e não
     `undefined`. A barra da conta tropeçou na mesma pedra. */
  const escP = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lerModelos = () => {
    try {
      const v = JSON.parse(localStorage.getItem(MODELOS_CHAVE) || '[]');
      return Array.isArray(v) ? v.filter(m => m && m.nome && m.dados) : [];
    } catch (e) { return []; }
  };
  const gravarModelos = (lista) => {
    try { localStorage.setItem(MODELOS_CHAVE, JSON.stringify(lista.slice(0, 60))); return true; }
    catch (e) { return false; }
  };

  /** O que está na tela agora, no formato que o modelo guarda. Os seis campos
   *  são exatamente os que `aplicarModelo()` sabe pôr de volta — guardar mais
   *  seria guardar o que ninguém lê. */
  function modeloDaTela(){
    return {
      cenario:  $('modelo') ? $('modelo').value : '',
      rotulo:   $('unNome') ? ($('unNome').value || '').trim() : '',
      ambiente: $('evAmb') ? $('evAmb').value : '',
      sistema:  $('evSis') ? ($('evSis').value || '').trim() : '',
      layout:   $('layout') ? $('layout').value : '',
      papel:    $('papel') ? $('papel').value : '',
    };
  }

  /* SÓ VALE O QUE O SELETOR CONHECE. Um modelo pode vir de um arquivo que
     outra pessoa exportou, de outra versão — e atribuir a um `<select>` um
     valor que ele não tem não é ignorado: o seletor fica EM BRANCO, e o
     documento sai sem papel nem layout. */
  const escolher = (id, valor) => {
    const el = $(id);
    if (!el || !valor || ![...el.options].some(o => o.value === valor)) return false;
    el.value = valor; el.dispatchEvent(new Event('change'));
    return true;
  };
  function aplicarModelo(m){
    if (!m || !m.dados) return;
    const d = m.dados;
    escolher('modelo', d.cenario);
    if (d.rotulo && $('unNome')) { $('unNome').value = d.rotulo; $('unNome').dispatchEvent(new Event('input')); }
    escolher('evAmb', d.ambiente);
    if (d.sistema && $('evSis') && !$('evSis').value.trim()) $('evSis').value = d.sistema;
    escolher('layout', d.layout);
    escolher('papel', d.papel);
    $('modelosMsg').textContent = t('mdAplicado', m.nome);
    if (frames.length) render();
  }

  /* MESMO NOME, MESMO MODELO: salvar de novo com um nome que já existe troca o
     conteúdo dele, em vez de criar um segundo com o mesmo nome — dois itens
     iguais numa lista são uma pergunta que ninguém sabe responder. */
  function salvarModeloLocal(){
    const nome = (prompt(t('mdSalvarNome')) || '').trim().slice(0, 60);
    if (!nome) return;
    const lista = lerModelos().filter(m => m.nome !== nome);
    lista.push({ id: String(Date.now()), nome, dados: modeloDaTela() });
    $('modelosMsg').innerHTML = gravarModelos(lista)
      ? `<span class="ok">${t('mdSalvo', escP(nome))}</span>`
      : `<span class="err">${t('mdSalvoNao')}</span>`;
    pintarModelos();
  }
  if ($('mdSalvar')) $('mdSalvar').onclick = salvarModeloLocal;

  function pintarModelos(){
    const cx = $('modelosCx'); if (!cx) return;
    const lista = lerModelos();
    const sel = $('modeloCliente');
    sel.classList.toggle('hide', !lista.length);
    document.querySelector('label[for="modeloCliente"]').classList.toggle('hide', !lista.length);
    if ($('mdApagar')) $('mdApagar').classList.toggle('hide', !lista.length);
    if (!lista.length) return;
    sel.innerHTML = `<option value="">${t('mdNenhum')}</option>` +
      lista.map(m => `<option value="${escP(m.id)}">${escP(m.nome)}</option>`).join('');
    sel.onchange = () => aplicarModelo(lerModelos().find(x => String(x.id) === sel.value));
  }
  if ($('mdApagar')) $('mdApagar').onclick = () => {
    const sel = $('modeloCliente');
    const m = lerModelos().find(x => String(x.id) === sel.value);
    if (!m) { $('modelosMsg').textContent = t('mdEscolhaPrimeiro'); return; }
    if (!confirm(t('mdApagarConf', m.nome))) return;
    gravarModelos(lerModelos().filter(x => x.id !== m.id));
    $('modelosMsg').textContent = t('mdApagado', m.nome);
    pintarModelos();
  };

  /* ---- O ARQUIVO DE PADRÕES ----
     Exportar junta o que define a CARA do documento: os modelos, a marca do
     cliente (nome e logotipo), quem emite e a classificação. Importar faz o
     caminho de volta e soma os modelos aos que já existem — trocar a lista de
     quem importa pela de quem exportou apagaria o trabalho de alguém sem
     perguntar. */
  const PADROES_TIPO = 'walkstamp.padroes';
  function exportarPadroes(){
    const pacote = {
      tipo: PADROES_TIPO, versao: 1,
      modelos: lerModelos(),
      marca: { nome: marcaCliente.nome || '', img: marcaCliente.img || null },
      emissor: ($('docEmissorCampo') && $('docEmissorCampo').value || '').trim(),
      classificacao: ($('docClass') && $('docClass').value) || '',
    };
    const blob = new Blob([JSON.stringify(pacote, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'padroes-walkstamp.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    $('modelosMsg').innerHTML = `<span class="ok">${t('pdExportado')}</span>`;
  }
  /* O ARQUIVO VEM DE FORA, então nada nele é confiado: só entram os campos
     conhecidos, com o tipo conhecido, e o logotipo só se for uma imagem PNG ou
     JPEG embutida e de tamanho razoável — um endereço de internet faria a
     ferramenta buscar algo de fora para pôr dentro do documento. */
  async function importarPadroes(arq){
    let p;
    try { p = JSON.parse(await arq.text()); } catch (e) { p = null; }
    if (!p || p.tipo !== PADROES_TIPO) {
      $('modelosMsg').innerHTML = `<span class="err">${t('pdArquivoRuim')}</span>`; return;
    }
    const texto = (v, n) => (typeof v === 'string' ? v : '').slice(0, n).trim();
    const vindos = (Array.isArray(p.modelos) ? p.modelos : []).slice(0, 60)
      .filter(m => m && typeof m.nome === 'string' && m.dados && typeof m.dados === 'object')
      .map((m, i) => ({ id: String(Date.now() + i), nome: texto(m.nome, 60),
                        dados: Object.fromEntries(['cenario', 'rotulo', 'ambiente', 'sistema', 'layout', 'papel']
                          .map(k => [k, texto(m.dados[k], 80)])) }))
      .filter(m => m.nome);
    const nomes = new Set(vindos.map(m => m.nome));
    gravarModelos(lerModelos().filter(m => !nomes.has(m.nome)).concat(vindos));
    if (p.marca && typeof p.marca === 'object') {
      const nome = texto(p.marca.nome, 60);
      if (nome) { marcaCliente.nome = nome; if ($('mcNome')) $('mcNome').value = nome; }
      const im = p.marca.img;
      if (im && typeof im.url === 'string' && /^data:image\/(png|jpeg);base64,/.test(im.url) &&
          im.url.length < 1500000 && +im.w > 0 && +im.h > 0) {
        marcaCliente.img = { url: im.url, w: +im.w, h: +im.h };
      }
    }
    if ($('docEmissorCampo') && typeof p.emissor === 'string') $('docEmissorCampo').value = texto(p.emissor, 80);
    if ($('docClass') && ['', 'Int', 'Conf', 'Restr'].includes(p.classificacao)) $('docClass').value = p.classificacao;
    guardarMarca();
    pintarMarcaCliente();
    pintarModelos();
    $('modelosMsg').innerHTML = `<span class="ok">${t('pdImportado', vindos.length)}</span>`;
  }
  if ($('pdExportar')) $('pdExportar').onclick = exportarPadroes;
  if ($('pdImportar')) $('pdImportar').onclick = () => $('pdArq').click();
  if ($('pdArq')) $('pdArq').onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importarPadroes(f);
    e.target.value = '';
  };

  /* ---- marca do cliente no documento ----

     Uma consultoria entrega evidência com a marca do cliente final, não com a
     nossa. Foi a primeira feature do plano pago; desde o Build 69 é de todo
     mundo, porque o produto inteiro ficou grátis.

     O logotipo NÃO sai daqui: é lido pelo navegador e desenhado dentro do PDF,
     do Word e do HTML como qualquer frame. E agora fica GUARDADO NESTE
     NAVEGADOR — com a conta fora, era a conta que lembrava a marca de uma
     visita para a outra, e alguém tem que lembrar. Tirar o logotipo e apagar o
     nome é esquecer. */
  let marcaCliente = { nome: '', img: null };
  const MARCA_CHAVE = '__MARCA__.marcaDoCliente';
  function guardarMarca(){
    try {
      const emissor = ($('docEmissorCampo') && $('docEmissorCampo').value || '').trim();
      if (!marcaCliente.nome && !marcaCliente.img && !emissor) { localStorage.removeItem(MARCA_CHAVE); return; }
      localStorage.setItem(MARCA_CHAVE, JSON.stringify({ nome: marcaCliente.nome || '', img: marcaCliente.img || null, emissor }));
    } catch (e) {}
  }
  (function lerMarcaGuardada(){
    try {
      const g = JSON.parse(localStorage.getItem(MARCA_CHAVE) || 'null');
      if (!g) return;
      if (typeof g.nome === 'string') { marcaCliente.nome = g.nome.slice(0, 60); if ($('mcNome')) $('mcNome').value = marcaCliente.nome; }
      if (g.img && typeof g.img.url === 'string' && /^data:image\/(png|jpeg);base64,/.test(g.img.url))
        marcaCliente.img = { url: g.img.url, w: +g.img.w || 1, h: +g.img.h || 1 };
      if (typeof g.emissor === 'string' && $('docEmissorCampo')) $('docEmissorCampo').value = g.emissor.slice(0, 80);
    } catch (e) {}
  })();

  function pintarMarcaCliente(){
    const box = $('marcaBox'); if (!box) return;
    $('mcPrev').classList.toggle('hide', !marcaCliente.img);
    $('mcTirar').classList.toggle('hide', !marcaCliente.img);
    if (marcaCliente.img) $('mcPrev').src = marcaCliente.img.url;
  }

  $('mcNome').oninput = () => { marcaCliente.nome = $('mcNome').value.trim(); guardarMarca(); };
  if ($('docEmissorCampo')) $('docEmissorCampo').oninput = guardarMarca;
  $('mcArq').onclick = () => $('mcFile').click();
  $('mcTirar').onclick = () => { marcaCliente.img = null; $('mcFile').value = ''; guardarMarca(); pintarMarcaCliente(); };

  $('mcFile').onchange = async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      /* Redesenhado num PNG nosso, e não guardado como veio. Dois motivos: o
         jsPDF não sabe desenhar SVG, e um arquivo de 8 MB dentro de cada página
         do documento é um documento que ninguém consegue mandar por e-mail. */
      const url = URL.createObjectURL(f);
      const im = await new Promise((ok2, erro) => {
        const i = new Image(); i.onload = () => ok2(i); i.onerror = erro; i.src = url;
      });
      const alvo = 220;                       // altura suficiente para imprimir bem
      const esc = Math.min(1, alvo / (im.naturalHeight || alvo));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round((im.naturalWidth || alvo) * esc));
      cv.height = Math.max(1, Math.round((im.naturalHeight || alvo) * esc));
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      marcaCliente.img = { url: cv.toDataURL('image/png'), w: cv.width, h: cv.height };
      guardarMarca();
      pintarMarcaCliente();
      $('mcMsg').textContent = '';
    } catch (err) {
      $('mcMsg').innerHTML = `<span class="err">${t('mcErro')}</span>`;
    }
  };


  /* O nome do cliente também vem no link (`?marca=`), para quem coordena
     mandar um endereço que já abre com o cliente certo.

     O logotipo NÃO vem: um endereço não carrega um arquivo, e apontar para uma
     imagem na internet faria a ferramenta buscar algo de fora para colocar
     dentro do documento. A promessa é que nada entra e nada sai; o logotipo
     continua sendo um arquivo que a pessoa escolhe uma vez. */
  function marcaDaUrl(){
    let q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    const nome = q.get('marca');
    if (!nome) return;
    marcaCliente.nome = nome.slice(0, 60).trim();
    if ($('mcNome')) $('mcNome').value = marcaCliente.nome;
    pintarMarcaCliente();
  }
  marcaDaUrl();
  pintarMarcaCliente();
  pintarModelos();

  $('limparModelo').onclick = async () => {
    $('limparModelo').disabled = true;
    try {
      const n = await limparCacheModelo();
      esquecerMotor();                 // a combinação lembrada apontava para o que acabou de sumir
      /* E SOLTA O QUE ESTÁ CARREGADO. Antes isto era `pipe = null`, que apagava
         o cache do disco e deixava os 250 MB do modelo na memória da aba — com o
         botão dizendo que tinha liberado. */
      await soltarPipe();              // a próxima transcrição remonta do zero
      /* No #diagStatus, e não no #astatus: este último vive dentro da dobra e
         some junto com ela quando o cartão está travado — que é quando o botão
         costuma ser usado. */
      $('diagStatus').innerHTML = n
        ? `<span class="ok">${t('limparFeito', n)}</span>` : t('limparVazio');
      st(n ? t('limparFeito', n) : t('limparVazio'), n ? 'ok' : '');
    } finally { $('limparModelo').disabled = false; }
  };

  /* O diagnóstico agora tem dois destinos: a tela (quando alguém abre o
     Diagnóstico pelo aviso de erro) e o corpo de um recado. A função é a
     mesma; o que muda é para onde o texto vai. */
  async function coletarDiag(out){
    out.classList.remove('hide');
    const L = []; const say = s => { L.push(s); out.textContent = L.join('\n'); };
    say('--- diagnóstico ---');
    /* A PRIMEIRA LINHA, e de propósito: é a que responde "qual versão você está
       usando" sem ninguém precisar perguntar. */
    say('versão        : ' + VERSAO + (location.protocol === 'file:' ? '  (offline)' : ''));
    say('endereço      : ' + location.protocol);
    say('navegador     : ' + navigator.userAgent.slice(0, 110));
    say('WebGPU        : ' + (navigator.gpu ? 'disponível' : 'ausente'));
    /* ---- O TAMANHO DA JANELINHA, ONDE DÁ PARA LER ----
       Ele estava indo para o relatório da captura, que só é gravado quando a
       gravação PARA — e chegou de volta como "não achei o erro". Uma medida
       que só existe depois do fato não serve para conferir o fato.
       Aqui ela sai a qualquer hora, pelo botão de diagnóstico, e diz as duas
       coisas: o que foi pedido e o que o navegador devolveu. */
    say('erro no editor: ' + (erroEditor || 'nenhum'));
    say('janela PiP    : ' + (
      !('documentPictureInPicture' in window) ? 'não existe neste navegador'
      : ultimoTamEditor ? ('editor pediu ' + ultimoTamEditor.pediu +
                           ', veio ' + ultimoTamEditor.veio)
      : 'existe; o editor ainda não foi aberto nesta aba') +
      '   tela=' + (function(){ try { return screen.availWidth + 'x' + screen.availHeight; }
                                catch (e) { return '?'; } })());
    say('janelinha     : ' + (ultimoTamFita
      ? (ultimoTamFita.modo + ' pediu ' + ultimoTamFita.pediu + ', veio ' + ultimoTamFita.veio)
      : 'ainda não aberta nesta aba'));
    say('cache/isolam. : caches=' + (typeof caches !== 'undefined') +
        ' crossOriginIsolated=' + (window.crossOriginIsolated === true));
    try { const m = await loadLib();
          say('biblioteca    : OK -> ' + tjsEmUso);
          say('versões       : ' + versaoOrt(m)); }
    catch (e) {
      say('biblioteca    : FALHOU em todos os endereços');
      tjsErros.forEach(x => say('              -> ' + x.slice(0, 200)));
    }
    const W = 'https://huggingface.co/onnx-community/whisper-base/resolve/main/onnx/encoder_model.onnx';
    try { const r = await fetch('https://huggingface.co/onnx-community/whisper-base/resolve/main/config.json');
          say('config modelo : HTTP ' + r.status + (r.ok ? ' OK' : ' <-- problema')); }
    catch (e) { say('config modelo : FALHOU -> ' + (e && e.message)); }

    // O peso é grande e o Hugging Face redireciona para outro servidor.
    // Testamos das três formas: o cabeçalho Range pode quebrar o link assinado
    // sem que o download real (que não usa Range) tenha problema algum.
    try { const r = await fetch(W, { headers:{ Range:'bytes=0-64' } });
          say('peso c/ Range : HTTP ' + r.status + (r.ok || r.status === 206 ? ' OK' : ' <-- problema')); }
    catch (e) { say('peso c/ Range : FALHOU -> ' + (e && e.message)); }
    try { const c = new AbortController();
          const r = await fetch(W, { signal: c.signal });   // GET normal, igual ao do download real
          const len = r.headers.get('content-length');
          c.abort();
          say('peso GET puro : HTTP ' + r.status + (r.ok ? ' OK' : ' <-- problema') +
              (len ? ' (' + (len/1048576).toFixed(1) + ' MB)' : '')); }
    catch (e) { say('peso GET puro : FALHOU -> ' + (e && e.message)); }
    for (let i = 0; i < WASM_BASES.length; i++) {
      const u = WASM_BASES[i] + WASM_PROBE;
      try { const r = await fetch(u, { headers:{ Range:'bytes=0-16' } });
            say('wasm opção ' + (i+1) + '  : HTTP ' + r.status + (r.ok || r.status === 206 ? ' OK' : ' <-- 404')); }
      catch (e) { say('wasm opção ' + (i+1) + '  : FALHOU -> ' + (e && e.message)); }
    }
    const b = await findWasmBase();
    say('wasm de fábrica: ' + (wasmPadrao === undefined ? '(a biblioteca resolve sozinha)' : wasmPadrao));
    say('wasm reserva  : ' + (b || 'nenhum respondeu'));

    /* ---- MEMÓRIA, medida na máquina de quem usa ----

       A pergunta que ficou em aberto: quanto uma gravação de duas horas ocupa de
       verdade, com fila de áudio e clipes, e não só os quadros. Daqui eu consigo
       medir os quadros (13,6 KB cada, medido) e não consigo medir o modelo de
       voz, que é o suspeito de dominar tudo — ele não sobe nesta máquina.

       `measureUserAgentSpecificMemory` responde a pergunta inteira, incluindo
       worker, WebAssembly e Blob, e ela existe justamente porque a página é
       isolada entre origens (o `credentialless` do `next.config.mjs`, que a
       proposta queria trocar por `require-corp` e que é o que faz isto e o
       `SharedArrayBuffer` funcionarem).

       Ela é lenta de propósito — o navegador espera uma coleta de lixo — e por
       isso mora aqui, no botão que se aperta quando há um problema, e não num
       laço durante a gravação. */
    say('');
    say('memória:');
    {
      let bytes = 0;
      for (const f of frames) {
        [f.img, f.tarjado, f.orig].forEach(im => { if (im) bytes += pesoDe(im); });
      }
      say('  quadros nesta aba: ' + frames.length + '   ' + (bytes / 1048576).toFixed(1) + ' MB' +
          (frames.length ? '   (' + (bytes / frames.length / 1024).toFixed(1) + ' KB cada)' : ''));
      /* ---- OS TRÊS NÚMEROS DA IMAGEM ----
         Esta pergunta — "por que a imagem saiu ruim?" — custou três rodadas de
         investigação, e nenhuma delas precisava ter acontecido: a resposta
         inteira cabe em três números que o produto sabia e não dizia. A tela
         que a pessoa tem, o que o navegador entregou, e o que virou quadro.
         Quando os dois primeiros divergem, a culpa é do navegador ou do
         constraint; quando o terceiro diverge, é do produto. */
      {
        const tela = screen.width + '×' + screen.height +
                     ((window.devicePixelRatio || 1) !== 1
                       ? ' ×' + (window.devicePixelRatio || 1) + ' = ' +
                         Math.round(screen.width * window.devicePixelRatio) + '×' +
                         Math.round(screen.height * window.devicePixelRatio)
                       : '');
        const v = $('v');
        const entregue = (v && v.videoWidth) ? v.videoWidth + '×' + v.videoHeight : '—';
        const q0 = frames.find(f => f.img);
        const quadro = q0 ? q0.img.w + '×' + q0.img.h : '—';
        const sp = frames.filter(f => f.img && f.img.semPerda).length;
        say('  tela desta máquina: ' + tela);
        say('  o navegador deu  : ' + entregue);
        say('  o quadro tem     : ' + quadro +
            (frames.length ? '   ' + sp + ' de ' + frames.length + ' sem perda' : ''));
      }
      say('  clipes de vídeo  : ' + frames.filter(f => f.clipe).length);
      say('  espelho no disco : ' +
          (!(await espelhoServe()) ? (espelhoExiste()
              ? 'o navegador tem OPFS mas ele recusou aqui (de file:// a origem é opaca)'
              : 'este navegador não tem OPFS')
            : !espelhoQuer() ? 'desligado pela pessoa'
            : espelho ? ('gravando — ' + espelho.n + ' telas' +
                         (espelho.erro ? '   FALHOU: ' + espelho.erro : ''))
            : 'ligado (nenhuma gravação em curso)'));
      if (performance.measureUserAgentSpecificMemory) {
        try {
          const r = await performance.measureUserAgentSpecificMemory();
          say('  a aba inteira    : ' + (r.bytes / 1048576).toFixed(1) + ' MB');
          /* Por tipo, porque um total sozinho não se interpreta: 300 MB de
             WebAssembly e 300 MB de imagem pedem consertos opostos. */
          const porTipo = {};
          (r.breakdown || []).forEach(b2 => {
            const k = (b2.types || ['?']).join('+');
            porTipo[k] = (porTipo[k] || 0) + b2.bytes;
          });
          Object.entries(porTipo).sort((x, y) => y[1] - x[1]).slice(0, 6)
            .forEach(([k, v]) => say('     ' + (v / 1048576).toFixed(1).padStart(8) + ' MB  ' + k));
        } catch (e) { say('  a aba inteira    : não deu para medir (' + ((e && e.message) || e) + ')'); }
      } else {
        /* A API só é EXPOSTA em página isolada entre origens, então a ausência é
           ambígua — e um diagnóstico ambíguo manda procurar no lugar errado.
           O `crossOriginIsolated` desfaz a dúvida em uma palavra. */
        say('  a aba inteira    : não disponível   (isolamento entre origens: ' +
            (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated ? 'sim' : 'não') +
            ' — de file:// e sem os cabeçalhos do site ela não existe)');
      }
    }

    say('');
    say('última gravação de tela:');
    if (!motivosFrame) say('  (nenhuma gravação nesta aba ainda)');
    else {
      const m = motivosFrame;
      say('  frames guardados : ' + (m.frames == null ? '?' : m.frames) +
          '   de um limite de ' + (m.limite_max || '?'));
      say('  duração          : ' + (m.segundos == null ? '?' : m.segundos.toFixed(1) + ' s') +
          '   laço a cada ' + (m.passo_ms || '?') + ' ms');
      say('  vídeo            : ' + (m.video || '?'));
      say('  recusas: sem imagem do vídeo=' + (m.semVideo || 0) +
          '  falha ao ler a tela=' + (m.semAssinatura || 0) +
          '  falha ao gravar a imagem=' + (m.semImagem || 0) +
          '  mudança abaixo do limiar=' + (m.poucaMudanca || 0) +
          '  limite atingido=' + (m.limite || 0));
      if (m.erroImagem) say('  erro ao gravar a imagem: ' + String(m.erroImagem).slice(0, 200));
      /* O fio principal. Esta linha existe para uma pergunta que só a máquina de
         quem usa responde: em qual degrau da escada do Whisper ela caiu, e
         quanto isso custou de travamento. */
      say('  fio principal    : bloqueado ' + Math.round(m.bloqueio || 0) + ' ms' +
          (m.segundos ? ' em ' + m.segundos.toFixed(0) + ' s (' +
            ((m.bloqueio || 0) / (m.segundos * 1000) * 100).toFixed(1) + '%)' : '') +
          '   pior tarefa ' + Math.round(m.piorTarefa || 0) + ' ms' +
          (m.tarefas ? '   (' + m.tarefas + ' tarefas longas)' : '   (nenhuma tarefa longa)'));
      say('  transcrição      : ' + (m.comTr ? 'ligada' : 'desligada') +
          '   motor: ' + (m.motor || '(não subiu)'));
      say('  mudança: maior vista=' + (m.maiorDiff || 0).toFixed(1) +
          '   limiar em vigor=' + (m.limiar || 0).toFixed(1) + '   (escala 0–255)');
      say('    das duas partes: média=' + (m.maiorMedia || 0).toFixed(1) +
          '   área=' + (m.maiorArea || 0).toFixed(1) +
          '  (' + ((m.maiorArea || 0) / 2.55).toFixed(1) + '% das células)');
    }

    say('');
    say('modelo guardado neste navegador:');
    const guardado = await listarCacheModelo();
    if (!guardado.length) say('  (nada guardado — vai baixar)');
    guardado.slice(0, 20).forEach(g => say('  ' + (g.bytes == null ? '?' :
      (g.bytes/1048576).toFixed(1) + ' MB').padStart(9) + '  ' + g.url.replace(/^https?:\/\//, '')));
    if (guardado.length > 20) say('  (+ ' + (guardado.length - 20) + ' arquivo(s))');

    say('');
    say('vídeo de exemplo:');
    say('  H.264 no navegador: ' + (document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"') || 'NAO suportado'));
    for (const base of DEMO_BASES) {
      for (const arq of ['exemplo.' + demoLang() + '.mp4', 'exemplo.' + demoLang() + '.webm', 'exemplo.' + demoLang() + '.vtt']) {
        try { const r = await fetch(base + arq, { method:'HEAD' });
              say('  ' + (base + arq).padEnd(46) + ' HTTP ' + r.status); }
        catch (e) { say('  ' + (base + arq).padEnd(46) + ' FALHOU -> ' + (e && e.message)); }
      }
    }
    /* A parte que faltava. O diagnóstico dizia que a rede estava boa e parava
       aí — numa máquina onde a rede ESTÁ boa e o modelo não abre, isso não
       ajuda ninguém. Agora ele TENTA montar o modelo de verdade e imprime o
       que aconteceu em cada degrau, com o erro do runtime em cada um. */
    say('');
    say('montagem do modelo:');
    try {
      await buildPipe($('model').value);
      say('  montou em: ' + motorEmUso);
    } catch (e) {
      say('  NÃO montou.');
    }
    if (!degraus.length) say('  (nenhum degrau chegou a ser tentado)');
    degraus.forEach((d, i) => {
      /* Sem padEnd: os rótulos passaram a ser longos e a coluna fixa colava
         "sem otimização" em "falhou". Uma linha por informação lê melhor num
         relatório que é copiado e colado. */
      if (d.pulado) {
        /* O degrau pulado entra no relatorio dizendo POR QUE. Sem isso, quem le
           conta menos tentativas do que a escada tem e conclui que ela desistiu
           cedo demais — quando na verdade ela pulou o que nao adiantava. */
        say('  ' + (i+1) + '. ' + d.rotulo + '  -> pulado (' + d.causa + ')');
        return;
      }
      say('  ' + (i+1) + '. ' + d.rotulo + '  -> ' + (d.ok ? 'OK' : 'falhou') +
          '  [linhas=' + d.linhas + ']');
      if (d.amb)  say('     ambiente: ' + d.amb + (d.ort ? '  [' + d.ort + ']' : ''));
      if (d.alvo) say('     modelo: ' + d.alvo);
      say('     arquivos pedidos: ' + (d.arqs && d.arqs.length ? d.arqs.join(', ')
                                       : '(nenhum — veio tudo do cache)'));
      if (d.erro) say('     erro: ' + String(d.erro).slice(0, 260));
    });

    say('--- fim ---');
    st(t('diagDone'), 'ok');
  }

  /* ---- UM RELATÓRIO SÓ, COM DONO E COM IDADE ----

     O coletor é chamado de três lugares — o aviso de erro da gravação, o botão
     do painel de chamados e o modal do recado — e o que ele produz é o MESMO
     relatório. Guardá-lo aqui resolve dois problemas de uma vez.

     O primeiro é o que fez o WS-0005 chegar com `diagnostico = "…"`, um
     caractere: a coleta é assíncrona (leva 1 s com a rede boa e passa de 10 s
     quando ela está ruim, que é justamente a máquina de quem está reclamando),
     e o botão Enviar não esperava por ela. Quem descrevia o problema rápido e
     apertava enviar mandava o texto de espera no lugar do relatório — e o
     chamado chegava aqui sem a única parte que a pessoa não sabe escrever.
     Medido no banco: dos dois chamados abertos pela ferramenta, NENHUM trazia
     relatório de verdade.

     O segundo é o desperdício ao contrário: coletar de novo um relatório que
     acabou de ser feito. `IDADE_DIAG` é curta de propósito — um relatório de
     dois minutos atrás descreve outra máquina se a gravação aconteceu no meio,
     e um relatório velho é pior que nenhum, porque parece atual. */
  const IDADE_DIAG = 90000;
  let diagTexto0 = '', diagEm = 0, diagIndo = null;

  /* Devolve o relatório, reaproveitando o que ainda vale. `forcar` é para o
     botão: quem aperta Diagnóstico está pedindo a foto de AGORA. */
  function relatorio(forcar){
    if (!forcar && diagTexto0 && (performance.now() - diagEm) < IDADE_DIAG)
      return Promise.resolve(diagTexto0);
    if (diagIndo) return diagIndo;
    diagIndo = (async () => {
      const alvo = document.createElement('pre');
      await coletarDiag(alvo);
      diagTexto0 = alvo.textContent || '';
      diagEm = performance.now();
      return diagTexto0;
    })().finally(() => { diagIndo = null; });
    return diagIndo;
  }


  /* ---- o recado: ideia, elogio ou problema ----
     O diagnóstico vai ANEXADO, e marcado por padrão. Quem tem um problema quer
     contar o problema; a lista de capacidades do navegador é o que NÓS
     precisamos, e pedi-la de quem já está irritado é pedir errado. Quem não
     quiser mandar, desmarca — e ela fica visível antes de sair. */
  /* ---- UM DIÁLOGO MODAL PRENDE O FOCO, OU NÃO É MODAL ----

     Os três diálogos da ferramenta declaram `aria-modal="true"`. Medido, o
     recado (`#fbModal`) deixava o foco sair em 21 de 25 tabulações: quem usa
     teclado ou leitor de tela saía para a página de trás com o diálogo aberto,
     e o `aria-modal` estava dizendo à tecnologia assistiva uma coisa que não
     era verdade. Dizer o falso para um leitor de tela é pior do que não dizer
     nada: ele para de anunciar o que está atrás justamente porque acreditou.

     A trava usa `inert`, que o produto já usa para travar cartão — ele tira o
     ramo da ordem de foco E da árvore de acessibilidade, que é exatamente o
     que se quer, e não precisa de laço de teclas.

     E ela sobe até o corpo tornando inertes os IRMÃOS de cada nível: os
     diálogos não são filhos diretos do `body`, então marcar só os irmãos do
     topo deixaria vivo tudo que divide o pai com eles. */
  let modalAnterior = null;
  function modalPrender(dlg, abrir){
    if (abrir) {
      modalAnterior = document.activeElement;
      for (let n = dlg; n && n.parentElement && n !== document.body; n = n.parentElement) {
        for (const irmao of n.parentElement.children) {
          if (irmao === n || irmao.hasAttribute('inert')) continue;
          irmao.setAttribute('inert', '');
          irmao.dataset.inerteModal = '1';
        }
      }
    } else {
      document.querySelectorAll('[data-inerte-modal]').forEach(e => {
        e.removeAttribute('inert');
        delete e.dataset.inerteModal;
      });
      /* O foco volta de onde saiu. Sem isto o teclado recomeça no topo da
         página, e quem fechou o diálogo perde o lugar onde estava. */
      /* B125: quem abriu pelo menu do "?" volta para o "?": o item do menu
         já não está à vista quando o diálogo fecha. */
      if (modalAnterior && modalAnterior.closest && modalAnterior.closest('#ajudaMenu') && $('ajudaMenu') && $('ajudaMenu').hidden && $('ajudaBtn')) modalAnterior = $('ajudaBtn');
      if (modalAnterior && document.contains(modalAnterior)) {
        try { modalAnterior.focus(); } catch (e) {}
      }
      modalAnterior = null;
    }
  }

  let fbTipo = 'problema';
  let fbDiagPronto = null;
  const fbAbrir = async (abrir) => {
    $('fbModal').classList.toggle('hide', !abrir);
    modalPrender($('fbModal'), abrir);
    if (!abrir) return;
    pintarFbTipo();
    $('fbTexto').focus();
    /* Coletado A CADA abertura, e não uma vez só. O relatório em cache era um
       defeito silencioso: quem gravava, batia num problema e abria o recado
       mandava o diagnóstico de ANTES da gravação — justamente sem a parte que
       explicaria o problema. */
    $('fbDiagOut').textContent = t('diagIndo');
    /* A PROMESSA fica guardada, e é ela que o Enviar espera. Sem isto o campo
       ainda dizia "montando o relatório…" quando o recado partia, e era esse
       texto que viajava no lugar do relatório. */
    fbDiagPronto = relatorio(false)
      .then(txt => { $('fbDiagOut').textContent = txt; return txt; })
      .catch(() => { $('fbDiagOut').textContent = t('diagFalhou'); return ''; });
    await fbDiagPronto;
  };
  function pintarFbTipo(){
    document.querySelectorAll('.fbTipo').forEach(b2 =>
      b2.classList.toggle('on', b2.dataset.tipo === fbTipo));
  }
  if ($('avisar')) {
    $('avisar').onclick = () => fbAbrir(true);
    $('fbFechar').onclick = () => fbAbrir(false);
    $('fbModal').addEventListener('click', e => { if (e.target === $('fbModal')) fbAbrir(false); });
    /* ESCAPE FECHA, e o ouvinte é do DOCUMENTO — como nos outros dois.
       Pendurado no próprio diálogo ele só funcionaria com o foco lá dentro, e
       o foco lá dentro é justamente o que não se pode dar por garantido: se
       ele escapou, a tecla que devolveria o controle não chega. */
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('fbModal').classList.contains('hide')) {
        e.preventDefault(); fbAbrir(false);
      }
    });
    document.querySelectorAll('.fbTipo').forEach(b2 => {
      b2.onclick = () => { fbTipo = b2.dataset.tipo; pintarFbTipo(); };
    });
    $('fbEnviar').onclick = async () => {
      const txt = ($('fbTexto').value || '').trim();
      if (!txt) { $('fbMsg').innerHTML = `<span class="err">${t('fbVazio')}</span>`; return; }
      /* ---- PELO E-MAIL DE QUEM ESCREVE, E NÃO POR SERVIDOR NOSSO ----
         Até o Build 68 o recado ia para uma rota do site e virava um chamado
         numerado num banco. No 69 o produto ficou grátis e sem servidor, e o
         recado passou a abrir o programa de e-mail da pessoa, já endereçado
         ao suporte, com o texto e o relatório no corpo. Ela vê exatamente o
         que vai, manda do endereço dela — que é por onde a resposta volta —, e
         isto funciona igual no pacote offline, que antes não tinha para onde
         mandar.

         O RELATÓRIO PODE SER LONGO, e um endereço `mailto:` tem limite: alguns
         programas de e-mail desistem acima de uns dois mil caracteres. Então o
         corpo leva o texto e o começo do relatório, e o relatório inteiro vai
         para a área de transferência — com a frase dizendo isso, para a
         pessoa colar se quiser. */
      let diag = null;
      if ($('fbDiag').checked) {
        $('fbMsg').textContent = t('fbDiagEspera');
        try { diag = await (fbDiagPronto || relatorio(false)); } catch (e) { diag = null; }
      }
      const assunto = '[__MARCA__] ' + t(fbTipo === 'ideia' ? 'fbIdeia' : fbTipo === 'elogio' ? 'fbElogio' : 'fbProblema');
      /* 900 caracteres de corpo, e não mais: codificado para o endereço (acento
         e quebra de linha viram %XX), isso dá perto de dois mil — o limite dos
         programas de e-mail mais exigentes. Medido: com 1600 o endereço saía
         com 2553 caracteres. */
      const TETO_CORPO = 900;
      let corpo = txt;
      let cortou = false;
      if (diag) {
        const resto = Math.max(0, TETO_CORPO - corpo.length - 40);
        const pedaco = diag.length > resto ? diag.slice(0, resto) + '\n[…]' : diag;
        cortou = diag.length > resto;
        corpo += '\n\n---\n' + pedaco;
      }
      /* A CÓPIA TEM PRAZO. Medido no Chromium: quando a coleta demora (rede
         ruim) o gesto do clique já expirou ao chegar aqui, e a escrita na área
         de transferência pode ficar pendente para sempre — nem copia, nem
         recusa. Esperar por ela segurava o e-mail: a pessoa apertava Enviar e
         nada acontecia. Agora, sem resposta em um segundo e meio, o e-mail
         abre do mesmo jeito, só sem a frase dizendo que copiou. */
      if (cortou) {
        try {
          cortou = await Promise.race([
            navigator.clipboard.writeText(txt + '\n\n---\n' + diag).then(() => true),
            new Promise(r => setTimeout(() => r(false), 1500)),
          ]);
        } catch (e) { cortou = false; }
      }
      const href = 'mailto:' + SUPORTE + '?subject=' + encodeURIComponent(assunto) +
                   '&body=' + encodeURIComponent(corpo);
      $('fbMsg').innerHTML = `<span class="ok">${t('fbAbriu', SUPORTE)}</span>` +
        (cortou ? ` <span class="status">${t('fbCopiado')}</span>` : '');
      abrirEmail(href);
    };
  }


