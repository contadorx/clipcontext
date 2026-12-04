  /* ================= captura ao vivo da tela =================
     A gravação não guarda vídeo. Enquanto a tela é compartilhada, a ferramenta
     faz três coisas ao mesmo tempo, todas na máquina do usuário:

       1. observa a imagem e guarda um frame sempre que a tela muda de verdade;
       2. captura dois canais de áudio separados — o microfone e o som do
          computador — em 16 kHz, que é o que o Whisper consome;
       3. transcreve os dois canais em janelas, durante a gravação, marcando
          cada fala com o canal de onde veio.

     O vídeo em si é descartado. Uma reunião de uma hora que ocuparia perto de
     um giga em disco termina como algumas dezenas de imagens e um texto. */

  const podeGravar = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
  if (podeGravar) { $('viaRec').classList.remove('hide'); $('recOpts').classList.remove('hide'); }
  /* E quando NÃO pode, o lugar não fica vazio. Era o que acontecia: o cartão
     sumia e nada tomava o lugar dele. A mensagem `recNo` existia, mas só
     disparava no clique do `#rec` — um botão que, justamente ali, não estava
     mais na tela. Quem abria no celular via um passo 1 pela metade e não tinha
     como saber se o produto não fazia ou se o aparelho não deixava.

     Vale para todo celular e tablet (nenhum navegador de lá tem
     `getDisplayMedia`; no iOS é estrutural, porque todos rodam WebKit) e
     também para o navegador de mesa antigo que passar por aqui — e o texto é
     verdade nos dois casos de propósito, porque duas versões da mesma frase é
     uma delas ficando para trás. */
  else $('viaSemTela').classList.remove('hide');

  const SR_ASR = 16000;              // taxa que o Whisper espera
  const JANELA_S = 20;               // segundos por janela de transcrição
  const PASSO_FRAME_MS = 700;        // com que frequência a tela é comparada
  const RMS_MUDO = 0.004;            // abaixo disso a janela é silêncio e não vai para a GPU

  let liveOn = false, liveDur = 0, liveCues = [], liveCanais = null, liveW = 0, liveH = 0;
  let abrindoCaptura = false, emCauda = false, pularCauda = false;
  /* O modelo de voz chegou? Ele deixou de segurar a gravacao, entao a
     resposta muda NO MEIO dela — e quem pergunta e a fila de audio e o
     recado da janelinha. */
  let modeloPronto = false;

  /* ================= o clipe do momento marcado =================

     O problema, primeiro. Uma marca acontece DEPOIS do que interessa: o
     pesquisador vê a pessoa travar e só então aperta o botão. O clipe útil é o
     que vem ANTES da marca, e no instante em que ela é feita esse pedaço já
     passou. Guardar tudo para poder olhar para trás é o que não cabe: uma hora
     de tela a 2,5 Mbps é mais de um giga na memória de uma aba.

     A saída não é remendar bytes. Um `MediaRecorder` cortado no meio produz
     blocos que só decodificam junto com o cabeçalho do começo, e os tempos
     internos continuam sendo os da sessão inteira — o "clipe" abriria como um
     vídeo de quarenta minutos com trinta e nove de tela preta. Reescrever esses
     tempos é cirurgia de EBML à mão, que é exatamente o tipo de código que
     falha em silêncio num navegador que a gente não testou.

     Então: DOIS gravadores em janelas de 15 s, defasados de 7,5 s. Cada janela
     é um arquivo inteiro, fechado pelo próprio navegador, que toca em qualquer
     lugar. Qualquer instante da sessão está sempre dentro das duas janelas, uma
     delas com pelo menos 7,5 s já corridos — é dela que sai o clipe, porque ela
     é a que tem o antes. A janela que ninguém marcou é jogada fora ao fechar, e
     é isso que mantém a memória no tamanho dos momentos marcados e não no
     tamanho da sessão. */
  /* ================= a webcam num canto =================

     Ela entra no QUADRO e no CLIPE, e não na assinatura. Isso não é detalhe: a
     detecção de mudança compara uma miniatura de 32×18 da tela, e um rosto se
     mexendo dentro dela mudaria a assinatura a cada tique. O documento sairia
     com um quadro a cada 700 ms, todos da mesma tela, porque alguém respirou.
     A assinatura continua olhando só a tela; o rosto é desenhado depois. */
  let camStream = null, camVideo = null, camAviso = '', camTick = null;

  const camLigada = () => !!(camVideo && camVideo.videoWidth);

  async function camAbrir(){
    camAviso = '';
    if (!$('recCam') || !$('recCam').checked) return false;
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) {
      camAviso = t('recCamNao'); return false;
    }
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false          // o som já vem do canal do microfone; dois seriam eco
      });
    } catch (e) { camAviso = t('recCamNao'); return false; }
    camVideo = document.createElement('video');
    camVideo.muted = true; camVideo.playsInline = true; camVideo.srcObject = camStream;
    try { await camVideo.play(); } catch (e) {}
    /* Espera o primeiro quadro chegar. Sem isto, os primeiros segundos saem com
       um retângulo branco vazio no canto, que parece defeito. */
    for (let i = 0; i < 20 && !camVideo.videoWidth; i++)
      await new Promise(r => setTimeout(r, 100));
    return camLigada();
  }

  function camFechar(){
    if (camTick) { clearInterval(camTick); camTick = null; }
    if (camStream) { camStream.getTracks().forEach(x => { try { x.stop(); } catch (e) {} }); camStream = null; }
    if (camVideo) { camVideo.srcObject = null; camVideo = null; }
  }

  /* Desenhada por cima, com uma moldura branca fina. Sem a moldura o rosto se
     funde com a tela atrás e é lido como artefato de compressão. */
  function camDesenhar(g, W, H){
    if (!camLigada()) return;
    const fr = parseFloat(($('camTam') && $('camTam').value) || 0.18);
    const canto = ($('camCanto') && $('camCanto').value) || 'bd';
    const lado = Math.round(W * fr);
    const alt = Math.round(lado * camVideo.videoHeight / camVideo.videoWidth) || Math.round(lado * 0.75);
    const m = Math.max(6, Math.round(W * 0.015));
    const x = canto[1] === 'd' ? W - lado - m : m;
    const y = canto[0] === 'b' ? H - alt - m : m;
    const b = Math.max(2, Math.round(W * 0.003));
    try {
      g.save();
      g.fillStyle = '#ffffff';
      g.fillRect(x - b, y - b, lado + b * 2, alt + b * 2);
      g.drawImage(camVideo, x, y, lado, alt);
      g.restore();
    } catch (e) {}
  }

  const CLIPE_JANELA = 15;                 // segundos de cada janela
  const CLIPE_ANTES  = 10;                 // o quanto se quer de "antes" na marca
  let clipeOn = false, clipeStream = null, clipeCtx = null, clipeTipo = 'video/webm';
  let clipeSlots = {}, clipeParar = null, clipeAviso = '';
  const clipesVivos = [];                  // para o descarte com um clique

  function clipeSuportado(){
    return typeof MediaRecorder !== 'undefined' &&
           typeof MediaRecorder.isTypeSupported === 'function';
  }

  function clipeTipoBom(){
    for (const m of ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus',
                     'video/webm', 'video/mp4'])
      if (MediaRecorder.isTypeSupported(m)) return m;
    return '';
  }

  /* O vídeo do clipe é uma CÓPIA reduzida da trilha da tela. Reduzir não é
     economia de disco — é de processador: a mesma aba está comparando telas a
     cada 700 ms e, quase sempre, rodando o reconhecimento de fala. Dois
     gravadores em cima da trilha original disputariam com o que faz o produto
     funcionar, e o primeiro sintoma seria a transcrição atrasar. */
  async function clipeAbrir(telaStream, micStream){
    clipeAviso = '';
    if (!$('recClipe') || !$('recClipe').checked) return false;
    if (!clipeSuportado()) { clipeAviso = t('recClipeNao'); return false; }
    const tipo = clipeTipoBom();
    if (!tipo) { clipeAviso = t('recClipeNao'); return false; }
    clipeTipo = tipo;
    try {
      let faixas;
      if (camLigada()) {
        /* Com webcam, o clipe grava a COMPOSIÇÃO — senão o vídeo do momento
           sairia sem o rosto, que num estudo é metade do que se quer mostrar.
           O preço é um laço de desenho a 12 q/s, que só existe quando as duas
           opções estão ligadas. */
        const cv = document.createElement('canvas');
        const prop = (video.videoHeight && video.videoWidth)
          ? video.videoHeight / video.videoWidth : 9 / 16;
        cv.width = 960; cv.height = Math.round(960 * prop) || 540;
        const g = cv.getContext('2d');
        camTick = setInterval(() => {
          try { g.drawImage(video, 0, 0, cv.width, cv.height); camDesenhar(g, cv.width, cv.height); }
          catch (e) {}
        }, 1000 / 12);
        faixas = [cv.captureStream(12).getVideoTracks()[0]];
      } else {
        const orig = telaStream.getVideoTracks()[0];
        const trilha = orig.clone();
        try { await trilha.applyConstraints({ width: { max: 960 }, frameRate: { max: 12 } }); }
        catch (e) {}                                 // a dica falhou: grava no tamanho que vier
        faixas = [trilha];
      }

      /* Os dois canais somados num só. Sem isto o `MediaRecorder` grava apenas
         a PRIMEIRA trilha de áudio da lista — e num estudo de usabilidade a
         primeira seria o moderador, deixando de fora justamente a pessoa
         observada. */
      const AC = window.AudioContext || window.webkitAudioContext;
      const fontes = [telaStream, micStream].filter(s => s && s.getAudioTracks().length);
      if (AC && fontes.length) {
        try {
          clipeCtx = new AC();
          const destino = clipeCtx.createMediaStreamDestination();
          fontes.forEach(s => clipeCtx.createMediaStreamSource(s).connect(destino));
          const som = destino.stream.getAudioTracks()[0];
          if (som) faixas.push(som);
        } catch (e) { clipeCtx = null; }
      }
      clipeStream = new MediaStream(faixas);
    } catch (e) { clipeAviso = t('recClipeNao'); return false; }
    return true;
  }

  function clipeComecar(agora){
    if (!clipeStream) return;
    clipeOn = true;
    clipeSlots = {};
    const fechados = [];

    const ciclo = (slot) => {
      if (!clipeOn) return;
      let rec;
      try { rec = new MediaRecorder(clipeStream, { mimeType: clipeTipo }); }
      catch (e) { clipeOn = false; return; }
      const janela = { rec, ini: agora(), pecas: [], marcas: [], guardar: false };
      clipeSlots[slot] = janela;
      rec.ondataavailable = e => { if (e.data && e.data.size) janela.pecas.push(e.data); };
      rec.onstop = () => {
        if (janela.guardar) clipeGuardar(janela, agora());
        janela.pecas = [];             // o que ninguém marcou some aqui, e é o ponto
        if (janela.resolver) janela.resolver();
      };
      try { rec.start(); } catch (e) { clipeOn = false; return; }
      janela.timer = setTimeout(() => {
        try { rec.stop(); } catch (e) {}
        ciclo(slot);
      }, CLIPE_JANELA * 1000);
    };

    ciclo('a');
    setTimeout(() => { if (clipeOn) ciclo('b'); }, (CLIPE_JANELA / 2) * 1000);

    clipeParar = async () => {
      clipeOn = false;
      const esperas = [];
      Object.values(clipeSlots).forEach(j => {
        if (j.timer) clearTimeout(j.timer);
        if (j.rec && j.rec.state !== 'inactive') {
          esperas.push(new Promise(r => { j.resolver = r; setTimeout(r, 1500); }));
          try { j.rec.stop(); } catch (e) { if (j.resolver) j.resolver(); }
        }
      });
      await Promise.all(esperas);
      clipeSlots = {};
      if (clipeStream) { clipeStream.getTracks().forEach(x => { try { x.stop(); } catch (e) {} }); clipeStream = null; }
      if (clipeCtx) { try { await clipeCtx.close(); } catch (e) {} clipeCtx = null; }
      clipeParar = null;
      return fechados;
    };
  }

  /* Escolhe a janela que tem mais "antes" perto do ideal. As duas estão sempre
     defasadas de 7,5 s, então uma delas passou do meio — é a que guarda o que
     levou ao momento, que é a parte que convence. */
  function clipeMarcar(frame, agora){
    if (!clipeOn || !frame) return;
    const t0 = agora();
    const cands = Object.values(clipeSlots)
      .filter(j => j.rec && j.rec.state === 'recording' && t0 > j.ini);
    if (!cands.length) return;
    cands.sort((x, y) => Math.abs((t0 - x.ini) - CLIPE_ANTES) - Math.abs((t0 - y.ini) - CLIPE_ANTES));
    const j = cands[0];
    j.guardar = true;
    j.marcas.push({ frame, em: t0 - j.ini });
  }

  function clipeGuardar(janela, fim){
    let blob;
    try { blob = new Blob(janela.pecas, { type: clipeTipo }); } catch (e) { return; }
    if (!blob.size) return;
    const url = URL.createObjectURL(blob);
    clipesVivos.push(url);
    const seg = Math.max(0, Math.round((fim - janela.ini) * 10) / 10);
    /* Duas marcas dentro da mesma janela dividem o MESMO arquivo. Guardar duas
       cópias de quinze segundos de vídeo para dizer a mesma coisa duas vezes
       seria dobrar a memória sem acrescentar nada. */
    janela.marcas.forEach((m, k) => {
      m.frame.clipe = { blob, url, tipo: clipeTipo,
                        em: Math.round(m.em * 10) / 10, seg, junto: janela.marcas.length > 1, ordem: k };
    });
  }

  /* Jogar fora o vídeo é uma operação de privacidade, não de limpeza: gravação
     de participante é dado pessoal com prazo, e o que o jurídico quer ver é a
     data em que foi descartado — no documento, escrita. */
  let clipesDescartadosEm = '';

  function clipesDescartar(){
    let n = 0;
    frames.forEach(f => { if (f.clipe) { n++; delete f.clipe; } });
    clipesVivos.splice(0).forEach(u => { try { URL.revokeObjectURL(u); } catch (e) {} });
    return n;
  }

  function pintarClipeRow(){
    const linha = $('clipeRow'); if (!linha) return;
    const tem = frames.some(f => f.clipe);
    linha.classList.toggle('hide', !tem && !clipesDescartadosEm);
    $('clipeApagar').classList.toggle('hide', !tem);
  }
  let contando = false, cancelouContagem = false;
  /* Quantos segundos a contagem conta. Três para quem usa; os testes encurtam
     para 1 pela régua abaixo, e continuam percorrendo o mesmo laço. */
  let SEG_CONTAGEM = 3;
  window.__contagem = n => { SEG_CONTAGEM = Math.max(1, Math.min(9, n | 0)); };
  /* Relógio próprio da finalização.

     O que a pessoa relatou: aperta Parar e a tela fica parada, sem dizer se
     algo está acontecendo. A causa é que a porcentagem da cauda só existe
     depois que o primeiro bloco de áudio termina — e até lá a barra fica
     escondida e a frase fica imóvel. Uma tela imóvel é lida como travada, e
     quem lê isso fecha a aba.

     A resposta é um contador que anda desde o primeiro instante, mesmo sem
     nenhum número de progresso ainda: segundos correndo dizem "estou
     trabalhando" melhor do que qualquer barra. */
  let caudaT0 = 0, caudaTic = null;
  let gravou = false;   // já houve uma captura ao vivo nesta página
  let micErro = '';     // por que o microfone não abriu, quando não abriu
  let alternarMic = null, micAberto = () => false;

  /* ---- janelinha de controle, flutuando sobre a tela compartilhada ----
     Gravando, esta aba fica ATRÁS do que está sendo compartilhado: a pessoa não
     vê o relógio e não alcança o botão Parar. A janela de picture-in-picture de
     documento fica por cima de tudo e resolve isso.

     Ela é aberta no primeiro instante do clique, antes de qualquer `await`:
     `requestWindow` exige gesto do usuário, e gesto não sobrevive a um download
     de modelo de 200 MB. Por isso ela nasce mostrando "preparando…" e vai sendo
     atualizada conforme as etapas passam.

     Onde a API não existe (Firefox, Safari) tudo segue igual, sem a janelinha. */
  /* `pipAvisoDe` diz QUEM causou o aviso — 'marcar' ou 'tela'. Sem isto o
     destaque ia sempre para o primeiro botão, e apertar o segundo acendia o
     outro: o retorno visual mentia sobre o gesto de quem apertou. */
  let pipAviso = '', pipAvisoAte = 0, pipAvisoDe = '';
  /* Um recado durante a gravacao vale nos DOIS lugares: a janelinha, para onde
     a pessoa esta olhando, e a aba, para quando ela voltar. Escrito so num
     deles, ele existe para metade das pessoas. */
  function avisarNaLive(msg, classe){
    pipAviso = msg; pipAvisoAte = performance.now() + 8000;
    avisar(msg, 8);
    if (classe === 'ok' && $('liveStat')) $('liveStat').textContent = msg;
  }
  let pipWin = null, pipTexto = null, pipRelogio = null, pipFrames = null;
  let pipVm = null, pipVs = null, pipCalar = null, pipMarcar = null, pipTela = null, pipPausa = null, pipErro = null;
  let pipAnotar = null, pipDesfazer = null;
  let pipErroTic = null;
  /* Pausa e marcação vivem fora do bloco da gravação porque a janelinha e o
     cartão precisam alcançá-las, e as duas são recriadas a cada captura. */
  let pausado = false, alternarPausa = null, marcarAgora = null, maisUmaTela = null, errarAgora = null;

  /* ---- a caixa que comenta a marcação ----

     "Marcar este passo" guardava a tela e nada mais. Na revisão, meia hora
     depois, sobravam sete quadros marcados sem nenhum dizendo POR QUÊ — e o
     porquê é o que só existe no instante: "aqui o total veio errado" é óbvio na
     hora e irrecuperável depois. Reconstruir isso na revisão é o trabalho que a
     ferramenta existe para não dar.

     Ela comenta a ÚLTIMA marcação, nunca a próxima. Ninguém descreve um
     problema antes de vê-lo: o gesto real é ver, marcar, e então dizer. Por
     isso ela nasce desligada, acende no primeiro "marcar", e o que se digita
     cai no quadro que acabou de ser guardado — até a marcação seguinte. */

  /* ---- uma caixa de cada vez ----

     As duas existiam ao mesmo tempo, espelhadas. Na teoria era conveniente; na
     prática eram dois campos com o mesmo texto pedindo para serem digitados, e
     ninguém sabe qual dos dois vale. Pior no meio de uma gravação, que é
     quando a pessoa menos tem paciência para descobrir.

     Agora a janelinha GANHA enquanto está aberta: é ela que fica por cima da
     tela compartilhada, é para ela que a pessoa está olhando. O cartão recolhe
     o campo e deixa uma linha dizendo onde ele foi. Fechou a janelinha, o
     campo volta para o cartão — e volta com o texto, porque o texto nunca
     morou no campo: mora no quadro.

     (Corrigido no Build 68: o parágrafo acima descreve uma versão que não
     está mais no código — o cartão NÃO recolhe o campo, e é bom que não
     recolha. Desde o 68 a caixa de anotação saiu da janelinha, por escolha de
     quem usa; o campo do cartão e o do editor do Apontar são os dois lugares
     de escrever, e o texto continua morando no quadro.) */
  /* ================= A ANOTAÇÃO AO VIVO =================

     Ela comenta o ÚLTIMO quadro capturado, e o texto mora no quadro (`f.nota`)
     — nunca no campo. É o mesmo lugar de onde a grade, a lente, o PDF, o Word,
     o HTML, o PPTX e o prompt já leem a anotação de cada passo, e é por isso
     que o que se escreve aqui sai nos documentos sem nenhum caminho novo.

     Uma consequência que vale saber, e que está no `tituloDoPasso`: a anotação
     do PRIMEIRO quadro de um passo é o TÍTULO daquele passo; a dos demais é a
     legenda daquela tela. Ou seja, escrever aqui logo depois de "marcar um
     passo" nomeia o passo inteiro, e escrever depois de "mais uma tela"
     descreve aquela tela. O rótulo da caixa diz qual dos dois está
     acontecendo — era exatamente essa a pergunta sem resposta da versão
     anterior. */
  let anotAlvo = null;        // o quadro que a caixa está comentando
  let anotSujo = false;       // há texto digitado que ainda não foi guardado

  const anotCampos = () => [$('anotTxt'), pipWin && pipWin.document.getElementById('nota')]
    .filter(Boolean);

  /* DE ONDE VEM O TEXTO — e este era o defeito que impedia de escrever.

     Havia dois campos e a regra lia SEMPRE o primeiro, o do cartão. Só que
     durante a gravação o cartão está atrás da tela compartilhada: quem digita
     está na JANELINHA. A cada tecla, o código lia o campo da aba (vazio) e o
     copiava por cima do campo da janelinha — apagando a tecla no instante em
     que ela era digitada. O botão acendia, a mensagem dizia "ainda não salvo",
     e o que se salvava era o vazio. Escrever era literalmente impossível no
     único lugar onde se podia escrever.

     A fonte é o campo em que se digitou: o alvo do evento, ou o que está com o
     foco, ou — só então — o do cartão. */
  let anotUltimo = null;      // o campo em que se digitou por último
  function anotFonte(e){
    const campos = anotCampos();
    const alvo = e && e.target;
    if (alvo && campos.indexOf(alvo) !== -1) return alvo;
    /* O foco pode estar no outro documento: a janelinha é outra janela, e o
       `activeElement` da aba não sabe nada sobre ela. */
    const focos = [document.activeElement, pipWin && pipWin.document.activeElement];
    for (const f of focos) if (f && campos.indexOf(f) !== -1) return f;
    if (anotUltimo && anotUltimo.isConnected && campos.indexOf(anotUltimo) !== -1)
      return anotUltimo;
    return campos[0] || null;
  }

  /* Como a caixa se chama agora. `abrePasso` responde se aquele quadro é o
     primeiro do passo — e é o que separa "título do passo" de "legenda da
     tela". */
  function anotRotulo(f){
    if (!f) return '';
    const n = numeroDoQuadro(f);
    const passo = n ? passoN(n) : '';
    return abrePasso(f) ? t('anotDoPasso', passo)
                        : t('anotDaTela', ordemNoPasso(f), passo);
  }
  /* O nome CURTO do alvo — "Passo 2", "Tela 2 do Passo 2". O rótulo carrega
     junto o pedido ("descreva o que aconteceu"), que é instrução para quem vai
     escrever; repeti-lo dentro do aviso de que salvou produzia a frase
     "salva em: Anotação do Passo 2 — descreva o que aconteceu", que manda
     descrever o que já foi descrito. */
  function anotNome(f){
    if (!f) return '';
    const n = numeroDoQuadro(f);
    const passo = n ? passoN(n) : '';
    return abrePasso(f) ? passo : t('anotNomeTela', ordemNoPasso(f), passo);
  }
  /* Qual tela deste passo. Contada na hora e não guardada: quadros são
     descartados e renumerados o tempo todo, e um número guardado envelhece. */
  function ordemNoPasso(f){
    const p = listaDePassos().find(p => p.quadros.includes(f));
    return p ? p.quadros.indexOf(f) + 1 : 1;
  }

  function anotPintar(){
    const cx = $('anotCx'); if (!cx) return;
    const vivo = !!anotAlvo;
    cx.classList.toggle('hide', !vivo);
    /* O cartão de gravar deixa de ser uma coluna estreita enquanto há o que
       escrever. Fica no corpo, e não no cartão, porque o `grid-column` é lido
       pela GRADE — mudá-lo no filho exige um seletor que venha de fora. */
    document.body.classList.toggle('anotando', vivo);
    if (!vivo) return;
    $('anotLbl').textContent = anotRotulo(anotAlvo);
    const bt = $('anotSalvar');
    /* TRÊS ESTADOS, e o botão é a resposta para "ele salvou?". */
    bt.disabled = !anotSujo;
    bt.classList.toggle('salvo', !anotSujo && !!(anotAlvo.nota || '').trim());
    bt.textContent = (!anotSujo && (anotAlvo.nota || '').trim())
      ? t('anotSalvo') : t('anotSalvar');
    if (pipWin) {
      const b2 = pipWin.document.getElementById('notaOk');
      if (b2) { b2.disabled = !anotSujo;
                b2.classList.toggle('salvo', !anotSujo && !!(anotAlvo.nota || '').trim());
                b2.textContent = (!anotSujo && (anotAlvo.nota || '').trim())
                  ? t('anotSalvo') : t('anotSalvar'); }
      /* Na janelinha, o nome CURTO. O pedido "descreva o que aconteceu" já
         está no placeholder do campo, a dois centímetros dali; repeti-lo no
         rótulo custa uma segunda linha numa janela de 250px — e a linha sai
         do fundo, empurrando o botão de PARAR para fora. */
      const l2 = pipWin.document.getElementById('notaLbl');
      if (l2) l2.textContent = anotNome(anotAlvo);
    }
  }

  /* Guardar. É aqui, e só aqui, que o texto sai do campo e entra no quadro. */
  function anotGuardar(){
    if (!anotAlvo) return;
    /* Pela mesma fonte de sempre. Ler o campo do cartão aqui salvaria vazio
       toda vez que a pessoa tivesse escrito na janelinha. */
    const campo = anotFonte();
    const texto = campo ? campo.value : '';
    anotAlvo.nota = texto.trim();
    anotSujo = false;
    /* No espelho do disco também: perder a aba com quarenta anotações escritas
       durante a gravação é o estrago que o espelho existe para evitar. */
    espelharNota(frames.indexOf(anotAlvo) + 1, anotAlvo.nota);
    anotPintar();
    const msg = anotAlvo.nota
      ? t('anotFeita', anotNome(anotAlvo)) : t('anotVazia');
    if ($('anotMsg')) $('anotMsg').innerHTML = `<span class="ok">${msg}</span>`;
    /* A janelinha diz a mesma coisa em duas palavras: ali o rótulo do alvo
       está logo acima, e a frase inteira viraria três linhas. */
    if (pipWin) { const m = pipWin.document.getElementById('notaMsg');
                  if (m) m.textContent = anotAlvo.nota ? t('anotCurtoSim') : t('anotCurtoNao2'); }
    anotCampos().forEach(piscarGuardou);
    /* A grade repinta: quem olhar para o passo 2 vê a anotação já lá. */
    if (typeof render === 'function' && frames.length) render();
  }

  function anotDigitou(e){
    if (!anotAlvo) return;
    anotSujo = true;
    const fonte = anotFonte(e);
    anotUltimo = fonte;
    const valor = fonte ? fonte.value : '';
    /* Os dois campos — o do cartão e o da janelinha — mostram o mesmo texto.
       Dois campos com conteúdos diferentes sobre o mesmo quadro é a pior coisa
       que esta tela poderia fazer. */
    anotCampos().forEach(c => { if (c.value !== valor) c.value = valor; });
    if ($('anotMsg')) $('anotMsg').innerHTML = `<span class="nota">${t('anotNaoSalvo')}</span>`;
    if (pipWin) { const m = pipWin.document.getElementById('notaMsg');
                  if (m) m.textContent = t('anotCurtoNao'); }
    anotPintar();
  }

  /* A caixa passa a comentar um quadro novo.

     ANTES DE TROCAR, GUARDA O QUE ESTAVA ESCRITO. Sem isto, quem digita e
     aperta "marcar" de novo perde o que escreveu — em silêncio, que é a única
     forma de perda que este produto não aceita. */
  function anotApontar(f){
    if (anotSujo && anotAlvo) anotGuardar();
    anotAlvo = f || null;
    anotSujo = false;
    anotCampos().forEach(c => { c.value = (f && f.nota) || ''; c.disabled = !f; });
    if ($('anotMsg')) $('anotMsg').textContent = '';
    if (pipWin) { const m = pipWin.document.getElementById('notaMsg');
                  if (m) m.textContent = ''; }
    anotPintar();
  }

  /* SALVAR NÃO PODE TIRAR O TECLADO DA PESSOA.

     O defeito, relatado como "o texto depois de salvo não libera para um novo
     texto", e ele não estava em nenhum dos estados: estava no FOCO. Salvar
     desliga o botão de salvar — é assim que ele responde "guardei". Só que
     desligar um botão que está com o foco devolve o foco ao `body`. Quem
     acabou de clicar em Salvar com o mouse continuava digitando, e cada tecla
     ia para lugar nenhum: o campo mostrando o texto antigo, o botão cinza, e a
     conclusão inevitável de que a caixa tinha travado.

     Na janelinha é pior do que na aba, porque ali não há para onde clicar de
     volta sem sair da tela que está sendo gravada.

     Então quem salva devolve o cursor ao campo em que se escreveu, com o
     cursor no fim do texto — pronto para continuar. Não seleciona nada: uma
     seleção faria a primeira tecla apagar a anotação que acabou de ser
     guardada, que é trocar um defeito por outro pior.

     Isto vale para o GESTO de salvar, e não para o `anotGuardar` em geral: sair
     do campo também guarda, e ali devolver o foco seria arrancá-lo de onde a
     pessoa acabou de clicar.

     E DEVOLVER O FOCO SOZINHO NÃO BASTAVA — foi a segunda descoberta, e ela
     explica por que o defeito era tão sólido. Clicar no botão de salvar tira o
     foco do campo ANTES do clique chegar. O `onblur` guarda, o `anotPintar`
     desliga o botão, e um botão desligado não dispara clique nenhum: a função
     pendurada no `onclick` nunca rodava. Todo o salvamento acontecia pelo
     caminho do `blur`, e o foco ficava no `body` porque o botão se desligou
     com ele na mão.

     Por isso o `onmousedown` recusa o padrão: o botão deixa de tomar o foco, o
     campo não perde o dele, o `blur` não acontece, e o clique chega inteiro no
     `onclick`. Um botão que não rouba o foco é o que ele sempre deveria ter
     sido — ele não é um lugar onde se escreve. */
  function anotGuardarEContinuar(campo){
    anotGuardar();
    if (!campo || !campo.isConnected || campo.disabled) return;
    try {
      campo.focus();
      const fim = campo.value.length;
      campo.setSelectionRange(fim, fim);
    } catch (e) {}
  }

  if ($('anotSalvar')) {
    /* Não roubar o foco do campo: veja o porquê logo acima. */
    $('anotSalvar').onmousedown = e => e.preventDefault();
    $('anotSalvar').onclick = () => anotGuardarEContinuar($('anotTxt'));
    $('anotTxt').oninput = anotDigitou;
    /* Ctrl+Enter guarda sem tirar a mão do teclado. Enter sozinho quebra linha:
       é uma caixa de texto, e roubar o Enter dela seria roubar o parágrafo. */
    $('anotTxt').onkeydown = e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault(); anotGuardarEContinuar($('anotTxt'));
      }
    };
    /* Sair do campo guarda também. Ninguém deveria perder texto por ter clicado
       fora — e durante uma gravação clicar fora é o gesto mais provável. */
    $('anotTxt').onblur = () => { if (anotSujo) anotGuardar(); };
  }

  /* `piscarGuardou` sobreviveu à saída do comentário ao vivo: o campo de
     anotação da lente ainda o usa para dizer que guardou. */
  const guardouTic = new WeakMap();
  function piscarGuardou(campo){
    if (!campo) return;
    campo.classList.add('guardou');
    clearTimeout(guardouTic.get(campo));
    guardouTic.set(campo, setTimeout(() => campo.classList.remove('guardou'), 1400));
  }

  /* ---- A VERSÃO DESTE BUILD ----
     Carimbada pelo `build.py`. Ela existe por causa do arquivo OFFLINE: ele é
     guardado no computador de quem usa, mandado por e-mail e aberto meses
     depois, e não tem como se atualizar sozinho. Sem carimbo, "estou com um
     problema no offline" é uma conversa sem chão — ninguém sabe de qual build
     se fala nem se o defeito já foi consertado. */
  const VERSAO = '__VERSAO__';
  window.__versao = () => VERSAO;

  const PIP_CSS = `
    *{box-sizing:border-box;margin:0}
    /* A classe .hide mora no CSS da aba, e a janelinha é OUTRO documento — o
       estilo da aba não chega aqui. Sem esta linha, o botão de calar o
       microfone, que nasce escondido, aparecia como uma caixa vazia de 28px no
       meio da janela: um botão que não faz nada, ocupando espaço que é tela da
       pessoa. O código escondia; o CSS é que não sabia o que escondido queria
       dizer.

       E o motivo de não haver crase nenhuma neste comentário: ele vive DENTRO
       de um template literal. Uma crase aqui fecha a string e leva o script
       inteiro junto — foi exatamente o que aconteceu na primeira tentativa. */
    .hide{display:none !important}
    /* ---- O MODO FITA ----
       A janelinha completa empilha rotulo, medidor, roteiro, anotacao e tres
       botoes de largura cheia. Isso serve a quem tem tela sobrando; quem
       executa um roteiro num ERP em tela cheia tem UMA janela, e cada pixel
       daqui e um pixel a menos do trabalho que ela esta documentando — e ainda
       aparece nos quadros capturados.
       A primeira tentativa foi a mesma pilha, mais curta: 200px. Testada, ainda
       era uma JANELA. A fita e outra coisa — uma linha so, como o controle de
       midia de um tocador: relogio e tres icones, lado a lado.
       O TEXTO NAO SOME DO DOCUMENTO, so da tela: font-size zero encolhe o
       desenho e mantem a palavra na arvore de acessibilidade, entao o leitor de
       tela continua dizendo Marcar este passo. Esconder com display none
       apagaria o nome do botao junto. */
    /* APERTADA AO MAXIMO DO QUE E MEU. A barra de titulo com o endereco e os
       tres icones e do navegador: o documentPictureInPicture sempre a desenha,
       e ela nao sai. O que eu controlo e a faixa abaixo dela, e ela foi de 52
       para 42px — botao de 32 em vez de 38, respiro de 5 em vez de 7.
       Nao desce mais sem estragar o alvo: abaixo de 32px o botao passa a ser
       mirado em vez de acertado, e quem esta dentro do sistema testado nao tem
       atencao sobrando para mirar. */
    body.min{flex-direction:row;align-items:center;justify-content:flex-start;
             gap:5px;padding:5px 7px;height:100vh;overflow:hidden}
    /* Pausar e microfone SAÍRAM desta lista no Build 68: a janela que sobrou
       é a junção da grande com a fita, e eles eram o que só a grande tinha e
       ainda se usa gravando. Na mínima eles continuam fora (lá embaixo). */
    body.min .vus,
    body.min .notaCx,
    body.min .pe{display:none !important}
    /* ---- O QUE OCUPA O ESPACO QUE SOBRA NA FITA ----
     *
     * Ele sobrava de verdade, e o relato foi esse: "a janelinha tem espaco do
     * lado direito, e poderia crescer na verdade para ter o passo". Medido: a
     * fita precisa de 390px em portugues e de 465 em alemao. Um numero so para
     * cinco idiomas ou deixa 75px de vazio numa lingua ou espreme os botoes na
     * outra — e ela estava fazendo as duas coisas ao mesmo tempo.
     *
     * A saida nao e escolher melhor o numero: e o espaco que sobra parar de
     * sobrar. Com roteiro colado ele leva O PASSO ATUAL, que e a informacao que
     * quem segue uma lista volta o olho para ler; sem roteiro, leva a contagem
     * de quadros, que e o unico sinal de que a captura esta guardando algo.
     *
     * Os dois sao ELASTICOS (flex de crescer, e largura minima zero): eles encolhem
     * onde os botoes crescem, e crescem onde os botoes encolhem. Numa lingua
     * comprida o passo aparece cortado com reticencias; em nenhuma ele empurra
     * o PARAR para fora. */
    /* O RELOGIO NA FRENTE. No corpo, o roteiro vem antes de tudo — na janela
       completa ele e o que se le primeiro. Na fita, que e uma linha, o relogio
       e a ancora: ele tem largura fixa e nao se move, e a partir dele o olho
       acha o resto. O passo entra depois dele, e os botoes ficam colados na
       borda direita, onde a mao ja sabe procura-los. */
    body.min .top{order:-1}
    /* BASE ZERO, e nao automatica. Com base automatica o navegador mede o texto
       inteiro do passo primeiro, ve que ele nao cabe ao lado do relogio e QUEBRA
       a linha antes de encolher — a fita saia com tres linhas: relogio, passo,
       botoes. Com base zero ele nasce sem largura e cresce no que sobra da
       primeira linha, que e exatamente o comportamento que se quer. */
    body.min .rot{flex:1 1 0;min-width:0;border:0;padding:0;margin:0 2px 0 4px;
                  display:flex;align-items:baseline;gap:6px;overflow:hidden}
    body.min .rotN{flex:none;font-size:11px}
    /* A LARGURA MINIMA ZERO TAMBEM AQUI. O bloco do roteiro virou um flex, e dentro de um flex
       cada filho nasce com largura minima igual ao proprio conteudo — o texto
       do passo, inteiro, sem cortar. Era isso que empurrava o bloco do roteiro para 460px
       e o fazia quebrar sozinho para uma linha propria: a reticencia so existe
       depois que o filho pode ser menor do que o texto dele. */
    body.min .rotT{min-width:0;font-size:12.5px;margin:0;display:block;white-space:nowrap;
                   overflow:hidden;text-overflow:ellipsis;-webkit-line-clamp:none}
    body.min .rotP{display:none !important}
    body.min #txt{flex:1 1 0;min-width:0;font-size:11.5px;color:#a7adbe;
                  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
                  margin:0 2px 0 4px;text-align:left}
    /* Um de cada vez: com roteiro, o passo manda — a contagem de quadros vira
       ruido ao lado da frase que a pessoa tem que ler. */
    body.min.comRoteiro #txt{display:none !important}
    /* B87 (25) — com roteiro, a contagem cede o lugar ao passo; um AVISO e a
       PAUSA não cedem: são o que a pessoa precisa ler agora. */
    body.min.comRoteiro #txt.aviso,body.min.comRoteiro.pausado #txt{display:block !important}
    /* ---- COM ROTEIRO, A FITA TEM DUAS LINHAS ----
     *
     * A primeira tentativa foi crescer para o lado: 720px de largura, com o
     * passo dividindo a linha com os botoes. O relato desfez isso em uma frase:
     * "eu digo em duas linhas e nao em uma linha somente".
     *
     * E ele esta certo. Numa linha so, o passo disputa espaco com cinco botoes
     * em cinco idiomas — em alemao sobravam 208px de texto, e a janela tinha
     * que ficar 240px mais larga para conseguir isso. Em duas linhas o passo
     * fica com a largura INTEIRA da fita, os botoes voltam para a segunda, e a
     * janela volta a ser estreita: 480 de largura, que e o que os botoes pedem
     * no idioma mais comprido.
     *
     * Largura e altura nao custam a mesma coisa aqui: a fita encosta numa borda
     * da tela, e uma faixa de 82px de altura por 480 de largura toma menos do
     * trabalho da pessoa do que uma de 44 por 720. */
    /* E DESDE O BUILD 68 SÃO TRÊS FILEIRAS, COM OU SEM ROTEIRO: relógio e
       passo; os gestos de captura; pausar, microfone e parar. Escolhido no
       desenho por quem pediu "o menor formato possível" — estreita e um pouco
       mais alta, no lugar de uma linha de 560px. Com roteiro o passo entra na
       primeira fileira, no lugar da contagem: a mesma altura nos dois casos. */
    body.min{flex-wrap:wrap;align-content:center;row-gap:0}
    /* BUILD 80 — A FITA 20% MAIOR. O relato de uso foi "a janelinha ficou
       pequena": numa tela comum de notebook, letras de 10,5 a 13 px num
       controle que se usa durante a gravação inteira cansam a vista e pedem
       mira. O zoom vale para a fita (o modo mínimo continua mínimo, de
       propósito), e a medição da janela usa o mesmo CSS, então a janela é
       pedida já do tamanho novo. */
    body.min:not(.micro){zoom:1.2;height:calc(100vh / 1.2)}   /* 100vh com zoom passaria da janela */
    /* ESCONDIDA POR PADRAO, e nao so na fita: na janela completa ela e um filho
       do corpo em coluna, e um filho de altura zero ainda paga o respiro de 9px
       entre irmaos. Foram dois pixels a mais numa janela que a regua mede ate o
       ultimo — e ela reprovou, que e o trabalho dela. */
    .quebra{display:none}
    /* A QUEBRA E O RESPIRO, numa coisa so. Cada quebra e uma fileira propria,
       e com row-gap cada uma pagava o respiro duas vezes — oito pixels de
       altura por nada, medidos. Sem row-gap e com 4px de altura, ela e o
       respiro entre as fileiras de verdade. */
    body.min .quebra{display:block;flex-basis:100%;height:4px;margin:0}
    /* Com uma linha inteira, o passo pode ser lido de longe. */
    body.min.comRoteiro .rotT{font-size:13.5px}
    body.min .top{flex:none;gap:5px;margin:0}
    body.min .rel{font-size:13px;min-width:38px}
    /* Alvo de 38px: e o menor que ainda se acerta com o mouse sem mirar, e a
       fita inteira cabe na altura de um botao. */
    /* POR ID, E NAO POR ELEMENTO. Escrito como body.min button, isto perdia
       para button#marcar — seletor de ID vence seletor de classe, e a ordem no
       arquivo nao desempata especificidade. A fita saia com 170px de altura e
       os rotulos por escrito, porque as regras de baixo continuavam mandando.
       Foi medido assim antes de ser visto assim. */
    /* ---- O ROTULO VOLTA, PEQUENO ----
       So icone nao diz o que faz. Testada, a fita ficou "boa, mas nao da para
       saber o que e o que" — e tem razao: um obturador, duas telas e um
       quadrado, lado a lado e sem palavra, sao tres desenhos que quem nunca
       viu tem que adivinhar. Adivinhar durante uma gravacao e o pior momento
       possivel, porque o erro custa o passo.
       Entao o desenho fica e a palavra volta ao lado dele, em 10.5px. A fita
       continua com uma linha e a mesma altura: o que cresce e a LARGURA, que
       numa faixa por cima do trabalho custa menos que altura — ela ocupa a
       borda, e nao o meio. */
    /* WIDTH AUTO, E NAO SO FLEX NONE. A regra base da janelinha manda largura
       de 100% — desenhada para uma pilha, onde botao de largura cheia e o
       certo. Em linha, flex none respeita esse 100% e cada botao virava 232px:
       tres botoes de 232 numa fita de 250. Medido antes de visto.
       E SEM CRASE NENHUMA NESTA FRASE: eu escrevi este mesmo comentario com
       crases em volta dos nomes de propriedade, e as crases FECHARAM o
       template literal. O script inteiro do produto parou de carregar com
       "Unexpected identifier width", e o app abria morto. O aviso ja estava
       escrito trinta linhas acima, e eu o li depois de quebrar. */
    /* O APONTAR ENTRA NESTA LISTA, e nao herda o botao padrao. Sem esta
       linha ele ficava com o width:100% de la de baixo e virava um botao de
       153px no meio da fita, empurrando o resto — e nenhuma regua pegava,
       porque a que mede a largura injetava rotulo so nos quatro que ja
       existiam. Botao novo entra aqui no mesmo dia em que nasce. */
    body.min #marcar,body.min #maisTela,body.min #stop,body.min #anotar,body.min #desfazer,
    body.min #pausa,body.min #calar{flex:none;width:auto;height:32px;
                    padding:0 8px;font-size:10.5px;font-weight:600;gap:5px;
                    border-radius:7px;white-space:nowrap;
                    display:flex;align-items:center;justify-content:center}
    body.min #marcar::before,body.min #maisTela::before,
    body.min #stop::before{width:14px;height:14px}
    /* O MARCAR CONTINUA SENDO O DIFERENTE, e aqui isso importa mais: sem
       rotulo, tres icones cinzentos lado a lado sao tres irmaos. Ele fica
       aceso e um pouco maior — e um pouco maior num alvo de 38 e a diferenca
       entre acertar e mirar. */
    body.min #marcar{background:#737cf0;color:#121419;border:0;font-size:11.5px}
    /* Apontar tem o mesmo peso do MAIS TELA: os dois sao gestos do caso
       especifico, e nenhum dos dois disputa com o marcar. */
    body.min #maisTela,body.min #anotar,body.min #desfazer{background:rgba(115,124,240,.20);
                    color:#a9b2ff;border:1px solid rgba(115,124,240,.55)}
    /* Os icones que faltavam. Pausar, calar e parar ja tinham; marcar e mais
       tela nunca precisaram, porque ate aqui sempre tiveram rotulo do lado. */
    body.min #marcar::before,body.min #maisTela::before{
                    content:'';flex:none;background-color:currentColor;
                    -webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;
                    -webkit-mask-position:center;mask-position:center;
                    -webkit-mask-size:contain;mask-size:contain}
    /* Um obturador: anel com o ponto dentro. E o desenho de "registrar agora"
       que todo mundo ja viu numa camera. */
    body.min #marcar::before{-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.4a7.6 7.6 0 1 1 0 15.2 7.6 7.6 0 0 1 0-15.2z'/%3E%3Ccircle cx='12' cy='12' r='4.6'/%3E%3C/svg%3E");
                    mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.4a7.6 7.6 0 1 1 0 15.2 7.6 7.6 0 0 1 0-15.2z'/%3E%3Ccircle cx='12' cy='12' r='4.6'/%3E%3C/svg%3E")}
    /* Duas telas, uma atras da outra: e o que o botao faz — mais uma tela
       DESTE passo, e nao um passo novo. */
    body.min #maisTela::before{-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M8 3h13v13h-2.6V5.6H8V3z'/%3E%3Cpath d='M3 8h13v13H3V8z'/%3E%3C/svg%3E");
                    mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M8 3h13v13h-2.6V5.6H8V3z'/%3E%3Cpath d='M3 8h13v13H3V8z'/%3E%3C/svg%3E")}
    /* A janelinha fica POR CIMA da tela que está sendo gravada. Cada pixel dela
       é um pixel a menos do trabalho que a pessoa está documentando — e ainda
       aparece nos quadros. Então ela encolhe: menos respiro, menos altura de
       botão, e nada que não seja usado durante a gravação. */
    body{font:13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
         background:#121419;color:#e9ebf1;padding:14px 13px;display:flex;
         flex-direction:column;gap:9px;justify-content:safe center;height:100vh;
         overflow-y:auto;position:relative}
    /* ---- O BOTAO DE TROCAR O TAMANHO ----
       Na janela completa ele vai para o canto de cima por posicionamento
       absoluto: um botao de tamanho nao pode custar uma linha inteira de uma
       janela que ja estava no limite, e o canto e onde todo mundo procura por
       minimizar. Na fita ele volta a fluir, e fecha a linha.
       So icone, nos dois: o nome inteiro vive no title e no aria-label, que e o
       mesmo acordo dos outros botoes daqui. */
    /* O ERRO E VERMELHO NOS DOIS TAMANHOS. Entre botoes iguais, o que se
       aperta com pressa tem que ser achado sem procurar — e este e o unico da
       janelinha que se aperta olhando para outra tela. */
    /* B87 (23) — o ERRO é um marcador, e o PARAR é o irreversível: os dois
       eram o mesmo vermelho cheio, lado a lado de relance. O erro fica com
       contorno e texto vermelhos; o vermelho cheio é só do parar. */
    #erro{background:rgba(239,132,132,.10);color:#ffb3b3;border:1px solid #ef8484;font-weight:700}
    #erro:hover:not(:disabled){filter:brightness(1.12)}
    body.min #erro{flex:none;width:auto;height:32px;padding:0 9px;font-size:11px;
                   font-weight:700;border-radius:7px;white-space:nowrap}
    .tam{position:absolute;top:6px;right:7px;width:28px;height:26px;padding:0;
         background:transparent;border:1px solid rgba(233,235,241,.22);
         border-radius:6px;color:#a7adbe;cursor:pointer;
         display:flex;align-items:center;justify-content:center}
    .tam:hover{border-color:rgba(233,235,241,.45);color:#e9ebf1}
    .tam::before{content:'';width:13px;height:13px;background-color:currentColor;
         -webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;
         -webkit-mask-size:contain;mask-size:contain;
         -webkit-mask-position:center;mask-position:center;
         -webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4 9h5V4H7v3H4v2zm11-5v5h5V7h-3V4h-2zM4 15v2h3v3h2v-5H4zm11 0v5h2v-3h3v-2h-5z'/%3E%3C/svg%3E");
         mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4 9h5V4H7v3H4v2zm11-5v5h5V7h-3V4h-2zM4 15v2h3v3h2v-5H4zm11 0v5h2v-3h3v-2h-5z'/%3E%3C/svg%3E")}
    /* O DESENHO DIZ PARA ONDE O BOTAO LEVA, e nao onde se esta. Com tres
       tamanhos a volta e completa, fita, minima: da completa e da fita o
       proximo e MENOR, e a seta aponta para dentro (o desenho de baixo, que e
       o padrao); so da minima o proximo e maior. Quando eram dois, fita
       queria dizer crescer — e a seta para fora ficou escrita em body.min.
       Deixada assim, a fita mostraria crescer num botao que encolhe. */
    body.min .tam{position:static;flex:none;width:30px;height:32px;margin-left:2px}
    body.micro .tam::before{
         -webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M9 4H4v5h2V6h3V4zm6 0v2h3v3h2V4h-5zM6 15H4v5h5v-2H6v-3zm12 0v3h-3v2h5v-5h-2z'/%3E%3C/svg%3E");
         mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M9 4H4v5h2V6h3V4zm6 0v2h3v3h2V4h-5zM6 15H4v5h5v-2H6v-3zm12 0v3h-3v2h5v-5h-2z'/%3E%3C/svg%3E")}
    /* ---- O ROTEIRO, EM CIMA DE TUDO ----
       Quem colou a lista de passos está seguindo uma lista, e a janelinha é a
       unica coisa nossa que fica na frente durante a gravacao. Sem esta linha,
       a lista existia no cartao -- atras da tela compartilhada, quer dizer, em
       lugar nenhum -- e a pessoa alternava de janela para lembrar o proximo
       passo, que e exatamente o gesto que estraga a captura.

       Maior que o resto do corpo de proposito: e a informacao que se le de
       relance, sem parar o que se esta fazendo. E fica em cima porque e o que
       se consulta ANTES de agir; o relogio e o medidor sao conferencia. */
    .rot{border-bottom:1px solid #282c36;padding:0 0 6px;margin:0 0 1px}
    /* MAIORES do que eram (11px e 14.5px). O roteiro e lido DE RELANCE, no meio
       de outra coisa: a pessoa esta dentro do sistema que documenta e volta o
       olho aqui por um segundo para saber onde esta e o que vem. Um tamanho que
       obriga a parar e ler ja custou o que a janelinha existe para poupar. */
    .rotN{display:block;font:700 12.5px/1.2 system-ui,sans-serif;color:#737cf0;
          letter-spacing:.3px;text-transform:uppercase}
    .rotT{display:block;font:600 16.5px/1.28 system-ui,-apple-system,sans-serif;
          color:#f2f4f9;margin-top:3px;
          /* Tres linhas e reticencias: um passo de roteiro pode ter uma frase
             inteira, e deixa-la crescer sem limite empurraria PARAR para fora
             da janela -- que foi o defeito que esta rodada acabou de consertar
             no vizinho de baixo. */
          display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;
          overflow:hidden}
    /* O QUE VEM DEPOIS, menor.
       Saber so o passo atual obriga a pessoa a descobrir o proximo no momento
       em que ela acabou de marcar -- e e nesse instante que ela esta mudando
       de tela, quer dizer, no pior momento para ler. Vendo o seguinte antes,
       ela ja sabe para onde ir. Menor e apagado de proposito: e informacao de
       apoio, e disputar tamanho com o passo atual faria a pessoa hesitar entre
       os dois. */
    .rotP{display:block;font:500 11.5px/1.25 system-ui,sans-serif;color:#8a93a3;
          margin-top:3px;
          display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;
          overflow:hidden}
    /* Acabou a lista. Nao some: sumir faria a janelinha encolher no meio da
       gravacao e a pessoa se perguntar o que ela perdeu. */
    .rot.fim .rotT{color:#949bab;font-weight:500;font-size:14px}
    .top{display:flex;align-items:center;gap:8px}
    .dot{width:10px;height:10px;border-radius:50%;background:#ef8484;flex:none;
         animation:pulsa 1.4s ease-in-out infinite}
    @keyframes pulsa{0%,100%{opacity:1}50%{opacity:.25}}
    .rel{font:600 19px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.4px}
    .txt{color:#949bab;font-size:12.5px}
    /* A contagem, aqui, grande.
       Ela já era grande na aba — e a aba, durante a contagem, está ATRÁS da
       tela que a pessoa acabou de escolher compartilhar. Ou seja: o único
       lugar onde ela era grande é o único lugar onde ninguém estava olhando.
       Aqui é onde o olho está. */
    .txt.contando{color:#e9ebf1;font-size:64px;font-weight:800;line-height:1;
                  text-align:center;font-variant-numeric:tabular-nums;letter-spacing:-.03em}
    /* Durante a contagem não existe relógio para ler, nível de áudio para
       conferir, passo para marcar nem comentário para escrever: existe um
       número. Esconder o resto é o que permite esse número ser enorme SEM a
       janela crescer — e crescer é o que ela não pode fazer. */
    body.contando .top,body.contando .vus,body.contando .pe,
    body.contando .notaCx,body.contando button:not(#stop){display:none}
    /* "Nada de vídeo é guardado" é uma frase que se lê UMA vez, e a hora de
       lê-la é enquanto a janelinha ainda está preparando — que é quando a
       pergunta existe. Repetida durante a gravação inteira ela só cobra
       altura, e altura aqui é tela da pessoa. */
    body.gravando .pe{display:none}
    /* ---- QUATRO PESOS, E CADA UM DIZ UMA COISA ----

       O DEFEITO, e ele é pior do que estranho: "Parar" usava o azul cheio, e o
       flash de "marcou" pintava o botão de marcar com O MESMO azul cheio. O
       botão irreversível da tela ficava idêntico a um botão que acabou de
       confirmar — na janela de 250 px que fica por cima da gravação, onde a
       pessoa clica de relance.

         cheio azul     = marcar este passo   (o gesto frequente)
         contorno       = mais uma tela, pausar, calar (os de apoio)
         contorno verde = acabei de guardar   (confirmação, e some sozinha)
         cheio vermelho = PARAR               (o único irreversível)

       Verde para confirmar e vermelho para parar não é decoração: são as duas
       únicas cores que já querem dizer isso antes de alguém ler o rótulo. */
    button{width:100%;padding:9px;border:0;border-radius:8px;background:#737cf0;
           color:#121419;font:600 14px system-ui,sans-serif;cursor:pointer}
    button:hover{filter:brightness(1.08)}
    button:disabled{opacity:.5;cursor:default}
    button.sec{background:transparent;color:#e9ebf1;border:1px solid #3a4150;
               font-size:12.5px;padding:6px}
    button.sec:hover:not(:disabled){border-color:#737cf0;color:#a9b2ff}
    button.sec.off{border-color:#ef8484;color:#ef8484}
    /* Marcar é o gesto frequente: ele é o cheio, e o maior da janela. É o único
       botão aqui que se aperta dezenas de vezes numa gravação, e apertá-lo é
       feito de relance, com o olho no sistema que está sendo documentado. */
    button#marcar{background:#737cf0;color:#121419;border:0;font-size:15.5px;
                  padding:10px;font-weight:700}
    /* A TELA ADICIONAL É DA MESMA FAMÍLIA, e o contorno cinza não dizia isso:
       ela parecia parente do pausar e do calar, que são de outra natureza —
       aqueles mexem na gravação, estes dois GUARDAM o que a pessoa veio
       guardar. Agora ela é o mesmo azul, em versão mais clara: o preenchimento
       vem apagado e o texto vem no azul claro.

       Mais clara, e não mais forte, porque a hierarquia não pode inverter. Um
       azul cheio e pálido chamaria MAIS atenção que o cheio saturado, e a
       escolha entre os dois aconteceria no pior momento possível — no meio da
       gravação, de relance. Ela pertence à família e continua sendo a segunda. */
    button#maisTela{background:rgba(115,124,240,.20);color:#a9b2ff;
                    border:1px solid rgba(115,124,240,.55);
                    font-size:12.5px;padding:7px;opacity:1}
    button#maisTela:hover:not(:disabled){background:rgba(115,124,240,.32);
                    border-color:#737cf0;color:#c4c9ff}
    button#maisTela:disabled{opacity:.5}
    /* PARAR é o único irreversível da janela: vermelho, e só ele. */
    button#stop{background:#e03131;color:#fff}
    button#stop:hover:not(:disabled){background:#f03e3e}
    /* ---- OS TRÊS COMANDOS DE GRAVAÇÃO GANHAM UM DESENHO ----

       Pausar, o microfone e Parar são lidos de relance, por cima do sistema que
       a pessoa está documentando — e três retângulos com texto dentro só se
       distinguem depois de ler os três. O desenho é reconhecido antes da
       palavra, que é o que essa pressa exige. A palavra fica: um ícone sozinho
       é adivinhação, e o botão irreversível desta janela não pode depender de
       adivinhação.

       São MÁSCARAS, e não texto. Um caractere de pausa ou de microfone depende
       da fonte da máquina: onde ela não tem o glifo sai um quadradinho vazio,
       e um quadradinho vazio antes de PARAR é pior do que nada. A máscara é
       desenho vetorial embutido, igual em qualquer máquina.

       E é máscara em vez de imagem porque a cor vem da cor do próprio texto: o
       pausar fica vermelho quando pausado, o microfone fica vermelho quando
       fechado, e o desenho acompanha sem uma segunda lista de cores para
       alguém esquecer de atualizar. NADA DE CRASE AQUI: este bloco é um
       template literal. */
    button#pausa,button#calar,button#stop{display:flex;align-items:center;
                  justify-content:center;gap:7px}
    button#pausa::before,button#calar::before,button#stop::before{
                  content:'';flex:none;width:14px;height:14px;
                  background-color:currentColor;
                  -webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;
                  -webkit-mask-position:center;mask-position:center;
                  -webkit-mask-size:contain;mask-size:contain}
    /* Duas barras. Pausado, ele passa a oferecer o oposto — e vira a seta de
       retomar, porque o rótulo também virou "Retomar". */
    button#pausa::before{-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M7 5h4v14H7zM13 5h4v14h-4z'/%3E%3C/svg%3E");
                  mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M7 5h4v14H7zM13 5h4v14h-4z'/%3E%3C/svg%3E")}
    button#pausa.off::before{-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M7 4l13 8-13 8z'/%3E%3C/svg%3E");
                  mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M7 4l13 8-13 8z'/%3E%3C/svg%3E")}
    /* O microfone, e com o traço em cima quando está fechado: o estado do
       microfone é o que essa pessoa mais esquece durante uma gravação. */
    button#calar::before{-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z'/%3E%3Cpath d='M6 11a6 6 0 0 0 5 5.92V20H9v2h6v-2h-2v-3.08A6 6 0 0 0 18 11h-2a4 4 0 0 1-8 0z'/%3E%3C/svg%3E");
                  mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z'/%3E%3Cpath d='M6 11a6 6 0 0 0 5 5.92V20H9v2h6v-2h-2v-3.08A6 6 0 0 0 18 11h-2a4 4 0 0 1-8 0z'/%3E%3C/svg%3E")}
    button#calar.off::before{-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z'/%3E%3Cpath d='M6 11a6 6 0 0 0 5 5.92V20H9v2h6v-2h-2v-3.08A6 6 0 0 0 18 11h-2a4 4 0 0 1-8 0z'/%3E%3Cpath d='M3 2.5l18.5 18.5' stroke='black' stroke-width='2.6' fill='none'/%3E%3C/svg%3E");
                  mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z'/%3E%3Cpath d='M6 11a6 6 0 0 0 5 5.92V20H9v2h6v-2h-2v-3.08A6 6 0 0 0 18 11h-2a4 4 0 0 1-8 0z'/%3E%3Cpath d='M3 2.5l18.5 18.5' stroke='black' stroke-width='2.6' fill='none'/%3E%3C/svg%3E")}
    /* O quadrado cheio de parar. É o desenho universal do irreversível. */
    button#stop::before{-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 6h12v12H6z'/%3E%3C/svg%3E");
                  mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 6h12v12H6z'/%3E%3C/svg%3E")}
    /* Durante a contagem só o PARAR fica, e ali ele é um botão sozinho numa
       janela vazia: o desenho não tem com quem se distinguir e o número da
       contagem é o que precisa do espaço. */
    body.contando button#stop::before{display:none}
    /* O flash de "guardei". Numa janelinha de 250 px não cabe uma mensagem de
       confirmação ao lado do botão — então o próprio botão confirma. Verde, e
       nunca o azul de antes: confirmar e parar não podem ter a mesma cor. */
    button.piscou{background:#2f9e44 !important;color:#fff !important;
                  border-color:#2f9e44 !important;opacity:1 !important}
    .txt.aviso{color:#a9b2ff;font-weight:600}
    .vus{display:flex;gap:6px}
    .vb{flex:1;height:6px;border-radius:3px;background:#282c36;overflow:hidden}
    .vb i{display:block;height:100%;width:0;background:#737cf0}
    .pe{font-size:11px;color:#737cf0;line-height:1.3}
    /* O estado de problema. Vermelho e com o texto quebrando em várias linhas:
       em 250px uma frase de erro não cabe numa linha só, e cortá-la seria
       esconder justamente a parte que diz o que fazer. */
    .txt.ruim{color:#ef8484;font-size:12.5px;line-height:1.35;white-space:normal}
    /* A caixa do comentário. Ela precisa existir AQUI e não só no cartão:
       durante a gravação a aba do produto está atrás da tela compartilhada, e
       um campo que a pessoa não vê é um campo que não existe. */
    textarea.nota{width:100%;box-sizing:border-box;background:#1a1d24;color:#e9ebf1;
               border:1px solid #282c36;border-radius:6px;padding:5px 7px;
               font:12px/1.4 system-ui,sans-serif;resize:none;min-height:36px}
    /* Rótulo, campo, botão e confirmação são UMA coisa: embrulhados, eles gastam
       o respiro do corpo (7px) uma vez em vez de quatro. Vinte pixels numa
       janela de 282 é a diferença entre caber e transbordar — e transbordar,
       aqui, é o botão de PARAR saindo pela borda de baixo. */
    .notaCx{display:flex;flex-direction:column;gap:5px}
    .notaLbl{display:block;font-size:10.5px;font-weight:700;color:#737cf0;line-height:1.25}
    /* Igual ao da aba: desligado porque não há nada novo para guardar, mas com
       opacidade cheia — o estado "salvo" É a confirmação, e desbotá-la é apagar
       a resposta. */
    #notaOk.salvo{background:transparent;color:#737cf0;border:1px solid #737cf0}
    #notaOk.salvo:disabled{opacity:1}
    /* Vazia ela não ocupa nada; escrita, ocupa uma linha. É o que permite a
       confirmação existir sem cobrar altura o tempo todo. */
    .notaRow{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
    .notaRow button{width:auto;flex:none}
    .notaMsg{font-size:10.5px;line-height:1.3;color:#8ecf9c;flex:1;min-width:0}
    /* NADA DE CRASE AQUI DENTRO. Este bloco é um template literal, e uma crase
       num comentário fecha a string e quebra o script inteiro — a ferramenta
       deixa de abrir e o erro aparece a mil linhas daqui. Já custou dois
       ciclos de depuração; o segundo foi este comentário.

       Desligada, mas LEGÍVEL. Com opacidade .45 a frase "marque um passo para
       comentar" ficava cinza sobre cinza escuro num campo de 250px: presente
       no código e ausente na tela, que é o pior dos dois mundos — quem procura
       não acha, e quem não procura também não. Agora a caixa fica pontilhada
       (o sinal de "ainda não vale") e a frase se lê. */
    textarea.nota:disabled{opacity:1;background:#15181e;color:#8a93a3;
                        border-style:dashed;border-color:#3a4150}
    textarea.nota::placeholder{color:#9aa3b2;opacity:1}
    textarea.nota.guardou{border-color:#737cf0;box-shadow:0 0 0 2px rgba(115,124,240,.28)}
    /* O botão da segunda tela é menor: marcar um passo é o gesto de sempre,
       acrescentar uma tela é o do caso específico. Dois botões do mesmo peso
       obrigariam a escolher entre iguais no pior momento possível. */
    button.fina{font-size:11.5px;padding:5px 8px;opacity:.85}
    button.fina:hover:not(:disabled){opacity:1}
    /* NA JANELA COMPLETA ELE E UMA LINHA FINA, e nao mais um botao cheio.
       Cheio ele custava 14px de altura numa janela que ja media 464 para os
       450 pedidos — e altura aqui e trabalho tapado. Fino, ele custa 30 e
       continua legivel. */
    body:not(.min) #anotar{height:30px;padding:0 10px;font-size:12px;
                    background:rgba(115,124,240,.16);color:#a9b2ff;
                    border:1px solid rgba(115,124,240,.40);border-radius:8px}
    /* ---- O EDITOR AO VIVO ----
       Nenhuma crase aqui dentro tambem: este bloco continua sendo o mesmo
       template literal, e a regra vale ate a ultima linha.

       A FIGURA MANDA NO ESPACO. Cabecalho e barra somam 104px — que e o
       CROMO_ED que a conta do tamanho usa, e os dois numeros tem que continuar
       iguais: se um mudar sozinho, a figura sai cortada ou sobra faixa preta.
       O resto e a figura, e ela e centralizada em vez de esticada: uma tela de
       ERP esticada para preencher a janela desloca as marcas em relacao ao que
       a pessoa esta vendo, e a marca tem que cair onde o dedo caiu.

       O SVG cobre exatamente a figura, e nao a caixa: com object-fit contain a
       figura pode nao ocupar a caixa inteira, e um SVG do tamanho da caixa
       poria a seta alguns pixels fora do lugar. Por isso a caixa e uma grade de
       uma celula so, e os dois ocupam a mesma celula com a mesma proporcao. */
    body.editando{display:flex;flex-direction:column;gap:0;padding:0;height:100vh;
                  overflow:hidden;justify-content:flex-start}
    .edTop{display:flex;align-items:center;gap:10px;padding:8px 12px;height:36px;
           border-bottom:1px solid #2a2f3a;flex:0 0 auto}
    .edTit{font-size:12.5px;font-weight:600;color:#e6e9ef;white-space:nowrap}
    .edPausa{font-size:11.5px;color:#ffcc00;white-space:nowrap;overflow:hidden;
             text-overflow:ellipsis}
    .edTam{font-size:11px;color:#8a93a3;white-space:nowrap;overflow:hidden;
           text-overflow:ellipsis;margin-left:auto;min-width:0}
    .edTam.ruim{color:#ff8a80}
    .edCx{position:relative;flex:1 1 auto;min-height:0;display:grid;
          place-items:center;overflow:hidden;touch-action:none;cursor:crosshair;
          background:#0b0d11}
    .edCx > img,.edCx > svg{grid-area:1/1;max-width:100%;max-height:100%;
                            width:auto;height:auto;object-fit:contain}
    .edCx > img{display:block}
    .edCx > svg{pointer-events:none;width:100%;height:100%}
    .edBar{display:flex;align-items:center;gap:8px;padding:9px 12px;height:52px;
           border-top:1px solid #2a2f3a;flex:0 0 auto;overflow:hidden}
    /* O QUE ROLA SAO AS FERRAMENTAS, e nao a barra inteira. Com a barra
       rolando, o ultimo elemento dela — o salvar — saia da vista numa janela
       estreita e ficava inalcancavel. */
    .edFerros{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:7px;
              overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
    .edFerros::-webkit-scrollbar{display:none}
    /* width:auto E flex:none, E OS DOIS SAO NECESSARIOS. O botao padrao
       desta folha e width:100% — ele foi escrito para a janela completa, que
       empilha. Sem desfazer isso aqui, o SALVAR esticava por cima da barra
       inteira e saia pela direita, e as ferramentas iam junto. Chegou como
       "o botao de salvar e voltar ficou quebrado", numa tela real. E o mesmo
       tropeco do #anotar na fita: botao novo nesta folha comeca com 100%. */
    button.edFer{width:auto;flex:none;font-size:12px;padding:6px 10px;
                 background:#1b1f27;color:#cfd5e0;
                 border:1px solid #333a47;border-radius:7px;cursor:pointer}
    button.edFer:hover{background:#232833}
    button.edFer.sel{background:#737cf0;border-color:#737cf0;color:#fff}
    .mkCores{display:inline-flex;gap:5px;margin:0 3px}
    .mkCores button{width:20px;height:20px;padding:0;border-radius:50%;
                    border:2px solid #333a47;cursor:pointer}
    .mkCores button.sel{border-color:#fff}
    /* flex:0 1 auto e nao 1 1 auto: ele CEDE espaco, e nao toma. Numa
       janela estreita ele some inteiro antes de o salvar perder um pixel —
       uma dica que ninguem le vale menos que o botao que devolve a pessoa ao
       trabalho dela. */
    .edComo{flex:0 1 auto;font-size:11px;color:#8a93a3;white-space:nowrap;
            overflow:hidden;text-overflow:ellipsis;min-width:0}
    .edComo.ruim{color:#ff8a80}
    /* O SALVAR e o unico botao cheio da janela: e o gesto que devolve a pessoa
       ao trabalho dela, e depois de anotar e o unico que ela quer achar. */
    button.edSalvar{width:auto;font-size:12.5px;font-weight:600;padding:7px 14px;
                    background:#737cf0;color:#fff;border:0;border-radius:7px;
                    cursor:pointer;white-space:nowrap;flex:0 0 auto}
    button.edSalvar:hover{background:#8189f3}
    /* A CAIXA DE ESCREVER, DEITADA. Na fita completa ela e uma pilha — rotulo,
       campo, botao — porque la a janela e estreita e alta. Aqui e o contrario:
       a janela e larga, e a altura toda que esta caixa tomar sai da figura.
       Entao rotulo, campo, botao e confirmacao dividem uma fileira de 56px.
       O campo cresce e os outros tres nao: e ele que recebe a frase. */
    .edNota{display:flex;align-items:center;gap:8px;padding:8px 12px;height:56px;
            border-top:1px solid #2a2f3a;flex:0 0 auto}
    body.editando .notaLbl{flex:0 0 auto;font-size:11.5px;color:#8a93a3;
            white-space:nowrap;max-width:130px;overflow:hidden;text-overflow:ellipsis}
    body.editando textarea.nota{flex:1 1 auto;min-width:0;height:40px;resize:none;
            font:12.5px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
            padding:6px 8px;border-radius:7px;background:#15181e;color:#e9ebf1;
            border:1px solid #3a4150}
    body.editando textarea.nota:focus{outline:0;border-color:#737cf0}
    body.editando #notaOk{flex:0 0 auto}
    /* ===== B135 — O TEXTO AMPLIADO, POR CIMA DA FIGURA ===== */
    body.editando .edDetLbl,body.editando textarea.edDetalhe{display:none}
    body.editando.ampliado .edNota{position:fixed;left:12px;right:12px;top:32%;bottom:62px;height:auto;z-index:60;
            display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:12px 14px;
            background:#15181e;border:1px solid #3a4150;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.45);isolation:isolate}
    body.editando.ampliado .notaLbl{max-width:none;font-size:12px;color:#cfd5e0}
    body.editando.ampliado textarea.nota{flex:0 0 auto;height:44px}
    body.editando.ampliado .edDetLbl{display:block;font-size:12px;color:#cfd5e0;margin-top:4px}
    body.editando.ampliado textarea.edDetalhe{display:block;flex:1 1 auto;min-height:60px;resize:none;
            font:13.5px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:8px 10px;border-radius:7px;
            background:#15181e;color:#e9ebf1;border:1px solid #3a4150}
    body.editando.ampliado textarea.edDetalhe:focus{outline:0;border-color:#737cf0}
    body.editando.ampliado #edAmpliar,body.editando.ampliado #notaOk{align-self:flex-start}
    body.editando #edAmpliar[aria-pressed=true]{background:#737cf0;border-color:#737cf0;color:#fff}
    body.editando .notaMsg{flex:0 0 auto;font-size:10.5px;color:#8ecf9c;
            white-space:nowrap;max-width:110px;overflow:hidden;text-overflow:ellipsis}
    /* ---- A JANELA, DEPOIS DA JUNCAO ----
       Pausar e microfone entram so desenho: as duas barras e o microfone sao
       desenhos que todo mundo ja leu num tocador, e com palavra a terceira
       fileira passaria da largura das outras. O nome inteiro fica no title e
       no aria-label, como nos outros. O tamanho fecha a fileira de cima, no
       canto direito — o canto e onde se procura minimizar. */
    body.min #pausa,body.min #calar{font-size:0;gap:0;padding:0;width:32px}
    body.min #pausa::before,body.min #calar::before{width:15px;height:15px}
    body.min:not(.micro) .tam{margin-left:auto}
    /* ---- AS FILEIRAS, NA ORDEM QUE O OLHO PEDE ----
       A primeira versao da juncao punha relogio e passo em cima e pausar,
       microfone e parar embaixo — e a fileira de baixo ficava com um vao do
       tamanho de tres botoes entre o parar e o tamanho. O relato, olhando a
       foto: "poderia ter o passo na parte de baixo que sobra". Trocadas as
       fileiras, o vao some dos dois lados: os comandos da gravacao sobem para
       junto do relogio (e o relogio e deles), e o passo ganha a fileira de
       baixo INTEIRA, que e o triplo do texto que caberia no vao.
       Por ORDER, e nao mudando o corpo: o corpo e o mesmo da minima, e a
       minima continua lendo os filhos na ordem em que eles estao escritos. */
    body.min:not(.micro) .top,body.min:not(.micro) #pausa,
    body.min:not(.micro) #calar,body.min:not(.micro) #stop,
    body.min:not(.micro) .tam{order:1}
    body.min:not(.micro) .quebra{order:2}
    body.min:not(.micro) #marcar,body.min:not(.micro) #maisTela,
    body.min:not(.micro) #erro,body.min:not(.micro) #anotar,body.min:not(.micro) #desfazer{order:3}
    body.min:not(.micro) .quebra.q2{order:4}
    body.min:not(.micro) .rot,body.min:not(.micro) #txt{order:5}
    body.min:not(.micro) .top{margin-right:4px}
    /* A CONTAGEM, na janela: o numero entra na primeira fileira e e grande.
       Com roteiro ele divide a fileira com o passo 1 — e a hora em que a
       pessoa le o primeiro passo. A regra que esconde a contagem de quadros
       quando ha roteiro nao vale aqui: o numero nao e a contagem de quadros. */
    body.min.contando #txt,
    body.min.comRoteiro.contando #txt{display:block !important;flex:0 0 auto;
                    font-size:26px;font-weight:800;color:#e9ebf1;margin:0 auto}
    /* ---- A JANELA MINIMA ----
       O pedido: "uma janela muito minuscula, com somente o botao marcar".
       Ficou combinado: marcar, apontar, o botao de tamanho e um ponto vermelho
       que pisca enquanto grava. Ela e a fita com mais coisa escondida — mesma
       linha, mesmas regras — e por isso tudo aqui e SUBTRACAO; nenhum botao
       ganha um desenho que so exista nela.
       O PARAR VOLTOU no Build 68, por pedido de quem usa: "na telinha
       pequena coloque o botao parar". Ele entra so desenho, vermelho, no fim
       e com um respiro a mais — longe do marcar, que se aperta quarenta vezes.
       Erro e tela adicional continuam fora da tela e no documento: as teclas
       E e T apertam o botao escondido, e o leitor de tela ainda os acha. */
    body.micro .rel,body.micro .rot,body.micro .quebra,body.micro #txt,
    body.micro #maisTela,body.micro #erro,body.micro #desfazer,
    body.micro #calar{display:none !important}
    /* B87 (11) — o PAUSAR voltou à mínima, só desenho, ao lado do parar: sem ele,
       quem usa a mínima não tinha como pausar sem crescer a janela. E a mínima
       ganhou ORDEM própria: o corpo agora segue a janela de três fileiras, e
       nela o parar vem antes do marcar; aqui o marcar fica perto do ponto e o
       parar, longe dele. */
    body.micro .top{order:0} body.micro #marcar{order:1} body.micro #anotar{order:2}
    body.micro #pausa{order:3} body.micro #stop{order:4} body.micro .tam{order:5}
    body.micro #pausa{font-size:0;gap:0;padding:0;width:32px}
    body.micro #pausa::before{width:15px;height:15px}
    body.micro:not(.gravando) #pausa{display:none !important}
    /* PAUSADO SE LÊ: o ponto fica amarelo e parado, e a barra do navegador diz
       "pausado" (o título da janela). */
    body.pausado .dot{background:#d8bd63 !important;animation:none !important}
    body.micro{gap:6px;padding:5px 6px;justify-content:center;flex-wrap:nowrap}
    /* O ponto e o unico sinal de que esta gravando, entao ele cresce um pouco:
       numa janela de quatro coisas ele nao disputa com nada. */
    body.micro .dot{width:12px;height:12px;margin:0 1px}
    /* SO O DESENHO, e o nome inteiro no title e no aria-label, como na fita.
       Font-size zero, e nao display none no texto: a palavra fica na arvore
       de acessibilidade. Dois desenhos so, e o marcar continua sendo o
       aceso — e nao ha o que confundir entre um obturador cheio e uma seta. */
    body.micro #marcar,body.micro #anotar,body.micro #stop{font-size:0;gap:0;padding:0;width:32px}
    body.micro #marcar::before,body.micro #anotar::before{width:16px;height:16px}
    body.micro #stop{margin-left:6px}
    /* A seta de cursor: e o gesto do botao, apontar para um lugar da tela. */
    body.micro #anotar::before{content:'';flex:none;background-color:currentColor;
                    -webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;
                    -webkit-mask-position:center;mask-position:center;
                    -webkit-mask-size:contain;mask-size:contain;
                    -webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M5 2.5v17l4.4-4.2 3 6.6 2.9-1.3-3-6.5 6.1-.4z'/%3E%3C/svg%3E");
                    mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M5 2.5v17l4.4-4.2 3 6.6 2.9-1.3-3-6.5 6.1-.4z'/%3E%3C/svg%3E")}
    /* ANTES DE GRAVAR, O TEXTO VOLTA. Preparando, baixando o modelo, o erro
       que impediu de comecar: na minima nao ha outro lugar onde isso caiba, e
       sem ele a janela mostraria dois botoes apagados sem dizer por que. E o
       ponto fica cinza e parado ate a gravacao comecar de verdade — um ponto
       vermelho piscando durante o preparando diria gravando antes da hora.
       Os dois botoes saem nesse meio tempo: estao apagados de qualquer jeito
       (nao ha o que marcar antes de gravar), e numa janela de 200px eles
       deixariam 56px para a frase — Prepar..., e nada mais. */
    body.micro:not(.gravando) #txt{display:block !important}
    body.micro:not(.gravando) #marcar,
    body.micro:not(.gravando) #anotar,
    body.micro:not(.gravando):not(.contando) #stop{display:none !important}
    body.micro:not(.gravando) .dot{background:#6b7180;animation:none}
    /* A contagem: o corpo esconde tudo menos o parar. Na minima o parar e so
       desenho, e a regra da contagem esconde o desenho dele (na janela grande
       ele mostrava a palavra) — sem a linha abaixo ficaria um quadrado
       vermelho vazio ao lado do numero. */
    body.micro.contando #txt{font-size:22px;font-weight:800;color:#e9ebf1;
                    text-align:center;margin:0}
    body.micro.contando button#stop::before{display:block}
    /* ===== B121 — A JANELINHA APROVADA (mock-janelinha.html, 03/12) =====
       Duas fileiras em vez de três: em cima o ponto, o relógio e ONDE a
       pessoa está (o passo do roteiro, a contagem ou o retorno do último
       gesto), com pausar, microfone, parar e tamanho como desenhos pequenos à
       direita; embaixo os gestos, com Marcar como o principal, no azul do
       app. Parar vira desenho e PEDE CONFIRMAÇÃO no próprio botão. Na
       primeira gravação, uma linha de dica explica o botão sob o mouse. A
       casca é a escura do Fiori. Sem zoom: o tamanho é o desenhado. */
    body{background:#1d2d3e;color:#e9eef4}
    body.min:not(.micro){zoom:1;height:100vh;padding:6px 8px;gap:6px}
    body.min:not(.micro) .top{order:1;margin-right:2px}
    body.min:not(.micro) .rot,body.min:not(.micro) #txt{order:2}
    body.min:not(.micro) #pausa,body.min:not(.micro) #calar,
    body.min:not(.micro) #stop,body.min:not(.micro) .tam{order:3}
    body.min:not(.micro) .quebra{order:4}
    body.min:not(.micro) #marcar,body.min:not(.micro) #maisTela,body.min:not(.micro) #erro,
    body.min:not(.micro) #anotar,body.min:not(.micro) #desfazer{order:5}
    body.min:not(.micro) .quebra.q2{display:none}
    body.min:not(.micro) .dica{order:7}
    body.min:not(.micro) .tam{margin-left:0}
    body.min:not(.micro) #txt{color:#aebdcc;font-size:12px;margin:0 2px}
    body.min:not(.micro) .rotN{color:#fff}
    body.min:not(.micro) .rotT{color:#fff;font-size:13.5px;font-weight:600}
    body.min .rel{font-size:13px}
    .dot{background:#ff5a4f}
    body.min #pausa,body.min #calar,body.min #stop,body.min .tam{width:28px;height:28px;padding:0;font-size:0;gap:0;
                    background:transparent;border:0;color:#cbd6e1;border-radius:6px}
    body.min #pausa:hover,body.min #calar:hover,body.min .tam:hover{background:#2b4057;color:#fff}
    body.min #stop{color:#ff8a80}
    /* o estado vale mais que a cor nova: pausado e microfone fechado continuam vermelhos */
    body.min #pausa.off,body.min #calar.off{color:#ff8a80}
    /* e a contagem antes de gravar continua grande */
    body.min.contando #txt{font-size:26px !important;color:#fff}
    body.min #stop::before{width:13px;height:13px}
    body.min #stop.conf{width:auto;padding:0 9px;font-size:12px;font-weight:700;background:#c62828;color:#fff}
    body.min #stop.conf::before{display:none}
    body.min:not(.micro) #marcar{background:#0a6ed1;color:#fff;border:0;height:32px;padding:0 12px;font-size:12.5px;font-weight:700}
    body.min #marcar:hover:not(:disabled){background:#0c7ae8}
    body.min:not(.micro) #maisTela,body.min:not(.micro) #anotar,body.min:not(.micro) #desfazer{background:#26394d;color:#e9eef4;border:1px solid #3d5672;height:32px;font-size:12px}
    body.min:not(.micro) #erro{background:#26394d;color:#ffb4ab;border:1px solid #3d5672;height:32px}
    body.min:not(.micro) #desfazer{width:30px;padding:0}
    .dica{display:none}
    body.min.primeira:not(.micro) .dica{display:flex;flex-basis:100%;align-items:flex-start;gap:8px;
                    border-top:1px solid #31475e;padding:6px 2px 0;margin-top:2px;font-size:11.5px;line-height:1.35;color:#c6d3df}
    .dica span{flex:1;min-width:0}
    .dica button{width:auto;flex:none;background:none;border:0;color:#6fb6ff;font:600 11.5px system-ui,sans-serif;padding:0;cursor:pointer}
    /* A MÍNIMA: gravando, Marcar com o nome, Destacar, Pausar, Parar e o tamanho. */
    body.micro{background:#1d2d3e}
    /* O pausar FICA na mínima: foi pedido no Build 87 (sem ele a mínima não pausava). */
    body.micro #pausa{background:transparent;color:#cbd6e1;border:0;width:28px}
    body.micro #marcar{font-size:12px;width:auto;padding:0 10px;gap:5px;background:#0a6ed1;color:#fff;font-weight:700}
    body.micro #marcar::before{width:14px;height:14px}
    body.micro #anotar{background:#26394d;color:#e9eef4;border:1px solid #3d5672;font-size:0;width:32px;height:32px;padding:0}
    body.micro #marcar{height:32px}
    body.micro #stop{background:transparent;color:#ff8a80;border:0;margin-left:2px}
    body.micro #stop.conf{width:auto;padding:0 8px;font-size:12px;font-weight:700;background:#c62828;color:#fff}
    body.micro #stop.conf::before{display:none}
    body.micro .tam{background:transparent}
    /* ===== B128 — O TEXTO PARADO (relato de 03/12: "a janelinha fica com o
       texto se mexendo; coloca um formato fixo, talvez duas linhas") =====
       O texto do meio (o passo do roteiro, a contagem de passos, o retorno do
       último gesto) ocupa uma caixa de DUAS linhas fixas, que estica no espaço
       entre o relógio e os botões e nunca muda de tamanho: o que não cabe
       termina em reticências. O relógio tem largura de algarismos fixa. Assim
       os botões não andam quando o texto muda. */
    body.min:not(.micro) .rot,body.min:not(.micro) #txt{flex:1 1 0;min-width:0;height:2.4em;line-height:1.2;margin:0 4px;
      overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;align-self:center;white-space:normal;word-break:break-word}
    body.min:not(.micro) .rot.hide,body.min:not(.micro) #txt.hide{display:none}
    /* o passo do roteiro continua um pouco maior que o resto (pedido antigo) */
    body.min:not(.micro) .rot{font-size:13.5px;line-height:1.1;height:2.2em}
    body.min:not(.micro) .rot .rotT{font-size:13.5px}
    body.min .rel{font-variant-numeric:tabular-nums;display:inline-block;min-width:5.2ch;text-align:left}
    body.min.contando:not(.micro) #txt{height:auto;display:block;-webkit-line-clamp:unset}
  `;

  /* ---- OS TAMANHOS DA JANELINHA: UMA HISTÓRIA CURTA ----
   *
   * Foram dois (completa e fita) até o Build 66, três no Build 67 (mais a
   * mínima, sem parar) e dois de novo no 68, por pedido de quem usa. O que
   * atravessou as três versões: cada pixel da janelinha é um pixel a menos do
   * trabalho que a pessoa está documentando — e ainda aparece nos quadros.
   * E a escolha entre elas é de quem grava, no botão de tamanho, na hora em
   * que o incômodo aparece. */
  const PIP_MODO_CHAVE = '__MARCA__.janelinhaModo';
  /* ---- DE TRÊS PARA DUAS ----
   *
   * O pedido, uma semana depois da mínima: "são três telas, vamos
   * racionalizar — na telinha pequena coloque o botão parar, e faça uma
   * junção entre a tela grande e a tira, no menor formato possível".
   *
   * Ficaram duas, e as duas são a mesma fita (`body.min`), uma com mais coisa
   * escondida que a outra:
   *
   *   - a JANELA (`min`): a fita mais o que só a grande tinha e ainda se usa
   *     gravando — pausar e o microfone, só desenho. Em três fileiras
   *     estreitas, e não numa linha comprida: relógio, pausar, microfone,
   *     parar e o tamanho; marcar, mais tela, erro e apontar; e o passo do
   *     roteiro (ou a contagem) com a fileira de baixo inteira. Escolhido no
   *     desenho, por quem pediu — duas vezes;
   *   - a MÍNIMA (`micro`): ponto, marcar, apontar, PARAR e o tamanho.
   *
   * Medidor de som e caixa de anotação ficaram de fora, também por escolha:
   * o apontar já tem campo de texto.
   *
   * Quem tinha guardado "completa" ou "fita" abre na janela — as duas viraram
   * ela. Ninguém fica preso num tamanho que não existe mais. */
  const pipModo = () => {
    try { return localStorage.getItem(PIP_MODO_CHAVE) === 'micro' ? 'micro' : 'min'; }
    catch (e) { return 'min'; }
  };
  /* O CICLO DO BOTÃO DE TAMANHO, numa tabela só: para onde ele vai e como ele
     se chama. Duas tabelas — uma de destino, outra de rótulo — seriam duas
     listas para a mesma volta, e a primeira que mudasse sozinha faria o botão
     dizer uma coisa e fazer outra. */
  const CICLO_PIP = { min:   ['micro', 'pipVirarMinima'],
                      micro: ['min',   'pipVirarJanela'] };
  /* ---- O TAMANHO É MEDIDO ANTES DE ABRIR, E NÃO APERTADO DEPOIS ----
   *
   * A fita era pedida larga e encolhida até o conteúdo por `resizeTo`. Medido
   * no Chromium 141 de verdade — o navegador de teste passou a ter o
   * `documentPictureInPicture` —, o `resizeTo` da janelinha SÓ é aceito logo
   * depois de um clique DENTRO dela. Encolher no primeiro segundo da gravação,
   * sem clique nenhum, era recusado sempre: a fita nunca encolheu na tela de
   * ninguém. O remendo da régua obedecia, e a esteira dava verde.
   *
   * Então a janela é montada antes, invisível, NA PRÓPRIA ABA — mesmo CSS,
   * mesmo corpo, mesmos rótulos, as mesmas fontes do sistema —, medida, e
   * pedida já do tamanho certo. Pedir na abertura o navegador aceita.
   *
   * O Chrome tem mínimo próprio: medido, 240x52 de conteúdo. A mínima mede
   * menos que isso e vem com 240, com o conteúdo centrado. Estes números são
   * a reserva para o caso de a medida falhar, e não o pedido. */
  const TAM_PIP = { w: 460, h: 150 };   // B121: cobre o alemão com a linha de dica da primeira gravação
  const TAM_PIP_MICRO = { w: 280, h: 52 };   // B121: Marcar com o nome; cobre o alemão
  const guardarPipModo = (m) => {
    try { localStorage.setItem(PIP_MODO_CHAVE, m); } catch (e) {}
  };

  /* ---- A PALAVRA CURTA NA FITA, A FRASE INTEIRA NO NOME ----
   *
   * A fita só de ícones foi testada e o relato foi "ficou bom, mas não dá para
   * saber o que é o que". Tem razão: um obturador, duas telas e um quadrado,
   * lado a lado e sem palavra, são três desenhos que quem nunca viu tem que
   * adivinhar — e adivinhar durante uma gravação custa o passo.
   *
   * Mas o rótulo inteiro não cabe: "Tela adicional a este passo" sozinho põe a
   * fita em 779px de largura, medido. Então são dois rótulos para o mesmo
   * botão: a palavra curta que aparece, e a frase inteira que fica no `title`
   * e no `aria-label`.
   *
   * O NOME ACESSÍVEL É O INTEIRO, e não o curto: quem usa leitor de tela não
   * ganha nada com "+ Tela", e "Tela adicional a este passo" é a frase que
   * explica o que o botão faz. O `aria-label` vence o texto de dentro, então
   * o curto fica só para os olhos. */
  /* A LETRA DO ATALHO ENTRA NO NOME DO BOTÃO. Um atalho que não aparece em
     lugar nenhum é um atalho que só quem escreveu conhece — e este mora numa
     janela de 42px onde não cabe uma legenda. O `title` é onde ele cabe. */
  const ATALHO_PIP = { recMarkBtn: 'M', recTelaBtn: 'T', recPauseBtn: 'P',
                       recResumeBtn: 'P', pipStop: 'S', pipTam: 'J', recErroBtn: 'E',
                       /* `a` de anotar: as outras letras já estavam tomadas
                          pelo que elas fazem, e um atalho só vale se a letra
                          lembrar a coisa. */
                       pipAnotar: 'A',
                       /* `d` de desfazer. */
                       pipDesfazer: 'D' };
  function rotularPip(btn, chaveLonga, chaveCurta){
    if (!btn) return;
    const longo = t(chaveLonga);
    const curto = t(chaveCurta) || longo;
    const letra = ATALHO_PIP[chaveLonga];
    /* Sempre a palavra curta: as duas janelas que sobraram são fita. */
    btn.textContent = curto;
    btn.title = longo + (letra ? '  (' + letra + ')' : '');
    btn.setAttribute('aria-label', longo);
  }

  /* ---- O CORPO DA JANELINHA, EM UM LUGAR SÓ ----
   *
   * Ele era escrito aqui dentro, e passou a ser função porque ganhou um SEGUNDO
   * leitor: a representação gráfica que aparece ao lado das duas opções de
   * tamanho, no cartão de gravar. Aquela prévia mostra a janelinha DE VERDADE —
   * o mesmo HTML e o mesmo CSS, dentro de um iframe reduzido — e não um desenho
   * parecido.
   *
   * A diferença não é preciosismo. Um desenho à mão é uma segunda lista: no dia
   * em que um botão nascer, mudar de lugar ou sumir da janela, o desenho
   * continua mostrando a janela antiga, e quem escolhe pela prévia escolhe
   * errado. Este projeto já pagou por listas paralelas mais vezes do que
   * gostaria de contar.
   *
   * A prévia saiu; o segundo leitor de hoje é `medirJanelinha`, que monta
   * este mesmo corpo escondido na aba para saber o tamanho antes de pedir a
   * janela. O argumento continua valendo inteiro. */

  function corpoDaJanelinha(){
    return ''+
      /* B87 (22) — A ORDEM DO CORPO É A ORDEM DA TELA. Ela era outra, e o CSS
         reordenava com `order`: o Tab andava marcar → erro → pausar → parar →
         tamanho, enquanto o olho lia relógio → pausar → parar → marcar. Agora a
         primeira fileira (relógio, pausar, microfone, parar, tamanho) vem
         primeiro no corpo, a dos gestos de captura depois, e o passo por
         último. Só a mínima, que é uma linha de desenhos, ainda pede `order`. */
      '<div class="top"><span class="dot"></span><span class="rel" id="rel">0:00</span></div>' +
      '<button id="pausa" class="sec" disabled></button>' +
      '<button id="calar" class="sec hide"></button>' +
      '<button id="stop" disabled></button>' +
      '<button id="tam" class="tam"></button>' +
      '<div class="vus"><div class="vb"><i id="vm"></i></div><div class="vb"><i id="vs"></i></div></div>' +
      /* A QUEBRA DE LINHA DA FITA. Ela nao aparece em lugar nenhum: e um
         elemento de altura zero que, quando a fita tem roteiro, ocupa a largura
         inteira e joga os botoes para a linha de baixo. E o unico jeito de
         quebrar uma linha em flexbox sem inventar dois contêineres — e dois
         contêineres seriam duas ordens de elementos para manter em pe. */
      '<i class="quebra"></i>' +
      '<button id="marcar" class="sec" disabled></button>' +
      /* O SEGUNDO BOTÃO TEM QUE ESTAR AQUI TAMBÉM, e isto não é simetria: quem
         grava está dentro do sistema que está testando, não na nossa aba.
         Clicar na página significa alt-tab — e o alt-tab muda a tela que ela
         ia capturar. Um botão que só existe na página é um botão que não
         existe durante a gravação. */
      '<button id="maisTela" class="sec fina" disabled></button>' +
      /* O ERRO TAMBEM MORA AQUI, e pelo mesmo argumento que trouxe o marcar:
         quem grava esta DENTRO do sistema que testa, e a nossa aba esta atras
         da tela compartilhada. Um botao que so existe na pagina e um botao que
         nao existe durante a gravacao — e o erro e justamente o que nao espera:
         a tela de erro some quando a pessoa clica em qualquer coisa. */
      '<button id="erro" class="err" disabled></button>' +
      /* ---- ANOTAR ESTA TELA, AGORA ----
         Ele mora na fita pelo mesmo argumento dos outros três: quem grava está
         DENTRO do sistema que testa, e a nossa aba está atrás da tela
         compartilhada. Um botão que só existisse na página seria um botão que
         não existe na hora em que a pessoa vê o problema — que é a hora
         inteira do pedido: "para não esquecer". */
      '<button id="anotar" class="sec fina" disabled></button>' +
      /* A06 — DESFAZER A ÚLTIMA CAPTURA. Marcou por engano, ou a tela errada:
         antes, o jeito era esperar acabar e procurar a miniatura. Ele
         DESCARTA (não apaga): clipe, espelho em disco e índice continuam
         coerentes, e o quadro volta com um clique na revisão. */
      '<button id="desfazer" class="sec fina" disabled></button>' +
      /* A SEGUNDA QUEBRA: a janela tem três fileiras, e esta fecha a dos
         gestos de captura. A ORDEM NA TELA é do CSS (`order`), e não desta
         lista: pausar, microfone e parar sobem para junto do relógio, longe
         do marcar, e o passo desce para a fileira de baixo inteira. */
      '<i class="quebra q2"></i>' +
      /* B121: a dica da primeira gravação. Só aparece com body.primeira. */
      '<div class="dica" id="dica"><span id="dicaTx"></span><button id="dicaOk" type="button"></button></div>' +
      /* O passo do roteiro e a linha de estado: a terceira fileira. */
      '<div class="rot hide" id="rot"><span class="rotN" id="rotN"></span>' +
        '<span class="rotT" id="rotT"></span>' +
        '<span class="rotP hide" id="rotP"></span></div>' +
      '<div class="txt" id="txt"></div>' +
      /* ---- A CAIXA DE ANOTAÇÃO, AQUI TAMBÉM ----
         Durante a gravação a aba do produto está ATRÁS da tela compartilhada.
         Um campo que só existe lá é um campo que não existe — foi o argumento
         que trouxe o marcar e o pausar para cá, e ele vale igual para o texto.
         Os dois campos mostram o mesmo conteúdo e chamam a mesma função: o
         texto mora no quadro, não em nenhum dos dois. */
      '<div class="notaCx">' +
        '<label class="notaLbl" id="notaLbl"></label>' +
        '<textarea id="nota" class="nota" rows="2" maxlength="600" disabled></textarea>' +
        /* Botão e confirmação NA MESMA LINHA. Empilhados eles custavam 17px de
           uma janela que já estava no limite — e a confirmação, aqui, tem duas
           palavras: ela cabe ao lado. A confirmação também NÃO usa a classe
           .pe: `body.gravando .pe` esconde aquela família durante a gravação,
           e a gravação é o único momento em que esta frase é escrita. */
        '<div class="notaRow">' +
          '<button id="notaOk" class="sec fina" disabled></button>' +
          '<span class="notaMsg" id="notaMsg"></span>' +
        '</div>' +
      '</div>' +
      /* O TAMANHO SE TROCA AQUI DENTRO, e nao no cartao da pagina.
         Ele morava la, com uma previa desenhada ao lado de cada opcao — e o
         relato foi direto: "gravar a tela e as varias decisoes se impoe
         somente depois". Estava certo. A janelinha NAO EXISTE ate a pessoa
         gravar; escolher o tamanho dela antes e escolher entre duas coisas
         que nunca se viu, e a previa grafica era o conserto errado: ela
         curava a adivinhacao ocupando 54% do cartao de gravar.
         Aqui a adivinhacao nao existe. A coisa esta na tela, e o botao troca
         na hora — que e exatamente quando o incomodo com o tamanho aparece.
         Ultimo no corpo de proposito: na fita ele fecha a linha, e na janela
         completa o CSS o leva para o canto de cima sem custar uma linha. */
      '<div class="pe">' + t('pipNoVideo') + '</div>';
  }

  /* O nome do botao de tamanho depende do que ele VAI FAZER, e nao do que se
     esta vendo: na janela completa ele vira fita, na fita ele volta a ser
     janela. So icone na tela; a frase inteira no title e no aria-label, com a
     letra do atalho — o mesmo acordo dos outros botoes daqui. */
  function rotularPipTam(btn){
    if (!btn) return;
    const vira = CICLO_PIP[pipModo()][1];
    btn.title = t(vira) + '  (' + ATALHO_PIP.pipTam + ')';
    btn.setAttribute('aria-label', t(vira));
  }

  /* ---- A MEDIDA, ANTES DE ABRIR ----
   *
   * A janela é montada escondida num iframe da própria aba, com o mesmo CSS, o
   * mesmo corpo e os mesmos rótulos que ela vai ter gravando, e medida ali. A
   * conta é a que a fita já usava — e que a régua já tinha provado contra o
   * desenho: preenchimento dos dois lados, a largura de cada filho visível e
   * o respiro entre eles, com os elásticos (o passo do roteiro, a contagem de
   * quadros) entrando com zero, porque eles existem para ocupar a sobra.
   *
   * POR FILEIRA, e não somada. As quebras dividem o corpo em fileiras; a
   * largura da janela é a da fileira mais larga, e a altura é a do corpo já
   * dobrado naquela largura. Um botão novo amanhã entra na conta sozinho.
   *
   * Se qualquer coisa estourar aqui, volta `null` e o pedido usa a reserva:
   * uma janela um pouco grande é melhor que nenhuma janela. */
  /* B121: a dica da primeira gravação, lembrada neste navegador. */
  const PIP_DICA_CHAVE = '__MARCA__.janelinhaDica';
  function dicaPipPendente(){ try { return localStorage.getItem(PIP_DICA_CHAVE) !== 'ok'; } catch (e) { return false; } }
  const g0 = (d, id) => d.getElementById(id);
  function medirJanelinha(modo){
    let fr = null;
    try {
      fr = document.createElement('iframe');
      fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
      fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;height:600px;' +
                         'border:0;visibility:hidden;pointer-events:none';
      document.body.appendChild(fr);
      const w = fr.contentWindow, d = fr.contentDocument;
      d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'); d.close();
      const st = d.createElement('style'); st.textContent = PIP_CSS; d.head.appendChild(st);
      d.body.className = 'min gravando' + (modo === 'micro' ? ' micro' : '') +
                         (roteiro.length ? ' comRoteiro' : '') + (dicaPipPendente() ? ' primeira' : '');
      d.body.innerHTML = corpoDaJanelinha();
      if (g0(d, 'dicaTx')) { g0(d, 'dicaTx').textContent = t('pipDica'); g0(d, 'dicaOk').textContent = t('pipDicaOk'); }
      const g = (id) => d.getElementById(id);
      /* Os rótulos que ela vai ter GRAVANDO, e pela mesma função: medir com
         botões vazios dá uma janela onde nada cabe depois. O microfone entra
         visível — ele só aparece quando há microfone, e a fileira dele nunca
         é a mais larga; reservar o lugar custa nada. */
      rotularPip(g('stop'), 'pipStop', 'pipCurtoParar');
      rotularPip(g('marcar'), 'recMarkBtn', 'pipCurtoMarcar');
      rotularPip(g('erro'), 'recErroBtn', 'pipCurtoErro');
      rotularPip(g('anotar'), 'pipAnotar', 'pipCurtoAnotar');
      rotularPip(g('desfazer'), 'pipDesfazer', 'pipCurtoDesfazer');
      rotularPip(g('maisTela'), 'recTelaBtn', 'pipCurtoTela');
      rotularPip(g('pausa'), 'recPauseBtn', 'pipCurtoPausa');
      if (g('calar')) g('calar').classList.remove('hide');
      if (g('rel')) g('rel').textContent = '00:00';
      if (roteiro.length) { g('rot').classList.remove('hide'); g('rotN').textContent = '1/1';
                            g('rotT').textContent = roteiro[0] || '·'; }
      else if (g('txt')) g('txt').textContent = '·';
      const b = d.body, cs = w.getComputedStyle(b);
      const elasticos = [g('txt'), g('rot'), g('dica')];   // B121: a dica ocupa a largura que houver
      /* O zoom da fita (Build 80) multiplica tudo na tela; os botões já vêm
         medidos com ele pelo `getBoundingClientRect`, mas o espaço entre eles
         e as margens vêm do CSS sem zoom. */
      const zoom = parseFloat(cs.zoom) || 1;
      const respiro = (parseFloat(cs.columnGap || 0) || 0) * zoom;
      const lados = (parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)) * zoom;
      let fileira = [], maior = 0;
      const fechar = () => {
        let n = lados + respiro * Math.max(0, fileira.length - 1);
        for (const e of fileira) n += elasticos.includes(e) ? 0 : e.getBoundingClientRect().width;
        if (fileira.length) maior = Math.max(maior, n);
        fileira = [];
      };
      /* NA ORDEM EM QUE ELES APARECEM, e não na ordem em que estão escritos:
         a janela reordena as fileiras pelo CSS (`order`), e medir na ordem do
         corpo somaria o relógio com os botões de captura. */
      const filhos = [...b.children]
        .map((e, i) => ({ e, i, o: parseInt(w.getComputedStyle(e).order, 10) || 0 }))
        .sort((x, y) => x.o - y.o || x.i - y.i).map((x) => x.e);
      for (const e of filhos) {
        const s2 = w.getComputedStyle(e);
        if (s2.display === 'none' || s2.position !== 'static') continue;
        if (e.classList.contains('quebra')) { fechar(); continue; }
        fileira.push(e);
      }
      fechar();
      const larg = Math.ceil(maior) + 2;
      /* A altura é a do corpo dobrado NAQUELA largura: as fileiras só existem
         depois que a largura existe. */
      fr.style.width = larg + 'px';
      b.style.height = 'auto';
      /* +10 px de folga na altura: em alguns sistemas a barra de título da
         janelinha come parte da altura pedida, e a última linha (a contagem de
         passos) saía cortada. O conteúdo é centralizado, então sobra é só
         respiro. */
      const alt = Math.ceil(b.getBoundingClientRect().height) + 2 + (modo === 'micro' ? 0 : 10);
      fr.remove();
      return (larg > 60 && alt > 20) ? { w: larg, h: alt } : null;
    } catch (e) {
      try { if (fr) fr.remove(); } catch (e2) {}
      return null;
    }
  }
  /* Para a régua: a mesma medida que o pedido usa, chamada de fora. */
  try { window.__medirJanelinha = medirJanelinha; } catch (e) {}

  /* Fechar e reabrir e o unico caminho: o tamanho de uma janela de
     `documentPictureInPicture` e pedido na abertura e nao se redimensiona
     depois. Era o que o seletor da pagina ja fazia, e agora e a propria
     janelinha quem chama. */
  /* `liveAgora`, E NÃO `agora`. Este é um defeito ANTIGO que a régua da edição
     ao vivo desenterrou: `agora` é um apelido criado DENTRO da função que
     grava, e daqui ele nunca existiu. Trocar o tamanho da janelinha no meio de
     uma gravação estourava um `agora is not defined` — a janela voltava dizendo
     "preparando", com o relógio parado, e ninguém entendia por quê. O erro era
     silencioso porque acontecia depois da janela já ter sido montada.
     `liveAgora` é a mesma função, no escopo de fora, e é o que a linha sempre
     quis dizer. */
  async function reabrirPip(){
    if (!pipWin) { pintarVoltarJanelinha(); return; }
    try { pipWin.close(); } catch (e) {}
    pipWin = null;
    await abrirControle();
    if (pipWin && liveOn) controle('gravando', { seg: liveAgora(), frames: frames.length });
    pintarVoltarJanelinha();
  }

  async function trocarTamanhoPip(){
    guardarPipModo(CICLO_PIP[pipModo()][0]);
    await reabrirPip();
  }

  /* ================= ANOTAR A TELA DURANTE A GRAVAÇÃO =================
   *
   * O relato de campo, e ele veio de muita gente: "queria abrir determinada
   * tela e já fazer a marcação — setas, um retângulo — para não esquecer".
   * Marcar depois já existia, na lente, com a figura grande na frente; o que
   * não existia era marcar AGORA, no segundo em que se vê o problema. E o
   * "depois" custa caro: quarenta telas adiante ninguém lembra qual campo da
   * tela 12 estava errado.
   *
   * TRÊS DECISÕES QUE VALE DEIXAR ESCRITAS:
   *
   * 1. A JANELA CRESCE E VOLTA A ENCOLHER, e isso não é truque novo: é o mesmo
   *    caminho do botão de tamanho — fecha e reabre. A gravação não passa por
   *    aqui e não sente; `reabrirPip` reemite o estado logo depois.
   *
   * 2. A CAPTURA PARA ENQUANTO SE ANOTA. Este editor é uma janela de verdade
   *    por cima da tela compartilhada, e o padrão desta ferramenta é gravar o
   *    monitor inteiro. Sem a pausa, os quadros dos próximos segundos sairiam
   *    com o nosso editor desenhado em cima do sistema do cliente — e uma
   *    evidência de auditoria com a ferramenta dentro dela não prova nada.
   *    A pausa é a que já existe: o relógio segue correndo, porque a hora de
   *    parede tem que continuar verdadeira.
   *
   * 3. SÓ RETÂNGULO, SETA E CANETA. Tarja e recorte MUDAM a figura, e mudar
   *    figura no meio de uma gravação, numa janela pequena, é o gesto que não
   *    se pode errar — eles continuam na revisão, onde a imagem é grande e o
   *    engano se desfaz. Estas três só apontam, e apontar é o que a pessoa
   *    pediu para não esquecer. */
  let pipEditando = null;          // o quadro em edição ao vivo, ou null
  let euPauseiParaEditar = false;

  /* O TAMANHO SAI DA TELA DE QUEM GRAVA E DA PROPORÇÃO DO QUADRO, e não de um
     número redondo: um editor 16:9 num monitor vertical sobra dos dois lados, e
     um quadrado numa tela larga desperdiça metade. 72% da tela disponível
     porque a janela precisa ficar POR CIMA de algo — se ela cobrir tudo, a
     pessoa perde a referência do que estava documentando.
     O Chrome pode devolver uma janela diferente da pedida, e isso não quebra
     nada: as marcas são fração, não pixel, e o SVG acompanha o tamanho que
     vier. O que se perde é conforto. */
  /* Cabeçalho (36) mais a caixa de escrever (56) mais a barra de ferramentas
     (52) — e a borda de cada um já está DENTRO desses números, porque o CSS da
     janelinha é `border-box`. Foi onde eu errei primeiro: somei as bordas por
     fora e declarei 90 para um cromo de 88; depois a caixa de nota entrou e
     levou para 144. Quem desempata é a régua, medindo o desenho.
     Este número e o CSS têm que continuar iguais: se um andar sozinho, a
     figura sai cortada ou sobra faixa preta na janela. */
  const CROMO_ED = 144;

  /* ---- O EDITOR ABRE GRANDE, E LEMBRA O TAMANHO QUE A PESSOA DEU ----
   *
   * Ele nascia com 72% da tela, e o argumento era "a janela precisa ficar POR
   * CIMA de algo: se cobrir tudo, a pessoa perde a referência do que estava
   * documentando". O relato desfez isso em uma frase: "minha ação foi abrir ela
   * inteira e me perdi".
   *
   * E O ARGUMENTO TINHA CAÍDO ANTES DISSO, sem eu perceber. Ele valia enquanto
   * o editor disputava tela com a captura; desde que a captura PARA enquanto se
   * aponta, não há nada acontecendo atrás para se manter à vista. O que importa
   * agora é enxergar o campo que se quer circular — e num ERP em tela cheia,
   * numa janela de 72%, o campo tem quatro pixels.
   *
   * Então: 94% da tela disponível, e o resto é margem para a janela continuar
   * parecendo uma janela (uma que cobre a tela inteira vira modo cheio, e aí
   * some a borda que diz como sair).
   *
   * E O TAMANHO QUE A PESSOA DER FICA. Quem arrastou o canto uma vez não quer
   * arrastar quarenta. `documentPictureInPicture` não redimensiona depois de
   * aberto, mas o `innerWidth` da janela ao fechar diz o que ela virou — e é
   * isso que se guarda. Preferência de tela, como o tamanho da lente e o
   * idioma; fica no `localStorage`, e está descrito na política.
   *
   * COM PISO E COM TETO. Sem piso, um arrasto sem querer deixa o editor
   * inutilizável para sempre e sem nenhuma pista do porquê. Sem teto, um
   * tamanho guardado num monitor de 4K abre fora da tela no notebook. */
  const ED_TAM_CHAVE = '__MARCA__.editorTam';
  const guardarTamEd = (w, h) => {
    if (!(w > 0 && h > 0)) return;
    try { localStorage.setItem(ED_TAM_CHAVE, Math.round(w) + 'x' + Math.round(h)); } catch (e) {}
  };
  const TAM_PIP_ED = (f) => {
    let telaW = 1280, telaH = 800;
    try { telaW = screen.availWidth || telaW; telaH = screen.availHeight || telaH; } catch (e) {}
    const maxW = Math.max(480, Math.floor(telaW * 0.94));
    const maxH = Math.max(360, Math.floor(telaH * 0.94));
    /* O que ficou da última vez, se couber nesta tela. */
    let guardado = null;
    try {
      const m = (localStorage.getItem(ED_TAM_CHAVE) || '').match(/^(\d+)x(\d+)$/);
      if (m) guardado = { w: +m[1], h: +m[2] };
    } catch (e) {}
    if (guardado) {
      return { w: Math.min(maxW, Math.max(520, guardado.w)),
               h: Math.min(maxH, Math.max(380, guardado.h)) };
    }
    /* Da primeira vez, a proporção do quadro manda: um editor 16:9 num monitor
       vertical sobraria dos dois lados, e um quadrado numa tela larga
       desperdiçaria metade. */
    const prop = (f && f.img && f.img.h) ? (f.img.w / f.img.h) : (16 / 9);
    let w = maxW, h = Math.round(w / prop) + CROMO_ED;
    if (h > maxH) { h = maxH; w = Math.round((h - CROMO_ED) * prop); }
    return { w: Math.max(520, w), h: Math.max(380, h) };
  };

  /* ---- PEDIR NÃO BASTA: TEM QUE MANDAR DEPOIS DE ABERTO ----
   *
   * O relato: "ficou do mesmo tamanho a janelinha". Medido no artefato, o
   * pedido estava certo — 94% da tela, `requestWindow` recebendo o número
   * novo. Quem não obedeceu foi o navegador: o Chrome guarda o tamanho da
   * janela de picture-in-picture POR SITE e reabre no que a pessoa deixou,
   * ignorando o que se pediu. Do lado de cá isso é indistinguível de um teto —
   * a janela volta do mesmo jeito, sem erro nenhum.
   *
   * `resizeTo` é o outro lado da mesma janela — e ESTE PARÁGRAFO ESTAVA
   * ERRADO, e fica corrigido aqui em vez de apagado. Ele dizia "e ele
   * funciona". Medido no Build 68, no Chromium 141 de verdade: o `resizeTo` de
   * uma janela de picture-in-picture só é aceito logo depois de um clique
   * DENTRO dela, e esta janela acabou de nascer — o clique foi na fita, que já
   * fechou. No Chrome ele é recusado, e o `catch` engole. Quem decide o
   * tamanho do editor é o pedido da abertura (`TAM_PIP_ED`) e o teto do
   * navegador. A chamada fica porque não custa nada e porque é ela que agenda
   * a medida do que veio, que vai para o diagnóstico.
   *
   * FICA SENDO A NOSSA PREFERÊNCIA QUE MANDA, e não a do navegador, e isso é
   * de propósito: a nossa é guardada do mesmo jeito, no tamanho em que a
   * pessoa fechou. A diferença é que a nossa está escrita e a do navegador não.
   *
   * PODE SER RECUSADO. Se for, a janela fica no tamanho que veio e tudo
   * continua funcionando — o que se perde é o espaço, não o recurso. E o que
   * veio fica anotado no diagnóstico: sem isso, "abriu pequeno" seria de novo
   * uma conversa sem número. */
  function esticarEditor(tam){
    if (!pipWin || !tam) return;
    try { pipWin.resizeTo(tam.w, tam.h); } catch (e) {}
    /* Medido DEPOIS, e num quadro seguinte: o redimensionamento não é
       instantâneo, e perguntar na mesma linha devolveria o tamanho velho. */
    try {
      setTimeout(() => {
        try {
          if (!pipWin) return;
          ultimoTamEditor = { pediu: tam.w + 'x' + tam.h,
                              veio: pipWin.innerWidth + 'x' + pipWin.innerHeight,
                              pedidoW: tam.w, veioW: pipWin.innerWidth };
          if (motivosFrame) motivosFrame.editor_tam = ultimoTamEditor;
          try { window.__editorTam = () => ultimoTamEditor; } catch (e2) {}
          pintarTesteira();
        } catch (e2) {}
      }, 250);
    } catch (e) {}
  }
  let ultimoTamEditor = null;
  try { window.__editorTam = () => ultimoTamEditor; } catch (e) {}
  /* ---- O TAMANHO DA FITA TAMBÉM VAI PARA O DIAGNÓSTICO ----
     A mínima pede 200x44, e o Chrome tem um mínimo próprio para janela de
     picture-in-picture que daqui não se lê. Se ela vier maior, a conversa
     seguinte seria "a mínima não ficou mínima" sem número nenhum — o mesmo
     buraco que o editor teve até ganhar a linha dele. Medido num quadro
     seguinte e só para a janela que pediu: uma troca de tamanho no meio do
     caminho não pode anotar o tamanho da janela velha como o da nova. */
  let ultimoTamFita = null;
  function anotarTamJanelinha(modo, tam){
    const esta = pipWin;
    if (!esta || !tam) return;
    try {
      setTimeout(() => {
        try {
          if (pipWin !== esta) return;
          ultimoTamFita = { modo, pediu: tam.w + 'x' + tam.h,
                            veio: esta.innerWidth + 'x' + esta.innerHeight };
        } catch (e2) {}
      }, 250);
    } catch (e) {}
  }
  try { window.__fitaTam = () => ultimoTamFita; } catch (e) {}

  async function abrirEdicaoAoVivo(){
    /* SEM JANELINHA NÃO SE ABRE O EDITOR. Hoje o botão só existe dentro dela,
       então isto não acontece — mas `reabrirPip` desiste quando não há janela,
       e sem esta linha a captura ficaria pausada sem nada na tela para
       despausar. Uma gravação parada em silêncio é o pior que este produto
       pode fazer. */
    if (!liveOn || pipEditando || !pipWin) return;
    /* O QUADRO É CAPTURADO AGORA, e não escolhido numa lista. "Abrir
       determinada tela" é sempre esta, a que está na frente — e um seletor de
       telas dentro de uma fita de 44px seria o desenho errado de uma pergunta
       que ninguém faz. O gesto é o `marcar` de sempre: mesma captura, mesmo
       título do roteiro, mesma contagem. */
    /* B110: o quadro vem de `marcarAgora`, e não da conta da lista. Durante a
       espera da tela parar (B102), a captura automática — ou a forçada de quem
       acabou de voltar de uma edição — pode guardar OUTRA tela, e a conta
       "antes + 1" falhava: o Destacar não abria nada. */
    const capturado = marcarAgora ? await marcarAgora() : null;
    /* SE A CAPTURA NÃO VEIO, NÃO SE ABRE NADA. `capturar` devolve falso quando
       a imagem não pôde ser lida — e abrir o editor sobre o quadro anterior
       seria deixar a pessoa marcando uma tela que ela não pediu, achando que
       marcou a que estava vendo. Contar a lista é a única resposta honesta:
       perguntar "tem quadro?" diria sim, e o quadro seria o velho. */
    if (!capturado || !frames.includes(capturado)) {
      pipAviso = t('edSemQuadro'); pipAvisoDe = 'marcar';
      pipAvisoAte = performance.now() + 3000;
      controle('gravando', { seg: liveAgora(), frames: frames.length });
      return;
    }
    pipEditando = capturado;
    /* QUEM JÁ ESTAVA PAUSADO CONTINUA PAUSADO ao fechar. `alternarPausa` é um
       alternador, e chamá-lo nos dois cantos despausaria quem tinha pausado de
       propósito antes de abrir o editor. */
    euPauseiParaEditar = !pausado;
    if (euPauseiParaEditar && alternarPausa) alternarPausa();
    /* Já entra com uma ferramenta escolhida: um editor que abre sem ferramenta
       é um editor onde o primeiro arrasto não faz nada, e o primeiro arrasto é
       o que a pessoa veio fazer. A seta é o padrão porque é o que "não
       esquecer" quer dizer na prática — apontar o campo. */
    if (!mkFerramenta) modoMarca('seta');
    await reabrirPip();
    /* ---- SE O EDITOR NÃO ABRIU, A FITA TEM QUE VOLTAR ----
       Abrir o editor FECHA a fita primeiro. Recusado o pedido da janela nova, a
       pessoa ficava sem janelinha nenhuma e com a captura pausada, no meio de
       uma gravação. Aqui o estado é desfeito e a fita é chamada de volta: pior
       que não abrir o editor é ficar sem o que já funcionava. */
    if (!pipWin) {
      pipEditando = null;
      supPip = null;
      modoMarca(null);
      await abrirControle();
      if (pipWin && liveOn) controle('gravando', { seg: liveAgora(), frames: frames.length });
      pintarVoltarJanelinha();
      await voltarAGravar();
    }
  }

  /* ---- A CAPTURA SÓ VOLTA DEPOIS QUE O EDITOR SAI DA TELA ----
   *
   * O DEFEITO, e ele chegou por uma tela real: o passo seguinte saiu com a
   * NOSSA janela de edição desenhada por cima do sistema do cliente. A
   * evidência mostrava o Walkstamp, e não o que estava sendo documentado.
   *
   * A causa não era a pausa — a pausa funcionava. Era a ORDEM. `fechar`
   * despausava e só depois fechava a janela, e `alternarPausa` faz uma captura
   * FORÇADA no instante em que despausa ("depois de uma espera a tela mudou, e
   * é esse estado que a pessoa esperava documentar"). Essa captura acontecia
   * com o editor ainda aberto, na frente de tudo.
   *
   * E FECHAR NÃO É SUMIR DA TELA. Entre o `close()` e o compositor do sistema
   * apagar a janela do monitor há alguns quadros — e a captura lê do monitor.
   * Por isso a espera: ela não é um "por via das dúvidas", é o tempo que o
   * sistema leva para tirar uma janela da frente. 320ms é folgado para isso e
   * imperceptível para quem acabou de largar o mouse.
   *
   * O relógio não para nessa espera: a hora de parede continua verdadeira. */
  const SAIU_DA_TELA_MS = 320;
  async function voltarAGravar(){
    if (!euPauseiParaEditar) return;
    /* Zerado ANTES da espera: dois fechamentos em sequência (o botão e o
       `pagehide` que ele mesmo dispara) chamariam isto duas vezes, e a segunda
       despausaria o que a primeira acabou de despausar. */
    euPauseiParaEditar = false;
    await new Promise((r) => setTimeout(r, SAIU_DA_TELA_MS));
    if (liveOn && pausado && alternarPausa) alternarPausa();
  }

  async function fecharEdicaoAoVivo(){
    if (!pipEditando) return;
    /* O QUE ESTAVA ESCRITO E NÃO FOI SALVO SE PERDE AQUI, SE NINGUÉM GUARDAR.
       O campo guarda sozinho ao perder o foco — mas fechar a janela não é
       perder o foco de forma confiável, e o Esc fecha com o cursor dentro do
       campo. Uma frase escrita durante a gravação e sumida no fechamento é a
       perda silenciosa que este produto não aceita. */
    if (anotSujo) { try { anotGuardar(); } catch (e) {} }
    /* O TAMANHO EM QUE ELA ESTÁ AGORA é o que a pessoa quis. Lido antes de
       fechar, porque depois a janela não responde mais nada. */
    try { if (pipWin) guardarTamEd(pipWin.innerWidth, pipWin.innerHeight); } catch (e) {}
    /* Zerar `pipEditando` ANTES de fechar a janela: o `pagehide` dela também
       restaura a gravação — ele existe para quem fecha no X do navegador — e
       sem esta linha ele restauraria de novo. */
    pipEditando = null;
    supPip = null;
    modoMarca(null);
    /* PRIMEIRO A JANELA SAI, DEPOIS A CAPTURA VOLTA. Na ordem contrária, o
       primeiro quadro da retomada é uma foto do nosso editor. */
    await reabrirPip();
    await voltarAGravar();
  }

  /* Fechada no X, e não no botão: a gravação tem que voltar do mesmo jeito. Um
     editor que deixasse a captura pausada para sempre porque a pessoa fechou
     pelo canto seria a pior forma de perder uma sessão — em silêncio.
     Aqui a janela já está indo embora, e a espera do `voltarAGravar` cobre o
     resto do caminho até ela sair do monitor. */
  function restaurarDaEdicao(){
    if (!pipEditando) return;
    pipEditando = null;
    supPip = null;
    modoMarca(null);
    voltarAGravar();
  }

  function corpoDaEdicao(){
    return ''+
      '<div class="edTop"><span class="edTit" id="edTit"></span>' +
        '<span class="edPausa" id="edPausa"></span>' +
        /* ---- QUANDO O NAVEGADOR NÃO DÁ O TAMANHO PEDIDO ----
           Ele nasce escondido e só aparece nesse caso, que é o único em que a
           frase é informação e não ruído. Três voltas deste recurso foram
           gastas às cegas porque o tamanho que o navegador devolveu não estava
           em lugar nenhum que a pessoa usando pudesse ler — só num relatório
           gravado quando a gravação PARA. Uma medida que só existe depois do
           fato não serve para conferir o fato.
           E ela não é só diagnóstico: diz o que fazer. Arrastar o canto uma vez
           resolve, porque o tamanho que a pessoa deixar é o que fica. */
        '<span class="edTam hide" id="edTam"></span></div>' +
      /* A figura e o SVG na mesma caixa, do mesmo jeito da lente: o SVG tem
         viewBox 0–1000 e não sabe o tamanho de nada. */
      '<div class="edCx" id="edCx"><img id="edImg" alt="">' +
        '<svg class="marcas" id="edMarcas" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg>' +
      '</div>' +
      /* ---- ESCREVER, E NÃO SÓ APONTAR ----
         O pedido do campo era "colocando marcações setas E ESCREVENDO para não
         se esquecerem", e a primeira versão deste editor entregou só a metade
         que desenha. A seta diz ONDE; ela não diz por quê — e "por quê" é o que
         some da cabeça quarenta telas adiante.
         OS IDS SÃO OS MESMOS DA FITA de propósito: `anotCampos()` procura o
         campo por `getElementById('nota')` na janela do picture-in-picture, e
         com os mesmos ids esta caixa já é encontrada por todo o resto — pintar,
         guardar, espelhar — sem uma linha nova. O texto mora no QUADRO. */
      '<div class="edNota">' +
        '<label class="notaLbl" id="notaLbl"></label>' +
        '<textarea id="nota" class="nota" rows="2" maxlength="600"></textarea>' +
        /* B135: "Ampliar o texto" abre, POR CIMA da figura, o título e uma caixa
           grande para descrever a execução do passo — o detalhe que sai abaixo
           da imagem no documento (B134). */
        '<label class="edDetLbl" id="edDetLbl" for="edDetalhe"></label>' +
        '<textarea id="edDetalhe" class="edDetalhe" maxlength="2000"></textarea>' +
        '<button id="edAmpliar" class="edFer" aria-pressed="false"></button>' +
        '<button id="notaOk" class="edFer"></button>' +
        '<span class="notaMsg" id="notaMsg"></span>' +
      '</div>' +
      /* ---- O SALVAR FICA FORA DO QUE ROLA ----
         O relato: "o botão de salvar e voltar a gravar não está funcionando".
         Ele funcionava; não estava NA TELA. A barra tinha `overflow-x:auto` e
         uma fileira única, e abaixo de uns 700px de janela o salvar ficava à
         direita do que se vê — só apareceria rolando a barra na horizontal,
         que ninguém faz numa barra de botões.
         Agora as ferramentas moram num contêiner que rola, e o salvar fica de
         fora dele: seja qual for a largura, ele está lá. O texto de ajuda é o
         primeiro a encolher, porque é o que menos custa perder. */
      '<div class="edBar">' +
        '<div class="edFerros" id="edFerros">' +
          '<button id="edSeta" class="edFer"></button>' +
          '<button id="edRet" class="edFer"></button>' +
          '<button id="edCaneta" class="edFer"></button>' +
          '<span class="mkCores" id="edCores"></span>' +
          '<button id="edDesfazer" class="edFer hide"></button>' +
          /* Copiar fica com as ferramentas porque age sobre a FIGURA, e não com
             o salvar, que age sobre a gravação. O salvar continua sendo o único
             botão cheio: ele é o que devolve a pessoa ao trabalho dela. */
          '<button id="edCopiar" class="edFer"></button>' +
        '</div>' +
        '<span class="edComo" id="edComo"></span>' +
        '<button id="edSalvar" class="edSalvar"></button>' +
      '</div>';
  }

  /* ---- UM DONO SÓ PARA A TESTEIRA DO EDITOR ----
   *
   * Ela mostra duas coisas — que o navegador não deu o tamanho pedido, e que
   * alguma coisa falhou — e na primeira versão cada uma escrevia por conta
   * própria no mesmo `#edTam`. O resultado: a mensagem de erro aparecia e a
   * medida do tamanho a APAGAVA 250ms depois, porque chegava por último. Um
   * erro que pisca e some é pior que erro nenhum.
   *
   * Agora quem escreve ali é esta função, e só ela. O erro vence a medida: se
   * algo quebrou, saber o tamanho não interessa mais. */
  function pintarTesteira(){
    let el = null;
    try { el = pipWin && pipWin.document.getElementById('edTam'); } catch (e) {}
    if (!el) return;
    if (erroEditor) {
      el.textContent = t('edFalhou', erroEditor.slice(0, 90));
      el.classList.remove('hide'); el.classList.add('ruim');
      return;
    }
    el.classList.remove('ruim');
    const tm = ultimoTamEditor;
    /* 90%: abaixo disso não é arredondamento, é o navegador tendo decidido
       outra coisa — e é o que a pessoa está vendo. */
    const menor = !!(tm && tm.pedidoW && tm.veioW < tm.pedidoW * 0.9);
    el.textContent = menor ? t('edTamMenor', tm.veio, tm.pediu) : '';
    el.classList.toggle('hide', !menor);
  }

  /* A falha aparece onde a pessoa está: na testeira do editor, e guardada para
     o diagnóstico. Nunca engolida — um erro engolido aqui custa a sessão. */
  let erroEditor = '';
  try { window.__erroEditor = () => erroEditor; } catch (e) {}
  function mostrarFalhaDoEditor(e){
    erroEditor = (e && (e.message || e.stack)) || String(e);
    try { if (motivosFrame) motivosFrame.editor_erro = erroEditor; } catch (x) {}
    pintarTesteira();
  }

  /* A LINHA DE RECADO DA BARRA, com um dono só e com prazo.
     Ela diz três coisas em momentos diferentes — como se usa, quantas marcas há,
     e o que acabou de acontecer — e a terceira não pode ser apagada pela
     repintagem seguinte. Foi o defeito que a testeira já pagou neste mesmo
     arquivo: dois escritores no mesmo espaço, e o último vence. */
  let recadoEd = '', recadoEdAte = 0, recadoEdRuim = false;
  function recadoDoEditor(txt, ruim){
    recadoEd = txt; recadoEdRuim = !!ruim;
    recadoEdAte = performance.now() + (ruim ? 6000 : 2600);
    if (pipWin) pintarEdicao(pipWin.document);
    /* Repinta quando o prazo vence, senão o recado ficaria até o próximo
       arrasto — e um "copiado" parado na tela mente sobre o último gesto. */
    setTimeout(() => { if (pipWin && pipEditando) pintarEdicao(pipWin.document); },
               (ruim ? 6000 : 2600) + 60);
  }

  function pintarEdicao(d){
    if (!d || !pipEditando) return;
    pintarMarcasEm(d.getElementById('edMarcas'), pipEditando.marcas,
                   supPip && supPip.emCurso());
    const n = pipEditando.marcas ? pipEditando.marcas.length : 0;
    const b = d.getElementById('edDesfazer');
    if (b) b.classList.toggle('hide', !n);
    const c = d.getElementById('edComo');
    if (!c) return;
    const vale = recadoEd && performance.now() < recadoEdAte;
    c.classList.toggle('ruim', !!(vale && recadoEdRuim));
    c.textContent = vale ? recadoEd : (n ? t('edFeitas', n) : t('edComo'));
  }

  function montarEdicao(d){
    const f = pipEditando;
    erroEditor = '';
    d.body.classList.add('editando');
    d.body.innerHTML = corpoDaEdicao();

    /* ---- AS SAÍDAS PRIMEIRO, ANTES DE QUALQUER COISA QUE POSSA FALHAR ----
     *
     * O relato: "o botão de salvar e voltar a gravar não está funcionando",
     * com o botão À VISTA. É o que acontece quando a montagem estoura no meio:
     * tudo dali para baixo nasce sem `onclick` — e o salvar e o Esc eram as
     * ÚLTIMAS linhas daqui. Um desenho quebrado numa ferramenta e uma pessoa
     * presa com a gravação pausada e nenhuma saída a não ser o X do navegador.
     *
     * A regra que fica: o caminho de VOLTA nunca depende do resto ter dado
     * certo. Ele é ligado na primeira linha depois do corpo existir. */
    const salvar = d.getElementById('edSalvar');
    if (salvar) {
      salvar.textContent = t('edSalvar');
      salvar.onclick = () => { fecharEdicaoAoVivo().catch((e) => mostrarFalhaDoEditor(e)); };
    }
    /* ---- B135: O TEXTO AMPLIADO ----
       Um botão abre o título e o "O que foi feito" numa caixa grande por cima
       da figura (a parte de cima da imagem continua à vista, para conferir o
       que se descreve). O detalhe guarda a cada tecla, no quadro e no espelho
       do disco. A escolha fica lembrada para a próxima tela. */
    {
      const amp = d.getElementById('edAmpliar'), det = d.getElementById('edDetalhe'), dl = d.getElementById('edDetLbl');
      if (amp && det) {
        const K = '__MARCA__.edAmpliado';
        const aplicar = (on, foco) => {
          d.body.classList.toggle('ampliado', on);
          amp.textContent = t(on ? 'edReduzir' : 'edAmpliar');
          amp.setAttribute('aria-pressed', String(on));
          const nt = d.getElementById('nota');
          if (nt) { if (!nt.dataset.ph0) nt.dataset.ph0 = nt.placeholder || ''; nt.placeholder = on ? t('colTitulo') : nt.dataset.ph0; }
          try { on ? localStorage.setItem(K, '1') : localStorage.removeItem(K); } catch (e) {}
          if (on && foco) setTimeout(() => { try { det.focus(); } catch (e) {} }, 0);
        };
        if (dl) dl.textContent = t('revDetLbl');
        det.placeholder = t('revDetPh');
        det.value = typeof f.detalhe === 'string' ? f.detalhe : '';
        det.oninput = () => { f.detalhe = det.value.slice(0, 2000); espelharDetalhe(frames.indexOf(f) + 1, f.detalhe); };
        det.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && salvar) { e.preventDefault(); salvar.click(); } };
        amp.onclick = () => aplicar(!d.body.classList.contains('ampliado'), true);
        let lembra = false; try { lembra = localStorage.getItem(K) === '1'; } catch (e) {}
        aplicar(lembra, lembra);
      }
    }
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); fecharEdicaoAoVivo().catch((x) => mostrarFalhaDoEditor(x)); }
    });
    /* ---- O `pagehide` SÓ VALE PARA A JANELA QUE ELE FECHA ----
     * Ele zerava `pipWin` sem perguntar de quem era o evento. No Chrome o
     * `pagehide` de uma janela fechada chega DEPOIS de a troca terminar — e
     * zerava a referência da janela NOVA. Ver o comentário completo no
     * `pagehide` da fita, que é o mesmo defeito do outro lado da troca. */
    const estaJanela = pipWin;
    estaJanela.addEventListener('pagehide', () => {
      if (pipWin !== estaJanela) return;
      /* Fechada no X, o tamanho também conta: quem maximizou e fechou pelo
         canto quis o mesmo que quem maximizou e apertou salvar. */
      try { guardarTamEd(estaJanela.innerWidth, estaJanela.innerHeight); } catch (e) {}
      pipWin = null;
      restaurarDaEdicao();
      pintarVoltarJanelinha();
    });

    pintarEm(d.getElementById('edImg'), telaDe(f));
    d.getElementById('edTit').textContent = t('edTit', numeroDoQuadro(f));
    d.getElementById('edPausa').textContent = t('edPausado');

    /* UMA TABELA, e não três listas: o id do botão, a ferramenta e a chave do
       rótulo andam juntos. Uma ferramenta nova entra numa linha só. */
    const FERS = [['edSeta', 'seta', 'mkSeta'],
                  ['edRet', 'ret', 'mkRet'],
                  ['edCaneta', 'caneta', 'mkCaneta']];
    const pintarFers = () => FERS.forEach(([id, k]) => {
      const b = d.getElementById(id); if (!b) return;
      b.classList.toggle('sel', mkFerramenta === k);
      b.setAttribute('aria-pressed', String(mkFerramenta === k));
    });
    FERS.forEach(([id, k, chave]) => {
      const b = d.getElementById(id); if (!b) return;
      b.textContent = t(chave);
      /* `modoMarca` é a função da lente, e é ela que se chama de propósito: a
         escolha de ferramenta é UMA, e quem escolheu a caneta aqui encontra a
         caneta escolhida na revisão. Duas seleções para a mesma coisa seria
         pedir a escolha de novo por ter mudado de janela. */
      b.onclick = () => { modoMarca(k); pintarFers(); };
    });
    pintarFers();

    const cores = d.getElementById('edCores');
    MK_CORES.forEach((cor) => {
      const b = d.createElement('button');
      b.style.background = cor;
      b.className = cor === mkCor ? 'sel' : '';
      b.title = t('mkCor');
      b.setAttribute('aria-label', t('mkCor'));
      b.onclick = () => {
        mkCor = cor;
        [...cores.children].forEach((x, i) => x.className = MK_CORES[i] === mkCor ? 'sel' : '');
        pintarCores();
      };
      cores.appendChild(b);
    });

    const copiar = d.getElementById('edCopiar');
    if (copiar) {
      copiar.textContent = t('copiarBtn');
      copiar.onclick = () => {
        recadoDoEditor(t('copIndo'), false);
        copiarTela(pipEditando)
          .then(() => recadoDoEditor(t('copFeito'), false))
          /* A ÁREA DE TRANSFERÊNCIA EXIGE JANELA EM FOCO, e uma janela de
             picture-in-picture nem sempre conta para o navegador. Quando ele
             recusa, o motivo aparece aqui do lado do botão — mudo seria a
             pessoa apertando de novo sem saber por quê. */
          .catch((e) => recadoDoEditor(t('copFalhou', (e && e.message) || String(e)), true));
      };
    }

    const desf = d.getElementById('edDesfazer');
    desf.textContent = t('mkDesfazer');
    desf.onclick = () => {
      if (!pipEditando || !pipEditando.marcas || !pipEditando.marcas.length) return;
      pipEditando.marcas.pop();
      espelharMarca(pipEditando);
      pintarEdicao(d);
    };

    /* A MESMA ligação da fita, e não uma cópia dela. */
    ligarCaixaDeNota(d);

    supPip = ligarMarcacao({
      cx: () => d.getElementById('edCx'),
      img: () => d.getElementById('edImg'),
      quadro: () => pipEditando,
      pintar: () => pintarEdicao(d),
      /* NÃO QUEIMA AQUI. Queimar é redesenhar a figura inteira num canvas, e
         durante a gravação a máquina já está capturando tela a cada intervalo.
         A marca é vetor e sobrevive; `aplicarTarjas` queima tudo o que faltar
         antes de qualquer exportação, que é a única hora em que pixel importa. */
      aoSoltar: async (f2) => { espelharMarca(f2); pintarEdicao(d); }
    });
    pintarEdicao(d);
  }

  /* ---- A CAIXA DE NOTA DE UMA JANELA QUALQUER ----
   *
   * Ela era escrita dentro do `abrirControle`, e isso bastava enquanto a
   * janelinha tinha UM corpo. Com o editor ao vivo são dois, e a segunda cópia
   * destas quinze linhas seria a lista paralela de sempre: o dia em que o campo
   * ganhar uma regra nova, ele a ganha num corpo e não no outro.
   *
   * O QUE NÃO PRECISOU MUDAR, e é o que faz isto ser barato: `anotCampos()`
   * procura o campo por `pipWin.document.getElementById('nota')`. Qualquer
   * corpo que use os mesmos ids já é encontrado pelo `anotPintar`, pelo
   * `anotGuardar` e pelo `anotDigitou` sem uma linha de mudança. O texto mora
   * no QUADRO, e os campos são só janelas para ele. */
  function ligarCaixaDeNota(d){
    const nt = d.getElementById('nota'), ok = d.getElementById('notaOk');
    if (nt) {
      nt.placeholder = t('anotPh');
      nt.oninput = anotDigitou;
      nt.onblur = () => { if (anotSujo) anotGuardar(); };
      nt.onkeydown = e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault(); anotGuardarEContinuar(nt);
        }
      };
    }
    /* Salvar devolve o cursor ao campo DESTA janela. Devolvê-lo ao campo do
       cartão mandaria o teclado para a aba que está atrás da tela gravada. */
    if (ok) {
      ok.textContent = t('anotSalvar');
      ok.onmousedown = e => e.preventDefault();
      ok.onclick = () => anotGuardarEContinuar(nt);
    }
    /* A janela nasceu no meio de uma gravação: se já há quadro em comentário,
       ela abre mostrando o texto dele. */
    anotApontar(anotAlvo);
  }

  async function abrirControle(){
    if (!('documentPictureInPicture' in window)) return;
    /* FORA DO `try`: o tamanho pedido é lido depois que a janela abre, para
       ser MANDADO de novo por `resizeTo` — e um `const` dentro do bloco morre
       ali. Ficou `tam is not defined` na primeira tentativa, e quem desempatou
       foi o bloco de erro de página da régua, não a leitura. */
    let tamPedido = null;
    try {
      /* O TAMANHO DA JANELA SAI DA MEDIDA, feita antes de pedir (ver
         `medirJanelinha`). Pedir na abertura é o único pedido de tamanho que o
         Chrome aceita sem um clique dentro da janelinha; os números escritos
         são a reserva para a medida que falhar. O editor tem a conta dele. */
      tamPedido = pipEditando ? TAM_PIP_ED(pipEditando)
                : (medirJanelinha(pipModo()) ||
                   (pipModo() === 'micro' ? TAM_PIP_MICRO : TAM_PIP));
      /* ---- `preferInitialWindowPlacement`: A CHAVE QUE FALTAVA ----
       *
       * O relato veio duas vezes: "ficou do mesmo tamanho a janelinha". E o
       * pedido estava certo nas duas — medido no artefato.
       *
       * O QUE ACONTECE: o Chrome guarda a posição e o tamanho da janela de
       * picture-in-picture POR SITE e, na próxima abertura, RESTAURA o que a
       * pessoa deixou — descartando `width` e `height` sem avisar. Do lado de
       * cá isso é indistinguível de um teto: a janela volta igual, sem erro
       * nenhum, e nenhuma tentativa de pedir maior muda coisa alguma.
       *
       * Esta opção existe exatamente para isso: com ela, a abertura usa o
       * tamanho PEDIDO em vez do lembrado. É o que faz a nossa preferência
       * valer — e a nossa é guardada do mesmo jeito, no tamanho em que a
       * pessoa fechou, com a diferença de estar escrita.
       *
       * Um navegador que não conheça a opção ignora a propriedade a mais e
       * continua exatamente como está hoje. */
      /* ---- PEDIR UMA VEZ SÓ NÃO BASTA, E FALHAR CALADO É O PIOR DE TUDO ----
       *
       * O relato: "o apontar não está abrindo a tela". Medido no caminho: a
       * abertura do editor FECHA a fita antes de pedir a janela nova. Se o
       * pedido for recusado, o `catch` zerava `pipWin` e voltava em silêncio —
       * a fita sumida, o editor não aberto, a gravação pausada, e nada na tela
       * dizendo por quê. A pessoa fica sem janelinha nenhuma no meio de uma
       * gravação, olhando para a tela do cliente.
       *
       * E há motivo para o navegador recusar: desde o Build 58 o editor pede
       * 94% da tela — num monitor de 1920 isso é perto de 1548x1015 — e o
       * Chrome tem um teto próprio para janela de picture-in-picture. Aparar é
       * o comportamento educado; recusar é o que a gente não controla.
       *
       * Então: TENTATIVAS, da melhor para a que certamente cabe, e o motivo de
       * cada recusa anotado. A última tentativa é sem opção nenhuma e num
       * tamanho pequeno: se nem essa passar, o problema não é o tamanho. */
      const tentativas = pipEditando
        ? [ { w: tamPedido.w, h: tamPedido.h, pref: true },
            { w: Math.min(tamPedido.w, 1000), h: Math.min(tamPedido.h, 700), pref: true },
            { w: Math.min(tamPedido.w, 1000), h: Math.min(tamPedido.h, 700), pref: false },
            { w: 640, h: 480, pref: false } ]
        : [ { w: tamPedido.w, h: tamPedido.h, pref: true },
            { w: tamPedido.w, h: tamPedido.h, pref: false } ];
      const recusas = [];
      for (const t2 of tentativas) {
        const pedido = { width: t2.w, height: t2.h };
        if (t2.pref) pedido.preferInitialWindowPlacement = true;
        try {
          pipWin = await documentPictureInPicture.requestWindow(pedido);
          tamPedido = { w: t2.w, h: t2.h };
          break;
        } catch (e2) {
          pipWin = null;
          recusas.push(`${t2.w}x${t2.h}${t2.pref ? '+pref' : ''}: ` +
                       ((e2 && e2.message) || String(e2)).slice(0, 60));
        }
      }
      if (!pipWin) {
        /* NUNCA EM SILÊNCIO. O recado vai para a aba — que é onde o botão de
           "trazer a janelinha de volta" acabou de aparecer — e para o
           diagnóstico. */
        erroEditor = t('pipRecusada', recusas.join(' | '));
        try { if (motivosFrame) motivosFrame.editor_erro = erroEditor; } catch (x) {}
        try { avisarNaLive(erroEditor, 'err'); } catch (x) {}
        return;
      }
    } catch (e) { pipWin = null; return; }

    const d = pipWin.document;
    d.title = t('pipTit');
    if (!pipEditando) d.body.classList.add('min');
    if (!pipEditando && pipModo() === 'micro') d.body.classList.add('micro');
    const st = d.createElement('style'); st.textContent = PIP_CSS; d.head.appendChild(st);
    /* ---- O EDITOR É OUTRO CORPO, E SAI AQUI ----
       Ele não tem relógio, nem medidor de som, nem marcar, nem parar. Montar os
       dois no mesmo caminho exigiria esconder metade dos elementos por classe —
       e uma janela cheia de coisa escondida é a que volta com um botão morto
       que ninguém percebeu. O que os dois compartilham é a folha de estilo, que
       é onde o compartilhamento não custa nada. */
    if (pipEditando) {
      /* Se a MONTAGEM estourar no meio, os botões daqui para baixo nascem sem
         `onclick` — visíveis e mortos, sem nada na tela dizendo por quê. Era
         exatamente o sintoma relatado. */
      try { montarEdicao(d); }
      catch (e) { mostrarFalhaDoEditor(e); }
      esticarEditor(tamPedido);
      return;
    }
    d.body.innerHTML = corpoDaJanelinha();
    anotarTamJanelinha(pipModo(), tamPedido);

    pipRelogio = d.getElementById('rel');
    pipTexto   = d.getElementById('txt');
    pipFrames  = d.getElementById('stop');
    pipVm      = d.getElementById('vm');
    pipVs      = d.getElementById('vs');
    pipCalar   = d.getElementById('calar');
    pipMarcar  = d.getElementById('marcar');
    pipTela    = d.getElementById('maisTela');
    pipAnotar  = d.getElementById('anotar');
    pipDesfazer = d.getElementById('desfazer');
    if (pipDesfazer) pipDesfazer.onclick = () => { if (desfazerAgora) desfazerAgora(); };
    pipPausa   = d.getElementById('pausa');
    rotularPip(pipFrames, 'pipStop', 'pipCurtoParar');
    /* OS NOMES NASCEM COM A JANELA, e não no primeiro segundo de gravação. A
       janela agora é pedida do tamanho dos botões JÁ ROTULADOS; antes de
       gravar (preparando, escolhendo a tela, contando) eles apareciam vazios
       — o erro virava uma pílula vermelha sem palavra, no meio da janela.
       O estado `gravando` continua repintando: é ele que troca pausar por
       retomar. */
    rotularPip(pipMarcar, 'recMarkBtn', 'pipCurtoMarcar');
    rotularPip(d.getElementById('erro'), 'recErroBtn', 'pipCurtoErro');
    rotularPip(pipAnotar, 'pipAnotar', 'pipCurtoAnotar');
    rotularPip(d.getElementById('desfazer'), 'pipDesfazer', 'pipCurtoDesfazer');
    rotularPip(pipTela, 'recTelaBtn', 'pipCurtoTela');
    rotularPip(pipPausa, 'recPauseBtn', 'pipCurtoPausa');
    /* B121: PARAR PEDE CONFIRMAÇÃO, no próprio botão, enquanto grava. Ele
       virou um desenho pequeno, e um clique errado encerra o teste no meio;
       o primeiro clique vira "Parar?" por 3 s, e só o segundo para. Na
       contagem antes de começar, um clique cancela, como sempre. */
    let pararConf = 0;
    const desarmarParar = () => {
      pararConf = 0;
      if (!pipFrames) return;
      pipFrames.classList.remove('conf');
      rotularPip(pipFrames, 'pipStop', 'pipCurtoParar');
    };
    pipFrames.onclick = () => {
      const gravandoJa = d.body.classList.contains('gravando');
      if (gravandoJa && !pararConf) {
        pipFrames.classList.add('conf');
        pipFrames.textContent = t('pipPararConf');
        pipFrames.setAttribute('aria-label', t('pipPararConfLongo'));
        pararConf = setTimeout(desarmarParar, 3000);
        return;
      }
      clearTimeout(pararConf); desarmarParar();
      if (pararLive) pararLive();
    };
    /* B121: a dica da primeira gravação diz o que faz o botão sob o mouse. */
    if (dicaPipPendente()) {
      d.body.classList.add('primeira');
      const dTx = d.getElementById('dicaTx'), dOk = d.getElementById('dicaOk');
      if (dTx) dTx.textContent = t('pipDica');
      if (dOk) {
        dOk.textContent = t('pipDicaOk');
        dOk.onclick = () => { try { localStorage.setItem(PIP_DICA_CHAVE, 'ok'); } catch (e) {} d.body.classList.remove('primeira'); };
      }
      const explicar = (ev) => {
        const b = ev.target && ev.target.closest && ev.target.closest('button');
        if (!dTx) return;
        dTx.textContent = (b && b !== dOk && (b.getAttribute('aria-label') || b.title)) || t('pipDica');
      };
      d.addEventListener('mouseover', explicar);
      d.addEventListener('focusin', explicar);
    }
    /* Marcar e pausar moram aqui porque é aqui que a pessoa está: durante a
       gravação a aba do produto está atrás da tela compartilhada. Os dois
       chamam a mesma função do cartão — nenhuma lógica duplicada. */
    pipMarcar.onclick = () => { if (marcarAgora) marcarAgora(); };
    pipErro = d.getElementById('erro');
    if (pipErro) pipErro.onclick = () => { if (errarAgora) errarAgora(); };
    if (pipTela) pipTela.onclick = () => { if (maisUmaTela) maisUmaTela(); };
    if (pipAnotar) pipAnotar.onclick = () => abrirEdicaoAoVivo();
    ligarCaixaDeNota(d);
    pintarRotPip();
    pipPausa.onclick  = () => { if (alternarPausa) alternarPausa(); };

    /* ---- TROCAR O TAMANHO, DA PROPRIA JANELINHA ----
       O caminho e o mesmo que o seletor da pagina usava: guarda a escolha,
       fecha e reabre no tamanho novo. A captura nao passa por aqui, entao ela
       nao sente — e o `pagehide` da janela velha acenderia o botao de "trazer
       de volta", por isso ele e repintado DEPOIS que a nova ja existe. */
    const pipTamBtn = d.getElementById('tam');
    if (pipTamBtn) {
      rotularPipTam(pipTamBtn);
      pipTamBtn.onclick = () => trocarTamanhoPip();
    }

    /* ---- ATALHOS DENTRO DA JANELINHA ----
     *
     * Atalho GLOBAL não existe para uma página: sem foco, o navegador não
     * entrega tecla nenhuma — e uma página que lesse tecla sem foco seria um
     * keylogger. Isso foi medido e não tem volta.
     *
     * Mas a janelinha É UMA JANELA, e janela recebe foco. Ela fica sempre por
     * cima do sistema testado, então dar foco a ela é um clique — e a partir
     * daí a mão fica no teclado em vez de mirar um alvo de 32px quarenta vezes
     * por sessão.
     *
     * As letras são as mesmas da aba (`m` marca), para não haver duas línguas
     * para o mesmo gesto. E não há modificador: aqui não existe campo de texto
     * onde digitar "marcar" começaria uma marcação — a caixa de anotação está
     * escondida no modo fita e, na completa, a guarda é o alvo do evento. */
    pipWin.document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const alvo = e.target;
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' ||
                   alvo.isContentEditable)) return;
      const apertar = (b) => { if (b && !b.disabled) { e.preventDefault(); b.click(); } };
      const k = (e.key || '').toLowerCase();
      if (k === 'm') apertar(pipMarcar);
      else if (k === 't') apertar(pipTela);
      else if (k === 'p') apertar(pipPausa);
      else if (k === 's') apertar(pipFrames);
      /* `j` de janelinha. As outras quatro letras ja estavam tomadas pelo que
         elas fazem — marcar, tela, pausar, stop — e um atalho so vale se a
         letra lembrar a coisa. */
      else if (k === 'j') apertar(pipTamBtn);
      /* `e` de erro. E ele nao pode exigir mira: a tela de erro some quando a
         pessoa clica em qualquer coisa, e procurar o botao custa a prova. */
      else if (k === 'e') apertar(pipErro);
      /* `a` de anotar. */
      else if (k === 'a') apertar(pipAnotar);
      else if (k === 'd') apertar(pipDesfazer);
    });
    /* O botão da janelinha não duplica lógica: chama o mesmo `alternarMic` da
       aba, e o rótulo dos dois é repintado pela mesma função. */
    pipCalar.onclick = () => { if (alternarMic) alternarMic(); };
    controle('prep');

    /* Fechar a janelinha NÃO para a gravação: fechar sem querer não pode
       destruir uma reunião de uma hora. O botão da aba continua valendo. */
    /* ---- O `pagehide` SÓ VALE PARA A JANELA QUE ELE FECHA ----
     *
     * O relato chegou três vezes, com três frases diferentes: "o apontar não
     * está abrindo a tela", "o botão de salvar e voltar a gravar não está
     * funcionando", e de novo "salvar e voltar a gravar não funciona". Três
     * builds consertaram três coisas reais em volta — e o defeito ficou,
     * porque a causa era esta linha, e ela não aparecia em teste nenhum.
     *
     * Trocar a fita pelo editor (e de volta) é: fechar a janela atual, pedir a
     * nova, guardar a nova em `pipWin`. O `pagehide` da janela VELHA zerava
     * `pipWin` incondicionalmente. Na régua ele disparava dentro do `close()`,
     * ANTES da troca, e o zero não fazia mal. No Chrome de verdade ele chega
     * numa tarefa seguinte — DEPOIS de `pipWin` já ser a janela nova — e
     * zerava a nova. Daí em diante tudo que pergunta por `pipWin` desiste:
     *
     *   - o salvar chama `reabrirPip`, que vê `!pipWin` e não fecha nada; a
     *     gravação volta a correr com o editor na frente do cliente;
     *   - o apontar vê `!pipWin` e não abre;
     *   - a caixa de anotação do editor não é achada, e o botão dela não acende;
     *   - o relógio da fita para, porque `controle` sai na primeira linha.
     *
     * Uma causa, quatro sintomas, nenhum erro no console. O conserto é a pergunta
     * que faltava: este evento é da janela que está valendo agora? */
    const estaJanela = pipWin;
    estaJanela.addEventListener('pagehide', () => {
      if (pipWin !== estaJanela) return;
      pipWin = null; pipRelogio = pipTexto = pipFrames = pipVm = pipVs = pipCalar = null;
      pipMarcar = pipTela = pipPausa = pipAnotar = pipDesfazer = null;
      /* Fechada por engano, e a gravação continua: some o relógio, o medidor,
         o marcar, o pausar e a caixa de comentário — tudo que existe DURANTE a
         gravação. Sem um jeito de trazer de volta, a única saída era parar e
         gravar de novo. Agora o botão aparece na aba, ao lado do Parar. */
      pintarVoltarJanelinha();
      /* E o campo de comentário volta para o cartão, com o texto: ele nunca
         morou no campo, mora no quadro. Sem esta linha a pessoa fechava a
         janelinha e ficava sem lugar nenhum para comentar. */
      });
  }

  /* A05 — A JANELINHA CONTA PASSOS, E NÃO QUADROS. Ela dizia "15 quadros ·
     3 marcadas", e quem grava passos não sabia quantos PASSOS o documento ia
     ter: a tela a mais de um passo ("+ Tela") e a captura automática entravam
     na mesma conta. Agora ela diz o que o documento vai dizer, pela mesma
     função que os formatos de saída usam (`listaDePassos`), e só fala em
     telas quando há mais telas do que passos. */
  // A07: sem a API, o aviso aparece no cartão de gravar desde a abertura
  try {
    if (!('documentPictureInPicture' in window) && $('semPip')) $('semPip').classList.remove('hide');
  } catch (e) {}

  function contagemDaJanelinha(){
    const passos = listaDePassos().length;
    const telas = frames.filter(f => f.keep).length;
    const p = passos === 1 ? t('pipPasso1') : t('pipPassos', passos);
    return telas > passos ? p + ' · ' + t('pipTelas', telas) : p;
  }

  function controle(etapa, dados){
    if (!pipWin) return;
    /* Aqui em cima, e não dentro de um ramo: `controle` volta cedo em vários
       estados, e a linha do roteiro vale em todos eles — inclusive na
       contagem regressiva, que é quando a pessoa está lendo o passo 1. */
    pintarRotPip();
    /* `semModelo` nao para nada: a gravacao segue e a janelinha passa a dizer
       que a transcricao nao vem. Antes deste estado, um modelo que falhava
       levava a gravacao junto. */
    if (etapa === 'semModelo') {
      /* Ele NAO limpa a classe `gravando` nem desliga os botoes, e essa e a
         diferenca inteira para o `erro` la embaixo: aqui a gravacao continua.
         So o recado muda, e volta a ser o relogio no proximo segundo -- por
         isso ele tambem entra no `pipAviso`, que sobrevive as repintagens. */
      pipAviso = t('recTrCaiu'); pipAvisoAte = performance.now() + 10000;
      if (pipTexto) { pipTexto.classList.remove('contando');
                      pipTexto.classList.add('aviso');
                      pipTexto.textContent = t('recTrCaiu'); }
      return;
    }
    if (etapa === 'gravando') {
      if (pipFrames) pipFrames.disabled = false;
      controleMic();
      /* A08 — `dados` pode não vir: quando o modelo de voz termina de baixar no
         meio da gravação, o aviso chama `controle('gravando')` só para repintar.
         Sem esta guarda, `dados.seg` lançava erro com a janelinha aberta, e o
         `bombearAsr()` logo depois nunca rodava — a fala que já esperava ficava
         parada até o próximo trecho de áudio. O relógio se acerta no próximo
         segundo. */
      if (pipRelogio && dados && typeof dados.seg === 'number') pipRelogio.textContent = fmt(Math.floor(dados.seg));
      /* O relógio repinta esta linha todo segundo, então uma confirmação escrita
         direto aqui sumiria antes de ser lida. Mesma solução do aviso da página:
         guardada com prazo, repetida enquanto vale. Sem isto, clicar em "marcar"
         na janelinha não produzia sinal NENHUM — e quem está gravando olha para
         a janelinha, não para a página atrás dela. */
      const aviso = (performance.now() < pipAvisoAte) ? pipAviso : '';
      if (pipTexto) pipTexto.classList.toggle('aviso', !!aviso);
      if (pipTexto) pipTexto.textContent = aviso ? aviso
        : pausado ? t('pipPausado')
        : contagemDaJanelinha();
      /* O DESTAQUE VAI PARA O BOTÃO QUE FOI APERTADO, e não sempre para o
         primeiro. Antes qualquer aviso acendia o "marcar": apertar "mais uma
         tela" fazia o OUTRO botão mudar de cor, e quem apertou concluía que
         tinha clicado errado — um retorno visual que mente sobre o próprio
         gesto é pior do que retorno nenhum. */
      if (pipMarcar) {
        pipMarcar.disabled = pausado;
        rotularPip(pipMarcar, 'recMarkBtn', 'pipCurtoMarcar');
        pipMarcar.classList.toggle('piscou', !!aviso && pipAvisoDe !== 'tela');
      }
      if (pipErro) {
        pipErro.disabled = pausado;
        rotularPip(pipErro, 'recErroBtn', 'pipCurtoErro');
        pipErro.classList.toggle('piscou', !!aviso && pipAvisoDe === 'erro');
      }
      if (pipAnotar) {
        pipAnotar.disabled = pausado;
        rotularPip(pipAnotar, 'pipAnotar', 'pipCurtoAnotar');
      }
      if (pipDesfazer) {
        pipDesfazer.disabled = pausado || !capturasDaGravacao.some(c => c.f.keep);
        rotularPip(pipDesfazer, 'pipDesfazer', 'pipCurtoDesfazer');
      }
      if (pipTela) {
        pipTela.disabled = pausado;
        rotularPip(pipTela, 'recTelaBtn', 'pipCurtoTela');
        pipTela.classList.toggle('piscou', !!aviso && pipAvisoDe === 'tela');
      }
      if (pipPausa)  {
        pipPausa.disabled = false;
        /* PELO `rotularPip`, como os outros quatro. Estes dois pintavam a
           FRASE INTEIRA na fita — "Fechar meu microfone", "Mein Mikrofon
           wieder öffnen" —, e eram os dois que a esticavam: medido, o
           português precisava de 397px e o alemão de 472, contra um teto de
           480. Na prática a fita nunca encolhia em alemão.
           A régua não pegava porque ela INJETAVA um rótulo curto inventado
           para medir — media uma fita que o produto nunca pintou. */
        rotularPip(pipPausa, pausado ? 'recResumeBtn' : 'recPauseBtn',
                             pausado ? 'pipCurtoVolta' : 'pipCurtoPausa');
        pipPausa.classList.toggle('off', pausado);
      }
      if (pipWin) {
        pipWin.document.body.classList.toggle('pausado', !!pausado);
        const tt = t(pausado ? 'pipTitPausa' : 'pipTit');
        if (pipWin.document.title !== tt) pipWin.document.title = tt;
      }
      if (pipTexto) pipTexto.classList.remove('contando');
      if (pipWin) { pipWin.document.body.classList.remove('contando');
                    pipWin.document.body.classList.add('gravando'); }
      // o ponto vermelho para de pulsar na pausa: é o sinal que se lê sem ler
      if (pipWin) { const dot = pipWin.document.querySelector('.dot');
                    if (dot) dot.style.animationPlayState = pausado ? 'paused' : 'running'; }
      return;
    }
    if (etapa === 'contando') {
      if (pipTexto) {
        /* Só o número. "Começando em 3…" grande não cabe numa janela de 250px,
           e a palavra não acrescenta nada: o que a pessoa precisa saber é
           quanto falta, e ela sabe por que está contando. */
        pipTexto.textContent = String(dados.n);
        pipTexto.classList.add('contando');
        if (pipWin) pipWin.document.body.classList.add('contando');
      }
      return;
    }
    /* ---- o problema também aparece AQUI ----

       A janelinha dizia "preparando" e ficava dizendo isso enquanto o modelo
       falhava atrás dela. Quem grava está olhando para a janelinha — a aba do
       produto está atrás da tela compartilhada. Um erro que só existe na aba é
       um erro que ninguém lê, e a pessoa fica esperando uma gravação que já
       desistiu de começar.

       Dois estados novos: `baixando`, com a porcentagem, e `erro`, em vermelho
       e sem sumir sozinho. */
    if (etapa === 'baixando') {
      if (pipTexto) { pipTexto.classList.remove('contando', 'ruim');
                      pipTexto.textContent = dados && dados.pct != null
                        ? t('pipBaixando', Math.round(dados.pct))
                        : t('pipModelo'); }
      return;
    }
    if (etapa === 'erro') {
      if (pipWin) pipWin.document.body.classList.remove('contando', 'gravando');
      if (pipTexto) { pipTexto.classList.remove('contando');
                      pipTexto.classList.add('ruim');
                      /* O motivo, quando quem chamou souber dizer. "Deu erro" é
                         a mensagem que não ajuda ninguém a fazer diferente na
                         próxima vez; `pipErro` só entra quando não há motivo. */
                      pipTexto.textContent = (dados && dados.msg) || t('pipErro'); }
      /* Os botões param de convidar: não há o que marcar nem o que pausar. */
      if (pipMarcar) pipMarcar.disabled = true;
      if (pipTela) pipTela.disabled = true;
      if (pipDesfazer) pipDesfazer.disabled = true;
      if (pipAnotar) pipAnotar.disabled = true;
      if (pipPausa)  pipPausa.disabled  = true;
      if (pipFrames) pipFrames.disabled = true;
      return;
    }
    const rotulos = { prep: 'pipPrep', mic: 'pipMic', modelo: 'pipModelo', tela: 'pipTela' };
    if (pipWin) pipWin.document.body.classList.remove('contando', 'gravando');
    if (pipTexto) { pipTexto.classList.remove('contando', 'ruim');
                    pipTexto.textContent = t(rotulos[etapa] || 'pipPrep'); }
  }

  /* O PASSO DO ROTEIRO NA JANELINHA.

     `roteiroPos` é quantos títulos já foram entregues — então `roteiro[pos]` é
     o próximo, o que o "marcar" vai consumir. É esse que se mostra: a pessoa
     lê o que TEM QUE FAZER, faz, e marca. Ao marcar, `proximoTituloDoRoteiro`
     consome a linha, `pos` anda, e no mesmo instante esta função já pinta a
     seguinte — o avanço não é um segundo mecanismo, é a consequência.

     Nenhum estado novo: se houvesse um "passo atual" guardado aqui, ele
     poderia discordar do documento, e um teleprompter que discorda do que foi
     gravado é pior do que teleprompter nenhum. */
  function pintarRotPip(){
    if (!pipWin) return;
    const cx = pipWin.document.getElementById('rot');
    if (!cx) return;
    /* A CLASSE NO CORPO, e nao um `if` no CSS: quem decide se ha roteiro e o
       JavaScript, e o desenho da fita — passo OU contagem — segue essa decisao
       em vez de adivinhar por conta propria. */
    /* O ROTEIRO NÃO MUDA O TAMANHO. Na janela de três fileiras o passo mora
       na primeira, ao lado do relógio, no lugar da contagem de quadros — a
       mesma altura com ou sem lista. Antes, colar a lista com a fita aberta
       pedia um `resizeTo` que o Chrome recusava sem clique; agora não há o
       que pedir. */
    pipWin.document.body.classList.toggle('comRoteiro', !!roteiro.length);
    if (!roteiro.length) { cx.classList.add('hide'); return; }
    cx.classList.remove('hide');
    const fim = roteiroPos >= roteiro.length;
    cx.classList.toggle('fim', fim);
    const n = pipWin.document.getElementById('rotN');
    const tx = pipWin.document.getElementById('rotT');
    /* NA FITA, O RÓTULO CURTO. "PASSO 3 DE 12" custa cem pixels de uma linha
       onde o que precisa ser lido é a FRASE do passo — medido: com o rótulo
       inteiro sobravam 61px de texto em alemão, que não é ler, é adivinhar.
       É o mesmo acordo dos botões: a palavra curta para os olhos, a frase
       inteira onde ela cabe (aqui, no `title`). */
    const rotulo = fim ? t('pipRotFim') : t('pipRotCurto', roteiroPos + 1, roteiro.length);
    if (cx) cx.title = fim ? t('pipRotFim')
                           : t('pipRotN', roteiroPos + 1, roteiro.length) + ' — ' + roteiro[roteiroPos];
    const texto  = fim ? t('pipRotFimP') : roteiro[roteiroPos];
    /* Só escreve se mudou: esta função roda a cada segundo junto com o
       relógio, e reescrever o mesmo texto sessenta vezes por minuto faria o
       navegador redesenhar a janelinha à toa por cima da tela gravada. */
    if (n && n.textContent !== rotulo) n.textContent = rotulo;
    if (tx && tx.textContent !== texto) tx.textContent = texto;
    /* E o seguinte, menor. No último passo não há seguinte, e inventar um
       "—" ali só gastaria altura de uma janela que fica por cima do
       trabalho da pessoa. */
    const px = pipWin.document.getElementById('rotP');
    if (px) {
      const seguinte = fim ? '' : (roteiro[roteiroPos + 1] || '');
      px.classList.toggle('hide', !seguinte);
      const frase = seguinte ? t('pipRotProx', seguinte) : '';
      if (px.textContent !== frase) px.textContent = frase;
    }
  }

  /* Espelhos da janelinha. Copiam largura e rótulo — não há segundo medidor
     nem segunda fonte de verdade. */
  function controleVu(mic, sys){
    if (!pipWin) return;
    if (pipVm) pipVm.style.width = mic < 0 ? '0' : Math.min(100, mic / 60 * 100) + '%';
    if (pipVs) pipVs.style.width = sys < 0 ? '0' : Math.min(100, sys / 60 * 100) + '%';
  }

  function controleMic(){
    if (!pipWin || !pipCalar) return;
    if (!alternarMic) { pipCalar.classList.add('hide'); return; }
    const on = micAberto();
    pipCalar.classList.remove('hide');
    rotularPip(pipCalar, on ? 'micMudo' : 'micVolta', on ? 'pipCurtoCalar' : 'pipCurtoSom');
    pipCalar.classList.toggle('off', !on);
  }

  /* O botão de trazer a janelinha de volta. Só existe enquanto há gravação
     rodando E a janelinha não está aberta — fora disso é ruído. */
  function pintarVoltarJanelinha(){
    const b2 = $('recPip'); if (!b2) return;
    b2.classList.toggle('hide', !(liveOn && !pipWin && 'documentPictureInPicture' in window));
  }

  function fecharControle(){
    if (pipWin) { try { pipWin.close(); } catch (e) {} }
    pipWin = null; pipRelogio = pipTexto = pipFrames = pipVm = pipVs = pipCalar = null;
    /* Estes três faltavam. O `pagehide` os zerava e este aqui não — então,
       depois de fechar pelo código, `pipNota` continuava apontando para um
       campo de um documento morto, e `notaMoraNaJanelinha()` respondia "sim"
       para uma janela que não existe mais: o cartão escondia o campo dele e a
       pessoa ficava sem os dois. */
    pipMarcar = pipTela = pipPausa = pipAnotar = pipDesfazer = null;
  }
  let liveAgora = () => 0;
  /* A27 — CONTINUAR A GRAVAÇÃO. Gravar sempre recomeçava: `trocarQuadros([])`
     apagava o documento aberto (gravado agora ou reaberto do .json), e quem
     esqueceu um passo tinha de regravar tudo. `continuar` é pedido pelo botão
     "Continuar a gravação" e vale para UMA gravação: os quadros ficam, o
     relógio novo começa depois do último instante (ou na hora certa, quando o
     documento tem hora de início), e a fala nova entra depois da antiga. */
  let continuar = null, liveOff = 0, trAntesDaContinuacao = '';
  /* A06: as capturas feitas À MÃO nesta gravação, na ordem. Desfazer tira a
     mais recente que ainda está mantida, e devolve o título do roteiro que ela
     tinha levado. */
  let capturasDaGravacao = [];
  let desfazerAgora = null;
  function pintarContinuar(){
    const b = $('recCont'); if (!b) return;
    b.classList.toggle('hide', !(frames.length > 0) || liveOn);
    b.title = t('recContDica');
    /* B86 (13) — com telas na mesa, o gesto provável é GRAVAR MAIS, e o botão
       grande era o que começa do zero. Os dois trocam de peso, e o de começar
       do zero passa a dizer que começa outro documento. */
    const r = $('rec');
    const tem = frames.length > 0 && !liveOn;
    b.classList.toggle('ghost', !tem);
    if (r) {
      r.classList.toggle('ghost', tem);
      r.textContent = t(tem ? 'recNovoDoc' : 'recBtn');
    }
  }

  /* Zera o que uma captura deixou para trás. Chamado ao carregar qualquer
     arquivo e ao começar uma captura nova. */
  function limparLive(){
    /* Os frames de uma captura não têm vídeo por trás: se ficassem na tela ao
       carregar outro arquivo, o PDF sairia com as imagens da gravação antiga e
       o nome do vídeo novo. Frames vindos de arquivo não são tocados — ali a
       varredura já os substitui sozinha. */
    if (liveDur > 0) {
      trocarQuadros([]); esqueceuOQueGerou();
      $('thumbs').innerHTML = '';
      $('grabbed').textContent = '';
      $('liveBox').classList.add('hide');
      $('liveStat').textContent = '';
    }
    /* A barra da cauda vai junto: trocar de vídeo com ela na tela deixaria a
       barra do material antigo andando em cima do material novo. */
    if ($('caudaBar')) { $('caudaBar').classList.add('hide');
                         $('caudaBar').classList.remove('indef'); }
    if (typeof progRec === 'function') progRec(false);
    liveDur = 0; liveW = 0; liveH = 0; liveCues = []; liveCanais = null;
    reaberto = { dur: 0, w: 0, h: 0 };
    docReaberto = false;
    /* Voltando a haver vídeo, o botão volta a ser um botão. */
    autoTravado = null;
    if ($('auto')) { $('auto').textContent = t('autoBtn'); $('auto').title = ''; }
    /* Sem isto o passo 4 ficaria aberto e vazio: quem zerava os frames também
       precisa mandar os passos se recalcularem. */
    if (typeof passos === 'function') passos();
  }

  /* Todos os caminhos que trocam o vídeo passam por aqui antes de agir: durante
     a captura, carregar um arquivo apagaria a gravação em curso pela metade. */
  /* O relógio da gravação reescreve $('recMsg') a cada segundo. Um aviso posto
     ali direto sumiria antes de ser lido, então ele fica guardado com prazo e o
     relógio o repete enquanto vale. */
  let avisoCurto = '', avisoAte = 0;
  function avisar(msg, seg){
    avisoCurto = msg; avisoAte = performance.now() + (seg || 4) * 1000;
    pintarRecMsg();
  }
  let pintarRecMsg = () => {
    $('recMsg').innerHTML = (performance.now() < avisoAte && avisoCurto)
      ? `<span class="err">${avisoCurto}</span>` : t('recHint');
  };

  /* O clique do "aumentar" e DELEGADO ao `#recMsg`.

     O relogio reescreve aquele bloco inteiro a cada segundo; um `onclick`
     amarrado ao botao morreria no primeiro tique, e o botao ficaria ali,
     bonito e morto — que e pior do que nao ter botao. */
  $('recMsg').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#recMaisFrames');
    if (!b) return;
    const campo = $('maxf');
    if (!campo) return;
    const novo = Math.min(Number(campo.max) || 2000, Math.max(1, +campo.value || 300) * 2);
    campo.value = String(novo);
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  });

  function capturando(){
    if (!liveOn && !emCauda) return false;
    avisar(t('recBusy'), 5);
    return true;
  }

  /* Um vídeo carregado de arquivo tem duração no cabeçalho; uma captura ao vivo
     não tem — o elemento reporta Infinity. Tudo que precisa da duração passa
     por aqui. */
  /* A13: o que um documento reaberto sabe de si, sem vídeo por trás. */
  let reaberto = { dur: 0, w: 0, h: 0 };
  /* B85 (7) — o documento veio de um projeto reaberto (.json/.zip)? A revisão
     fala "continua assim / mudou / não existe mais" quando se está ATUALIZANDO
     um procedimento antigo; numa gravação de agora, a pergunta é outra:
     manter, substituir ou descartar. */
  let docReaberto = false;
  function duracaoTotal(){
    if (liveDur > 0) return liveDur;
    if (isFinite(video.duration) && video.duration > 0) return video.duration;
    if (reaberto.dur > 0) return Math.max(reaberto.dur, frames.reduce((m, f) => Math.max(m, f.t), 0));
    /* Documento REABERTO: não há vídeo nenhum no elemento, e devolver zero
       fazia duas coisas erradas de uma vez — o último capítulo durava 00:00, e
       a fala do último quadro sumia, porque a janela dela é (instante, fim].
       O último quadro mais um segundo é a única duração que o arquivo conhece. */
    return frames.length ? frames.reduce((m, f) => Math.max(m, f.t), 0) + 1 : 0;
  }

  /* Depois de uma captura ao vivo o srcObject é solto e o elemento passa a
     reportar 0x0. A resolução real fica guardada durante a gravação. */
  function resolucao(){
    const w = video.videoWidth || liveW || reaberto.w, h = video.videoHeight || liveH || reaberto.h;
    return w ? w + ' x ' + h : '—';
  }

  /* O processador roda na thread de áudio, não na principal. Isso importa
     porque o Whisper ocupa a thread principal em rajadas: com ScriptProcessor
     o áudio sairia picotado exatamente enquanto a transcrição trabalha. */
  const WORKLET_SRC = `
    class Cap extends AudioWorkletProcessor {
      constructor(){ super(); this.acc = []; this.n = 0; }
      process(inputs){
        const ch = inputs[0] && inputs[0][0];
        if (ch && ch.length) {
          this.acc.push(new Float32Array(ch));
          this.n += ch.length;
          if (this.n >= 4096) {
            const out = new Float32Array(this.n);
            let o = 0;
            for (const a of this.acc) { out.set(a, o); o += a.length; }
            this.acc = []; this.n = 0;
            this.port.postMessage(out, [out.buffer]);
          }
        }
        return true;
      }
    }
    registerProcessor('cc-cap', Cap);
  `;
  let workletUrl = null;

  /* Liga um MediaStream a um acumulador de amostras. Devolve um objeto que sabe
     quantos segundos já tem e entrega a próxima janela quando ela completa. */
  async function abrirCanal(ctx, stream, rotulo, classe){
    const src = ctx.createMediaStreamSource(stream);
    /* Cada bloco carrega o INSTANTE DE PAREDE em que foi capturado, e não só as
       amostras.

       Antes, o instante de uma janela de transcrição era `consumidos/16000` —
       quantas amostras já tinham saído da fila. Isso só coincide com o relógio
       da gravação enquanto nenhuma amostra se perde. Duas coisas fazem perder:
       a PAUSA, que joga o áudio da espera fora de propósito, e qualquer engasgo
       de CPU que atrase o worklet.

       O efeito é cruel porque é silencioso e cumulativo: depois de uma pausa de
       trinta minutos, o frame guardado aos 31:00 fica pareado com a fala de
       01:00. Nenhum erro na tela, e uma evidência que afirma que a pessoa disse
       aquilo naquela hora. Era o "a minutagem não bate com a fala".

       Com o instante de parede no bloco, a janela sabe onde ela começou no
       relógio da gravação — o MESMO relógio que carimba os frames. */
    const pend = [];              // { d: Float32Array, t: segundos de gravação }
    let disponivel = 0;

    const receber = amostras => {
      const fim = (typeof liveAgora === 'function') ? liveAgora() : 0;
      pend.push({ d: amostras, t: Math.max(0, fim - amostras.length / SR_ASR) });
      disponivel += amostras.length;
    };

    let no;
    if (ctx.audioWorklet) {
      if (!workletUrl) workletUrl = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(workletUrl);
      no = new AudioWorkletNode(ctx, 'cc-cap');
      no.port.onmessage = ev => receber(ev.data);
    } else {
      // navegador antigo: ScriptProcessor ainda funciona, só é mais sujeito a engasgo
      no = ctx.createScriptProcessor(4096, 1, 1);
      no.onaudioprocess = ev => receber(new Float32Array(ev.inputBuffer.getChannelData(0)));
    }
    src.connect(no);
    // um ganho zerado como destino: sem isso alguns navegadores não rodam o nó,
    // e com ganho real o áudio do computador voltaria pelos alto-falantes em eco
    const mudo = ctx.createGain(); mudo.gain.value = 0;
    no.connect(mudo); mudo.connect(ctx.destination);

    return {
      rotulo, classe, src,
      segundos: () => disponivel / SR_ASR,
      /* Retira n segundos do começo da fila. Devolve null se não houver. */
      tirar(seg){
        const querAmostras = Math.floor(seg * SR_ASR);
        if (disponivel < querAmostras || querAmostras <= 0) return null;
        const t0 = pend.length ? pend[0].t : 0;    // onde esta janela começa no relógio
        const out = new Float32Array(querAmostras);
        let escrito = 0;
        while (escrito < querAmostras) {
          const bloco = pend[0];
          const cabe = Math.min(bloco.d.length, querAmostras - escrito);
          out.set(bloco.d.subarray(0, cabe), escrito);
          escrito += cabe;
          if (cabe === bloco.d.length) pend.shift();
          else pend[0] = { d: bloco.d.subarray(cabe), t: bloco.t + cabe / SR_ASR };
        }
        disponivel -= querAmostras;
        return { dados: out, t0 };
      },
      /* No fim da gravação, o resto que não completou uma janela. */
      resto(){
        if (disponivel <= 0) return null;
        return this.tirar(disponivel / SR_ASR);
      },
      fechar(){ try { no.disconnect(); src.disconnect(); mudo.disconnect(); } catch (e) {} }
    };
  }

  /* Nível de referência do áudio: percentil 99,9 dos quadros, não o pico nem a
     média. O pico é um clique de teclado; a média afunda com o silêncio. */
  function nivelAlto(quadros){
    if (!quadros.length) return 0;
    const ord = Float32Array.from(quadros).sort();
    return ord[Math.min(ord.length - 1, Math.floor(ord.length * 0.999))];
  }

  /* Energia por quadro de 20 ms, a unidade das duas peneiras. */
  function quadrosDe(dados){
    const Q = 320, n = Math.floor(dados.length / Q), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let soma = 0;
      for (let k = 0; k < Q; k++) { const v = dados[i*Q + k]; soma += v*v; }
      out[i] = Math.sqrt(soma / Q);
    }
    return out;
  }

  /* Limiar relativo ao próprio áudio, com piso absoluto. Fixo erra nos dois
     sentidos: gravação baixa some inteira, gravação alta deixa passar ruído.
     Os 6% saem de um teste que passou raspando com 12% — a fala mais baixa de
     um arquivo real ficava exatamente 18 dB abaixo da mais alta. Verificação
     que passa por um fio é aviso, não aprovação. */
  const PISO_VOZ = 0.006;
  const limiarDe = alto => Math.max(PISO_VOZ, alto * 0.06);

  /* Dez quadros acima do limiar — 200 ms de voz — para a janela valer a viagem
     ao modelo. Contar quadros, e não olhar o pico, é o que impede um clique de
     teclado arrastar trinta segundos de silêncio para dentro do modelo, que é
     como nascem as alucinações repetidas. */
  function janelaTemVoz(quadros, limiar){
    let n = 0;
    for (let i = 0; i < quadros.length; i++) if (quadros[i] >= limiar && ++n >= 10) return true;
    return false;
  }

  /* `MIN_VOZ` é 5 quadros (100 ms) e não 10 como a peneira, e a diferença é de
     propósito: a peneira conta os 10 na JANELA INTEIRA de trinta segundos, e
     aqui a conta é por TRECHO. Manter 10 por trecho seria mais rígido do que o
     que existe hoje, e o que ele jogaria fora é o "sim" solto no meio de uma
     pausa — uma resposta curta é a coisa mais cara de perder numa ata. Cinco
     quadros continuam reprovando o clique de teclado, que dura um ou dois. */
  const MARGEM_ANTES = 0.30, MARGEM_DEPOIS = 0.40, COLA = 0.60, MIN_VOZ = 5;

  /* ---- COMPACTAR O SILÊNCIO: o que realmente vai ao modelo ----

     A peneira acima só salva uma janela quando os TRINTA SEGUNDOS inteiros são
     mudos. Medido numa reunião com 28% de silêncio, gerada com o formato de uma
     reunião de verdade (frases de 3 a 8 s, pausas de 0,3 a 2 s entre elas e uma
     pausa longa de vez em quando): ela pula ZERO de oitenta janelas.

     Não é defeito da peneira, é do tamanho do que ela mede. O silêncio de uma
     reunião não vem em blocos de meio minuto — vem em pedaços de um ou dois
     segundos, espalhados entre as frases, e nunca há trinta segundos seguidos
     de nada. A peneira acerta o caso raro (a gravação esquecida ligada) e não
     toca no caso comum.

     E o Whisper cobra os trinta segundos inteiros por janela, com ou sem fala
     dentro. Então o que economiza não é pular a janela muda: é NÃO MANDAR O
     SILÊNCIO. Esta função junta os trechos com fala e os empacota em janelas
     cheias — a mesma fala, menos janelas. Na mesma reunião de 40 minutos: 80
     janelas viram 58.

     O que ela NÃO faz, e é o que a torna segura:

       - não corta rente à fala: cada trecho leva margem antes e depois, e o que
         entra no modelo tem o ataque da primeira sílaba e a cauda da última;
       - não separa o que é uma frase só: dois trechos a menos de `COLA` de
         distância continuam juntos. Uma pausa curta é parte da frase, e cortar
         nela entrega ao modelo pedaços sem contexto — que é como nascem as
         invenções que a `semGagueira` tem que limpar depois;
       - não devolve áudio: devolve o PLANO. Materializar as 58 janelas de uma
         reunião de 40 minutos custaria 110 MB vivos ao mesmo tempo, ao lado dos
         220 MB do áudio inteiro. O laço materializa uma e solta.

     E ela devolve o MAPA DE VOLTA junto. Sem ele os tempos da legenda seriam os
     tempos do áudio compactado, e a evidência apontaria para o minuto errado —
     que é um estrago maior do que ser lenta. */
  function planoDeJanelas(dados, quadros, limiar, win){
    const Q = 320;
    /* 1. as corridas de quadros com voz, como a peneira as vê */
    const cru = [];
    let ini = -1;
    for (let i = 0; i < quadros.length; i++) {
      if (quadros[i] >= limiar) { if (ini < 0) ini = i; }
      else if (ini >= 0) { cru.push([ini, i]); ini = -1; }
    }
    if (ini >= 0) cru.push([ini, quadros.length]);

    /* 2. margem e cola. `voz` acompanha quantos quadros de fala de verdade o
          trecho carrega — é por ele que o clique de teclado é reprovado
          adiante, e não pelo tamanho, que a margem já inflou. */
    const tr = [];
    for (const [a, b] of cru) {
      const s = Math.max(0, a * Q - Math.round(MARGEM_ANTES * SR_ASR));
      const e = Math.min(dados.length, b * Q + Math.round(MARGEM_DEPOIS * SR_ASR));
      const ult = tr[tr.length - 1];
      if (ult && s - ult.e <= COLA * SR_ASR) { ult.e = Math.max(ult.e, e); ult.voz += b - a; }
      else tr.push({ s, e, voz: b - a });
    }

    /* 3. ruído solto fora: um clique de teclado não é fala. */
    const bons = tr.filter(x => x.voz >= MIN_VOZ);
    if (!bons.length) return [];

    /* 4. empacotar. Um trecho maior que a janela é dividido — como as janelas
          retas sempre foram —, e o resto emenda no que vier. */
    const plano = [];
    let atual = null;
    for (const x of bons) {
      let s = x.s;
      while (s < x.e) {
        if (!atual) atual = { trechos: [], amostras: 0 };
        const cabe = Math.min(x.e - s, win - atual.amostras);
        atual.trechos.push({ s, e: s + cabe, off: atual.amostras });
        atual.amostras += cabe; s += cabe;
        if (atual.amostras >= win) { plano.push(atual); atual = null; }
      }
    }
    if (atual) plano.push(atual);
    return plano;
  }

  /* O áudio de uma janela do plano, montado na hora.

     Ela COPIA, e a vista sem cópia foi tentada e desfeita de propósito. Uma
     janela de trinta segundos custa 1,9 MB de cópia — meio milissegundo ao lado
     de segundos de inferência —, e entregar uma vista sobre o áudio inteiro
     depende de a biblioteca nunca tomar posse do `buffer` que recebe. Se um dia
     tomar, o que se perde não é a janela: é o áudio todo, e as janelas seguintes
     saem vazias sem erro nenhum na tela. Não vale meio milissegundo. */
  function materializar(dados, jan){
    const out = new Float32Array(jan.amostras);
    for (const x of jan.trechos) out.set(dados.subarray(x.s, x.e), x.off);
    return out;
  }

  /* De um instante DENTRO da janela para o instante da gravação. É esta função
     que impede a compactação de mentir na minutagem. */
  function tempoReal(jan, seg){
    const p = Math.round((seg || 0) * SR_ASR), tr = jan.trechos;
    for (let i = 0; i < tr.length; i++) {
      if (p < tr[i].off + (tr[i].e - tr[i].s)) return (tr[i].s + Math.max(0, p - tr[i].off)) / SR_ASR;
    }
    const u = tr[tr.length - 1];
    return u ? u.e / SR_ASR : 0;
  }

  /* O caminho reto, no mesmo formato do plano: janelas de trinta segundos, as
     mudas fora. Ele continua existindo porque a compactação só entra quando
     ganha — ver `escolherJanelas`. */
  function janelasRetas(dados, quadros, limiar, win){
    const QJ = Math.floor(win / 320), n = Math.ceil(dados.length / win), jans = [];
    for (let i = 0; i < n; i++) {
      if (!janelaTemVoz(quadros.subarray(i * QJ, (i + 1) * QJ), limiar)) continue;
      const s = i * win, e = Math.min(s + win, dados.length);
      jans.push({ trechos: [{ s, e, off: 0 }], amostras: e - s });
    }
    return { janelas: jans, mudas: n - jans.length, retas: n };
  }

  /* Qual dos dois caminhos corre. A compactação emenda trechos, e emendar tem
     risco — pequeno, medido, mas não zero. Ela só entra quando o que economiza
     paga esse risco: menos de um décimo de ganho não paga, e aí as janelas
     seguem inteiras, exatamente como sempre foram. */
  const GANHO_MINIMO = 0.10;

  function escolherJanelas(dados, quadros, limiar, win){
    const reto = janelasRetas(dados, quadros, limiar, win);
    const plano = planoDeJanelas(dados, quadros, limiar, win);
    if (!plano.length || plano.length > reto.janelas.length * (1 - GANHO_MINIMO))
      return { janelas: reto.janelas, mudas: reto.mudas, retas: reto.retas, compacta: false, silencio: 0 };
    let fala = 0;
    for (const j of plano) fala += j.amostras;
    return { janelas: plano, mudas: reto.retas - plano.length, retas: reto.retas,
             compacta: true, silencio: Math.max(0, (dados.length - fala) / SR_ASR) };
  }

  /* Procura sinal em blocos de um segundo, e não na média da janela inteira.
     Com a média, meio segundo de fala diluído em vinte segundos de silêncio
     fica abaixo do corte e a frase seria jogada fora sem nunca chegar ao
     modelo — exatamente o caso de quem fala pouco no próprio microfone. */
  function temSinal(a){
    const bloco = SR_ASR;
    for (let i = 0; i < a.length; i += bloco) {
      const fim = Math.min(a.length, i + bloco);
      const passo = Math.max(1, Math.floor((fim - i) / 800));
      let soma = 0, n = 0;
      for (let k = i; k < fim; k += passo) { soma += a[k]*a[k]; n++; }
      if (Math.sqrt(soma / Math.max(1, n)) >= RMS_MUDO) return true;
    }
    return false;
  }

  /* Fila serializada: as janelas dos dois canais entram aqui e são transcritas
     uma de cada vez. Rodar as duas em paralelo só faria elas disputarem a mesma
     GPU e chegarem juntas mais tarde. */
  const filaAsr = [];
  let asrRodando = false, asrPendentes = 0;

  function enfileirar(canal, janela){
    if (!janela) return;
    if (!temSinal(janela.dados)) return;           // silêncio não vai para a GPU
    filaAsr.push({ canal, ...janela });
    asrPendentes++;
    atualizarLive();
    bombearAsr();
  }

  /* Duas falas são "a mesma" quando sobra o mesmo texto depois de tirar
     pontuação, acento de caixa e espaço repetido. Comparar as strings cruas
     deixaria passar "Vamos para a linguagem." e "vamos para a linguagem". */
  const chaveFala = txt => txt.toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  /* ------------------------------------------- a gagueira do modelo

     O Whisper, diante de ruído sem fala — ar-condicionado, um clique, o silêncio
     de uma sala com microfone aberto —, entra em laço e devolve a mesma palavra
     centenas de vezes dentro de UM trecho. Da última reunião gravada:

       Microfone: Vem, vim, vim, vim, vim, vim, vim, vim, vim, vim, … (×170)

     A trava que já existia compara trechos VIZINHOS e não via nada: para ela
     isto era um trecho só, com um texto comprido e legítimo. O laço mora dentro
     do trecho, e é lá que ele tem que ser cortado.

     O que esta função faz, em ordem:

       1. corta a repetição de UMA palavra ("vim vim vim vim" → "vim");
       2. corta a repetição de um GRUPO curto de palavras, que é a forma mais
          comum quando o modelo pega uma frase de duas ou três ("obrigado pessoal
          obrigado pessoal obrigado pessoal" → "obrigado pessoal");
       3. e, se depois disso o que sobrou for uma coisa só repetida muitas vezes,
          devolve VAZIO — porque não era fala, era ruído, e uma linha de legenda
          dizendo "vim" no meio de uma ata é pior do que linha nenhuma.

     O limite de três é generoso de propósito: gente repete ("não, não, não"), e
     cortar fala de verdade seria um estrago maior que o defeito. */
  const REPETE_MAX = 3;
  /* Exposta para o teste. Ela é pura — texto entra, texto sai — e é o tipo de
     coisa que se prova com uma tabela de casos, e não gravando meia hora de
     ruído para ver se o modelo gagueja hoje. */
  function semGagueira(txt){
    const bruto = String(txt || '').trim();
    if (!bruto) return '';
    const palavras = bruto.split(/\s+/);
    if (palavras.length < 6) return bruto;

    /* 1 e 2 juntos: para cada tamanho de grupo, colapsa as repetições seguidas. */
    let saida = palavras;
    for (const n of [1, 2, 3, 4]) {
      const fora = [];
      let i = 0;
      while (i < saida.length) {
        const grupo = saida.slice(i, i + n).join(' ').toLowerCase();
        let vezes = 1;
        while (saida.slice(i + vezes * n, i + (vezes + 1) * n).join(' ').toLowerCase() === grupo
               && grupo) vezes++;
        const quantas = Math.min(vezes, REPETE_MAX);
        for (let k = 0; k < quantas; k++) fora.push(...saida.slice(i, i + n));
        i += vezes * n;
      }
      saida = fora;
    }

    /* 3. Sobrou pouca coisa distinta num texto que era enorme? Era ruído. */
    const distintas = new Set(saida.map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')));
    if (palavras.length >= 12 && distintas.size <= 2) return '';
    return saida.join(' ');
  }

  try { window.__semGagueira = semGagueira; } catch (e) {}

  function ultimaFalaDo(rot){
    for (let i = liveCues.length - 1; i >= 0; i--)
      if (liveCues[i].rot === rot) return liveCues[i];
    return null;
  }

  async function bombearAsr(){
    if (asrRodando || !pipe) return;
    asrRodando = true;
    /* Quantos trechos havia quando a cauda começou. Sem esse denominador não há
       porcentagem — e a porcentagem é a diferença entre esperar e fechar a aba. */
    if (emCauda && !caudaTotal) caudaTotal = filaAsr.length;
    while (filaAsr.length) {
      if (pularCauda) { filaAsr.length = 0; asrPendentes = 0; atualizarLive(); break; }
      const j = filaAsr.shift();
      try {
        const opts = { return_timestamps: true, task: tarefaAsr() };
        const lang = $('lang').value;
        if (lang) opts.language = lang;
        const r = await transcrever(j.dados, opts);
        const chunks = (r && r.chunks && r.chunks.length) ? r.chunks
          : [{ timestamp: [0, j.dados.length / SR_ASR], text: (r && r.text) || '' }];
        chunks.forEach(c => {
          const txt = semGagueira((c.text || '').trim());
          if (!txt) return;
          const a = j.t0 + (c.timestamp[0] ?? 0);
          const b = j.t0 + (c.timestamp[1] ?? (c.timestamp[0] ?? 0) + 2);
          /* O Whisper repete. Numa janela quase muda, ou quando a frase
             atravessa o corte de 30 segundos, ele devolve a MESMA sentença de
             novo — e o que chega na tela são cinco linhas idênticas em cinco
             instantes diferentes. Numa evidência de teste isso é pior que não
             ter transcrição: são horas de relógio afirmando que a pessoa disse
             a mesma coisa cinco vezes.

             A regra é conservadora de propósito: só descarta se for o MESMO
             canal, a MESMA frase palavra por palavra e dentro de meio minuto.
             Quem repete de verdade ("não, não é da jade dela, não é da jade
             dela") repete dentro da mesma janela, num trecho só, e passa. */
          const ch = chaveFala(txt);
          const ant = ultimaFalaDo(j.canal.rotulo);
          if (ant && ant.ch === ch && a - ant.a < 30) return;
          liveCues.push({ a, b: Math.max(b, a + 0.4), t: txt, ch,
                          rot: j.canal.rotulo, cls: j.canal.classe });
        });
        escreverTranscricao();
      } catch (e) {
        // uma janela que falha não pode derrubar a gravação inteira
      }
      asrPendentes--;
      atualizarLive();
      /* Devolver o fio ao navegador entre um trecho e outro.

         A inferência roda no fio principal, e cada janela de 20 segundos custa
         segundos de processador. Enquanto ela corre, nada é pintado e nenhum
         clique é atendido — é daí que sai a caixa "Página sem resposta". Este
         respiro não elimina o problema (uma janela sozinha já pode passar do
         limite do navegador), mas garante que a barra e a contagem apareçam
         ENTRE as janelas em vez de todas de uma vez no fim.

         Dois quadros de espera, e não zero: um `setTimeout(0)` volta antes de o
         navegador desenhar, e a barra continuaria pulando de 0 a 100. */
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    asrRodando = false;
    if (emCauda) {
      caudaTotal = 0; prog(null);
      $('caudaBar').classList.add('hide');
    }
  }

  function escreverTranscricao(){
    const cs = liveCues.slice().sort((x, y) => x.a - y.a);
    const novas = cs.map(c =>
      `${vttTime(c.a + liveOff)} --> ${vttTime(c.b + liveOff)}\n${c.rot}: ${c.t}`);
    /* A27: na continuação, a fala que já existia fica, antes da nova. */
    const antes = (liveOff && trAntesDaContinuacao)
      ? parseTranscript(trAntesDaContinuacao).cues.map(c => `${vttTime(c.a)} --> ${vttTime(c.b)}\n${c.t}`)
      : [];
    $('tr').value = 'WEBVTT\n\n' + antes.concat(novas).join('\n\n');
    refreshTr();
    // as últimas falas, para a pessoa ver que está funcionando
    /* A prévia da transcrição saía aqui, no cartão 1, enquanto se gravava.
       Depois de parar ela virava um bloco de texto solto embaixo do botão de
       gravar — resultado no lugar de ferramenta. O texto vive no passo 3, que
       é onde se corrige. Durante a gravação a fileira de quadros já mostra que
       algo está acontecendo. */
  }

  /* Quantos trechos a cauda tinha no começo, para a porcentagem ter denominador. */
  let caudaTotal = 0;

  /* A barra da cauda.

     Era a única espera longa do produto sem barra nenhuma: a pessoa parava a
     gravação, via "Terminando de transcrever o que faltou…" e ficava sem saber
     se aquilo levava cinco segundos ou cinco minutos. Numa espera cega, fechar
     a aba é a decisão racional — e fechar a aba perde a gravação inteira, porque
     não há nada guardado em lugar nenhum.

     A previsão sai do ritmo MEDIDO nesta máquina (`relogio`), e não de uma
     estimativa fixa: a mesma gravação leva 4 s numa máquina e 40 s em outra. */
  function progressoCauda(){
    if (!caudaTotal) return { pct: null, falta: '' };
    const feitos = Math.max(0, caudaTotal - asrPendentes);
    const pct = Math.min(100, feitos / caudaTotal * 100);
    const porSegundo = relogio.ms > 0 ? relogio.audio / (relogio.ms / 1000) : 0;
    const restaAudio = asrPendentes * JANELA_S;
    const seg = porSegundo > 0 ? restaAudio / porSegundo : 0;
    return { pct, falta: (seg > 3 ? t('etaTr', duracao(seg)) : '') };
  }

  function atualizarLive(){
    if (emCauda) {
      const { pct, falta } = progressoCauda();
      const seg = Math.max(0, Math.round((performance.now() - caudaT0) / 1000));
      const relogioTxt = t('recTailSeg', duracao(seg));
      /* "Dá para não esperar" era uma promessa que a frase não ensinava a
         cumprir — e que nem sempre era verdade. O pulo é apertar o mesmo botão
         de Parar uma segunda vez; quem não sabe disso lê "dá para não esperar",
         não vê como, e espera assim mesmo achando que a tela mentiu.
         
         Agora a frase diz QUAL botão, e só aparece quando o botão está lá. */
      const podePular = $('recStop') && !$('recStop').classList.contains('hide')
                        && $('recStop').offsetParent !== null;
      $('liveStat').textContent = t('recTailN', asrPendentes)
        + (falta ? ' ' + falta : '')
        + (podePular ? ' ' + t('recTailPular', t('recStopBtn')) : '');
      /* A barra aparece SEMPRE, desde o primeiro segundo. Sem porcentagem ainda
         ela fica listrada e andando — que é a forma honesta de dizer "estou
         trabalhando e ainda não sei quanto falta". Esconder até ter número é
         mostrar tela morta justo no minuto em que a pessoa duvida. */
      $('caudaBar').classList.remove('hide');
      $('caudaBar').classList.toggle('indef', pct == null);
      if (pct != null) {
        $('caudaFill').style.width = pct.toFixed(1) + '%';
        prog(pct);
        st(t('transcribing2', pct.toFixed(0), caudaTotal - asrPendentes, caudaTotal, falta));
        /* Também no #recMsg: é para onde a pessoa está olhando quando acaba de
           apertar Parar, e não para o cartão 2 mais abaixo. */
        /* O número GRANDE. Esta é a espera mais longa da ferramenta — a
           transcrição terminando depois de a gravação parar — e ela era
           anunciada em 13px, do mesmo tamanho da dica ao lado. Quem acabou de
           gravar quarenta minutos fica olhando para esta linha; ela precisa
           responder "quanto falta" de longe, sem procurar. */
        $('recMsg').innerHTML = t('recTail') +
          ' <b class="contando">' + pct.toFixed(0) + '%</b>' +
          (falta ? ' <span class="status">' + falta + '</span>' : '') +
          ' <span class="status">' + relogioTxt + '</span>';
      } else {
        $('caudaFill').style.width = '100%';
        /* Sem porcentagem ainda, o que cresce é o RELÓGIO: é o único número
           honesto que existe neste instante, e uma tela sem número nenhum é a
           que faz recarregar a página. */
        $('recMsg').innerHTML = t('recTail') +
          ' <b class="contando">' + duracao(seg) + '</b>';
      }
      return;
    }
    if (!liveOn) return;
    $('liveStat').textContent = t('recStat', frames.length,
      asrPendentes ? t('recQueue', asrPendentes) : t('recIdle'));
  }

  let pararLive = null;

  /* Cobra o cenário, e cobra AQUI.

     A alternativa seria deixar gravar e perguntar depois. Não serve: o cenário
     decide se a hora de relógio entra em cada quadro, e a hora de relógio só
     existe enquanto se grava — perguntar no fim seria perguntar quando a
     resposta já não pode mais ser aplicada.

     Não é um alerta: alerta se fecha e se esquece. É a caixa piscando, a
     página rolando até ela, e o foco dentro — a pessoa chega no lugar de
     responder, e não num aviso sobre o lugar. */
  /* SEM CENARIO ESCOLHIDO, VALE "OUTRO" — e nao "nao deixo gravar".
   *
   * Esta funcao barrava: escrevia o pedido em vermelho, sacudia o seletor e
   * devolvia `false`, e o clique em Gravar morria ali. A intencao era boa (o
   * cenario decide cabecalho, hora de relogio, nome do passo e prompt) e o
   * preco era alto demais: quem clica em Gravar tem algo acontecendo na tela
   * AGORA, e uma tela que se recusa a comecar por causa de um campo de
   * formulario perde o que ela existia para registrar.
   *
   * "Outro" existe justamente para isto: e o documento generico, que serve
   * para qualquer gravacao. Entao a funcao escolhe ele, avisa em uma linha, e
   * deixa gravar. Trocar o cenario depois continua valendo — nada do que ele
   * decide e destruido pela escolha tardia. */
  function exigirCenario(){
    if (!semCenario()) return true;
    const s = $('modelo'); if (!s) return true;
    if (!MODELOS.outro) return true;
    s.value = 'outro';
    try { s.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    avisar(t('cenAssumido'), 7);
    return true;
  }

  /* ---- B139: REGRAVAR UMA TELA SÓ ----
     O pedido era o caso mais comum de manutenção de um manual: o sistema
     mudou numa tela, e regravar tudo era o único caminho. Agora a gravação
     abre como no "Continuar", sem transcrição, e o primeiro Marcar da
     janelinha entra no lugar da tela escolhida — mesma posição, mesmo tempo
     no vídeo, mesmo título e mesmo texto. O que a gravação guardou além disso
     sai: ela existiu só para trazer aquela tela. Parar sem marcar não muda
     nada. */
  let regravar = null;
  function regravarTela(f, n){
    if (liveOn || !podeGravar || !frames.includes(f)) return;
    const modo = ['recTr', 'usarPronta', 'semTr'].find(id => $(id) && $(id).checked);
    if ($('semTr')) $('semTr').checked = true;
    regravar = { alvo: f, n0: frames.length, modo, n };
    avisar(t('regravarComo', n || ''), 12);
    $('recCont').onclick();
  }
  function fecharRegravar(){
    const r = regravar; regravar = null; if (!r) return false;
    if (r.modo && $(r.modo)) $(r.modo).checked = true;
    const novo = r.novo;
    const img = novo ? { ...novo } : null;
    frames.splice(r.n0);
    const dizer = (m) => { const e = $('regravarMsg'); if (!e) return; e.textContent = m; e.classList.remove('hide');
      clearTimeout(dizer.tm); dizer.tm = setTimeout(() => e.classList.add('hide'), 12000); };
    if (!img || !frames.includes(r.alvo)) { dizer(t('regravarNada')); return true; }
    const a = r.alvo;
    const guarda = { t: a.t, nota: a.nota, detalhe: a.detalhe, tipo: a.tipo, junto: a.junto,
                     conferida: a.conferida, capitulo: a.capitulo, notaAuto: a.notaAuto };
    for (const k of Object.keys(a)) delete a[k];
    Object.assign(a, img, { keep: true, manual: true, regravada: true });
    for (const [k, v] of Object.entries(guarda)) { if (v === undefined) delete a[k]; else a[k] = v; }
    try { espelharQuadro(a, frames.indexOf(a) + 1); } catch (e) {}
    dizer(t('regravarFeito', r.n || ''));
    return true;
  }
  if ($('recCont')) $('recCont').onclick = () => {
    if (!frames.length || liveOn) return;
    const ultimo = frames.reduce((m, f) => Math.max(m, f.colado ? 0 : f.t), 0);
    const origem = origemReal();
    /* Com hora de início, o relógio continua na hora de parede: o passo novo
       sai com a hora em que foi gravado. Sem ela, um segundo depois do último. */
    const fim = Math.max(ultimo + 1, duracaoTotal());
    const off = origem != null ? Math.max(fim, (Date.now() - origem) / 1000) : fim;
    continuar = { off, trAntes: $('tr').value, temOrigem: origem != null };
    $('rec').onclick();
  };
  $('rec').onclick = async () => {
    if (!podeGravar) { $('recMsg').innerHTML = `<span class="err">${t('recNo')}</span>`; return; }
    if (!exigirCenario()) return;
    /* Gravar de novo descarta a lista atual — e a pergunta vem ANTES do seletor
       de tela do navegador, não depois. Perguntar depois de a pessoa já ter
       escolhido a tela é cobrar duas decisões pela mesma coisa. */
    if (!continuar && !podeRecomecar()) return;
    /* Antes de tudo: o roteiro que está escrito na caixa passa a valer. Depois
       daqui a janelinha já abre com o passo 1 na frente. */
    garantirRoteiro();
    /* A trava fecha antes do primeiro await. `liveOn` só liga bem mais adiante,
       depois de permissões e do modelo; sem esta linha, dois cliques rápidos
       abrem duas capturas paralelas e a primeira fica órfã, com os relógios
       rodando e a tela compartilhada para sempre. */
    if (liveOn || abrindoCaptura) return;
    abrindoCaptura = true;

    /* Zera o fechamento da captura anterior: um clique em Parar no primeiro
       instante desta não pode acionar o `pararLive` da gravação passada. */
    pararLive = null;
    micErro = '';
    const querTranscrever = !$('recTr') || $('recTr').checked;
    const querMic = querTranscrever && $('recMic').checked;
    let telaStream = null, micStream = null, ctx = null;
    const canais = [];
    let relogio = null, relFrames = null;
    const avisos = [];      // pintados enquanto grava
    const avisosFim = [];   // só fazem sentido depois de parar

    /* A janelinha flutuante nasce aqui, antes do primeiro `await`: pedir uma
       janela de picture-in-picture exige gesto do usuário, e o gesto não
       sobrevive a um download de modelo. */
    await abrirControle();

    /* Desistir tem que devolver TUDO. A versão anterior devolvia o botão em
       alguns caminhos e em outros não: cancelar o seletor de tela uma vez
       deixava `abrindoCaptura` preso em true e o botão Gravar não voltava a
       funcionar até recarregar a página. */
    const desistir = (msg, classe) => {
      try { fecharRegravar(); } catch (e) {}
      continuar = null;
      if (telaStream) telaStream.getTracks().forEach(x => x.stop());
      if (micStream)  micStream.getTracks().forEach(x => x.stop());
      /* A JANELINHA DIZ O MOTIVO ANTES DE FECHAR.

         Ela fechava na hora, e quem estava gravando olhava para ela — não para
         esta aba. O que a pessoa via era a janela sumir: sumir sem explicar é o
         que faz alguém achar que quebrou por culpa dela, e a explicação ficava
         numa aba que ela nem tinha na frente.

         Seis segundos, e não dois: a tela compartilhada está sendo desligada
         neste instante e o foco ainda vai voltar para a aba. Uma mensagem que
         expira antes de o olho chegar nela é uma mensagem que não existiu. */
      controle('erro', { msg });
      clearTimeout(pipErroTic);
      pipErroTic = setTimeout(fecharControle, 6000);
      $('recMsg').innerHTML = classe ? `<span class="${classe}">${msg}</span>` : msg;
      $('rec').disabled = false;
      abrindoCaptura = false;
      $('recPause').classList.add('hide'); $('recMark').classList.add('hide');
      if ($('recTela')) $('recTela').classList.add('hide');
      if ($('recErro')) $('recErro').classList.add('hide');
      $('recPip').classList.add('hide');
      pausado = false; alternarPausa = null; marcarAgora = null; maisUmaTela = null; errarAgora = null;
      /* A gravação acabou: guarda o que estiver escrito e recolhe a caixa.
         Daqui para a frente quem anota é a grade e a lente, com a imagem
         grande na frente — que continua sendo o lugar melhor para escrever. */
      anotApontar(null);
    };

    /* ================= a ordem daqui para baixo é o conserto =================
       Antes: tela → microfone → modelo. Duas coisas davam errado, e as duas
       custavam a gravação inteira.

       1. A caixa de permissão do microfone aparecia DEPOIS de a tela já estar
          sendo compartilhada. A pessoa já tinha ido para a janela compartilhada
          e só descobria a permissão pendente ao voltar — quando já era tarde.

       2. Pior: o modelo de 77 a 586 MB baixava com a tela JÁ compartilhada.
          Dezenas de segundos "compartilhando" sem gravar nada, e qualquer
          interrupção (encerrar pela barra do navegador, trocar de janela)
          matava tudo com "o compartilhamento foi encerrado antes de começar".

       Agora: microfone → modelo → tela. Tudo o que é lento e tudo o que precisa
       de atenção acontece com a pessoa ainda olhando para esta aba. Da escolha
       da tela ao primeiro frame não há mais espera nenhuma. */

    // ---- 1. microfone, ainda com a pessoa olhando para esta aba ----
    if (querMic) {
      controle('mic');
      $('recMsg').textContent = t('recAskMic');
      try {
        /* echoCancellation porque o som do computador sai pelo alto-falante e
           volta pelo microfone: sem isso os dois canais se contaminam e a
           separação "microfone × computador" perde o sentido. */
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
      } catch (e) {
        micStream = null;
        /* Antes este catch era mudo: o microfone falhava, a gravação seguia, e a
           pessoa só descobria no fim que não havia fala nenhuma. Cada motivo tem
           uma saída diferente, e dizer qual é a diferença entre resolver em dez
           segundos e desistir. */
        const nome = (e && e.name) || '';
        micErro = nome === 'NotAllowedError'  ? t('micNegado')
                : nome === 'NotFoundError'    ? t('micSemAparelho')
                : nome === 'NotReadableError' ? t('micOcupado')
                : t('micFalhou');
      }
    }

    /* ---- 2. o modelo COMEÇA aqui, e ninguém espera por ele ----

       Houve três versões, e vale registrar as três porque a segunda parecia a
       certa.

       Primeira: modelo depois de compartilhar. Péssima. A tela ficava
       compartilhada e parada por dezenas de segundos, e qualquer interrupção
       — encerrar pela barra do navegador, trocar de janela — matava tudo com
       "o compartilhamento foi encerrado antes de começar".

       Segunda: modelo antes de compartilhar, esperando terminar. Correta e
       lenta. A pessoa clicava em Gravar e olhava uma barra por meio minuto
       antes de o navegador sequer perguntar qual tela ela quer.

       Terceira, esta: o download começa aqui e o seletor de tela abre no mesmo
       instante. O navegador leva de cinco a quinze segundos até alguém
       escolher a janela e apertar Compartilhar — tempo que era jogado fora e
       agora é tempo de download. A espera passa a ser o RESTO, e não o total;
       com o modelo já em cache, ela é zero.

       Por que isto não é a primeira versão de novo: lá a tela já estava sendo
       capturada e a captura podia morrer. Aqui, enquanto o seletor está
       aberto, não há nada compartilhado — não há o que morrer. E o
       `getDisplayMedia` continua nascendo do mesmo clique, porque nada é
       aguardado antes dele. */
    $('rec').disabled = true;
    let podeTranscrever = false;
    let baixando = null;
    if (querTranscrever) {
      const modelId = $('model').value;
      controle('modelo');
      baixando = (async () => {
        /* O adiantamento — o download que começa quando a página abre — é
           esperado, mas a FALHA dele não conta como falha desta gravação.
           
           Ele roda sem ninguém olhando, pode ter pegado a rede num momento ruim,
           e a escada de degraus do `buildPipe` logo abaixo tem outras cartas
           para jogar. Deixar a rejeição dele passar reto foi o que produziu o
           recado vermelho numa gravação que transcreveu do começo ao fim. */
        if (adiantando) { try { await adiantando; } catch (e) {} }
        if (!pipeServe(modelId)) await trocarPipe(modelId);
      })();
      /* Um `catch` vazio agora, e o tratamento de verdade no `await` lá
         embaixo. Sem isto, um download que falha enquanto ninguém está
         esperando por ele vira "unhandled rejection" no console — barulho que
         esconde o erro que importa. */
      baixando.catch(() => {});
    }
    $('rec').disabled = false;

    /* O QUE FAZER QUANDO O MODELO FALHA: nada que atrapalhe a gravação.

       Houve uma versão em que ele PARAVA — desligava a captura e devolvia o
       botão — com o argumento de que a reunião não se repete e a pessoa
       precisava decidir agora. O argumento se virou contra ele em uso real: o
       modelo engasgava, a gravação nem começava, e a reunião era perdida por
       causa de um acessório. O pedido foi curto: "não devemos bloquear a
       gravação".

       Então a gravação continua, os quadros continuam sendo guardados, e o
       recado sai em dois lugares — a página e a janelinha — porque quem está
       gravando olha para a janelinha, não para esta aba. Transcrever depois,
       no passo 2, continua valendo. */
    const modeloFalhouSemParar = (e) => {
      /* SE O MODELO ESTÁ DE PÉ, NÃO HOUVE FALHA A CONTAR.
       *
       * Relatado: "deu mensagem para o meu computador porém gravou... e
       * transcreveu". O caminho: o adiantamento — o download que começa quando
       * a página abre — falhou, e é ELE que esta promessa espera primeiro. A
       * tentativa da própria gravação seguiu adiante pela escada de degraus e
       * deu certo. Resultado: transcrição funcionando e um recado vermelho
       * dizendo que não ia funcionar.
       *
       * Uma mensagem de erro sobre algo que deu certo é pior do que nenhuma:
       * ela ensina a pessoa a não acreditar nas mensagens. */
      if (pipe) { modeloPronto = true; return; }
      const detalhe = ((e && (e.message || String(e))) || '').slice(0, 200);
      modeloPronto = false;
      prog(null); progRec(false); st('');
      controle('semModelo');
      if (liveOn) avisarNaLive(t('recTrCaiu'), 'err');
      /* A fila de audio para de crescer: sem modelo ela nunca drena, e cada
         janela de 30 s guarda perto de dois megabytes. Uma hora de reuniao
         viraria um quarto de giga de memoria esperando por algo que nao vem. */
      filaAsr.length = 0; asrPendentes = 0;
      $('recMsg').innerHTML =
        `<span class="err">${t('recTrCaiu')}</span>` +
        (detalhe ? ` <span class="status">(${detalhe.replace(/</g, '&lt;')})</span>` : '') +
        ` <button class="ghost sm" id="recDiag2">${t('diagBtn')}</button>`;
      const bd = $('recDiag2');
      if (bd) bd.onclick = () => { coletarDiag($('diagOut')); irPara('cardTr', true); };
    };

    /* AQUI MORAVA `modeloFalhou`, que desligava a captura e devolvia o botão.

       Ele foi removido inteiro, e não desligado: era código morto desde que a
       gravação parou de depender do modelo. O pedido foi direto — "não devemos
       bloquear a gravação" — e a promessa nova é `modeloFalhouSemParar`: a
       gravação segue, os quadros continuam sendo guardados, e o recado sai na
       página e na janelinha. Um caminho que não roda mais mas continua no
       arquivo é a próxima pessoa lendo duas promessas contrárias e acreditando
       na errada. Com ele foram as chaves `recNoModelStop` e `recSoFramesBtn`
       nos cinco idiomas, e o botão "gravar só os frames" — que não faz sentido
       quando os frames já estão sendo gravados. */

    // ---- 3. a tela, agora sem espera nenhuma antes ----
    controle('tela');
    $('recMsg').textContent = t('recAskTela');
    /* B143: até a primeira gravação dar certo, a ajuda do seletor aparece
       embaixo, enquanto a janela do Chrome está aberta. */
    const SELETOR_OK = '__MARCA__.seletorOk';
    let ajudaSel = false;
    try { ajudaSel = localStorage.getItem(SELETOR_OK) !== '1'; } catch (e) {}
    if (ajudaSel && $('antesSeletor')) $('antesSeletor').classList.remove('hide');
    try {
      /* As três chaves depois de `audio` vieram do SalaVox, e cada uma resolve
         um erro que a pessoa comete no seletor do navegador:

         systemAudio:'include'        -> a caixa "compartilhar áudio" já aparece
                                         MARCADA. Esquecer de marcar era a causa
                                         mais comum de gravação sem som.
         selfBrowserSurface:'exclude' -> tira esta própria aba da lista, que não
                                         é o que ninguém quer compartilhar.
         surfaceSwitching:'include'   -> permite trocar de janela no meio sem
                                         encerrar a captura. */
      telaStream = await navigator.mediaDevices.getDisplayMedia({
        /* `displaySurface:'monitor'` é uma DICA, não uma ordem: o navegador abre
           o seletor já na aba da tela inteira, e quem quiser uma janela troca.
           Vale porque compartilhar janela tem duas armadilhas — o som do
           computador não vem junto, e o que acontece fora dela some da evidência.
           A escolha continua sendo de quem grava; só o padrão mudou. */
        /* ---- PEDIR A RESOLUÇÃO, E NÃO ACEITAR O QUE VIER ----
         *
         * Aqui não havia largura nem altura. O quadro passou a ter a medida do
         * stream (ver `larguraNativa`), mas o stream é o que o navegador
         * resolver entregar — e sem pedir, ele é livre para entregar uma tela
         * de 2560 ou de 4K já reduzida. Consertar o segundo elo da corrente sem
         * olhar o primeiro é consertar metade.
         *
         * O alvo sai da TELA de quem grava, e não de um número redondo: um
         * `ideal` de 4K num monitor de 1080p não inventa pixels, mas um número
         * escrito à mão envelhece com o parque de monitores.
         *
         * `ideal`, e nunca `exact` nem `min`: `ideal` é um pedido, e um pedido
         * que o navegador não pode atender ele simplesmente não atende. `exact`
         * seria uma exigência, e uma exigência não atendida derruba a captura
         * inteira com `OverconstrainedError` — trocar imagem fraca por gravação
         * nenhuma não é conserto.
         *
         * `resizeMode:'none'` é a mesma frase dita ao Chrome: não reescale para
         * caber em constraint nenhum. Navegador que não conhece a chave ignora. */
        video: {
          frameRate: 12, displaySurface: 'monitor',
          width:  { ideal: Math.round(screen.width  * (window.devicePixelRatio || 1)) },
          height: { ideal: Math.round(screen.height * (window.devicePixelRatio || 1)) },
          resizeMode: 'none'
        },     // 12 q/s bastam: o que interessa é a troca de tela
        audio: true,
        systemAudio: 'include',
        selfBrowserSurface: 'exclude',
        monitorTypeSurfaces: 'include',
        surfaceSwitching: 'include'
      });
    } catch (e) {
      if ($('antesSeletor')) $('antesSeletor').classList.add('hide');
      try { localStorage.removeItem(SELETOR_OK); } catch (x) {}
      return desistir(t('recDeny'), 'err');
    }
    if ($('antesSeletor')) $('antesSeletor').classList.add('hide');
    try { localStorage.setItem(SELETOR_OK, '1'); } catch (e) {}

    const temSom = telaStream.getAudioTracks().length > 0;
    const temMic = !!micStream;

    /* Por que não veio som do computador, dito com precisão.

       O Chrome NÃO entrega áudio quando se compartilha uma JANELA — só aba ou
       tela inteira. Compartilhar a janela do Teams ou do Meet é o gesto mais
       natural do mundo e é justamente o único que não traz som. Dizer
       "não havia áudio" nesse caso é verdadeiro e inútil; dizer qual gesto
       resolve é o que faz a pessoa acertar na segunda tentativa. */
    let superficie = '';
    try { superficie = (telaStream.getVideoTracks()[0].getSettings() || {}).displaySurface || ''; }
    catch (e) {}
    const somDeJanela = !temSom && superficie === 'window';

    if (querTranscrever) {
      if (querMic && !temMic && micErro) avisos.push(micErro);
      if (somDeJanela) {
        avisos.push(t('recJanela'));
        /* Também no fim, e mesmo que o microfone tenha salvo alguma coisa: sem
           o som do computador falta metade da conversa, e quem só lê a
           transcrição depois não tem como saber que faltou. */
        avisosFim.push(t('recJanela'));
      }
      else if (!temSom && !temMic) avisos.push(t('recAudioNo'));
      else if (!temSom && temMic) avisos.push(t('recSysNo'));
    }

    const trilhaTela = telaStream.getVideoTracks()[0];
    const morreu = () => !trilhaTela || trilhaTela.readyState === 'ended';
    if (morreu()) return desistir(t('recEnded'), 'err');

    /* ---- 4. o resto do download, se sobrou algum ----

       Aqui a tela já está escolhida e o download vinha correndo desde o clique.
       Na maioria das vezes esta linha não espera nada: ou o modelo estava em
       cache, ou os segundos do seletor deram conta. Quando sobra, o que sobra é
       o resto — e a tela DIZ que está esperando, com barra e minutos, em vez de
       ficar muda com a captura ligada.

       A captura só começa depois. Gravar durante a espera pareceria melhor e
       seria pior: os primeiros minutos entrariam sem transcrição e ninguém
       saberia por quê. */
    /* ---- O MODELO NAO SEGURA MAIS A GRAVACAO ----
     *
     * Aqui havia um `await baixando`. A intencao era boa e esta escrita logo
     * acima: quem pediu transcricao e grava uma reuniao inteira sem ela so
     * descobre no fim, e a reuniao nao se repete. Entao o produto preferia
     * PARAR a comecar sem.
     *
     * O que isso custou na vida real, numa rede de empresa: o download entrou
     * na escada de tentativas, ficou minutos subindo e descendo, e A GRAVACAO
     * NUNCA COMECOU. A pessoa clicou em Gravar, escolheu a tela, e ficou
     * olhando uma barra. O que ela queria gravar aconteceu e passou.
     *
     * A conta certa: uma gravacao com quadros e sem transcricao vale muito
     * mais que gravacao nenhuma. E a transcricao nem sempre se perde -- o
     * audio ja entra na fila e e transcrito quando o modelo chega, porque a
     * bomba (`bombearAsr`) so espera existir `pipe`.
     *
     * Entao: comeca a gravar agora. Se o modelo chegar, a fila drena sozinha e
     * a janelinha avisa. Se falhar, a gravacao CONTINUA e o aviso fica na tela
     * e na janelinha -- ruidoso, repetido, e sem tirar nada de ninguem. */
    if (baixando) {
      podeTranscrever = true;
      $('recMsg').textContent = t('recPrep');
      progRec(null);
      baixando.then(() => {
        prog(null); progRec(false); st('');
        modeloPronto = true;
        /* O recado de falha some quando o motivo dele deixa de existir. Um
           aviso que sobrevive ao próprio problema vira ruído — e este ficava na
           janelinha, que é para onde a pessoa olha enquanto grava. */
        pipAvisoAte = 0;
        avisoCurto = ''; avisoAte = 0;
        controle('gravando');
        /* A fila pode ter enchido enquanto o modelo vinha. `bombearAsr` so e
           chamada quando chega janela nova; sem este empurrao, o que ja estava
           esperando so sairia no proximo trecho de audio. */
        bombearAsr();
        if (liveOn) avisarNaLive(t('recTrChegou'), 'ok');
      }).catch((e) => modeloFalhouSemParar(e));
    }
    if (morreu()) return desistir(t('recEnded'), 'err');

    // ---- estado inicial da captura ----
    liveOff = continuar ? continuar.off : 0;
    trAntesDaContinuacao = continuar ? continuar.trAntes : '';
    capturasDaGravacao = [];
    if (continuar) {
      liveDur = 0;            // o `limparLive` só apaga quadros de uma captura anterior
      limparLive();
    } else {
      trocarQuadros([]); manual = []; limparLive(); esqueceuOQueGerou();
    }
    /* O espelho abre junto com a gravação e sem ser esperado: se o OPFS demorar
       ou falhar, quem não pode atrasar é a captura. */
    /* Build 81: na continuação (A27), o espelho leva o documento INTEIRO, e
       não só os passos novos — senão, se a aba caísse, a recuperação traria só
       a continuação, sem o começo. */
    const espelharAntes = continuar ? frames.slice() : null;
    abrirEspelho().then((e) => {
      if (e && espelharAntes) espelharAntes.forEach((f) => espelharQuadro(f, frames.indexOf(f) + 1));
      return pintarEspelho();
    }).catch(() => {});
    $('grabbed').textContent = '';
    filaAsr.length = 0; asrPendentes = 0;
    if (!continuar) { $('tr').value = ''; refreshTr(); }
    $('liveBox').classList.remove('hide');

    video.srcObject = telaStream;
    video.muted = true;
    try { await video.play(); } catch (e) {}
    $('playerBox').classList.remove('hide');
    $('playerBox').classList.add('soCaptura');

    fileName = t('recFile');
    fileSize = 0;
    currentFile = null;

    const thr = [0,26,19,13,9,5.5,4,2.8,1.8,1][+$('sens').value];
    /* O LIMITE E LIDO A CADA QUADRO, e nao uma vez no comeco.
     *
     * Ele era `const maxf` aqui: o numero congelava no instante em que a
     * gravacao comecava. Quem batesse no teto no meio de uma reuniao nao tinha
     * saida nenhuma — aumentar o campo nao fazia efeito, e parar para recomecar
     * era perder a reuniao. Agora aumentar vale na hora, com a captura rolando.
     *
     * O padrao subiu de 60 para 300. Sessenta era numero de video curto de
     * demonstracao; uma reuniao de uma hora passa disso na primeira meia hora, e
     * o que acontecia era a captura parar em silencio. */
    const limiteAgora = () => Math.max(1, +$('maxf').value || 300);
    const q = parseFloat($('quality').value);

    /* Os canais de áudio abrem por último, imediatamente antes do relógio.
       O áudio começa a acumular assim que o nó é conectado, então abri-los
       antes do `await video.play()` faria a transcrição nascer adiantada em
       relação aos frames — som e imagem sairiam fora de sincronia no PDF. */
    let motivoSemFala = '';        // por que não houve transcrição, quando não houve
    if (podeTranscrever) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC({ sampleRate: SR_ASR });
        if (ctx.state === 'suspended') await ctx.resume();
        /* Numa sessão de pesquisa os dois canais têm outro nome: o microfone é
           o MODERADOR e o som do computador é o PARTICIPANTE que compartilha a
           tela. O rótulo entra na transcrição e sai no documento — chamar de
           "Computador" a fala de quem está sendo observado apaga a única
           distinção que esse relatório precisa fazer. */
        const ux = $('modelo') && $('modelo').value === 'usabilidade';
        if (temSom)    canais.push(await abrirCanal(ctx, telaStream, nomeDoCanal('sys'), 'sys'));
        if (micStream) canais.push(await abrirCanal(ctx, micStream,  nomeDoCanal('mic'), 'mic'));
      } catch (e) {
        avisos.push(t('recNoAudio'));
        motivoSemFala = t('recNoAudio');
        canais.length = 0;
      }
    } else if (querTranscrever) {
      /* Pediu transcrição e ela não aconteceu: o modelo não carregou. Isso
         precisa sobreviver até a mensagem final — antes sumia junto com o
         relógio, e o fim dizia "não havia áudio", que era mentira. */
      motivoSemFala = t('recNoModel');
    }
    liveCanais = canais.map(c => c.rotulo);

    /* ---- contexto só para os medidores ----
       Os medidores NÃO podem depender da transcrição. Eram pendurados nos canais
       de transcrição, então quando o modelo falhava as duas barras ficavam
       mortas — justamente no caso em que a pessoa mais precisa saber se o som
       está chegando. Aqui eles têm contexto próprio, na taxa nativa, e existem
       sempre que houver trilha de áudio. */
    let ctxVu = null;
    if (!ctx && (temSom || micStream)) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctxVu = new AC();
        if (ctxVu.state === 'suspended') await ctxVu.resume();
      } catch (e) { ctxVu = null; }
    }

    /* ---- medidores e o botão de fechar o microfone ----
       Os dois vêm do SalaVox. O medidor responde "está captando?" enquanto dá
       tempo de consertar; o botão responde a um pedido de reunião real: fechar
       o microfone na reunião não fecha o microfone que o navegador entregou a
       esta página. Silenciar-se no Teams não impede a captura aqui. */
    let medeMic = null, medeSys = null, anima = 0;
    const ctxM = ctx || ctxVu;
    if (ctxM) {
      const fonte = (stream, classe) => {
        const c = canais.find(x => x.classe === classe);
        if (c) return c.src;                               // reaproveita o nó da transcrição
        try { return ctxM.createMediaStreamSource(stream); } catch (e) { return null; }
      };
      if (micStream) { const n = fonte(micStream, 'mic'); if (n) medeMic = medidor(ctxM, n, $('vuMic')); }
      if (temSom)    { const n = fonte(new MediaStream(telaStream.getAudioTracks()), 'sys');
                       if (n) medeSys = medidor(ctxM, n, $('vuSys')); }
    }
    /* Barra vermelha significa "isto deveria estar captando e não está". Quando
       a pessoa escolheu gravar só os frames, o microfone nem foi pedido — não é
       defeito, é a escolha dela, e a barra some em vez de acusar. */
    const caixaMic = $('vuMic').parentElement.parentElement;
    const caixaSys = $('vuSys').parentElement.parentElement;
    caixaMic.classList.toggle('hide', !querMic && !medeMic);
    caixaSys.classList.toggle('hide', !querTranscrever && !medeSys);
    caixaMic.classList.toggle('off', querMic && !medeMic);
    caixaSys.classList.toggle('off', querTranscrever && !medeSys);
    $('vuBox').classList.toggle('hide', !medeMic && !medeSys && !querMic);
    $('calarMsg').textContent = '';

    if (micStream) {
      const trilhaMic = micStream.getAudioTracks()[0];
      $('calar').classList.remove('hide');
      $('calar').textContent = t('micMudo');
      micAberto = () => !trilhaMic || trilhaMic.enabled;
      alternarMic = () => {
        if (!trilhaMic) return;
        /* `enabled = false` e não um ganho zerado: a trilha desligada entrega
           silêncio digital sem interromper o fluxo, então os dois canais não
           saem de sincronia. */
        trilhaMic.enabled = !trilhaMic.enabled;
        const on = trilhaMic.enabled;
        $('calar').textContent = on ? t('micMudo') : t('micVolta');
        $('calar').classList.toggle('rec', !on);
        $('calarMsg').innerHTML = on
          ? `<span class="ok">${t('micAberto')}</span>`
          : `<span class="err">${t('micFechado')}</span>`;
        controleMic();
      };
      $('calar').onclick = alternarMic;
    } else {
      $('calar').classList.add('hide');
      alternarMic = null; micAberto = () => false;
    }

    const desenhar = () => {
      if (medeMic) medeMic();
      if (medeSys) medeSys();
      controleVu(medeMic ? medeMic.agora : -1, medeSys ? medeSys.agora : -1);
      anima = requestAnimationFrame(desenhar);
    };
    if (medeMic || medeSys) desenhar();

    /* Contagem regressiva: três segundos entre "permiti compartilhar" e "está
       gravando". Ela acontece DEPOIS de tudo estar montado e ANTES do relógio
       zero — a hora de relógio da evidência tem que ser a do primeiro quadro
       real, não a do momento em que a pessoa clicou. */
    /* Sempre. A caixa "Contar 3 antes de começar" saiu: ela existia só para
       oferecer o jeito de estragar o primeiro quadro da própria gravação.

       `SEG_CONTAGEM` é um NÚMERO, e não um desvio: os testes o encurtam para 1
       para não pagar três segundos vezes vinte e cinco arquivos, e o que roda
       lá é exatamente o mesmo laço que roda aqui — a diferença é quantas voltas
       ele dá. Um `if (teste) pule` seria um caminho que nunca é exercitado, que
       é o defeito que este projeto já pagou caro. */
    {
      /* Parar já vale AQUI. Três segundos depois de escolher a tela é
         exatamente quando a pessoa percebe que compartilhou a janela errada —
         e um botão que só aparece depois disso chega tarde. */
      contando = true; cancelouContagem = false;
      $('rec').classList.add('hide'); $('recStop').classList.remove('hide');
      for (let c = SEG_CONTAGEM; c >= 1 && !cancelouContagem; c--) {
        /* Grande de propósito: a contagem é o único momento em que a pessoa
           precisa OLHAR para a página em vez de para a tela que vai gravar, e
           num status de 13px ela passava despercebida — quem não a via
           começava a agir antes do zero. */
        $('recMsg').innerHTML = `<span class="ok contagem">${t('recCountN', c)}</span>`;
        controle('contando', { n: c });
        await new Promise(r => setTimeout(r, 1000));
      }
      contando = false;
      if (cancelouContagem) {
        $('recMsg').textContent = t('recCountCancel');
        telaStream.getTracks().forEach(x => x.stop());
        if (micStream) micStream.getTracks().forEach(x => x.stop());
        canais.forEach(c => { try { c.fechar(); } catch (e) {} });
        if (ctx) { try { await ctx.close(); } catch (e) {} }
        fecharControle();
        $('rec').classList.remove('hide'); $('recStop').classList.add('hide');
        abrindoCaptura = false;
        return;
      }
      $('recMsg').textContent = '';
    }

    const t0 = performance.now();
    const off0 = liveOff;
    liveAgora = () => (performance.now() - t0) / 1000 + off0;
    const agora = liveAgora;
    /* O relógio de parede do instante zero. É a única hora que o produto pode
       afirmar sem estimar nada, e é ela que transforma a saída em evidência. */
    if (!continuar) porOrigem(Date.now(), false);
    else if (!continuar.temOrigem) { /* sem hora no documento: nada a afirmar */ }

    /* A webcam ANTES do clipe: é ela que decide se o clipe grava a tela ou a
       composição, e essa decisão precisa estar tomada quando o gravador nasce. */
    await camAbrir();
    if (camAviso) avisos.push(camAviso);

    /* Depois do relógio zerar, para a primeira janela nascer junto com o
       instante zero da evidência e não meio segundo antes. */
    if (await clipeAbrir(telaStream, micStream)) clipeComecar(agora);
    else if (clipeAviso) avisos.push(clipeAviso);

    liveOn = true;
    if (typeof pintarContinuar === 'function') pintarContinuar();
    abrindoCaptura = false;
    controle('gravando', { seg: 0, frames: 0 });
    passos();
    trabalhando(true, 'gravacao');
    $('rec').classList.add('hide'); $('recStop').classList.remove('hide');
    pintarRecMsg = () => {
      const extra = (performance.now() < avisoAte && avisoCurto) ? avisoCurto : '';
      const alerta = [...avisos, extra].filter(Boolean).join(' ');
      $('recMsg').innerHTML = (pausado ? `<span class="err">${t('recPausado')}</span> ` : '') +
        t('recRun', fmt(Math.floor(agora()))) +
        (alerta ? ` <span class="err">${alerta}</span>` : '');
    };
    pintarRecMsg();

    /* ---- laço dos frames: guarda só quando a tela muda ----
       O primeiro `setInterval` só dispara 700 ms depois. Quem começava e parava
       logo em seguida terminava com ZERO frames — a tela sumia e não sobrava
       nada, que era exatamente a aparência de um defeito. Agora existe uma
       captura de abertura, que tenta assim que o vídeo ganha dimensão, e uma de
       fechamento, no parar. */
    let prevSig = null;
    /* Por que um quadro NÃO foi guardado. Zero frames no fim de uma gravação em
       que a tela mudou é indistinguível de defeito enquanto o motivo não
       aparece — e "sem frames, ainda com problemas" foi como chegou. Estes
       contadores custam nada e transformam a queixa em diagnóstico. */
    let avisoTeto = '', avisouPerto = false;
    /* O estado do detector novo: quando a mudança começou, quantas amostras
       seguidas a tela ficou parada, qual foi a última assinatura vista (mesmo
       nas amostras que não viraram quadro) e quando foi o último quadro. */
    let mudouEm = -1, paradas = 0, ultimaSig = null, ultimoGuardado = -1;
    const movimento = criarMovimento();
    motivosFrame = { semVideo: 0, semAssinatura: 0, semImagem: 0, poucaMudanca: 0,
                     limite: 0, maiorDiff: 0, maiorMedia: 0, maiorArea: 0,
                     cedoDemais: 0, valvula: 0, mascaradas: 0, guardados: 0,
                     limiar: thr, erroImagem: '',
                     bloqueio: 0, piorTarefa: 0, tarefas: 0, motor: '', comTr: false };

    /* ---- QUANTO O FIO PRINCIPAL FICOU TRAVADO, medido na máquina de quem usa ----

       Esta é a pergunta que eu não consigo responder daqui. Medi o custo da
       captura de tela com a transcrição DESLIGADA — 59 FPS, 2,4% de fio
       bloqueado — e concluí que não havia problema. Mas o Whisper roda numa
       escada de ambientes: no primeiro degrau (`proxy: true` + WebGPU) a
       inferência sai do fio principal e o número continua valendo; nos degraus
       de queda ela volta para cá, e aí a resposta é outra.

       Em qual degrau as máquinas reais caem é coisa que só as máquinas reais
       sabem. Então o instrumento vai junto com elas, e sai no Diagnóstico — que
       é o botão que a pessoa aperta quando algo dá errado, a lição que já custou
       uma rodada inteira a este projeto.

       `longtask` é uma tarefa que passou de 50 ms; o que excede isso é tempo em
       que a página não pinta e não atende clique. */
    try {
      if (obsTarefas) obsTarefas.disconnect();
      obsTarefas = new PerformanceObserver(lista => {
        if (!motivosFrame) return;
        for (const e of lista.getEntries()) {
          motivosFrame.tarefas++;
          motivosFrame.bloqueio += Math.max(0, e.duration - 50);
          if (e.duration > motivosFrame.piorTarefa) motivosFrame.piorTarefa = e.duration;
        }
      });
      obsTarefas.observe({ entryTypes: ['longtask'] });
    } catch (e) { /* Firefox e Safari não têm; o resto da gravação não depende */ }

    /* `junto` é a terceira resposta: uma tela A MAIS do passo em curso, e não
       um passo novo. Ela viaja até o `frames.push` lá embaixo e é a única
       diferença entre os dois botões da gravação. */
    const capturar = (forcar, marcado, junto) => {
      if (!video.videoWidth) { motivosFrame.semVideo++; return false; }
      const teto = limiteAgora();
      if (frames.length >= teto) {
        motivosFrame.limite++;
        /* O aviso do teto entra em `avisos`, e nao no aviso com prazo.
         *
         * Antes isto so incrementava um contador que aparecia no diagnostico: a
         * captura parava de guardar quadro e a pessoa seguia a reuniao inteira
         * achando que estava gravando. Um limite que se atinge em silencio e um
         * limite que destroi trabalho.
         *
         * E um aviso de oito segundos nao serve aqui. Quem grava reuniao esta
         * olhando para a reuniao; se a frase expira enquanto ela fala, ela perde
         * o resto igual. Este fica ENQUANTO durar a condicao — o relogio o
         * repete a cada segundo — e some sozinho quando o limite sobe. */
        if (!avisoTeto) {
          /* O BOTAO VAI JUNTO DO AVISO, e nao um "va ate o passo 3".
           *
           * O campo do limite fica abaixo da dobra durante a gravacao — medido:
           * y=1167 numa janela de 1000. Mandar a pessoa procurar um campo que
           * ela nao esta vendo, no meio de uma reuniao, e quase tao ruim quanto
           * nao avisar: ela vai olhar para a reuniao de novo e o resto se perde
           * igual. Um clique, no lugar onde o recado esta. */
          avisoTeto = t('recTeto', teto) +
            ` <button class="ghost sm" id="recMaisFrames">${t('recMaisFrames', teto * 2)}</button>`;
          avisos.push(avisoTeto);
          controle('semModelo');   // a janelinha tambem, que e para onde ela olha
          pipAviso = t('recTeto', teto); pipAvisoAte = performance.now() + 3600000;
        }
        return false;
      }
      /* Voltou a caber: o limite subiu no meio da gravacao. O recado sai da
         tela, senao ele vira um alarme que grita depois de resolvido. */
      if (avisoTeto) {
        const i = avisos.indexOf(avisoTeto);
        if (i >= 0) avisos.splice(i, 1);
        avisoTeto = '';
        pipAvisoAte = 0;
        avisarNaLive(t('recTetoVoltou'), 'ok');
      }
      /* O aviso de que ele esta CHEGANDO, com folga para reagir: aumentar o
         campo ainda salva o resto da reuniao. */
      if (!avisouPerto && frames.length >= Math.floor(teto * 0.85)) {
        avisouPerto = true;
        avisarNaLive(t('recTetoPerto', frames.length, teto), 'err');
      }
      // pausado, o laço automático não guarda nada; marcar à mão continua valendo
      if (pausado && !forcar) return false;
      /* A assinatura serve ao DETECTOR de mudança. Numa captura forçada — a de
         abertura, a de fechamento, o botão "marcar" e a retomada da pausa — não
         há nada a detectar: a decisão de guardar já foi tomada. Deixar a falha
         da assinatura barrar essas quatro era o caminho mais curto para uma
         gravação inteira terminar com zero frames tendo vídeo o tempo todo. */
      let sig = null;
      try { sig = signature(); }
      catch (e) { motivosFrame.semAssinatura++; if (!forcar) return false; }
      if (!liveW) { liveW = video.videoWidth; liveH = video.videoHeight; showMeta(); }

      if (!forcar && sig) {
        const r = ritmoAgora();
        /* A máscara aprende com CADA amostra, inclusive as que não viram
           quadro: é a sequência de amostras que revela o que se mexe sempre. */
        /* O PICO, e não o valor de agora. Ler a máscara no instante em que a
           gravação para diz quase nada: ela se desfaz em poucos segundos de
           tela quieta. O número que explica um "a chamada inteira virou um
           quadro só" é o quanto da tela chegou a ser tratada como movimento
           constante. */
        if (ultimaSig) {
          const m = movimento.ver(ultimaSig, sig);
          if (m > motivosFrame.mascaradas) motivosFrame.mascaradas = m;
        }
        const mascara = r.mascara ? movimento.mascara : null;

        if (prevSig !== null) {
          /* DUAS PERGUNTAS DIFERENTES, e confundi-las foi o defeito.
           *
           * A primeira versão comparava tudo contra `prevSig` — a assinatura do
           * último quadro GUARDADO. Com isso, depois de uma troca de tela a
           * diferença continuava alta para sempre (a tela nova nunca volta a
           * parecer com a antiga), a tela nunca "assentava" e só a válvula de
           * 45 segundos guardava alguma coisa. Medido: três trocas de slide
           * viraram um quadro.
           *
           *   `mexendo`  compara com a AMOSTRA ANTERIOR — a tela ainda está
           *              mudando? É o que decide se dá para guardar agora.
           *   `novidade` compara com o último quadro GUARDADO — o que está na
           *              tela é diferente do que já tenho? É o que decide se
           *              vale a pena guardar. */
          const mexendo = ultimaSig ? diff(ultimaSig, sig, mascara) : 255;
          /* POR QUE NÃO EXISTE AQUI UM "compara sem máscara porque a região
           * parou": eu escrevi esse desvio e ele era código morto.
           *
           * O relato era rolar a caixa do Gmail e não sair quadro. O raciocínio
           * parecia certo: a rolagem põe meia tela na máscara, e ao parar o
           * conteúdo NOVO está justamente nas células mascaradas. Só que a
           * máscara é atualizada NESTA MESMA AMOSTRA, logo acima, antes de
           * `diff` usá-la — quando o movimento para, as células saem da máscara
           * e a comparação já as enxerga. O desvio ligava tudo de volta,
           * inclusive o que continuava se mexendo, e só podia produzir quadro
           * falso. Medido: com ele forçado a nunca disparar, o resultado do
           * caso é idêntico ao número.
           *
           * O que resolve de verdade é o desmanche da máscara: doze amostras de
           * janela, sessenta por cento de teto, então cinco amostras (3,5 s)
           * depois que a região para ela já não opina. Três segundos e meio de
           * atraso numa tela que ficou parada não mudam o quadro guardado. */
          const novidade = diff(prevSig, sig, mascara);
          if (novidade > motivosFrame.maiorDiff) motivosFrame.maiorDiff = novidade;
          if (ultimaMedida.media > motivosFrame.maiorMedia) motivosFrame.maiorMedia = ultimaMedida.media;
          if (ultimaMedida.area  > motivosFrame.maiorArea)  motivosFrame.maiorArea  = ultimaMedida.area;

          /* Nada de novo em relação ao que já foi guardado: não há o que
             discutir, e o relógio de assentamento nem começa. */
          if (novidade >= 0 && novidade < thr) {
            motivosFrame.poucaMudanca++;
            mudouEm = -1; paradas = 0; ultimaSig = sig;
            return false;
          }

          /* ---- 1. INTERVALO MÍNIMO entre quadros guardados ----
             O piso que faltava. Sem ele, uma tela que muda de verdade a cada
             segundo — um terminal rolando, uma animação — vira um quadro por
             segundo, e o documento deixa de ser um passo a passo para virar um
             flipbook. */
          const desde = agora() - ultimoGuardado;
          if (ultimoGuardado >= 0 && desde < r.minSeg) {
            motivosFrame.cedoDemais++;
            /* `prevSig` NÃO é tocado: a mudança que aconteceu durante a espera
               precisa continuar contando como novidade quando o piso passar. */
            ultimaSig = sig;
            return false;
          }

          /* ---- 2. ESPERAR A TELA ASSENTAR ----
             Antes, a primeira amostra diferente já virava quadro — e numa troca
             de tela a primeira amostra é o MEIO da transição: menu abrindo,
             página em branco, animação pela metade. Agora a mudança abre uma
             janela e o quadro só sai quando a tela para de mexer por `r.parar`
             amostras seguidas. Guarda-se o estado final. */
          if (r.parar > 0) {
            if (mexendo >= thr) {
              if (mudouEm < 0) mudouEm = agora();
              paradas = 0;
              /* ---- 3. A VÁLVULA ----
                 Tela que nunca para — vídeo em tela cheia, alguém rolando sem
                 parar — jamais assentaria, e o documento sairia vazio. Passado
                 `r.maxEspera`, guarda assim mesmo: um quadro do meio do
                 movimento é pior que o estado final, e é muito melhor que
                 quadro nenhum. */
              if (agora() - mudouEm < r.maxEspera) { ultimaSig = sig; return false; }
              motivosFrame.valvula++;
            } else if (++paradas < r.parar) {
              ultimaSig = sig;
              return false;
            }
            mudouEm = -1; paradas = 0;
          }
        }
      }

      /* Se a imagem em si não puder ser lida, o motivo é outro do que "não
         mudou" — e ele precisa aparecer com nome próprio. Um `snap` que estoura
         dentro do `setInterval` derrubaria o laço inteiro em silêncio, e o que
         chega é "gravei e não veio frame nenhum". */
      let img;
      try { img = snap(0, q); }
      catch (e) { motivosFrame.semImagem++; motivosFrame.erroImagem =
                    (e && e.message) || String(e); return false; }
      /* Espelho para o teste enxergar por que um quadro entrou ou não. Custa
         uma atribuição e transforma "guardou pouco" em diagnóstico. */
      try { window.__motivos = motivosFrame; } catch (e) {}
      /* B129: com "só as telas que eu marcar", a captura automática continua
         guardando (nada se perde), mas fora do documento. */
      const soMarc = !marcado && soMarcadasLigado();
      frames.push({ t: agora(), img, keep: !soMarc, sig, manual: !!marcado,
                    ...(soMarc ? { motivoFora: t('seloNaoMarcada') } : {}),
                    ...(junto ? { junto: true } : {}) });
      /* B133: o retângulo automático saiu ("ele erra muito, melhor sem"). O destaque é só o que a pessoa desenha. */
      analisarErro(frames[frames.length - 1]);   // B104
      /* E vai para o disco. Depois do `push`, nunca antes: a lista é a verdade,
         e o espelho é o que a segue — nunca o contrário. */
      espelharQuadro(frames[frames.length - 1], frames.length);
      motivosFrame.guardados++;
      prevSig = sig;
      ultimaSig = sig;
      ultimoGuardado = agora();
      mudouEm = -1; paradas = 0;
      atualizarLive();
      return true;
    };

    /* ---- pausar e marcar ----
       A pausa NÃO para o relógio, de propósito. O tempo decorrido continua
       correndo porque a hora de parede tem que continuar verdadeira: se o teste
       esperou trinta minutos por um job, a evidência precisa mostrar trinta
       minutos. O que a pausa faz é não guardar tela e não transcrever a espera —
       que é o que enche o documento de quadros iguais e de conversa paralela.

       Ao retomar, uma captura forçada: depois de uma espera a tela mudou, e é
       exatamente esse estado que a pessoa esperava documentar. */
    pausado = false;
    /* ---- DOIS BOTÕES, E QUAL DELES É O PADRÃO ----

       A ideia veio do campo: em teste, um passo tem várias telas. "Passo 1 —
       abrir a tela e logar" são duas.

       O pedido original era "marcar tela" como principal e "passar o passo"
       como o que fecha. Eu inverti, e o motivo é uma regra e não gosto: QUEM
       NUNCA TOCAR NO SEGUNDO BOTÃO TEM QUE RECEBER EXATAMENTE O QUE RECEBIA
       ONTEM. Com "marcar" juntando telas, quem só marca sairia com UM passo
       gigante de quarenta imagens — o oposto de hoje, e sem ter pedido nada.

       Então o principal continua sendo o de sempre — marcar abre um passo — e o
       segundo é o aditivo: "mais uma tela", que gruda no passo em curso. O
       resultado que o campo pediu é o mesmo; o que muda é de que lado a
       fronteira é declarada, e este lado não quebra ninguém.

       E é o principal que puxa o título do roteiro: quem colou a lista de
       passos aperta "marcar" e o título já vem escrito. */
    /* B102 — ESPERAR A TELA PARAR antes da captura feita à mão. No Fiori, o
       clique em "Marcar" costuma cair no meio de um carregamento: o indicador
       de ocupado, os blocos cinzas, a animação. Duas amostras com 150 ms de
       intervalo: se nada mudou, captura na hora; se a tela ainda mexe, espera
       ela parar (duas amostras quietas seguidas), com teto de 1,5 s. */
    const esperarParar = async () => {
      const t0 = performance.now();
      let a; try { a = signature(); } catch (e) { return; }
      let quietas = 0;
      while (performance.now() - t0 < 1500) {
        await new Promise(r => setTimeout(r, 150));
        if (!liveOn) return;
        let b; try { b = signature(); } catch (e) { return; }
        const d = diff(a, b, null); a = b;
        const quieta = d >= 0 && ultimaMedida.mudadas === 0 && ultimaMedida.media < 2;
        /* Duas amostras quietas seguidas, sempre: uma só pode cair, por
           acaso, na mesma fase de uma animação que se repete. */
        if (quieta) { if (++quietas >= 2) return; } else quietas = 0;
      }
    };
    marcarAgora = async () => {
      if (!liveOn) return;
      await esperarParar();
      if (!liveOn) return;
      /* ---- O PRIMEIRO "MARCAR" COMPLETA O PASSO 1, NÃO ABRE O 2 ----

         Com roteiro, a pessoa lê "Passo 1", faz a ação e marca. Se essa
         marcação abrisse um passo novo, o documento sairia com um passo a mais
         que o roteiro — o quadro automático do começo virava um "Passo 1" sem
         nome, e a linha 1 do roteiro caía no "Passo 2". Duas contagens para a
         mesma coisa, e quem confere evidência confere pelo número.

         Então a primeira marcação se JUNTA ao quadro que já estava lá: a tela
         antes da ação e a tela depois dela são as duas telas do passo 1 — o
         que, num documento de evidência, é melhor do que uma só.

         Vale uma vez, e só com roteiro: sem lista de passos não há contagem
         para alinhar, e mudar o comportamento de quem não pediu nada seria
         resolver um problema criando outro. */
      const absorve = !regravar && !!roteiro.length && roteiroPos === 0 &&
                      frames.some(f => f.keep) && !frames.some(f => f.manual);
      if (regravar && !regravar.novo) {
        if (!capturar(true, true, false)) return null;
        regravar.novo = frames[frames.length - 1];
        pipAviso = t('regravarPip'); pipAvisoDe = 'marcar'; pipAvisoAte = performance.now() + 2200;
        controle('gravando', { seg: agora(), frames: frames.length });
        setTimeout(() => { try { if (pararLive) pararLive(); } catch (e) {} }, 700);
        return regravar.novo;
      }
      if (capturar(true, true, absorve)) {
        /* O título é do PASSO, e mora no primeiro quadro dele — que, quando
           houve absorção, não é o quadro que acabou de ser capturado. */
        const novo = frames[frames.length - 1];
        const dono = listaDePassos().find(p => p.quadros.includes(novo));
        const posAntes = roteiroPos;
        proximoTituloDoRoteiro(dono ? dono.quadros[0] : novo);
        capturasDaGravacao.push({ f: novo, titulo: roteiroPos > posAntes ? (dono ? dono.quadros[0] : novo) : null });
        clipeMarcar(frames[frames.length - 1], agora);
        avisoCurto = t('recMarcado');
        avisoAte = performance.now() + 2600;
        pintarRecMsg();
        /* E na janelinha, que é para onde a pessoa está olhando. */
        pipAviso = t('pipMarcado', dono ? dono.n : listaDePassos().length);
        pipAvisoDe = 'marcar';
        pipAvisoAte = performance.now() + 2200;
        /* A caixa passa a comentar ESTE quadro, e o que estava escrito sobre o
           anterior é guardado antes da troca. Herdar o texto seria encher o
           documento de repetição, e repetição num documento de evidência é pior
           que silêncio: ela parece confirmação. */
        anotApontar(frames[frames.length - 1]);
        controle('gravando', { seg: agora(), frames: frames.length });
        /* Devolve O quadro capturado: quem abre o editor precisa dele, e
           contar a lista não serve — a captura automática pode ter entrado
           durante a espera da tela parar (B110). */
        return novo;
      }
      return null;
    };
    /* Mais uma tela DESTE passo. Ela não puxa título do roteiro: o título é do
       passo e já foi escrito na primeira tela. A caixa passa a comentar a tela
       nova — e o rótulo dela muda de "Passo 3" para "Tela 2 do passo 3", que é
       a diferença que a versão antiga não sabia dizer. */
    /* ---- MARCAR O ERRO ----
       Ele captura como o "mais uma tela" — JUNTO do passo em curso, e não
       abrindo um passo novo. O erro é observado NA TELA de um passo que já
       está acontecendo; abrir passo para ele deslocaria a contagem do roteiro,
       e quem confere evidência confere pelo número.
       O resto é o gesto de sempre: a caixa de anotação passa a apontar para
       este quadro, então dizer o porquê continua sendo uma coisa só. */
    errarAgora = async () => {
      if (!liveOn) return;
      await esperarParar();
      if (!liveOn) return;
      if (capturar(true, true, true)) {
        const q = frames[frames.length - 1];
        capturasDaGravacao.push({ f: q, titulo: null });
        q.tipo = 'defeito';
        clipeMarcar(q, agora);
        avisoCurto = t('recErroFeito', numeroDoQuadro(q));
        avisoAte = performance.now() + 2600;
        pintarRecMsg();
        pipAviso = avisoCurto;
        pipAvisoDe = 'erro';
        pipAvisoAte = performance.now() + 2200;
        anotApontar(q);
        controle('gravando', { seg: agora(), frames: frames.length });
      }
    };
    desfazerAgora = () => {
      if (!liveOn) return;
      let c = null;
      while (capturasDaGravacao.length && !c) {
        const x = capturasDaGravacao.pop();
        if (x.f.keep) c = x;
      }
      if (!c) {
        pipAviso = t('pipNadaDesfazer'); pipAvisoDe = ''; pipAvisoAte = performance.now() + 2200;
        controle('gravando', { seg: agora(), frames: frames.length });
        return;
      }
      const n = numeroDoQuadro(c.f);
      const abria = abrePasso(c.f);
      c.f.keep = false;
      c.f.desfeito = true;
      /* O título que o roteiro tinha dado volta para a fila: a próxima
         marcação recebe o mesmo passo do roteiro. */
      if (c.titulo && roteiroPos > 0 && c.titulo.nota === roteiro[roteiroPos - 1]) {
        roteiroPos--;
        c.titulo.nota = '';
      }
      const ultimo = [...frames].reverse().find(f => f.keep);
      if (ultimo) anotApontar(ultimo);
      avisoCurto = t(abria ? 'pipDesfeitoPasso' : 'pipDesfeitoTela', n);
      avisoAte = performance.now() + 2600;
      pintarRecMsg();
      pipAviso = avisoCurto; pipAvisoDe = 'desfazer'; pipAvisoAte = performance.now() + 2200;
      if (typeof render === 'function') render();
      controle('gravando', { seg: agora(), frames: frames.length });
    };
    maisUmaTela = async () => {
      if (!liveOn) return;
      await esperarParar();
      if (!liveOn) return;
      if (capturar(true, true, true)) {
        capturasDaGravacao.push({ f: frames[frames.length - 1], titulo: null });
        clipeMarcar(frames[frames.length - 1], agora);
        avisoCurto = t('recTelaFeita', numeroDoQuadro(frames[frames.length - 1]));
        avisoAte = performance.now() + 2600;
        pintarRecMsg();
        pipAviso = avisoCurto;
        pipAvisoDe = 'tela';
        pipAvisoAte = performance.now() + 2200;
        anotApontar(frames[frames.length - 1]);
        controle('gravando', { seg: agora(), frames: frames.length });
      }
    };
    alternarPausa = () => {
      if (!liveOn) return;
      pausado = !pausado;
      if (!pausado) capturar(true, false);
      $('recPause').textContent = t(pausado ? 'recResumeBtn' : 'recPauseBtn');
      $('recPause').classList.toggle('ghost', !pausado);
      $('recMark').disabled = pausado;
      if ($('recTela')) $('recTela').disabled = pausado;
      if ($('recErro')) $('recErro').disabled = pausado;
      controle('gravando', { seg: agora(), frames: frames.length });
      pintarRecMsg();
      atualizarLive();
    };
    $('recPause').onclick = alternarPausa;
    $('recMark').onclick  = marcarAgora;
    if ($('recTela')) $('recTela').onclick = maisUmaTela;
    if ($('recErro')) $('recErro').onclick = errarAgora;
    $('recPip').onclick   = async () => {
      await abrirControle();
      /* `abrirControle` desenha a janelinha no estado 'prep'. Aqui a gravação
         já está rolando: sem este empurrão, a janela voltaria dizendo
         "preparando" com o relógio parado. */
      if (pipWin) controle('gravando', { seg: agora(), frames: frames.length });
      pintarVoltarJanelinha();
    };
    $('recPause').classList.remove('hide'); $('recPause').classList.add('ghost');
    $('recMark').classList.remove('hide');
    if ($('recTela')) $('recTela').classList.remove('hide');
    if ($('recErro')) $('recErro').classList.remove('hide');
    /* Aparece já na largada, desligada e dizendo o que espera: uma caixa que só
       surge depois da primeira marcação seria uma caixa que ninguém descobre. */
    pintarVoltarJanelinha();
    $('recPause').textContent = t('recPauseBtn');
    $('recMark').disabled = false;
    if ($('recTela')) $('recTela').disabled = false;
    if ($('recErro')) $('recErro').disabled = false;

    /* O `videoWidth` não fica pronto no mesmo instante do play(). Em vez de
       chutar um atraso, tenta por até dois segundos e desiste em silêncio. */
    (async () => {
      for (let i = 0; i < 20 && liveOn && !frames.length; i++) {
        if (capturar(true)) {
          /* ---- E A CAIXA DE ANOTAÇÃO JÁ APONTA PARA ELE ----

             Este quadro é capturado sozinho, no instante em que a gravação
             começa: é a tela ANTES da primeira ação. Ele abre o passo 1 do
             documento e não tinha como ser descrito a não ser depois, na
             grade.

             O que ele NÃO faz é consumir linha do roteiro. Fazê-lo obrigava a
             janelinha a abrir já no passo 2 — ela mostrava "1" e pulava para
             "2" sem ninguém ter feito nada, e um contador que anda sozinho
             não é um roteiro, é um relógio. Quem alinha a contagem com o
             documento é o `absorve` do "marcar", logo abaixo. */
          anotApontar(frames[0]);
          controle('gravando', { seg: agora(), frames: frames.length });
          return;
        }
        await new Promise(r => setTimeout(r, 100));
      }
    })();

    relFrames = setInterval(() => {
      if (!liveOn) return;
      capturar(false);
    }, PASSO_FRAME_MS);

    // ---- relógio e janelas de transcrição ----
    relogio = setInterval(() => {
      pintarRecMsg();
      controle('gravando', { seg: agora(), frames: frames.length });
      /* O limite de tempo. Checado aqui, no relógio de um segundo, e não num
         timer próprio: um timer paralelo continuaria correndo depois do Parar,
         e derrubaria a gravação seguinte. */
      if ($('recAuto') && $('recAuto').checked) {
        const lim = Math.max(1, Math.min(240, +$('recAutoMin').value || 45)) * 60;
        if (agora() >= lim) {
          avisosFim.push(t('recAutoParou', Math.round(lim / 60)));
          if (pararLive) pararLive();
        }
      }
      /* Pausado, o áudio acumulado é jogado fora em vez de entrar na fila: a
         conversa da espera não pode aparecer na transcrição de um passo, e a
         janela precisa continuar alinhada com o relógio quando voltar. */
      canais.forEach(c => {
        if (pausado) { if (c.segundos() > 0) c.tirar(c.segundos()); return; }
        while (c.segundos() >= JANELA_S) enfileirar(c, c.tirar(JANELA_S));
      });
    }, 1000);

    atualizarLive();

    // se a pessoa encerrar o compartilhamento pela barra do navegador
    telaStream.getVideoTracks()[0].addEventListener('ended', () => { if (liveOn) pararLive(); });

    pararLive = async () => {
      if (!liveOn) return;
      /* Uma última foto antes de derrubar tudo: a tela do momento em que a
         pessoa clicou em Parar costuma ser a que ela queria guardar, e entre
         dois tiques de 700 ms ela se perderia. */
      try { capturar(!frames.length); } catch (e) {}
      liveOn = false;
      /* B129: gravando só as marcadas, a grade abre mostrando o que está no documento. */
      try { if (soMarcadasLigado() && frames.some(x => !x.keep)) filtroTelas = 'dentro'; } catch (e) {}
      if (typeof pintarContinuar === 'function') pintarContinuar();
      if (anima) cancelAnimationFrame(anima);
      /* Pico máximo de toda a gravação abaixo de 3 significa linha reta: aquele
         lado nunca produziu som. Melhor dizer agora do que deixar a pessoa
         descobrir lendo uma transcrição pela metade. */
      const parados = [];
      if (medeMic && medeMic.maior < 3) parados.push(t('vuMic'));
      if (medeSys && medeSys.maior < 3) parados.push(t('vuSys'));
      if (parados.length) avisosFim.push(t('recParado', parados.join(' e ')));
      fecharControle();
      clearInterval(relogio); clearInterval(relFrames);
      pintarRecMsg = () => {};
      liveDur = agora();
      try { if (fecharRegravar()) setTimeout(() => { try { render(); } catch (e) {} }, 0); } catch (e) {}
      continuar = null;
      /* Fica guardado para o diagnóstico. Era o erro da rodada passada: eu pus
         os números na mensagem de fim, e o botão que a pessoa aperta quando
         algo dá errado chama-se Diagnóstico. */
      if (motivosFrame) {
        motivosFrame.frames = frames.length;
        motivosFrame.segundos = liveDur;
        motivosFrame.video = video.videoWidth + '×' + video.videoHeight;
        motivosFrame.limite_max = limiteAgora();
        motivosFrame.passo_ms = PASSO_FRAME_MS;
        /* O degrau em que o modelo subiu vai JUNTO do bloqueio: separados, os
           dois números não respondem nada. "2,4% de fio travado" só quer dizer
           alguma coisa quando se sabe se a inferência estava no worker ou aqui. */
        motivosFrame.motor = motorEmUso || '';
        motivosFrame.comTr = !!($('recTr') && $('recTr').checked);
        try { if (obsTarefas) obsTarefas.disconnect(); } catch (e) {}
        guardarMotivos();
      }
      emCauda = true; pularCauda = false;
      /* Repintar os passos: a cauda é um estado, e um estado que ninguém pinta
         é um estado que só existe na cabeça de quem escreveu o código. */
      passos();
      caudaT0 = performance.now();
      /* A fila já é conhecida AQUI, e não só quando a bomba der a primeira
         volta: contar antes é o que permite a barra existir desde o começo. */
      if (!caudaTotal) caudaTotal = filaAsr.length + asrPendentes;
      $('recStop').textContent = t('recSkip');
      $('recMsg').textContent = t('recTail');
      /* A pessoa pode ter rolado a página durante a gravação. Trazer a tela de
         volta para onde a resposta vai aparecer é metade do problema. */
      irPara('cardVideo', true);
      if (caudaTic) clearInterval(caudaTic);
      caudaTic = setInterval(atualizarLive, 1000);
      atualizarLive();

      /* Antes de derrubar as trilhas: a janela marcada há dois segundos ainda
         está aberta, e é o `stop()` do próprio gravador que a fecha em arquivo.
         Matar a trilha primeiro deixaria o último momento marcado — que é
         quase sempre o mais importante — sem clipe nenhum. */
      if (clipeParar) { try { await clipeParar(); } catch (e) {} }
      /* Depois do clipe: o laço de composição alimenta o gravador, e desligá-lo
         antes deixaria os últimos segundos do clipe congelados. */
      camFechar();

      // o resto do áudio que não completou uma janela ainda vale transcrever
      canais.forEach(c => enfileirar(c, c.resto()));
      canais.forEach(c => c.fechar());
      telaStream.getTracks().forEach(x => x.stop());
      if (micStream) micStream.getTracks().forEach(x => x.stop());

      await bombearAsr();
      while (asrRodando) await new Promise(r => setTimeout(r, 150));
      emCauda = false; pularCauda = false;
      passos();
      if (caudaTic) { clearInterval(caudaTic); caudaTic = null; }
      /* E a barra some AQUI, sem depender de mais nada.

         Ela já era escondida no fim do `bombearAsr`, mas dentro de um
         `if (emCauda)` — e o relógio da cauda, que roda a cada segundo, podia
         reaparecer com ela na fresta entre aquele esconder e este
         `emCauda = false`. Depois disso o `atualizarLive` sai cedo (não há mais
         cauda nem gravação) e ninguém mais mexe nela: a barra listrada ficava
         andando na tela, sozinha, dizendo que trabalhava depois de o trabalho
         ter acabado — e uma barra que anda sem nada acontecer é pior do que
         nenhuma, porque faz a pessoa esperar.

         Duas linhas em vez de uma condição mais esperta: o custo de esconder
         uma barra que já estava escondida é zero. */
      $('caudaBar').classList.add('hide');
      $('caudaBar').classList.remove('indef');
      progRec(false);
      $('recStop').textContent = t('recStopBtn');

      if (ctx) { try { await ctx.close(); } catch (e) {} }
      if (ctxVu) { try { await ctxVu.close(); } catch (e) {} }
      video.pause();
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
      $('playerBox').classList.add('hide');
      $('playerBox').classList.remove('soCaptura');

      frames.sort((a, b) => a.t - b.t);
      /* ---- A MARCAÇÃO FEITA AO VIVO VIRA PIXEL AQUI, E NÃO ANTES ----
       *
       * Durante a gravação ela não queima de propósito: queimar é redesenhar
       * uma figura de 1920 num canvas, e a máquina está capturando tela a cada
       * intervalo. A marca é vetor, sobrevive, e `aplicarTarjas` a queima antes
       * de qualquer exportação — o documento sempre saiu certo.
       *
       * O QUE ESTAVA ERRADO ERA A REVISÃO. A miniatura da grade mostra
       * `telaDe(f)`, que é a figura queimada ou a original — e sem queimar,
       * quem apontou dez telas ao vivo voltava para quarenta miniaturas
       * idênticas. O recurso existe para NÃO ESQUECER, e a grade esquecia.
       *
       * Aqui é a hora certa: a captura acabou, a cauda da transcrição já
       * passou, e ninguém está esperando o próximo quadro. É barato quando não
       * há marca nenhuma — `aplicarTarjas` sai na primeira linha de cada
       * quadro sem sobreposição. */
      try { await aplicarTarjas(frames); } catch (e) {}
      $('rec').classList.remove('hide');
      $('recStop').classList.add('hide'); $('recStop').disabled = false;
      // os controles da gravação somem junto com ela, e a pausa não pode
      // sobreviver para envenenar a próxima captura
      $('recPause').classList.add('hide'); $('recMark').classList.add('hide');
      if ($('recTela')) $('recTela').classList.add('hide');
      if ($('recErro')) $('recErro').classList.add('hide');
      $('recPip').classList.add('hide');
      pausado = false; alternarPausa = null; marcarAgora = null; maisUmaTela = null; errarAgora = null;
      /* A gravação acabou: guarda o que estiver escrito e recolhe a caixa.
         Daqui para a frente quem anota é a grade e a lente, com a imagem
         grande na frente — que continua sendo o lugar melhor para escrever. */
      anotApontar(null);
      trabalhando(false, 'gravacao');
      abrindoCaptura = false;

      /* A barra e a linha de status do cartão 2 são da transcrição AO VIVO, que
         acabou de terminar aqui. Sem limpar, elas ficam na tela para sempre
         dizendo "Baixando o modelo de voz: 100% — 353 de 353 MB", e o cartão
         inteiro passa a parecer travado: o botão Transcrever está desabilitado
         de propósito (não há áudio guardado para transcrever de novo), e ao
         lado dele uma barra de progresso parada. Foi assim que uma gravação que
         DEU CERTO chegou como "deu erro e não me deixou abrir o diagnóstico". */
      prog(null);
      st(liveCues.length ? t('trAoVivoFim', liveCues.length) : '', liveCues.length ? 'ok' : '');

      /* Toda saída daqui tem que deixar a tela num estado utilizável. A versão
         anterior escapava por este `return` sem marcar `gravou` nem chamar
         `passos()`: a pessoa ficava com os cartões travados, uma dica velha
         dizendo "a transcrição está sendo feita ao vivo", e nenhuma explicação. */
      gravou = true;
      if (!frames.length && !liveCues.length) {
        $('recMsg').innerHTML = `<span class="err">${t(liveDur < 2 ? 'recCurta' : 'recEmpty')}` +
          (avisosFim.length ? ' ' + avisosFim.join(' ') : '') + `</span>`;
        $('liveBox').classList.add('hide');
        passos();
        return;
      }
      $('liveStat').textContent = '';
      showMeta();
      /* "0 falas" sem explicação vira suspeita de defeito. O aviso de que não
         havia áudio aparecia durante a gravação e sumia justamente no fim. */
      /* Só é surpresa quem pediu transcrição. Quem marcou "só os frames" no
         passo 1 já sabe por que não há fala. */
      /* A frase antiga era sempre "não havia áudio nesta captura" — e mentia
         quando o problema era o modelo, os canais, ou a janela compartilhada.
         Agora o motivo é escolhido pelo que de fato aconteceu. */
      let semFala = '';
      if (querTranscrever && liveCues.length === 0) {
        semFala = ' ' + (motivoSemFala
                      || (somDeJanela ? t('recJanela')
                      : (!temSom && !temMic) ? t('recNoSpeech')
                      : t('recSoSilencio')));
      }
      /* "0 frames" sem explicação é indistinguível de defeito — e chegou como
         "sem frames, ainda com problemas". A captura ao vivo só guarda a tela
         QUANDO ELA MUDA; uma tela parada, ou uma janela que o navegador entrega
         como quadro preto, produz zero frames legitimamente. Dizer isso, com o
         que fazer a seguir, é a diferença entre um limite e um erro. */
      /* Quando dá zero, o motivo vai junto em números. "A tela não mudou o
         suficiente" é uma hipótese; `maior mudança 3% contra limiar de 8%` é um
         fato — e se a maior mudança for grande e ainda assim ninguém entrou, o
         defeito é meu e o relatório diz isso. */
      const m = motivosFrame || {};
      const detalheFrames = (frames.length === 0 && liveDur >= 2)
        ? ' <span class="status">(' + t('recSemFramesN',
            m.semVideo || 0, m.semAssinatura || 0, m.poucaMudanca || 0,
            (m.maiorDiff || 0).toFixed(1), (m.limiar || 0).toFixed(1)) + ')</span>'
        : '';
      const semFrames = (frames.length === 0 && liveDur >= 2) ? ' ' + t('recSemFrames') : '';
      /* Nota, e não erro. Um canal de áudio mudo é o caso NORMAL de quem grava
         a própria tela sem som tocando — e pintá-lo de vermelho ao lado de uma
         gravação bem-sucedida faz a pessoa sair procurando um defeito que não
         existe. Foi exatamente o que aconteceu: "o erro em vermelho sinaliza um
         erro, daí procuro e a transcrição foi realizada". Vermelho fica
         reservado para o que de fato falhou. */
      const alerta = avisosFim.length ? ` <span class="nota">${avisosFim.join(' ')}</span>` : '';
      /* A frase do fim ficou só com o que a pessoa faz alguma coisa com:
         quanto durou, quantos quadros, quantas falas. O tempo de processamento
         era a única linha ali que ninguém usava para decidir nada — e a mais
         longa. Ela continua existindo, no Diagnóstico, que é onde se vai
         quando a suspeita é de lentidão. */
      $('recMsg').innerHTML = `<span class="ok">${t('recDone2', fmt(liveDur), frames.length, liveCues.length)}` +
        semFala + semFrames + `</span>` + detalheFrames + alerta;
      $('extract').disabled = true;      // não há vídeo para varrer de novo
      /* Um botão cinza e mudo é a pior resposta possível: quem lê "Transcrever"
         desabilitado conclui que a transcrição falhou — e ela acabou de dar
         certo. O rótulo passa a dizer o estado, e o título explica. */
      $('auto').disabled = true;
      autoTravado = liveCues.length ? 'autoJaFeito' : 'autoSemAudio';
      pintarAuto();
      render();
      passos();
      irPara('prevCard', true);
    };
  };

  $('recStop').onclick = () => {
    if (contando) { cancelouContagem = true; return; }  // desistir antes do relógio zerar
    if (emCauda) { pularCauda = true; return; }   // não esperar o resto da transcrição
    if (pararLive) pararLive();
  };

  /* ---- exportar a transcrição em .vtt / .srt / .txt ---- */
  function tempoLegenda(seg, virgula){
    const h = Math.floor(seg/3600), m = Math.floor(seg%3600/60), sc = seg%60;
    const ms = sc.toFixed(3).padStart(6,'0');
    return `${pad2(h)}:${pad2(m)}:${virgula ? ms.replace('.', ',') : ms}`;
  }

  function montarLegenda(formato){
    const { cues, plain } = parseTranscript($('tr').value);
    if (!cues.length) return plain;                    // sem tempos: exporta o texto puro
    if (formato === 'txt')
      return cues.map(c => `[${fmt(c.a)}] ${c.t}`).join('\n');
    if (formato === 'srt')
      return cues.map((c,i) =>
        `${i+1}\n${tempoLegenda(c.a,true)} --> ${tempoLegenda(c.b,true)}\n${c.t}`).join('\n\n') + '\n';
    return 'WEBVTT\n\n' + cues.map(c =>
        `${tempoLegenda(c.a,false)} --> ${tempoLegenda(c.b,false)}\n${c.t}`).join('\n\n') + '\n';
  }

  function baixar(texto, ext){
    const nome = (fileName || 'transcricao').replace(/\.[^.]+$/, '').replace(/\s+/g, '-');
    const alvo = `${nome}.${ext}`;
    const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
    /* A outra porta por onde um arquivo sai. Ela também anota, senão "baixar
       de novo" só funcionaria para metade dos formatos — e um botão que
       funciona às vezes é pior do que botão nenhum. */
    saidaCrua = { blob, nome: alvo };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = alvo;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    registrarSaida();
    /* srt e txt entram como 'vtt' de propósito: o vocabulário da função no
       servidor é fechado, e o que interessa aqui é "saiu legenda", não qual. */
    documentoSaiu(ext === 'json' ? 'json' : 'vtt');
  }

  /* Os três botões de baixar a legenda solta saíram da tela. `montarLegenda`
     NÃO foi apagada: é ela que escreve `legenda.vtt` e `legenda.srt` dentro do
     .zip, que é onde eles fazem sentido — ao lado das imagens e do documento a
     que pertencem. Quando escrevi esta frase pela primeira vez ela era falsa: o
     .zip não os levava. O `vitrine.mjs` pegou, e aí eles passaram a ir. */

  /* ---- UM LEITOR SÓ, PARA OS DOIS BOTÕES E PARA O ARRASTAR ----

     O formato é reconhecido pelo CONTEÚDO, e não pelo botão que abriu o
     seletor. Um `.docx` do Meet aberto pelo botão da legenda funciona, e um
     `.vtt` do Zoom aberto pelo botão da reunião funciona — porque quem sabe
     qual é qual é o `parseTranscript`, e não a pessoa. Os dois botões existem
     para a pessoa ENCONTRAR o arquivo dela, com o filtro certo no seletor, e
     para dizer que este caminho existe. */
  async function readSub(f){
    if (!f) return;
    const msg = (m, c) => { const el = $('trFonteMsg'); if (el) el.innerHTML = c ? `<span class="${c}">${m}</span>` : m; };
    const nome = (f.name || '').toLowerCase();
    try {
      let txt;
      if (/\.docx$/.test(nome)) {
        msg(t('trLendo'));
        txt = textoDeDocx(await lerDocx(f));
      } else if (/\.(doc|pdf|rtf|odt)$/.test(nome)) {
        /* O `.doc` antigo e o PDF NÃO são lidos, e dizer isso é melhor que
           abrir um arquivo binário no quadro de texto — que é o que acontecia:
           o `FileReader` lia qualquer coisa e enchia a tela de lixo. */
        return msg(t('trFormato'), 'err');
      } else {
        txt = await f.text();
      }
      $('tr').value = txt;
      refreshTr();
      const { cues, fonte } = parseTranscript(txt);
      /* O relato de sucesso diz o NÚMERO e a FONTE. "Abri o arquivo" não
         responde a pergunta que a pessoa tem, que é se a minutagem veio junto —
         é dela que depende cada quadro sair pareado com o que foi dito. */
      msg(cues.length ? t(fonte === 'blocos' ? 'trLeuReuniao' : 'trLeuCues', cues.length)
                      : t('trLeuSemTempo'), cues.length ? 'ok' : '');
      /* Este texto não é o nosso parcial: veio de fora e substituiu tudo. Uma
         legenda inteira da reunião carregada depois de uma parada continuaria
         marcada como "parcial, você parou antes do fim" — e não é. */
      falaParcial = false;
      if (cues.length && frames.length) render();
    } catch (e) {
      msg(t('trLerErro', (e && e.message) || e), 'err');
    }
  }
  $('pickVtt').onclick = () => $('vttFile').click();
  $('vttFile').onchange = e => { const f = e.target.files[0]; if (f) readSub(f); };
  if ($('pickReuniao')) {
    $('pickReuniao').onclick = () => $('reuniaoFile').click();
    $('reuniaoFile').onchange = e => { const f = e.target.files[0]; if (f) readSub(f); };
  }
  ['dragenter','dragover'].forEach(e => $('tr').addEventListener(e, ev => {
    ev.preventDefault(); $('tr').classList.add('over');
  }));
  ['dragleave','drop'].forEach(e => $('tr').addEventListener(e, ev => {
    ev.preventDefault(); $('tr').classList.remove('over');
  }));
  $('tr').addEventListener('drop', ev => { const f = ev.dataTransfer.files[0]; if (f) readSub(f); });

