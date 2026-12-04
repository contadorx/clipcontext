  /* ================= extração de frames ================= */
  function seek(t){
    return new Promise(res => {
      let done = false;
      const ok = () => { if (done) return; done = true; video.removeEventListener('seeked', ok); res(); };
      video.addEventListener('seeked', ok);
      setTimeout(ok, 8000);
      video.currentTime = Math.min(t, Math.max(0, video.duration - 0.05));
    });
  }

  /* ================= a imagem de um quadro =================

     Durante muito tempo um quadro era uma STRING: `c.toDataURL('image/jpeg')`,
     base64, morando no heap JavaScript. Isso custava três coisas ao mesmo tempo:

       1. base64 infla o binário em 33% — 41 KB de JPEG viram 54 KB de texto;
       2. o texto mora no heap, que é exatamente onde o navegador aperta
          primeiro, e onde o coletor de lixo precisa andar por cima;
       3. e um JPEG é o dobro de um WebP na mesma qualidade. Medido nesta
          máquina, sobre uma captura de tela de verdade a 900 px:
          JPEG q0,85 = 40,8 KB (PSNR 38,95) contra WebP q0,85 = 22,5 KB
          (PSNR 40,11). O WebP é MENOR e mais fiel ao mesmo tempo.

     Agora um quadro é um Blob fora do heap, com uma URL para a tela.

     O preço é que `canvas.toBlob` é assíncrono, e não existe caminho síncrono
     de canvas para bytes em navegador nenhum. Por isso toda imagem nasce com
     `pronta`, e quem precisa dos pixels espera por ela. Ler `.url` sem passar
     por `pronta` é o defeito clássico deste desenho: funciona na máquina de
     quem escreveu e falha na de quem usa. */

  /* WebP não é universal. A pergunta é feita UMA vez, num canvas de 8×8, e
     `toDataURL` responde na hora — quem não sabe codificar WebP devolve PNG e o
     prefixo entrega. `toDataURL` e `toBlob` compartilham o mesmo codificador,
     então perguntar a um e usar o outro não é chute. */
  const FORMATO = (() => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 8;
      return c.toDataURL('image/webp').indexOf('data:image/webp') === 0
        ? 'image/webp' : 'image/jpeg';
    } catch (e) { return 'image/jpeg'; }
  })();

  /* O formato do ARQUIVO é sempre JPEG. Três razões, todas medidas:

       - **Word e PowerPoint anteriores a 2021 não leem WebP.** O público desta
         ferramenta é justamente quem trabalha em estação travada por política de
         empresa, que é onde o Office velho vive. Uma imagem que não abre num
         documento de evidência é pior do que uma imagem grande.

       - **O `.json` de sessão precisa continuar reabrível pelas versões
         anteriores**, e isso só vale se o que está lá dentro continuar sendo o
         mesmo JPEG de sempre.

       - **O SHA-256.** O jsPDF converte WebP para JPEG por conta própria — foi
         medido, e eu tinha diagnosticado errado antes de medir: cheguei a
         escrever aqui que ele gravava bytes WebP sob a etiqueta `/DCTDecode`.
         Não grava; `pdfimages -list` mostra JPEG válido nos dois casos. Mas se
         QUEM converte for ele, a imagem que chega ao PDF deixa de ser a imagem
         cuja impressão digital o documento imprime ao lado — e o hash passaria a
         provar um arquivo que ninguém recebeu. Converter aqui é o que mantém as
         duas coisas sendo a mesma coisa.

     O custo medido de transcodificar é 7,4 ms por quadro, uma vez por saída. */
  const FORMATO_DOC = 'image/jpeg';

  /* Bytes por pixel acima dos quais o sem-perda deixa de valer a pena. Entre
     os 0,089 B/px de um painel de sistema e os 1,08 B/px de uma tela
     fotográfica há mais de dez vezes; 0,30 separa os dois com folga dos dois
     lados. É o número que decide se a evidência é exata ou apenas muito boa —
     e, no pior caso, ele limita 300 quadros de 1080p a 186 MB de Blob fora do
     heap, contra os 12,7 MB de antes. */
  const TETO_SEM_PERDA = 0.30;

  /* Toda imagem criada aqui. Não serve para revogar "no caminho que descarta o
     quadro" — essa seria uma lista escrita à mão ao lado de uma lista de
     verdade, e a lista de verdade é `frames`. Serve para VARRER: veja
     `recolherImagens`. Guarda o OBJETO e não a URL, porque a varredura precisa
     saber uma coisa a mais sobre cada imagem: se ela já chegou à lista. */
  const IMAGENS = new Set();

  function novaImagem(c, q){
    const im = { w: c.width, h: c.height, url: '', blob: null, tipo: FORMATO, q,
                 arquivo: null, chegou: false };
    IMAGENS.add(im);
    im.pronta = new Promise(res => {
      const guardar = b => {
        /* Sem Blob não há imagem, e uma imagem vazia num documento de evidência
           é uma tela que ninguém viu. A queda é o caminho de sempre — data URL
           — e ela é a MESMA para quem não tem `toBlob` e para quem tem e
           falhou, porque duas quedas são duas coisas para manter. */
        if (!b) {
          im.tipo = FORMATO_DOC;
          im.url = c.toDataURL(FORMATO_DOC, q);
          return res(im);
        }
        im.blob = b; im.tipo = b.type || FORMATO;
        im.url = URL.createObjectURL(b);
        res(im);
      };
      /* ---- SEM PERDA PRIMEIRO, COM TETO POR PIXEL ----
       *
       * O elo que decide a qualidade da evidência é ESTE, e não o formato do
       * arquivo lá no fim. O quadro nascia em WebP q0,85 — e depois disso
       * nenhum formato de saída recupera o que se perdeu; um PNG feito a
       * partir dele só preserva o estrago, e caro. Medido a 1920×1080, pela
       * cadeia inteira:
       *
       *     painel de sistema   q0,85  42,5 KB  45,99 dB    q1  184,3 KB  exato
       *     tela fotográfica    q0,85   741 KB  38,46 dB    q1  2.191 KB  exato
       *
       * `toBlob(..., 'image/webp', 1)` no Chrome é sem perda de verdade —
       * conferido pixel a pixel, e não pelo nome do parâmetro.
       *
       * O TETO É POR PIXEL, e não em bytes absolutos. Um teto absoluto que
       * coubesse num painel de 1080p recusaria o mesmo painel em 4K — que é
       * exatamente onde a fidelidade mais vale. Por pixel os dois casos ficam
       * a uma ordem de grandeza de distância e a régua vale em toda tela:
       *
       *     painel de sistema   0,089 B/px          tela fotográfica  1,08 B/px
       *
       * Uma tentativa a mais só acontece quando o sem-perda é RECUSADO — ou
       * seja, na tela fotográfica, que é o caso raro deste produto. Numa
       * captura de sistema há uma codificação só, como antes. */
      const semPerdaVale = b => b && b.size / (c.width * c.height) <= TETO_SEM_PERDA;
      const tentarComPerda = () => {
        try { c.toBlob(guardar, FORMATO, q); } catch (e) { guardar(null); }
      };
      if (FORMATO === 'image/webp') {
        try {
          c.toBlob(b => {
            if (semPerdaVale(b)) { im.semPerda = true; return guardar(b); }
            tentarComPerda();
          }, 'image/webp', 1);
        } catch (e) { tentarComPerda(); }
      } else tentarComPerda();
    });
    return im;
  }

  /* Uma imagem que veio de fora (um `.json` reaberto, uma imagem do zip, uma
     tela colada). Entra pela mesma porta para sair pelas mesmas portas. */
  function imagemDeBlob(blob, w, h){
    const im = { w, h, url: URL.createObjectURL(blob), blob,
                 tipo: blob.type || FORMATO_DOC, q: null, arquivo: null,
                 chegou: false };
    im.pronta = Promise.resolve(im);
    IMAGENS.add(im);
    return im;
  }

  const carregarImagem = src => new Promise((ok, err) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => err(new Error('imagem'));
    i.src = src;
  });

  /* Põe uma imagem num elemento da tela. Existe para que ninguém precise
     lembrar de esperar `pronta`: quem esquece vê um `<img>` vazio só na máquina
     em que a codificação demora, que nunca é a de quem escreveu o código. */
  function pintarEm(el, im, comoFundo){
    if (!el || !im) return Promise.resolve();
    return im.pronta.then(() => {
      if (comoFundo) el.style.backgroundImage = 'url(' + im.url + ')';
      else el.src = im.url;
    }, () => {});
  }

  /* A ÚNICA porta por onde uma imagem sai daqui para um arquivo — PDF, DOCX,
     PPTX, SCORM, HTML, zip e o `.json` da sessão passam todos por aqui.

     Guardar o resultado no próprio objeto não é só velocidade: é o que garante
     que o SHA-256 impresso no anexo e a imagem embutida no documento são os
     MESMOS bytes. Dois transcodes independentes dariam o mesmo resultado por
     sorte do codificador, e evidência não se apoia em sorte. O cache é solto
     por `recolherImagens` junto com o quadro. */
  /* ---- OS DOIS FORMATOS QUE UM DOCUMENTO ACEITA ----
   *
   * PDF, Word e PowerPoint aceitam JPEG e PNG. Não aceitam WebP — que é o
   * formato da memória, e seria o menor dos três. Por isso todo quadro é
   * transcodificado uma vez ao sair, e por isso a saída tem duas opções.
   *
   * QUAL DAS DUAS não é decidido aqui por tamanho: é decidido lá na captura,
   * e aqui só é obedecido. Ver `TETO_SEM_PERDA` e `novaImagem`. A primeira
   * versão desta mudança decidia por tamanho, e estava errada — eu tinha
   * medido PNG contra JPEG a partir do canvas limpo, fora da cadeia real. Na
   * cadeia real o quadro passa por WebP ANTES, e um PNG feito depois disso não
   * recupera nada: só guarda o ruído do codificador anterior, com fidelidade
   * perfeita e preço de sem-perda. Medido: 250,8 KB de PNG para preservar um
   * quadro que o JPEG entregava em 96,1 KB, ambos igualmente aproximados.
   *
   * Fica escrito porque a lição é geral: medir um elo isolado responde sobre o
   * elo, e não sobre a corrente.
   *
   * E não WebP nas saídas que o aceitariam (o zip, o HTML): usar formato
   * diferente por saída daria hashes diferentes para a MESMA tela no PDF e no
   * zip. A impressão digital única por quadro vale mais que os bytes. */
  const FORMATOS_DOC = {
    'image/jpeg': { ext: 'jpg', pdf: 'JPEG' },
    'image/png':  { ext: 'png', pdf: 'PNG'  }
  };
  /* A ÚNICA resposta para "que formato é o arquivo deste quadro". Antes esta
     verdade estava escrita em oito lugares — dois no PDF, dois no ZIP, dois no
     Word, dois no PowerPoint — todos dizendo `.jpg` porque só havia um formato
     possível. Oito lugares para a mesma verdade é a lista paralela que este
     projeto já pagou caro; com dois formatos ela viraria oito chances de o
     documento anunciar `.jpg` e carregar um PNG dentro.
     Só vale depois de `paraArquivo`: é ela que decide. */
  const formatoDe = im => FORMATOS_DOC[(im && im.arquivo && im.arquivo.type) || '']
                       || FORMATOS_DOC[FORMATO_DOC];
  const extDe = im => formatoDe(im).ext;
  /* O nome de um quadro dentro do pacote. UMA receita: esta linha aparecia
     duas vezes — no arquivo e no índice de texto ao lado dele — e enquanto a
     extensão era constante as duas cópias não podiam divergir. Com dois
     formatos possíveis, seriam duas chances de o índice anunciar `.jpg` ao
     lado de um arquivo PNG. Só vale depois de `paraArquivo`. */
  const nomeNoPacote = (f, i) =>
    String(i + 1).padStart(4, '0') + '-' + fmt(f.t).replace(/:/g, '-') + '.' + extDe(telaDe(f));

  /* Codifica os quadros ANTES de qualquer gerador escrever um nome de arquivo.
     Quem escreve `frame0001.<ext>` precisa saber a extensão, e quem decide a
     extensão é `paraArquivo`. Não é trabalho extra: é o mesmo que os `dados()`
     preguiçosos fariam logo depois, guardado no próprio quadro. */
  async function prepararArquivos(kept){
    for (const f of kept) await paraArquivo(telaDe(f));
  }

  async function paraArquivo(im){
    await im.pronta;
    if (im.arquivo) return im.arquivo;
    /* Já está num formato que o documento aceita: são os bytes que vieram de
       fora (uma tela colada, um `.json` reaberto) e os do navegador sem WebP.
       Recodificar aqui seria estragar um PNG que chegou intacto. */
    if (im.blob && FORMATOS_DOC[im.tipo]) { im.arquivo = im.blob; return im.arquivo; }
    const el = await carregarImagem(im.url);
    const c = document.createElement('canvas');
    c.width = im.w; c.height = im.h;
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    const q = im.q == null ? 0.85 : im.q;
    const cod = (tipo, qq) => new Promise(r => { try { c.toBlob(r, tipo, qq); } catch (e) { r(null); } });
    /* A FIDELIDADE SEGUE A MEMÓRIA, e não o tamanho. Escolher aqui pelo menor
       arquivo escreveria JPEG por cima de um quadro guardado sem perda — e
       jogaria fora, no último metro, a fidelidade que a captura acabou de
       pagar quatro vezes mais caro para ter. Um quadro exato sai exato; um
       quadro que já era aproximado sai em JPEG, que é menor. */
    const png = im.semPerda ? await cod('image/png') : null;
    im.arquivo = png || await cod('image/jpeg', q);
    return im.arquivo;
  }

  /* Quanto um quadro pesa AGORA, em bytes, seja qual for a forma em que está.
     A régua (`testes/pesagem.mjs`) e o "tamanho estimado" da tela fazem a mesma
     pergunta, e ela tem uma resposta só. */
  const pesoDe = im => !im ? 0 : (im.blob ? im.blob.size : (im.url || '').length * 0.75);

  /* O tamanho estimado do documento fala de JPEG — que é o que vai para o
     arquivo — e o que está na memória é WebP. A razão entre os dois depende da
     tela, não de uma constante: uma tela de texto comprime diferente de um
     gráfico. Então ela é MEDIDA numa amostra, uma vez, e reaplicada. Até a
     medida chegar vale 1, que erra para baixo — melhor um número um pouco baixo
     do que um número inventado. */
  let razaoArquivo = 1;
  let medindoRazao = false;
  async function medirRazaoArquivo(f){
    if (!f || medindoRazao || razaoArquivo !== 1 || FORMATO === FORMATO_DOC) return;
    medindoRazao = true;
    try {
      const im = telaDe(f);
      await im.pronta;
      const a = await paraArquivo(im);
      if (a && im.blob && im.blob.size) {
        razaoArquivo = a.size / im.blob.size;
        counts();
      }
    } catch (e) { /* sem razão medida, segue com 1 */ }
    medindoRazao = false;
  }

  /* A23 — O IDIOMA DE REVISÃO DOS ARQUIVOS DO OFFICE. O PowerPoint saía com
     `lang="pt-BR"` em toda caixa de texto, mesmo gerado em inglês: o Office
     sublinhava o texto inteiro como erro de ortografia. */
  /* BUILD 78: o tamanho do PDF que acabou de sair, para a pessoa ver o que o
     "leve" economiza sem abrir o explorador de arquivos. */
  let tamanhoPdf = 0;
  const tamanhoLegivel = b => b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', LANG === 'en' ? '.' : ',') + ' MB'
                                           : Math.max(1, Math.round(b / 1024)) + ' KB';

  /* A CÓPIA LEVE DAS IMAGENS, SÓ PARA O PDF. Até 1500 px de largura e JPEG
     0,80 — o ponto que o diagnóstico de 02/12 mediu sem perder a leitura de
     texto miúdo. Nunca amplia; e se a cópia sair MAIOR que o original (tela
     quase lisa, que o PNG comprime melhor), fica o original. */
  const LEVE_LARG = 1500, LEVE_Q = 0.8;
  async function aliviarParaPdf(linhas){
    for (const l of linhas) {
      if (!l.img) continue;
      try {
        const im = await new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = l.img; });
        const k = Math.min(1, LEVE_LARG / (im.naturalWidth || LEVE_LARG));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * k));
        c.height = Math.max(1, Math.round(im.naturalHeight * k));
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // JPEG não tem transparência
        g.drawImage(im, 0, 0, c.width, c.height);
        const leve = c.toDataURL('image/jpeg', LEVE_Q);
        if (leve.length < String(l.img).length) { l.img = leve; l.imgFmt = 'JPEG'; }
      } catch (e) { /* fica a original: um PDF mais pesado é melhor que um sem a tela */ }
    }
  }

  const LANG_OFFICE = { pt: 'pt-BR', en: 'en-US', es: 'es-ES', de: 'de-DE', fr: 'fr-FR' };
  async function bytesDoArquivo(im){
    return new Uint8Array(await (await paraArquivo(im)).arrayBuffer());
  }
  async function dataUrlDoArquivo(im){
    const b = await paraArquivo(im);
    return await new Promise((ok, err) => {
      const fr = new FileReader();
      fr.onload = () => ok(fr.result);
      fr.onerror = err;
      fr.readAsDataURL(b);
    });
  }

  /* A varredura. Um Blob que ninguém revoga é o vazamento que a proposta dizia
     estar consertando — e a receita óbvia ("revogar em todo caminho que
     descarta um quadro") é a receita que este projeto já pagou caro para não
     escrever: apagar, refazer, recomeçar a gravação, reabrir um `.json`,
     recortar, queimar uma tarja, colar uma tela, duplicar um passo na lente.
     Nove caminhos hoje, dez amanhã, e o décimo é o que vaza.

     Então não se revoga por caminho: pergunta-se a `frames` quem ainda está
     vivo e solta-se o resto. Duplicar um passo compartilha o mesmo objeto de
     imagem — e por isso ele continua em uso enquanto qualquer cópia existir,
     de graça, sem contador de referência.

     `chegou` é a única sutileza, e ela custou uma tarde: uma imagem nasce ANTES
     de entrar na lista. Reabrir um `.json` monta trezentas imagens novas e só
     então troca `frames`; se uma varredura acontecer no meio — e acontece, o
     `render()` da lista velha dispara uma —, todas as recém-nascidas seriam
     revogadas por ainda não estarem em lugar nenhum. O navegador não avisa: ele
     entrega `<img>` com `naturalWidth` zero, a miniatura fica com altura zero, e
     o cartão colapsa numa tira de legenda com uma fileira de botões embaixo.

     Uma imagem só pode ser recolhida depois de ter chegado à lista pelo menos
     uma vez. Antes disso ela está a caminho. */
  function recolherImagens(){
    const vivas = new Set();
    const marcar = im => { if (im) vivas.add(im); };
    frames.forEach(f => { marcar(f.img); marcar(f.tarjado); marcar(f.orig); });
    marcar(marcaCliente && marcaCliente.img);
    for (const im of IMAGENS) {
      if (vivas.has(im)) {
        im.chegou = true;
        /* O JPEG de exportação é transitório por definição: existe para escrever
           um arquivo, não para ficar. Solto aqui, ele nunca soma com o WebP por
           mais de uma exportação. */
        im.arquivo = null;
        continue;
      }
      if (!im.chegou) continue;
      if (im.url) URL.revokeObjectURL(im.url);
      IMAGENS.delete(im);
    }
    try { window.__vivas = IMAGENS.size; } catch (e) {}
  }
  /* Trocar a lista inteira de quadros — recomeçar, gravar de novo, reabrir um
     documento, juntar vários arquivos. Existe para que a varredura não dependa
     de alguém lembrar: quem troca a lista solta o que saiu dela, no mesmo
     gesto, e não num `URL.revokeObjectURL` copiado para cinco lugares. */
  function trocarQuadros(novos){
    frames = novos;
    recolherImagens();
  }

  /* ---- O QUE SE PERDE AO RECOMEÇAR, E A PERGUNTA ANTES ----
   *
   * "Extrair frames" não parece destrutivo: parece um refinamento — trocar o
   * modo, subir o número de quadros, varrer de novo. E na maior parte das vezes
   * é: quem só extraiu e não fez nada não perde nada varrendo outra vez, porque
   * a varredura reproduz o mesmo resultado.
   *
   * O que a varredura NÃO reproduz é o que a pessoa escreveu: anotação, tarja,
   * recorte, impressão digital, clipe. Isso não volta, e o botão apagava tudo
   * sem confirmar e sem desfazer.
   *
   * POR ISSO A PERGUNTA É CONDICIONAL. Confirmar sempre seria pior: um diálogo
   * que aparece toda vez vira um clique automático, e aí o diálogo que importa
   * passa junto. Ele só aparece quando há trabalho de verdade para perder — e
   * diz QUANTO, item por item, porque "tem certeza?" não é informação.
   *
   * `projetoGuardado` desarma: quem já baixou o .json recuperável tem o
   * trabalho no disco, e a pergunta seria falsa. */
  function trabalhoAMais(){
    if (typeof frames === 'undefined' || !frames.length) return null;
    const n = { nota: 0, marca: 0, hash: 0, clipe: 0 };
    for (const f of frames) {
      if (f.nota) n.nota++;
      if ((f.tarja && f.tarja.length) || (f.marcas && f.marcas.some(m => !m.auto))) n.marca++;
      if (f.hash) n.hash++;
      if (f.clipe) n.clipe++;
    }
    return (n.nota || n.marca || n.hash || n.clipe) ? n : null;
  }

  /** `true` para seguir. Pergunta só quando há o que perder. */
  function podeRecomecar(){
    if (guardadoEmDia()) return true;
    const n = trabalhoAMais();
    if (!n) return true;
    const partes = [];
    if (n.nota)  partes.push(t('perderAnota', n.nota));
    if (n.marca) partes.push(t('perderMarca', n.marca));
    if (n.hash)  partes.push(t('perderHash',  n.hash));
    if (n.clipe) partes.push(t('perderClipe', n.clipe));
    return confirm(t('perderTudo', partes.join(', ')));
  }

  /* Fechar a aba com a gravação aberta também solta: o navegador limparia
     sozinho, mas um `pagehide` explícito é o que torna o vazamento testável. */
  addEventListener('pagehide', () => {
    for (const im of IMAGENS) if (im.url) URL.revokeObjectURL(im.url);
    IMAGENS.clear();
  });

  /* ================= o espelho no disco =================

     O PROBLEMA, e ele não é memória: hoje um travamento da aba perde a gravação
     inteira. Duas horas que morrem aos 110 minutos voltam como nada. E o pior
     é que a decisão racional de quem está numa espera cega — fechar a aba — é
     exatamente a que destrói o trabalho.

     A RESPOSTA NÃO É trocar de lugar. Os quadros continuam no array, porque é
     isso que faz `file://` funcionar e porque o OPFS não existe em navegador
     nenhum de iPhone antigo. Quando ele EXISTE, cada quadro é também gravado no
     disco assim que capturado. Um caminho só, com espelho opcional — nunca dois
     caminhos de persistência disputando qual é o verdadeiro.

     TRÊS DECISÕES QUE MERECEM ESTAR ESCRITAS:

     1. **O índice é append-only** (`indice.jsonl`, uma linha por quadro).
        Reescrever um índice inteiro a cada quadro custa gravação crescente numa
        reunião de duas horas — e, pior, um arquivo reescrito pode ser truncado
        no meio, que é justamente a hora em que ele precisa estar inteiro. Uma
        linha quebrada no fim se joga fora; um arquivo quebrado no meio, não.

     2. **A sessão é apagada quando um documento sai.** O espelho existe para
        atravessar o acidente, não para virar arquivo. Assim que a pessoa baixa
        qualquer coisa, o trabalho saiu da ferramenta e o que estava no disco
        deixou de ter dono. Sem essa regra, o disco de quem usa toda semana
        enche em silêncio — e o bloco do passo 1 viraria uma lista de gravações
        velhas que ninguém quer.

     3. **Isto mexe com a promessa central do produto**, e por isso está numa
        caixa marcada, com o texto na tela e na política: o que fica guardado
        são as TELAS da gravação em curso, no armazenamento privado do
        navegador, na máquina de quem usa. Nada sai de lá — a aba continua sem
        mandar um byte para lugar nenhum, e isso é conferível no F12. */

  const ESPELHO_PASTA = 'gravacoes';
  const ESPELHO_CHAVE = '__MARCA__.espelho';
  /* Sete dias. Uma gravação que sobreviveu a uma semana sem virar documento não
     vai virar — e o disco de quem usa não é nosso para encher. */
  const ESPELHO_DIAS = 7;

  const espelhoExiste = () => {
    try { return !!(navigator.storage && navigator.storage.getDirectory); }
    catch (e) { return false; }
  };
  const espelhoQuer = () => {
    try { return localStorage.getItem(ESPELHO_CHAVE) !== 'nao'; } catch (e) { return true; }
  };

  /* A API EXISTIR NÃO É A MESMA COISA QUE ELA FUNCIONAR.
     Num arquivo aberto de `file://` — que é exatamente como o pacote offline é
     usado — a origem é opaca e o OPFS recusa. Uma caixa marcada dizendo "guardo
     as suas telas" num lugar onde nada é guardado é uma promessa sem código
     atrás, e é a pior das promessas: a pessoa grava duas horas confiando nela.
     Então se pergunta ao disco, uma vez, e se guarda a resposta. */
  let espelhoServeCache = null;
  async function espelhoServe(){
    if (espelhoServeCache !== null) return espelhoServeCache;
    if (!espelhoExiste()) { espelhoServeCache = false; return false; }
    /* Só LER a raiz: perguntar não pode criar pasta na máquina de quem só abriu
       a página e não vai gravar nada. */
    try { await navigator.storage.getDirectory(); espelhoServeCache = true; }
    catch (e) { espelhoServeCache = false; }
    return espelhoServeCache;
  }

  let espelho = null;          // a sessão em curso, quando há uma

  async function pastaEspelho(criar){
    const raiz = await navigator.storage.getDirectory();
    return await raiz.getDirectoryHandle(ESPELHO_PASTA, { create: !!criar });
  }
  async function escreverNoEspelho(dir, nome, dados){
    const h = await dir.getFileHandle(nome, { create: true });
    const w = await h.createWritable();
    await w.write(dados);
    await w.close();
  }
  async function lerDoEspelho(dir, nome){
    const h = await dir.getFileHandle(nome);
    return await (await h.getFile()).text();
  }

  /* Começa a espelhar. Devolve `null` sem drama quando o navegador não tem OPFS
     ou quando a pessoa desmarcou a caixa: gravar continua funcionando, que é a
     única coisa que não pode depender disto. */
  async function abrirEspelho(){
    espelho = null;
    if (!espelhoQuer() || !(await espelhoServe())) return null;
    try {
      const pai = await pastaEspelho(true);
      const comecou = new Date();
      const id = comecou.toISOString().replace(/[:.]/g, '-') + '-' +
                 Math.floor(performance.now() % 100000);
      const dir = await pai.getDirectoryHandle(id, { create: true });
      const e = { id, dir, pos: 0, fila: Promise.resolve(), erro: '', n: 0 };
      await escreverNoEspelho(dir, 'sessao.json', JSON.stringify({
        versao: 1, id, comecou: comecou.toISOString(),
        cenario: $('modelo') ? $('modelo').value : '', idioma: LANG
      }));
      espelho = e;
      return e;
    } catch (err) { return null; }
  }

  /* Uma linha nova no índice. `keepExistingData` + posição é o que torna isto
     um APPEND de verdade: sem ele, `createWritable` começa um arquivo vazio e a
     gravação anterior some inteira no primeiro quadro do minuto seguinte. */
  async function anexarAoIndice(e, obj){
    const bytes = new TextEncoder().encode(JSON.stringify(obj) + '\n');
    const h = await e.dir.getFileHandle('indice.jsonl', { create: true });
    const w = await h.createWritable({ keepExistingData: true });
    await w.write({ type: 'write', position: e.pos, data: bytes });
    await w.close();
    e.pos += bytes.length;
  }

  /* O quadro entra na fila e a captura segue. A fila é serial de propósito: em
     paralelo, duas escritas no mesmo `indice.jsonl` disputariam a mesma posição
     e o arquivo sairia com uma linha por cima da outra. */
  function espelharQuadro(f, n){
    if (!espelho) return;
    const e = espelho;
    e.fila = e.fila.then(async () => {
      const im = await f.img.pronta;
      if (!im.blob) return;
      const nome = String(n).padStart(4, '0') +
                   (im.tipo === 'image/webp' ? '.webp' : '.jpg');
      await escreverNoEspelho(e.dir, nome, im.blob);
      /* `b` é o tamanho do arquivo, e ele vai no índice de propósito: sem ele, a
         única forma de dizer "42 KB" na tela seria abrir os 2000 arquivos da
         sessão um a um, toda vez que o bloco do passo 1 é pintado. */
      await anexarAoIndice(e, { n, arquivo: nome, t: +f.t.toFixed(2),
                                w: im.w, h: im.h, b: im.blob.size,
                                nota: f.nota || '', manual: !!f.manual });
      e.n = n;
    }).catch(err => falhouOEspelho(e, err));
  }

  /* UM AVISO, uma vez. Um espelho que para de funcionar em silêncio é pior do
     que não ter espelho nenhum: a pessoa segue gravando duas horas confiando
     numa rede que não está mais lá. O disco cheio é o caso comum — e ele não
     avisa sozinho.

     Uma vez só porque o erro se repete a cada quadro, e um aviso por quadro
     numa gravação de duas horas é ruído que se aprende a ignorar. */
  function falhouOEspelho(e, err){
    const msg = (err && err.message) || String(err);
    if (e.erro) return;
    e.erro = msg;
    try { avisarNaLive(t('espFalhou', msg.slice(0, 90)), 'err'); } catch (x) {}
  }

  /* A anotação escrita durante a gravação também é trabalho, e some junto se
     ficar só na memória. Ela vai como linha nova — a última vence na leitura —
     em vez de reescrever a linha do quadro, pelo mesmo motivo de tudo aqui. */
  function espelharDetalhe(n, texto){   // B134
    if (!espelho || !n) return;
    const e = espelho;
    e.fila = e.fila.then(() => anexarAoIndice(e, { n, detalhe: texto || '' })).catch(err => falhouOEspelho(e, err));
  }
  function espelharNota(n, texto){
    if (!espelho || !n) return;
    const e = espelho;
    e.fila = e.fila.then(() => anexarAoIndice(e, { n, nota: texto || '' }))
                   .catch(err => falhouOEspelho(e, err));
  }

  /* A MARCAÇÃO FEITA AO VIVO TAMBÉM VAI PARA O DISCO, pelo mesmo argumento da
     nota — e nela o argumento é mais forte. O espelho existe para o dia em que
     o navegador cai no meio de uma gravação de duas horas. Se a imagem
     sobrevive e a seta não, a pessoa recupera a tela sem aquilo que ela abriu
     o editor justamente para não esquecer: qual campo estava errado.

     A imagem no disco continua LIMPA, e isso é de propósito: a marca é vetor,
     não pixel, e um espelho que já viesse queimado seria uma cópia que ninguém
     consegue mais desfazer. O que vai é a lista — a mesma que o documento
     queima na exportação.

     `n` é a posição do quadro em `frames`, que é o número com que ele foi
     espelhado. Durante a gravação nada é removido da lista, então perguntar
     agora dá a mesma resposta de quando ele entrou. */
  function espelharMarca(f){
    if (!espelho || !f) return;
    const n = frames.indexOf(f) + 1;
    if (!n) return;
    const e = espelho;
    e.fila = e.fila.then(() => anexarAoIndice(e, { n, marcas: f.marcas || [] }))
                   .catch(err => falhouOEspelho(e, err));
  }

  /* O documento saiu: o espelho cumpriu o trabalho e vai embora. Chamado de
     `baixarBlob` e de `baixar`, que são as duas portas por onde um arquivo sai
     daqui — e não de cada botão, que seria a lista à mão de sempre. */
  function espelhoEntregue(){
    if (!espelho) return;
    const e = espelho;
    espelho = null;
    e.fila.then(() => descartarEspelho(e.id)).catch(() => {});
  }

  async function descartarEspelho(id){
    try {
      const pai = await pastaEspelho(false);
      await pai.removeEntry(id, { recursive: true });
    } catch (e) { /* já não estava lá */ }
  }

  async function lerIndiceEspelho(dir){
    let cru = '';
    try { cru = await lerDoEspelho(dir, 'indice.jsonl'); } catch (e) { return []; }
    const por = new Map();
    for (const linha of cru.split('\n')) {
      if (!linha.trim()) continue;
      let o;
      /* A ÚLTIMA LINHA PODE ESTAR PELA METADE, e é o caso normal: o arquivo foi
         interrompido por um travamento. Jogar fora uma linha quebrada é o
         objetivo do formato, não um remendo. */
      try { o = JSON.parse(linha); } catch (err) { continue; }
      if (!o || !o.n) continue;
      por.set(o.n, Object.assign(por.get(o.n) || {}, o));
    }
    return [...por.values()].filter(q => q.arquivo).sort((a, b) => a.n - b.n);
  }

  /* Tudo que está guardado, mais novo primeiro. Sessões velhas demais saem
     daqui — apagadas, e não escondidas. */
  async function sessoesGuardadas(){
    if (!espelhoExiste()) return [];
    let pai;
    try { pai = await pastaEspelho(false); } catch (e) { return []; }
    const limite = Date.now() - ESPELHO_DIAS * 86400000;
    const out = [];
    try {
      for await (const [nome, h] of pai.entries()) {
        if (h.kind !== 'directory') continue;
        if (espelho && nome === espelho.id) continue;   // a que está gravando agora
        let meta = null;
        try { meta = JSON.parse(await lerDoEspelho(h, 'sessao.json')); } catch (e) {}
        const quando = meta && meta.comecou ? Date.parse(meta.comecou) : 0;
        const quadros = await lerIndiceEspelho(h);
        if (!quadros.length || (quando && quando < limite)) {
          await descartarEspelho(nome);
          continue;
        }
        const bytes = quadros.reduce((acc, q) => acc + (q.b || 0), 0);
        out.push({ id: nome, dir: h, meta: meta || {}, quadros, bytes, quando });
      }
    } catch (e) { return out; }
    out.sort((a, b) => b.quando - a.quando);
    return out;
  }

  async function recuperarEspelho(s){
    const novos = [];
    for (const q of s.quadros) {
      let file;
      try { file = await (await s.dir.getFileHandle(q.arquivo)).getFile(); }
      catch (e) { continue; }
      novos.push({ t: typeof q.t === 'number' ? q.t : 0,
                   img: imagemDeBlob(file, q.w, q.h), keep: true,
                   nota: q.nota || '', manual: !!q.manual,
                   ...(typeof q.detalhe === 'string' ? { detalhe: q.detalhe } : {}),   // B134
                   /* Recuperada, e não capturada agora. A etiqueta existe pelo
                      mesmo motivo do `reaberto`: não fingir que houve uma
                      gravação que não houve. */
                   recuperado: true });
    }
    if (!novos.length) throw new Error('vazio');
    trocarQuadros(novos);
    if (s.meta.cenario && $('modelo') &&
        [...$('modelo').options].some(o => o.value === s.meta.cenario)) {
      $('modelo').value = s.meta.cenario;
      $('modelo').dispatchEvent(new Event('change'));
    }
    return novos.length;
  }

  /* ---- o bloco na tela ----
     Ele diz o que há e oferece as duas únicas coisas que se pode querer:
     trazer de volta, ou jogar fora. "Jogar fora" tem que estar no mesmo lugar e
     no mesmo tamanho de "trazer de volta" — um armazenamento que só sabe
     encher é o que enche o disco de quem usa em silêncio. */
  let espelhoLista = [];

  const espelhoQuando = s => {
    if (!s.quando) return '';
    try { return new Date(s.quando).toLocaleString(LANG); }
    catch (e) { return new Date(s.quando).toISOString().slice(0, 16).replace('T', ' '); }
  };

  async function pintarEspelho(){
    const cx = $('espelhoCx');
    if (!cx) return;
    const serve = await espelhoServe();
    if (!serve) { cx.classList.add('hide'); return; }
    try { espelhoLista = await sessoesGuardadas(); } catch (e) { espelhoLista = []; }
    if (!espelhoLista.length) { cx.classList.add('hide'); return; }
    cx.classList.remove('hide');
    const s = espelhoLista[0];
    $('espelhoTit').textContent = t('espTit');
    $('espelhoSub').textContent = t('espSub', s.quadros.length, espelhoQuando(s), tamanho(s.bytes));
    $('espelhoAbrir').textContent = t('espAbrir');
    $('espelhoJogar').textContent = t('espJogar');
    const outras = espelhoLista.length - 1;
    $('espelhoTodas').classList.toggle('hide', outras < 1);
    $('espelhoTodas').textContent = t('espTodas', outras);

    const ul = $('espelhoLista');
    ul.innerHTML = '';
    espelhoLista.slice(1).forEach(o => {
      const li = document.createElement('li');
      const txt = document.createElement('span');
      txt.innerHTML = `<b>${o.quadros.length}</b> · ${esc(espelhoQuando(o))} · ${esc(tamanho(o.bytes))}`;
      const b1 = document.createElement('button');
      b1.type = 'button'; b1.className = 'ghost sm'; b1.textContent = t('espItemAbrir');
      b1.onclick = () => trazerDoEspelho(o);
      const b2 = document.createElement('button');
      b2.type = 'button'; b2.className = 'ghost sm'; b2.textContent = t('espItemJogar');
      b2.onclick = async () => { await descartarEspelho(o.id); await pintarEspelho(); };
      li.appendChild(txt); li.appendChild(b1); li.appendChild(b2);
      ul.appendChild(li);
    });
  }

  async function trazerDoEspelho(s){
    try {
      const n = await recuperarEspelho(s);
      render(); passos();
      /* Recuperada é entregue: quem trouxe de volta está com o trabalho na mão
         outra vez, e deixar a cópia no disco só serviria para o bloco reaparecer
         amanhã oferecendo o que a pessoa já tem. */
      await descartarEspelho(s.id);
      await pintarEspelho();
      $('status').innerHTML = `<span class="ok">${t('espFeito', n)}</span>`;
      if ($('prevCard')) $('prevCard').classList.remove('hide');
      $('espelhoMsg').textContent = '';
      const alvo = $('prevCard') || $('thumbs');
      if (alvo && alvo.scrollIntoView) alvo.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) {
      $('espelhoMsg').innerHTML = `<span class="err">${t('espErro', (e && e.message) || e)}</span>`;
    }
  }

  /* ---- A LARGURA DO QUADRO É A DA TELA, E NÃO 900 ----

     Isto era `900` fixo, nos quatro caminhos de captura. Uma tela de 1920
     virava 900: reduzir 2,1 vezes é reduzir a ALTURA DA LETRA na mesma
     proporção, e o texto de 12px de um sistema de gestão — rótulo de campo,
     código de material, valor — chegava ao documento com 5,6px. A evidência
     saía ilegível, e a queixa que chegou do uso foi exatamente essa.

     Medido sobre uma tela de sistema de verdade, texto de 12px, WebP q0,85:

         largura   por quadro   300 quadros   letra de 12px vira
            900      20,4 KB         6 MB          5,6 px
           1920      63,7 KB        19 MB         12,0 px   (nativo)
           2560        71 KB        21 MB
           3840     120,2 KB        35 MB

     Não há teto artificial. Trinta e cinco megabytes em 4K é o pior caso, os
     quadros são Blob FORA do heap, e uma evidência ilegível não tem valor
     nenhum — economizar memória estragando a prova é economizar na única coisa
     que o produto entrega.

     O seletor de qualidade continua valendo: ele é a COMPRESSÃO, e agora ela
     age sobre os pixels que existem em vez de sobre os que sobraram. */
  /* Declaração, e não `const`: o `snap` é hoisted e é chamado de handlers que
     nascem antes desta linha rodar. Uma seta em `const` aqui seria uma zona
     morta esperando a primeira captura de quem clica rápido. */
  function larguraNativa(){ return video.videoWidth || 900; }

  /* B104 — O QUE O FIORI MOSTRA QUANDO DÁ ERRO. Ele não tem barra de status:
     o erro aparece num diálogo no centro (o fundo escurece) ou em vermelho
     (a borda do campo, o ícone, o texto). Aqui se mede, a cada tela guardada,
     quanto vermelho de erro ela tem; a comparação com a tela anterior decide
     se vale sugerir "parece erro". Só sugere: quem marca é a pessoa. */
  const corCv = document.createElement('canvas'); corCv.width = 160; corCv.height = 90;
  const corX = corCv.getContext('2d', { willReadFrequently: true });
  function vermelhoDaTela(){
    corX.drawImage(video, 0, 0, 160, 90);
    const d = corX.getImageData(0, 0, 160, 90).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (r > 140 && g < 75 && b < 75 && r - g > 90) n++;
    }
    return n / (160 * 90);
  }
  function dialogoNaTela(antes, agora){
    if (!antes || !agora || antes.length !== agora.length) return false;
    let bA = 0, bB = 0, nb = 0, cA = 0, cB = 0, nc = 0;
    for (let i = 0, c = 0; i + 2 < antes.length; i += 3, c++) {
      const x = c % 32, y = (c / 32) | 0;
      const la = (antes[i] + antes[i + 1] + antes[i + 2]) / 3, lb = (agora[i] + agora[i + 1] + agora[i + 2]) / 3;
      if (x < 4 || x > 27 || y < 3 || y > 14) { bA += la; bB += lb; nb++; }
      else if (x >= 11 && x <= 20 && y >= 6 && y <= 11) { cA += la; cB += lb; nc++; }
    }
    if (!nb || !nc || bA / nb < 60) return false;
    const rb = bB / bA, rc = cB / Math.max(1, cA);
    return rb > 0.3 && rb < 0.8 && rc > 0.85;
  }
  function sugerirErro(f, ant){
    if (!f || f.tipo === 'defeito') return;
    const v = f.vermelho || 0, va = ant ? (ant.vermelho || 0) : 0;
    if (ant && dialogoNaTela(ant.sig, f.sig) && v > 0.0004) f.sugErro = 'dialogo';
    else if (v - va > 0.0012) f.sugErro = 'vermelho';
  }
  function analisarErro(f){
    try {
      const i = frames.indexOf(f);
      let ant = null;
      for (let k = i - 1; k >= 0; k--) if (frames[k].keep) { ant = frames[k]; break; }
      f.vermelho = vermelhoDaTela();
      sugerirErro(f, ant);
    } catch (e) {}
  }
  function snap(w, q){
    const c = document.createElement('canvas');
    /* `w` nulo quer dizer: a largura da fonte, seja ela qual for. */
    if (!w) w = larguraNativa();
    c.width = w; c.height = Math.round(w * video.videoHeight / video.videoWidth);
    const g = c.getContext('2d');
    g.drawImage(video, 0, 0, c.width, c.height);
    /* Depois da tela, nunca antes: o rosto é sobreposição, e a assinatura que
       decide o que é passo já foi tirada da tela limpa. */
    camDesenhar(g, c.width, c.height);
    return novaImagem(c, q);
  }

  // Assinatura 32x18 guardando R, G e B separados.
  // Em cinza puro isto falharia: vermelho (254,0,0) e verde (0,128,0) têm quase
  // o mesmo brilho, e uma troca de cena entre os dois passaria despercebida.
  const sigC = document.createElement('canvas'); sigC.width = 32; sigC.height = 18;
  const sigX = sigC.getContext('2d', { willReadFrequently: true });

  /* ---- a faixa que a detecção IGNORA ----

     O relógio da barra de tarefas é a maior fonte de quadro repetido que
     existe: ele muda a cada minuto, sozinho, e a assinatura não sabe que
     aquilo não é o sistema mudando de tela. Numa gravação de meia hora são
     trinta quadros idênticos com um número diferente no canto.

     A resposta é zerar uma faixa da assinatura antes de comparar. Zerar, e não
     recortar: o quadro exportado continua inteiro — quem revisa uma evidência
     quer ver a barra de tarefas, só não quer que ela decida o que é passo.

     As faixas são frações da altura, então valem para qualquer resolução. */
  const IGNORAR = {
    nada:   null,
    topo:   { a: 0,     b: 0.055 },   // barra de título / notificação do macOS
    baixo:  { a: 0.945, b: 1     },   // barra de tarefas do Windows
    ambos:  null                      // resolvido na hora
  };
  function faixasIgnoradas(){
    const v = $('ignorar') ? $('ignorar').value : 'nada';
    if (v === 'ambos') return [IGNORAR.topo, IGNORAR.baixo];
    return IGNORAR[v] ? [IGNORAR[v]] : [];
  }

  function signature(){
    sigX.drawImage(video, 0, 0, 32, 18);
    const d = sigX.getImageData(0, 0, 32, 18).data, s = new Uint8Array(32*18*3);
    for (let i = 0, j = 0; i < d.length; i += 4) {
      s[j++] = d[i]; s[j++] = d[i+1]; s[j++] = d[i+2];
    }
    /* Zera as linhas ignoradas DEPOIS de montar: assim `diff` compara duas
       assinaturas com o mesmo buraco e a diferença ali é sempre zero. */
    faixasIgnoradas().forEach(f => {
      const l0 = Math.floor(f.a * 18), l1 = Math.ceil(f.b * 18);
      for (let y = l0; y < l1 && y < 18; y++)
        for (let x = 0; x < 32; x++) {
          const j = (y * 32 + x) * 3;
          s[j] = 0; s[j+1] = 0; s[j+2] = 0;
        }
    });
    return s;
  }
  /* Uma célula da assinatura "mudou" quando algum canal se move mais que isto.
     24 em 255 é mudança que se vê; abaixo disso é compressão, anti-aliasing e
     o cintilar do próprio codec de captura. */
  const CEL_MUDOU = 24;

  /* O quanto duas telas diferem — e o número que sai daqui decide se um quadro
     vira passo do documento.

     Durante muito tempo isto era só a MÉDIA da diferença absoluta. Média
     funciona em vídeo, onde a cena inteira troca. Em captura de tela ela falha
     de um jeito específico e silencioso: numa janela de 1920 px, navegar de uma
     transação para outra troca a área de conteúdo e deixa intactos o menu, a
     barra lateral, o rodapé e o fundo. Espalhada por 576 células, uma troca
     grande vira um número pequeno.

     O número de uma máquina real: 18,7 segundos percorrendo telas de verdade,
     maior média vista = 6,6 contra um limiar de 5,5. Cinco frames em vinte e
     sete tentativas, e a impressão de que a ferramenta não guarda nada.

     Agora o sinal tem duas partes e vale a MAIOR: a média de sempre, e a
     FRAÇÃO DE CÉLULAS que mudaram de verdade, trazida para a mesma escala de
     0 a 255. A segunda enxerga o que a primeira dilui. Usar o máximo, e não a
     soma, garante que o detector só pode ficar mais sensível — nenhuma captura
     que acontecia antes deixa de acontecer.

     A escala casa por acaso feliz com os limiares que já existiam: 5,5 vira
     "2,2% das células mudaram", e 26 vira "10,2%". Uma célula solta (o cursor,
     o relógio da barra) vale 0,4 e não move ninguém. */
  function diff(a, b, mascara){
    if (!a || !b) return 255;
    let soma = 0, celulas = 0, mudadas = 0, pulou = 0;
    for (let i = 0, c = 0; i + 2 < a.length; i += 3, c++) {
      /* A célula que se mexe SEMPRE não conta.

         É a inteligência que faltava para reunião: numa chamada de vídeo, os
         quadradinhos das câmeras mudam a cada amostra — rosto, luz, ruído do
         codec — e arrastavam a diferença da tela inteira para cima do limiar a
         cada 700 ms. O resultado medido em uso real: um quadro a cada dois
         segundos, e um documento que é a mesma reunião fotografada trezentas
         vezes.

         A máscara é construída pelo próprio uso (ver `movMascara`): quem mudou
         em quase todas as amostras recentes é vídeo, e vídeo não é troca de
         tela. O que sobra — o slide compartilhado, o documento, o campo que
         alguém preencheu — volta a decidir sozinho. */
      if (mascara && mascara[c]) { pulou++; continue; }
      const dr = Math.abs(a[i] - b[i]),
            dg = Math.abs(a[i+1] - b[i+1]),
            db = Math.abs(a[i+2] - b[i+2]);
      soma += dr + dg + db;
      celulas++;
      if (dr > CEL_MUDOU || dg > CEL_MUDOU || db > CEL_MUDOU) mudadas++;
    }
    /* AMOSTRA PEQUENA DEMAIS É "NÃO SEI DIZER", e não "não mudou".
     *
     * O caso que ensinou isto: um vídeo em tela cheia mascarou 544 das 576
     * células. As 32 que sobraram — cantos onde a cor quase não mexe — deram
     * diferença abaixo do limiar, e o detector concluiu "a tela não mudou" 85
     * vezes seguidas numa tela que mudava trinta vezes por segundo. O
     * documento saiu com um quadro.
     *
     * Medir num punhado de células é pior do que não medir: produz um número
     * com cara de resposta. Abaixo de 15% sobrando, ele devolve −1, e quem
     * decide passa a ser o relógio — que é o certo para uma tela que é vídeo
     * inteiro. */
    const MINIMO_CELULAS = Math.ceil((a.length / 3) * 0.15);
    if (celulas < MINIMO_CELULAS) {
      ultimaMedida = { media: 0, area: 0, mudadas: 0, celulas, pulou };
      return -1;
    }
    const media = soma / (celulas * 3);
    const area  = (mudadas / celulas) * 255;
    ultimaMedida = { media, area, mudadas, celulas, pulou };
    return Math.max(media, area);
  }

  /* ---------------------------------------------- a máscara de movimento

     Uma célula por posição da assinatura, contando em quantas das últimas
     amostras ela mudou. Passou de `MOV_FRACAO`, é vídeo: entra na máscara e
     deixa de opinar.

     `MOV_JANELA` amostras a 700 ms dão uns oito segundos de memória — tempo
     suficiente para distinguir "a câmera de alguém" de "a tela trocou". E a
     máscara é reconstruída o tempo todo: quem parou de se mexer volta a contar
     na amostra seguinte, que é o que faz um vídeo pausado virar um passo. */
  /* Os três ritmos, e o que cada número faz:

       minSeg     piso entre dois quadros guardados
       parar      quantas amostras seguidas a tela precisa ficar parada
       maxEspera  depois de quanto tempo mexendo ele guarda assim mesmo
       mascara    ignora as células que se mexem em quase toda amostra

     `tudo` é o comportamento antigo, para quem depende dele: cada mudança vira
     quadro, na hora. Ele continua existindo porque para um passo a passo curto
     é o certo — e porque tirar de alguém um comportamento em que já confia é
     pior do que oferecer um melhor ao lado. */
  const RITMOS = {
    tudo:        { minSeg: 0,  parar: 0, maxEspera: 0,  mascara: false },
    /* 1,5 s e não 3.
     
       Três segundos derrubaram dois testes que gravam uma sequência rápida — e
       eles estavam certos em cair. Numa evidência de teste a pessoa clica por
       uma tela a cada dois segundos, e perder um passo ali é perder a prova do
       passo. O piso existe para matar o flipbook (um quadro por segundo, ou
       mais), não para escolher o que é passo. Quem quer menos escolhe
       `reuniao`; quem não quer piso nenhum escolhe `tudo`. */
    equilibrado: { minSeg: 1.5, parar: 1, maxEspera: 10, mascara: false },
    /* A MÁSCARA É DA REUNIÃO, e só dela.

       Ela nasceu para um problema de reunião: os quadradinhos de câmera mudam
       a cada amostra e arrastavam a tela inteira acima do limiar. Ligada no
       ritmo de todo dia, ela fazia o oposto do que promete. Medido numa página
       de vídeo — o vídeo ocupando metade da tela, moldura parada em volta,
       três trocas de cena em 36 s: com máscara, 1 quadro; sem máscara, 3. O
       relato foi exatamente esse, "gravei com o YouTube e ficou pouco
       sensível".

       O motivo é que a máscara pergunta "o que se mexe sempre?" e responde "o
       vídeo" — certo numa chamada, onde o vídeo é a moldura e o slide é o
       assunto; errado num tutorial, onde o vídeo É o assunto. Quem sabe a
       diferença é o cenário, e o cenário já escolhe o ritmo.

       Fora da reunião o flipbook continua barrado pelo piso de 1,5 s e pelo
       assentamento — que é o que fazia esse trabalho antes de a máscara
       existir. */
    reuniao:     { minSeg: 12, parar: 2, maxEspera: 45, mascara: true  },
  };
  const ritmoAgora = () => RITMOS[($('ritmo') && $('ritmo').value) || 'equilibrado'] || RITMOS.equilibrado;

  /* O cenário do passo 1 escolhe o ritmo, e a pessoa pode discordar depois.
     Uma ata de reunião e uma evidência de teste pedem coisas opostas do mesmo
     detector; perguntar duas vezes a mesma coisa é o que o cenário veio
     evitar. */
  /* `usabilidade` fica em EQUILIBRADO, e não em reunião.
   
     A primeira versão jogou os dois juntos porque os dois têm câmera. Mas o
     que se documenta numa sessão de usabilidade é o participante NAVEGANDO —
     cada tela por onde ele passa é o dado, e um piso de doze segundos come
     metade delas. O rosto dele, que é o que se mexe sempre, já é resolvido
     pela máscara; ele não precisava de piso nenhum.
     
     Foi o teste da webcam que apontou isto, gravando doze segundos e recebendo
     um quadro. */
  const RITMO_DO_CENARIO = { ata: 'reuniao',
                             usabilidade: 'equilibrado', evidencia: 'equilibrado',
                             tutorial: 'equilibrado', ia: 'equilibrado',
                             outro: 'equilibrado' };

  const MOV_JANELA = 12;
  const MOV_FRACAO = 0.6;
  function criarMovimento(){
    const N = 32 * 18;
    const hist = [];                    // cada item: Uint8Array(N) de 0/1
    const soma = new Uint16Array(N);
    const mascara = new Uint8Array(N);
    return {
      mascara,
      /* Alimenta com o par (anterior, atual) e devolve quantas células estão
         mascaradas — o diagnóstico mostra esse número, que é o que explica um
         "não guardou nada" numa chamada de vídeo. */
      ver(a, b){
        if (!a || !b) return 0;
        const agora = new Uint8Array(N);
        for (let i = 0, c = 0; i + 2 < a.length; i += 3, c++) {
          if (Math.abs(a[i] - b[i]) > CEL_MUDOU ||
              Math.abs(a[i+1] - b[i+1]) > CEL_MUDOU ||
              Math.abs(a[i+2] - b[i+2]) > CEL_MUDOU) agora[c] = 1;
        }
        hist.push(agora);
        for (let c = 0; c < N; c++) soma[c] += agora[c];
        if (hist.length > MOV_JANELA) {
          const velho = hist.shift();
          for (let c = 0; c < N; c++) soma[c] -= velho[c];
        }
        let n = 0;
        const teto = Math.max(2, Math.ceil(hist.length * MOV_FRACAO));
        for (let c = 0; c < N; c++) {
          mascara[c] = soma[c] >= teto ? 1 : 0;
          n += mascara[c];
        }
        return n;
      },
    };
  }
  /* Guardado para o diagnóstico poder mostrar as duas partes separadas — sem
     isso, "maior mudança vista" vira um número sem como ser interpretado. */
  let ultimaMedida = { media: 0, area: 0, mudadas: 0, celulas: 0 };

  /* aceita "90", "1:30" ou "01:02:03" */
  function lerTempo(v, padrao){
    v = (v || '').trim();
    if (!v) return padrao;
    const p = v.split(':').map(Number);
    if (p.some(isNaN)) return padrao;
    const seg = p.length === 3 ? p[0]*3600 + p[1]*60 + p[2]
              : p.length === 2 ? p[0]*60 + p[1] : p[0];
    return isFinite(seg) ? seg : padrao;
  }

  $('extract').onclick = async () => {
    const dur = video.duration;
    if (!dur || !isFinite(dur)) { $('status').innerHTML = `<span class="err">${t('noDur')}</span>`; return; }
    /* Antes de qualquer coisa: varrer de novo joga fora a lista inteira. */
    if (!podeRecomecar()) return;

    // trecho a analisar; vazio = vídeo inteiro
    let ini = Math.max(0, Math.min(lerTempo($('tIni').value, 0), dur));
    let fim = Math.max(0, Math.min(lerTempo($('tFim').value, dur), dur));
    let avisoFaixa = '';
    if (fim <= ini) { ini = 0; fim = dur; avisoFaixa = ' ' + t('faixaMa'); }
    else if (ini > 0 || fim < dur - 0.05) avisoFaixa = ' ' + t('faixa', fmt(ini), fmt(fim));
    const janela = fim - ini;
    const q = parseFloat($('quality').value), mode = $('mode').value;
    const maxf = Math.max(1, +$('maxf').value || 300);
    /* Zero quer dizer NATIVO — a largura da fonte. Ver `snap`. */
    const px = 0;

    $('extract').disabled = true;
    sincAmbos();
    $('go').disabled = $('docx').disabled = $('zip').disabled = true; emUso.add('zip');
    /* O botão de parar não é mais mostrado daqui. Ele é derivado de quem está
       trabalhando (`pintarParar`), e mostrá-lo à mão era metade do defeito:
       a outra metade era escondê-lo à mão no fim, por cima de uma transcrição
       que continuava correndo. */
    trabalhando(true, 'varredura');
    $('barWrap').classList.remove('hide');
    /* A grade some no MESMO gesto em que a lista é esvaziada. Sem o `render()`
       aqui, as miniaturas da varredura anterior ficavam na tela durante todo o
       tempo de busca do primeiro quadro — segundos, num vídeo longo — e eram
       clicáveis: descartar, mover ou anotar nelas escrevia numa lista que já
       não existia. Uma tela que mostra o que já foi jogado fora não é atraso de
       desenho, é mentira sobre o estado da ferramenta. */
    trocarQuadros([]); esqueceuOQueGerou(); render();
    let limited = '';
    stop = false;
    const t0 = performance.now();
    // previsão de término a partir do ritmo medido nos primeiros passos
    const eta = (done, total) => {
      if (done < 3) return '';
      const left = (performance.now() - t0) / done * (total - done) / 1000;
      return left < 5 ? '' : t('eta', left < 90 ? t('etaS', Math.ceil(left)) : t('etaM', Math.ceil(left/60)));
    };
    video.pause();

    if (mode === 'scene') {
      /* Passada grossa, e depois bisseção só onde a imagem mudou.

         O custo aqui é o salto no vídeo — medido em 79 ms de mediana, contra
         6,5 ms para capturar o frame. A varredura antiga dava 700 saltos de
         passo fixo: numa hora de vídeo, 55 segundos, e num vídeo de slides com
         vinte trocas de tela ela gastava 680 deles confirmando que nada mudou.

         Sondar grosso e bisecar só os intervalos que mudaram encontra as mesmas
         trocas com muito menos saltos, e de brinde localiza a transição com
         precisão melhor que o passo fixo — o frame guardado passa a ser o
         primeiro depois da troca, não o próximo múltiplo do passo.

         Calibrado com um vídeo de slides real: trocas de tela em documentos de
         fundo claro dão diferença em torno de 7,6 — o padrão anterior (8) as
         perdia por pouco. */
      const thr = [0,26,19,13,9,5.5,4,2.8,1.8,1][+$('sens').value];
      const PASSO_MIN = 0.5;                      // abaixo disso não vale bisecar
      const grosso = Math.max(PASSO_MIN, janela / 120);
      const sondas = Math.max(1, Math.ceil(janela / grosso));
      let saltos = 0, kept = 0;
      const previsto = sondas + 24;               // só para a barra ter escala

      const olhar = async tt => {
        await seek(tt);
        await new Promise(r => requestAnimationFrame(r));
        saltos++;
        $('bar').style.width = Math.min(99, saltos / previsto * 100) + '%';
        $('status').textContent = tr('scanning', fmt(tt), fmt(fim), kept) + eta(saltos, previsto);
        return { t: video.currentTime, sig: signature() };
      };
      const guardar = a => {
        frames.push({ t: a.t, img: snap(px, q), keep: true, sig: a.sig });
        analisarErro(frames[frames.length - 1]);   // B104
        kept++;
        mostrarParcial();
      };

      let ant = await olhar(ini);
      guardar(ant);                                // a primeira tela entra sempre

      for (let i = 1; i <= sondas && kept < maxf && !stop; i++) {
        const tt = Math.min(fim, ini + i * grosso);
        const atual = await olhar(tt);
        if (diff(ant.sig, atual.sig) < thr) { ant = atual; continue; }

        /* Mudou em algum ponto entre `ant` e `atual`. Bisseção até o intervalo
           ficar menor que o passo mínimo — aí `dir` é o primeiro instante já
           depois da troca, que é o frame que interessa guardar. */
        let esq = ant, dir = atual;
        while (dir.t - esq.t > PASSO_MIN && !stop) {
          const meio = await olhar((esq.t + dir.t) / 2);
          if (diff(esq.sig, meio.sig) >= thr) dir = meio; else esq = meio;
        }
        guardar(dir);
        ant = atual;                               // segue da sonda grossa, não do meio

        if (kept >= maxf && tt < fim - grosso)
          limited = tr('limitScene', fmt(tt), maxf);
      }
      $('bar').style.width = '100%';
    } else {
      let times = [];
      if (mode === 'count') {
        const n = Math.min(maxf, Math.max(1, +$('count').value || 24));
        for (let i = 0; i < n; i++) times.push(ini + janela * (i + 0.5) / n);
      } else {
        const step = Math.max(0.5, +$('interval').value || 10);
        for (let t = ini; t < fim && times.length < maxf; t += step) times.push(t);
      }
      for (let i = 0; i < times.length && !stop; i++) {
        await seek(times[i]);
        await new Promise(r => requestAnimationFrame(r));
        frames.push({ t: video.currentTime, img: snap(px, q), keep: true, sig: signature() });
        analisarErro(frames[frames.length - 1]);   // B104
        mostrarParcial();
        $('bar').style.width = ((i+1)/times.length*100) + '%';
        $('status').textContent = tr('extracting', i+1, times.length) + eta(i+1, times.length);
      }
      if (mode === 'interval' && times.length >= maxf && times[times.length-1] < dur - 1)
        limited = tr('limitInt', fmt(times[times.length-1]), maxf);
    }

    // momentos marcados à mão entram sempre
    for (const mt of manual) {
      await seek(mt);
      await new Promise(r => requestAnimationFrame(r));
      frames.push({ t: video.currentTime, img: snap(px, q), keep: true, manual: true });
      mostrarParcial();
    }

    frames.sort((a,b) => a.t - b.t);
    const parou = stop ? ` <span class="err">${tr('stopped')}</span>` : '';
    $('status').innerHTML = `<span class="ok">${tr('extracted', frames.length)}</span>${tr('reviewNext')}` +
      avisoFaixa + parou + (limited ? `<span class="err">${limited}</span>` : '');
    $('extract').disabled = false;
    $('go').disabled = $('docx').disabled = emUso.delete('zip'); $('zip').disabled = false;
    /* A barra cheia ficava no lugar depois de terminar — uma faixa azul de
       100% que não quer dizer mais nada, logo abaixo dos botões. */
    $('barWrap').classList.add('hide');
    /* E o parar sai daqui pelo mesmo caminho por onde entrou: `trabalhando`
       decide, olhando quem ainda está de pé. Com a transcrição correndo ao
       lado, ele FICA — era este o botão que sumia no meio da espera longa. */
    trabalhando(false, 'varredura');
    stop = false;
    render();
    passos();
    irPara('prevCard', true);      // os frames saíram: agora é revisar
    falaDepoisDaVarredura();
  };

  /* ---- A FALA COMEÇA SOZINHA, DEPOIS DAS TELAS ----

     O DEFEITO era de simetria, e quem o achou foi o dono da ferramenta usando
     a própria ferramenta: gravando, a caixa "transcrever a fala" faz a fala
     sair sozinha; abrindo um arquivo, a mesma caixa marcada não fazia nada e
     era preciso descobrir um botão no passo 2. Ele descreveu assim: "entendi
     que a transcrição tenho que apertar o botão, né".

     DEPOIS, e não junto. A primeira versão disparava 60 ms depois de o vídeo
     abrir, e estava errada por dois motivos que só apareceram medindo:

       1. transcrever DESABILITA o `#extract`, e a varredura automática desiste
          quando encontra esse botão desabilitado — ou seja, a fala automática
          matava as telas automáticas, que eram justamente a parte que já
          funcionava;
       2. os dois disputam a mesma máquina. Começar juntos não termina antes:
          termina nos dois somados, com as telas — que é o que a pessoa fica
          olhando — saindo mais devagar.

     `falaPedida` é consumido de uma vez: uma segunda varredura da mesma sessão
     não pode redisparar uma transcrição que a pessoa já viu terminar. */
  function falaDepoisDaVarredura(){
    if (!falaPedida) return;
    falaPedida = false;
    const b = $('auto');
    if (!b || b.disabled || !frames.length) return;
    setTimeout(() => { if (!$('auto').disabled) $('auto').click(); }, 120);
  }

  /* ---- UM BOTÃO DE PARAR, E ELE NÃO PROMETE O QUE NÃO PODE ----

     Ele já era o único — a faixa fixa delega para cá em vez de ter um segundo
     — e agora atende os dois trabalhos, porque os dois correm juntos. Parar
     com a transcrição em curso para as duas coisas: é o que a pessoa quer
     dizer quando aperta um botão escrito "parar e ficar com o que já está
     pronto", e uma varredura que continuasse sozinha depois disso seria uma
     surpresa.

     A varredura para no meio, e pode: ela é interrompível de verdade, e o
     próximo quadro é só o próximo salto no vídeo. A transcrição NÃO para no
     meio, e por isso o rótulo muda para "parando após este trecho" em vez de
     sumir: uma inferência que já foi despachada ao modelo não tem por onde ser
     cortada, e uma tela que promete o corte deixa a pessoa clicando de novo. */
  $('cancel').onclick = () => {
    if (pararPedido) return;                       // um pedido basta
    stop = true;                                   // a varredura para no próximo salto
    if (trabalhos.has('varredura')) $('status').textContent = tr('stopping');
    if (trabalhos.has('transcricao')) {
      pararPedido = true;
      dizerFala(t('trDizParando'));
    }
    pintarParar();
  };

  /* ================= revisão =================

     Qual quadro acabou de mudar de lugar, e como se chama o número dele.
     `numeroDe` conta só os mantidos, que é a mesma conta do documento. */
  let destaqueMov = null;
  /* O número que a pessoa VÊ, e não a posição no array. Passou a contar passos
     e não quadros mantidos: com telas agrupadas, o quarto quadro mantido pode
     ser a segunda tela do passo 3. */
  const numeroDe = idx => (frames[idx] && frames[idx].keep) ? numeroDoQuadro(frames[idx]) : 0;

  /* ---- O PARSE DA TRANSCRIÇÃO, MEMORIZADO ----

     Desde agora cada cartão da grade mostra a primeira linha da fala daquele
     quadro, e `render()` roda a cada tecla digitada numa anotação. Sem isto,
     numa gravação de quarenta minutos, seria reparsear alguns megabytes de VTT
     por tecla.

     O que fica guardado é SÓ o parse, e não o pareamento. O parse depende do
     texto da transcrição; o pareamento depende também de quais quadros seguem
     mantidos e em que ordem. Guardar o pareamento pelo texto faria o cartão 1
     continuar mudo depois de o quadro 2 ser descartado — a fala do meio
     evaporando da tela sem nada avisar. */
  let cuesMemo = { src: null, cues: [] };
  function cuesLidas(){
    const src = $('tr') ? $('tr').value : '';
    if (cuesMemo.src !== src) cuesMemo = { src, cues: parseTranscript(src).cues };
    return cuesMemo.cues;
  }


  /* ===== B115 — A ENTRADA NUMA TELA =====
     `pintarEntrada` decide três coisas a partir do estado, nunca de um clique:
     os botões do tipo (espelho do select), se os cartões das etapas futuras
     aparecem (só com material), e se a etapa 1 está recolhida (telas na mesa,
     sem gravação correndo, e a pessoa não pediu para ver). */
  let entradaAberta = false;
  function pintarChipsModelo(){
    const cx = $('tipoChips'), sel = $('modelo'); if (!cx || !sel) return;
    if (!cx.children.length) {
      [...sel.options].filter(o => !o.disabled && o.value).sort((a, b) => (b.value === 'outro') - (a.value === 'outro')).forEach(o => {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = o.value;
        b.onclick = () => { if (sel.value === o.value) return; sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); pintarChipsModelo(); };
        cx.appendChild(b);
      });
      sel.classList.add('tipoSel'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    }
    [...cx.children].forEach(b => {
      const o = [...sel.options].find(x => x.value === b.dataset.v);
      const tx = o ? o.textContent : b.dataset.v;
      if (b.textContent !== tx) b.textContent = tx;
      const on = sel.value === b.dataset.v;
      if (b.getAttribute('aria-checked') !== String(on)) b.setAttribute('aria-checked', String(on));
      const ti = on || (!sel.value && b === cx.firstChild) ? 0 : -1;
      if (b.tabIndex !== ti) b.tabIndex = ti;
    });
  }
  if ($('tipoChips')) $('tipoChips').addEventListener('keydown', e => {
    if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    const bs = [...$('tipoChips').children]; const i = bs.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault();
    const j = (i + (/Right|Down/.test(e.key) ? 1 : -1) + bs.length) % bs.length;
    bs[j].focus(); bs[j].click();
  });
  if ($('modelo')) $('modelo').addEventListener('change', () => { pintarChipsModelo(); try { pintarTipo(); } catch (e) {} });
  function pintarSemTr(){
    const on = !!($('semTr') && $('semTr').checked);
    if ($('semTrRec') && $('semTrRec').checked !== on) $('semTrRec').checked = on;
    document.body.classList.toggle('semTrOn', on);
  }
  /* B137: o tipo numa linha ("Tipo do documento: Genérico · Trocar o tipo"),
     espelhado no seletor do Baixar; o prompt para IA só aparece no tipo IA ou
     quando se pede. */
  function pintarTipo(){
    const sel = $('modelo'); if (!sel) return;
    const op = sel.selectedOptions[0];
    const nome = (op && sel.value) ? op.textContent : t('entResSemTipo');
    if ($('tipoAtual') && $('tipoAtual').textContent !== nome) $('tipoAtual').textContent = nome;
    if (document.body.dataset.tipo !== sel.value) document.body.dataset.tipo = sel.value;
    const mb = $('modeloBaixar');
    if (mb) {
      const ops = [...sel.options].filter(o => !o.disabled && o.value);
      const assin = ops.map(o => o.value + ':' + o.textContent).join('|');
      if (mb.dataset.assin !== assin) {
        mb.innerHTML = '';
        ops.forEach(o => { const n = document.createElement('option'); n.value = o.value; n.textContent = o.textContent; mb.appendChild(n); });
        mb.dataset.assin = assin;
      }
      if (mb.value !== sel.value) mb.value = sel.value;
    }
  }
  /* B142: o seletor de telas por página, à vista, espelha o #layout. */
  function pintarLayoutRec(){
    const s = $('layoutSel'), l = $('layout'); if (!s || !l) return;
    if (l.value === 'auto') { l.value = 'full'; l.dispatchEvent(new Event('change', { bubbles: true })); }
    const v = l.value;
    if (s.value !== v && document.activeElement !== s) s.value = v;
  }
  if ($('layoutSel')) $('layoutSel').onchange = () => {
    const l = $('layout'); if (!l) return;
    l.value = $('layoutSel').value; l.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if ($('layout')) $('layout').addEventListener('change', pintarLayoutRec);
  if ($('modeloBaixar')) $('modeloBaixar').onchange = () => {
    const sel = $('modelo'); if (!sel || sel.value === $('modeloBaixar').value) return;
    sel.value = $('modeloBaixar').value; sel.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if ($('tipoTrocar')) $('tipoTrocar').onclick = () => {
    const b = $('cenarioBloco'); const abre = !b.classList.contains('tiposAbertos');
    b.classList.toggle('tiposAbertos', abre);
    $('tipoTrocar').setAttribute('aria-expanded', String(abre));
    if (abre) { const c = $('tipoChips').querySelector('[aria-checked=true]') || $('tipoChips').firstChild; if (c) c.focus(); }
  };
  if ($('tipoChips')) $('tipoChips').addEventListener('click', (e) => {
    if (!e.target.closest('button')) return;
    const b = $('cenarioBloco'); if (b && b.classList.contains('tiposAbertos')) {
      b.classList.remove('tiposAbertos'); $('tipoTrocar').setAttribute('aria-expanded', 'false');
    }
  });
  if ($('verPromptBtn')) $('verPromptBtn').onclick = () => {
    document.body.classList.add('verPrompt');
    const c = $('promptCard'); if (c) try { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  };
  /* B138: a dica 1 enquanto não há material; a 3 quando as telas chegam. A
     1 se dá por vista ao gravar ou abrir um vídeo; a 3, ao baixar. */
  const GUIA_CHAVE = '__MARCA__.guia';
  const guiaVista = (n) => { try { return (localStorage.getItem(GUIA_CHAVE) || '').includes(String(n)); } catch (e) { return true; } };
  const guiaDar = (n) => { try { const v = localStorage.getItem(GUIA_CHAVE) || ''; if (!v.includes(String(n))) localStorage.setItem(GUIA_CHAVE, v + n); } catch (e) {} pintarGuia(); };
  function pintarGuia(){
    const semMat = document.body.classList.contains('semMaterial');
    const g1 = $('guia1'), g3 = $('guia3');
    if (g1) g1.classList.toggle('hide', !semMat || guiaVista(1));
    if (g3) g3.classList.toggle('hide', !document.body.classList.contains('comTelas') || liveOn || guiaVista(3));
  }
  document.querySelectorAll('[data-guia]').forEach((b) => { b.onclick = () => guiaDar(b.dataset.guia); });
  for (const id of ['rec', 'file']) if ($(id)) $(id).addEventListener(id === 'file' ? 'change' : 'click', () => guiaDar(1));
  for (const id of ['recPrim', 'recSeg', 'go', 'docx']) if ($(id)) $(id).addEventListener('click', () => guiaDar(3));
  /* B144: o treino mora em demo/treino.html, ao lado da ferramenta (no site e
     no pacote da HostGator). No arquivo offline não há ao lado: o link sai. */
  document.querySelectorAll('a.treinoLink').forEach((a) => {
    if (location.protocol === 'file:') { a.remove(); return; }
    a.href = 'demo/treino.html?lang=' + encodeURIComponent(LANG);
  });
  /* B145: o vídeo de primeiro uso. Só existe em português por enquanto; nas
     outras línguas e no arquivo offline o botão sai. */
  const TUTORIAL_LINGUAS = ['pt'];
  document.querySelectorAll('.tutorialBtn').forEach((b) => {
    if (location.protocol === 'file:' || !TUTORIAL_LINGUAS.includes(LANG)) { b.remove(); return; }
    b.onclick = () => {
      const dlg = $('tutorialDlg'), v = $('tutorialVid'); if (!dlg || !v) return;
      if (!v.dataset.pronto) {
        v.poster = `demo/tutorial.${LANG}.jpg`;
        v.innerHTML = `<source src="demo/tutorial.${LANG}.webm" type="video/webm"><source src="demo/tutorial.${LANG}.mp4" type="video/mp4">` +
                      `<track kind="captions" src="demo/tutorial.${LANG}.vtt" srclang="${LANG}" label="${LANG}">`;
        v.dataset.pronto = '1'; v.load();
      }
      try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
      v.play().catch(() => {});
    };
  });
  if ($('tutorialFechar')) $('tutorialFechar').onclick = () => { const v = $('tutorialVid'); if (v) v.pause(); $('tutorialDlg').close(); };
  if ($('tutorialDlg')) $('tutorialDlg').addEventListener('close', () => { const v = $('tutorialVid'); if (v) v.pause(); });
  function pintarEntrada(){
    try { pintarChipsModelo(); } catch (e) {}
    try { pintarTipo(); pintarSemTr(); pintarLayoutRec(); } catch (e) {}
    const temMaterial = frames.length > 0 || !!currentFile || liveOn;
    document.body.classList.toggle('semMaterial', !temMaterial);
    document.body.classList.toggle('comTelas', frames.length > 0);
    try { pintarGuia(); } catch (e) {}
    try { pintarKpis(); } catch (e) {}
    const cv = $('cardVideo'), res = $('entradaResumo'); if (!cv || !res) return;
    const pode = frames.length > 0 && !liveOn;
    if (!pode) entradaAberta = false;
    const recolhe = pode && !entradaAberta;
    cv.classList.toggle('recolhida', recolhe);
    res.classList.toggle('hide', !pode);
    if (!pode) return;
    const sel = $('modelo'); const op = sel && sel.selectedOptions[0];
    const pon = (id, v) => { const e = $(id); if (e && e.textContent !== v) e.textContent = v; };
    pon('entResTipo', (op && sel.value) ? op.textContent : t('entResSemTipo'));
    let dur = ''; try { const d = duracaoTotal(); if (d > 0) dur = fmt(d); } catch (e) {}
    let falas = 0; try { falas = parseTranscript($('tr').value).cues.length; } catch (e) {}
    pon('entResDados', [fileName || t('entResGravacao'), dur, t('entResTelas', frames.length),
      falas ? t('entResFalas', falas) : t('entResSemFala')].filter(Boolean).join(' · '));
    { const ef = $('entFala'); if (ef) ef.classList.toggle('hide', !!falas || !$('auto') || document.body.classList.contains('verFala')); }
    const b = $('entradaMostrar');
    pon('entradaMostrar', t(recolhe ? 'entResMostrar' : 'entResRecolher'));
    b.setAttribute('aria-expanded', String(!recolhe));
  }
  if ($('entradaMostrar')) $('entradaMostrar').onclick = () => { entradaAberta = !entradaAberta; pintarEntrada(); };
  /* ---- B125: o painel de baixar e a ajuda, como na mock ---- */
  document.querySelectorAll('#outrosRap .rap').forEach((b) => {
    b.onclick = () => { const a = $(b.dataset.alvo); if (a) a.click(); };
  });
  function pintarRaps(){
    document.querySelectorAll('#outrosRap .rap').forEach((b) => {
      const a = $(b.dataset.alvo); const some = !a || a.classList.contains('hide');
      if (b.hidden !== some) b.hidden = some;
      const off = !!(a && a.disabled); if (b.disabled !== off) b.disabled = off;
    });
    /* B127: o título de "Opções do PDF" diz o que está valendo. */
    const res = $('opPdfRes');
    if (res) {
      const txt = (id) => { const e = $(id); return e && e.selectedOptions && e.selectedOptions[0] ? e.selectedOptions[0].textContent.trim() : ''; };
      const v = [$('pdfIndice') && $('pdfIndice').checked ? t('opIdx') : '', $('pdfTrFim') && $('pdfTrFim').checked ? t('opTr') : '',
                 txt('layout'), txt('papel'), $('docClass') && $('docClass').value ? txt('docClass') : ''].filter(Boolean).join(' · ');
      if (res.textContent !== v) res.textContent = v;
    }
  }
  if ($('pdfLeveChk') && $('pdfPeso')) {
    $('pdfLeveChk').onchange = () => {
      $('pdfPeso').value = $('pdfLeveChk').checked ? 'leve' : 'completo';
      $('pdfPeso').dispatchEvent(new Event('change', { bubbles: true }));
    };
    $('pdfPeso').addEventListener('change', pintarRaps);
  }
  setInterval(() => { try { pintarRaps(); } catch (e) {} }, 700);
  if ($('ajudaBtn') && $('ajudaMenu')) {
    const fecha = () => { $('ajudaMenu').hidden = true; $('ajudaBtn').setAttribute('aria-expanded', 'false'); };
    $('ajudaBtn').onclick = (e) => {
      e.stopPropagation();
      const abre = $('ajudaMenu').hidden;
      $('ajudaMenu').hidden = !abre; $('ajudaBtn').setAttribute('aria-expanded', String(abre));
      if (abre) { const pri = $('ajudaMenu').querySelector('a,button'); if (pri) pri.focus(); }
    };
    $('ajudaMenu').addEventListener('click', () => setTimeout(fecha, 0));
    document.addEventListener('click', (e) => { if (!$('ajudaMenu').hidden && !e.target.closest('#abaLado')) fecha(); });
    document.addEventListener('click', (e) => { const p = $('pixAjuda'); if (p && !p.classList.contains('hide') && !e.target.closest('#abaLado')) p.classList.add('hide'); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('ajudaMenu').hidden) { fecha(); $('ajudaBtn').focus(); } });
  }

  /* B123: com telas na mesa, o cartão da fala sai de cena (a mock não tem
     cartão vazio). "Transcrever a fala" no resumo da etapa 1 o traz de volta. */
  if ($('entFala')) $('entFala').onclick = () => {
    document.body.classList.add('verFala'); pintarEntrada();
    const c = $('cardTr'); if (c) try { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
    const b = $('auto'); if (b) setTimeout(() => { try { b.focus({ preventScroll: true }); } catch (e) {} }, 300);
  };
  /* O "Organizar ▾" abre o resto das ações logo abaixo da barra. */
  if ($('orgBtn') && $('orgRed')) {
    const sinc = () => $('orgBtn').setAttribute('aria-expanded', String($('orgRed').open));
    $('orgBtn').onclick = () => { $('orgRed').open = !$('orgRed').open; sinc(); };
    $('orgRed').addEventListener('toggle', sinc);
    $('orgRed').addEventListener('keydown', e => { if (e.key === 'Escape') { $('orgRed').open = false; sinc(); $('orgBtn').focus(); } });
    sinc();
  }
  if ($('orgDoc')) $('orgDoc').onclick = () => {
    const d = $('orgCx'); if (!d) return; d.open = true;
    try { d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  };
  setInterval(() => { try { pintarEntrada(); } catch (e) {} }, 700);

  const ICO_CARTAO = {
    ed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/></svg>',
    junta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 12h12M8 12l4-4M8 12l4 4M4 4v16"/></svg>',
    lixo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
    volta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
    regravar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>'
  };
  function render(){
    try { pintarEntrada(); } catch (e) {}
    if (typeof pintarSoMarcados === 'function') pintarSoMarcados();
    /* O resumo é feito dos mesmos números dos filtros, e envelhece junto
       deles: descartar uma tela à mão muda o que a limpeza recomendada
       ainda tem para fazer. */
    if (typeof pintarResumoRev === 'function') pintarResumoRev();
    try { avisarPessoas(); } catch (e) {}
    const box = $('thumbs');
    /* render() agora se chama a si mesmo ao descartar um quadro; sem guardar o
       foco, o teclado voltaria para o começo da página a cada clique. E isto
       tem que vir ANTES de esvaziar o box: depois do innerHTML='' o elemento
       focado já saiu do documento e o activeElement virou o <body>. */
    const foco = document.activeElement;
    const eraNota = !!(foco && foco.classList && foco.classList.contains('nota'));
    const eraToque = !!(foco && foco.classList && foco.classList.contains('toque'));
    const focado = (eraNota || eraToque) ? +foco.dataset.i : -1;

    box.innerHTML = '';
    /* A numeração é sobre os frames MANTIDOS, não sobre a lista: quem descarta
       o terceiro quadro espera que o quarto vire o passo 3. O documento e a
       miniatura precisam contar a mesma história, senão a evidência mente. */
    /* O mapa de passos, UMA vez por desenho. Perguntar quadro a quadro seria
       varrer a lista inteira para cada miniatura — trabalho ao quadrado, e com
       300 quadros isso se sente no dedo. */
    const mapa = new Map();
    const contas = new Map();
    listaDePassos().forEach(pp => pp.quadros.forEach((q, k) => {
      mapa.set(q, pp.n); contas.set(q, { k, de: pp.quadros.length });
    }));
    /* A fala de cada cartão sai da MESMA conta que o documento usa —
       `falasPorQuadro`, a que dá a cada trecho um dono só e ainda devolve o
       rabicho de quem caiu no meio de uma frase longa. Escrever aqui uma
       janela própria daria dois pareamentos diferentes para a mesma gravação:
       o cartão dizendo uma coisa e o PDF outra sobre o mesmo quadro. Num
       documento de evidência isso é a ferramenta se contradizendo. */
    const mantidos = frames.filter(x => x.keep);
    const falasK = falasPorQuadro(mantidos, cuesLidas(), duracaoTotal());
    const falas = new Map();
    mantidos.forEach((q, k) => { if (falasK[k]) falas.set(q, falasK[k]); });

    /* Quem a limpeza recomendada tiraria, e por quê — calculado UMA vez por
       desenho, a mesma conta do botão "Aplicar limpeza recomendada". */
    let planoF = { rep: [], mudas: [] };
    try { planoF = planoDaFaxina(); } catch (e) {}
    const motivoSug = q => planoF.rep.includes(q) ? t('seloRepetida')
                         : planoF.mudas.includes(q) ? t('seloSemFala') : '';
    frames.forEach((f, i) => {
      const fig = document.createElement('figure');
      if (!f.keep) fig.className = 'off';
      {
        const sug = f.keep ? motivoSug(f) : '';
        const pErro = f.keep && f.sugErro && f.tipo !== 'defeito';   // B104
        const selo = document.createElement('span');
        selo.className = 'estadoSelo ' + (!f.keep ? 'fora' : pErro ? 'sugErro' : sug ? 'sugestao' : 'dentro');
        selo.textContent = !f.keep ? (f.motivoFora ? t('seloForaPor', f.motivoFora) : t('seloFora'))
                         : pErro ? t('seloErro') : sug ? t('seloSugestao', sug) : t('seloDentro');
        selo.setAttribute('aria-hidden', 'true');
        if (sug) fig.classList.add('sugerida');
        fig.appendChild(selo);
      }
      if (f.colado) fig.classList.add('colada');
      /* O tipo do momento na própria miniatura: numa sessão de uma hora, achar
         as três frustrações é o trabalho, e abrir vinte lentes para procurar
         não é achar. */
      if (f.tipo) {
        const et = document.createElement('span');
        et.className = 'tipoTag t-' + f.tipo;
        et.textContent = nomeDoTipo(f.tipo);
        fig.appendChild(et);
      }
      /* A etiqueta vem daqui, e não do CSS: escrita como content:'descartado'
         ela escapava do i18n e aparecia em português para quem usa em inglês. */
      fig.dataset.off = t('offTag');
      /* O SELO DO FIXADO. Sem ele, "manter sempre" seria uma promessa
         invisível: a pessoa aperta "descartar repetidos", vê a grade encolher
         e não tem como saber se o que ela protegeu sobreviveu — e conferir
         quadro a quadro é o trabalho que o botão veio evitar. */
      if (f.fixo) {
        /* SÓ O ALFINETE. Com a palavra junto, o selo ocupava um terço da
           largura de uma miniatura de 158px e competia com a própria imagem —
           que é o que a pessoa está tentando olhar. A palavra continua
           existindo para quem passa o mouse e para o leitor de tela, que são os
           dois lugares onde ela é lida de verdade. */
        const pin = document.createElement('span');
        pin.className = 'fixoTag';
        pin.textContent = '📌';
        pin.title = t('fixarTag');
        pin.setAttribute('aria-label', t('fixarTag'));
        fig.appendChild(pin);
      }

      /* Descartar frame era exclusivo de mouse. Agora é um <button> de verdade
         — e precisa ser, porque o campo de anotação mora ao lado dele: um
         input dentro de role=button é controle dentro de controle. */
      const toque = document.createElement('button');
      toque.type = 'button';
      toque.className = 'toque';
      toque.dataset.i = i;
      /* O `src` sai da promessa, SEMPRE — inclusive quando a imagem já está
         pronta, caso em que o `then` resolve no mesmo microtique. Um `if (já
         pronta) ... else ...` seria um caminho que só roda na máquina rápida e
         outro que só roda na lenta; o que nunca roda aqui é o que quebra lá. */
      const mini = document.createElement('img');
      mini.alt = '';
      /* As medidas vão no elemento ANTES da imagem: elas são conhecidas desde a
         captura, e é com elas que o navegador desenha a caixa no lugar certo em
         vez de deixar a fileira saltar quando cada imagem chega. */
      const im0 = telaDe(f);
      if (im0 && im0.w && im0.h) { mini.width = im0.w; mini.height = im0.h; }
      toque.appendChild(mini);
      pintarEm(mini, im0);
      toque.setAttribute('aria-pressed', String(!f.keep));

      const n = f.keep ? (mapa.get(f) || 0) : 0;
      /* A tela que CONTINUA um passo não repete o número: ela diz de qual
         passo é a segunda, a terceira. Repetir "Passo 3" três vezes seguidas
         numa fileira lê-se como defeito de numeração — e este projeto já pagou
         por numeração que parecia defeito. */
      const cnt = contas.get(f);
      const seguindo = !!(cnt && cnt.k > 0);
      if (seguindo) fig.classList.add('juntoAoAnterior');
      const hora = horaCurta(f.t);
      // <figcaption> tem que ser filho direto de <figure>: dentro do botão o
      // documento fica inválido e o leitor de tela lê a legenda como rótulo
      const cap = document.createElement('figcaption');
      // o descartado mantém a linha, com um traço no lugar do número: sem ela a
      // miniatura encolhe e a fileira desalinha a cada descarte
      /* Uma tela colada não tem instante no vídeo, e inventar um seria mentir
         num documento de evidência. Ela mostra a etiqueta no lugar do relógio. */
      cap.innerHTML =
        `<span class="passo">${n ? (seguindo ? passoN(n) + ' · ' + (cnt.k + 1) + '/' + cnt.de
                                                : passoN(n) + (cnt && cnt.de > 1 ? ' · 1/' + cnt.de : ''))
                                  : '—'}</span>` +
        `<span class="rel">${f.colado ? t('coladoTag') : fmt(f.t) + (f.manual ? ' *' : '')}` +
        (hora && !f.colado ? ' · ' + hora : '') +
        /* O selo do clipe. Sem ele o vídeo existiria e ninguém saberia: nada na
           fileira distingue o momento que tem quinze segundos guardados do que
           só tem uma foto. */
        (f.clipe ? ` · <b class="selo">▶ ${t('clipeSelo')}</b>` : '') + `</span>` +
        ((f.cap || '').trim() ? `<span class="capSelo">${esc(f.cap.trim())}</span>` : '') +
        /* 160 caracteres bastam para as duas linhas que o cartão mostra;
           guardar no DOM a fala inteira de um quadro de dois minutos só
           engordaria a árvore com texto que o `line-clamp` esconde. */
        (falas.get(f) ? `<span class="fala" title="${esc(t('lenteFala'))}">${
           esc(falas.get(f).length > 160 ? falas.get(f).slice(0, 159) + '…' : falas.get(f))}</span>` : '');
      /* B85 (20) — o nome diz a AÇÃO do botão de alternar ("Descartar —
         Passo 3 · 00:12"), e o `aria-pressed` diz se ela está valendo. Antes o
         nome terminava sempre em "descartado", inclusive na tela mantida. */
      toque.setAttribute('aria-label',
        t('descartarTela') + ' — ' + (n ? passoN(n) + ' · ' : '') + fmt(f.t));
      toque.title = t(f.keep ? 'descartarTit' : 'restaurarTit');

      /* A anotação do passo: é ela que separa evidência de pilha de telas.
         Fica na miniatura porque é aqui que a pessoa já está olhando quadro a
         quadro — pedir isso numa tela à parte seria pedir duas vezes. */
      const campo = document.createElement('input');
      campo.type = 'text';
      campo.className = 'nota';
      campo.autocomplete = 'off';
      /* O TETO VEM DA CONSTANTE, e não escrito aqui.
         Este é o campo em que mais gente digita — é o da miniatura, na grade —,
         e era o quarto valor diferente para a mesma coisa: 600 na caixa da
         gravação, 180 aqui, 180 na lente e 180 na revisão. Quem escrevia
         durante a gravação e depois passava pela grade perdia o texto no meio. */
      campo.maxLength = TETO_NOTA;
      campo.dataset.i = i;
      /* B134: sem anotação, o título vem da primeira frase da fala — mostrado
         aqui como sugestão, que é o que sai no documento se ninguém escrever. */
      { const fl = falas.get(f);
        let tAuto = '';
        if (fl) { try { tAuto = partirFrase(limparFala(fl, ($('lang') && $('lang').value) || LANG))[0]; } catch (e) {} }
        campo.placeholder = tAuto || t('notaPh'); }
      campo.value = f.nota || '';
      campo.setAttribute('aria-label', t('notaPh') + ' ' + (n ? passoN(n) : fmt(f.t)));
      /* Escreve no OBJETO do quadro, e não em `frames[i]`. O índice é uma
         posição numa lista que pode ser trocada por baixo — recomeçar a
         varredura, reabrir um documento, juntar arquivos — enquanto o campo
         continua na tela até o próximo `render()`. Pelo índice, digitar nesse
         intervalo dava "Cannot set properties of undefined"; pelo objeto, a
         escrita cai num quadro que já saiu da lista e não faz nada, que é o
         comportamento certo para um campo que já não representa nada. */
      campo.oninput = () => {
        f.nota = campo.value;
        /* E vai para o espelho. Antes quem escrevia isto era o comentário ao
           vivo, que saiu; sem esta linha, anotar quarenta passos na revisão e
           perder a aba levaria as quarenta anotações junto — e é justamente
           depois da gravação que a pessoa passa meia hora escrevendo. */
        espelharNota(frames.indexOf(f) + 1, f.nota);
        /* A nota protege o quadro da limpeza em lote (A02): o número dos botões
           de limpeza muda com ela, e não só no próximo `render()`. */
        pintarFiltros();
      };
      // sem isto, digitar espaço na anotação descartaria o frame
      campo.onclick = e => e.stopPropagation();
      campo.onkeydown = e => e.stopPropagation();

      const alterna = () => {
        f.keep = !f.keep;
        if (f.keep) delete f.motivoFora;
        render();          // renumera todo mundo: o passo 3 tem que virar o 2
      };
      toque.onclick = alterna;

      /* `Editar`. Fica fora do <button> que descarta: dois botões irmãos, cada
         um com um trabalho, em vez de um clique que precisa adivinhar a
         intenção. O que mudou foi o nome e o lugar — de um `⤢` escondido no
         canto da imagem para uma palavra no pé do cartão. O `title` lista o que
         há atrás da porta, que é a informação que faltava. */
      const editar = document.createElement('button');
      editar.type = 'button';
      editar.className = 'editar';
      editar.dataset.i = i;
      editar.innerHTML = ICO_CARTAO.ed + '<span class="rotIco">' + esc(t('editarBtn')) + '</span>';
      editar.title = t('editarTit');
      editar.setAttribute('aria-label', t('editarTit') + ' — ' + (n ? passoN(n) : fmt(f.t)));
      editar.onclick = e => { e.stopPropagation(); abrirLente(i); };

      /* Mover o passo de lugar.

         Setas, e não arrastar. Arrastar seria mais bonito e seria pior aqui: a
         miniatura JÁ é um botão que descarta e tem um campo de texto embaixo, e
         distinguir arrasto de clique nesse aperto quebra os dois. Setas
         funcionam com teclado, com toque e com leitor de tela, e ninguém precisa
         adivinhar o gesto.

         Elas saíram de cima da imagem e foram para a fileira de ações, ao lado
         de `Editar`: eram invisíveis sem mouse, e nas pontas eram invisíveis
         com mouse também.

         Em teste exploratório a ordem sai errada o tempo todo — a pessoa volta
         numa tela, confere outra coisa, segue. Sem isto a saída era regravar. */
      const mover = (dir, rotulo) => {
        const b2 = document.createElement('button');
        b2.type = 'button';
        b2.className = 'mover ' + (dir < 0 ? 'esq' : 'dir');
        b2.textContent = dir < 0 ? '‹' : '›';
        b2.title = t(rotulo);
        b2.setAttribute('aria-label', t(rotulo) + ' — ' + (n ? passoN(n) : fmt(f.t)));
        b2.disabled = dir < 0 ? i === 0 : i === frames.length - 1;
        b2.onclick = e => {
          e.stopPropagation();
          const j = i + dir;
          if (j < 0 || j >= frames.length) return;
          /* A numeração é contada só entre os quadros MANTIDOS, então de/para
             tem que ser lido antes e depois da troca — a posição no array não
             é o número que a pessoa vê. */
          const de = numeroDe(i);
          [frames[i], frames[j]] = [frames[j], frames[i]];
          destaqueMov = j;
          render();
          const para = numeroDe(j);
          if ($('movMsg')) $('movMsg').textContent =
            (de && para) ? t('movFeito', rotuloUnidade(), de, para) : t('movFeitoSem');
          const alvo = $('thumbs').querySelector(`.mover.${dir < 0 ? 'esq' : 'dir'}[data-i="${j}"]`);
          if (alvo) alvo.focus();
        };
        b2.dataset.i = i;
        return b2;
      };

      fig.appendChild(toque);
      fig.appendChild(cap);
      fig.appendChild(campo);
      /* A ordem do DOM é a ordem do teclado: ver a tela, ler a legenda,
         escrever a anotação — que é o trabalho desta etapa — e só então as
         ações sobre o cartão. */
      /* B124 — as ações como ícones sobre a imagem (mock): editar, juntar ao
         passo anterior, mover e descartar. Continuam por último no DOM (a
         ordem do teclado é ver, ler, anotar, agir); o CSS as põe no canto. */
      const junta = document.createElement('button');
      junta.type = 'button'; junta.className = 'junta'; junta.dataset.i = i;
      junta.hidden = !f.keep || f === frames.find(x => x.keep);
      junta.setAttribute('aria-pressed', String(!!f.junto));
      junta.title = t(f.junto ? 'separarPasso' : 'juntarAnt');
      junta.setAttribute('aria-label', junta.title + ' — ' + (n ? passoN(n) : fmt(f.t)));
      junta.innerHTML = ICO_CARTAO.junta;
      junta.onclick = e => { e.stopPropagation(); if (f.junto) delete f.junto; else f.junto = true; render(); };
      const fora = document.createElement('button');
      fora.type = 'button'; fora.className = 'fora'; fora.dataset.i = i;
      fora.title = t(f.keep ? 'descartarTit' : 'restaurarTit');
      fora.setAttribute('aria-label', fora.title + ' — ' + (n ? passoN(n) : fmt(f.t)));
      fora.innerHTML = f.keep ? ICO_CARTAO.lixo : ICO_CARTAO.volta;
      fora.onclick = e => { e.stopPropagation(); alterna(); };
      /* B139: regravar só esta tela — abre a gravação, e a tela marcada na
         janelinha entra no lugar desta, com o mesmo título e o mesmo texto. */
      const regr = document.createElement('button');
      regr.type = 'button'; regr.className = 'regravar'; regr.dataset.i = i;
      regr.hidden = !f.keep || !podeGravar || liveOn;
      regr.title = t('regravarTit');
      regr.setAttribute('aria-label', regr.title + ' — ' + (n ? passoN(n) : fmt(f.t)));
      regr.innerHTML = ICO_CARTAO.regravar;
      regr.onclick = e => { e.stopPropagation(); regravarTela(f, n); };
      const acoes = document.createElement('div');
      acoes.className = 'acoes';
      acoes.appendChild(editar);
      acoes.appendChild(regr);
      acoes.appendChild(junta);
      acoes.appendChild(mover(-1, 'moverEsq'));
      acoes.appendChild(mover(1, 'moverDir'));
      acoes.appendChild(fora);
      fig.appendChild(acoes);
      if (destaqueMov === i) fig.classList.add('moveu');
      /* B124 — o título do passo acima do primeiro cartão dele (mock):
         "Passo 3 · 2 telas". Os cartões que seguem no mesmo passo ficam
         debaixo do mesmo título, em vez de repetirem "Passo 3" cada um. */
      if (f.keep && n && cnt && cnt.de === 1) fig.classList.add('soUm');
      if (f.keep && n && cnt && cnt.k === 0 && cnt.de > 1) {
        const cab = document.createElement('p');
        cab.className = 'passoCab';
        cab.innerHTML = esc(passoN(n)) + ' <span>' + esc(cnt.de > 1 ? t('cabTelas', cnt.de) : t('cabTela1')) + '</span>';
        box.appendChild(cab);
      }
      box.appendChild(fig);
    });

    /* Piscar UMA vez. A classe sai depois da animação, senão o próximo render
       (que acontece a cada tecla digitada numa anotação) repintaria o destaque
       para sempre. */
    if (destaqueMov != null) {
      const alvo = box.querySelectorAll(':scope > figure')[destaqueMov];
      destaqueMov = null;
      if (alvo) {
        alvo.scrollIntoView({ block: 'nearest', inline: 'nearest',
          behavior: (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            ? 'auto' : 'smooth' });
        setTimeout(() => alvo.classList.remove('moveu'), 1600);
      }
    }

    if (focado >= 0) {
      const volta = box.querySelector((eraNota ? '.nota' : '.toque') + `[data-i="${focado}"]`);
      if (volta) {
        volta.focus();
        if (eraNota) volta.setSelectionRange(volta.value.length, volta.value.length);
      }
    }
    /* A varredura das imagens mora aqui porque `render()` é o que acontece
       depois de TODA mudança na lista: descartar, mover, trocar a imagem de um
       passo, duplicar, colar uma tela. Pendurar a liberação em cada um desses
       caminhos seria a lista escrita à mão que este projeto já pagou caro para
       não ter. Ela custa uma passada por `frames` e nada mais. */
    recolherImagens();
    counts();
  }

  /* ---- MOSTRAR ENQUANTO AINDA ESTÁ FAZENDO ----

     A varredura de uma hora de vídeo leva por volta de meio minuto sozinha, e
     mais quando divide a máquina com a transcrição. Medido: com as duas
     rodando, aos 51 segundos a transcrição já tinha terminado e a varredura
     estava em 23:00 de 1:00:00 com **46 quadros guardados** — e a tela mostrava
     ZERO. Todos apareciam de uma vez, no fim.

     Esse é o defeito que faz uma espera parecer o dobro do que ela é: a
     ferramenta calcula em pedaços e revela em bloco. Uma barra andando diz
     "estou fazendo"; uma grade que enche diz "isto é seu, olhe". A segunda é
     trabalho pronto, e ela ainda deixa a pessoa começar a descartar antes de a
     varredura acabar.

     Estrangulado no tempo, e não a cada quadro: `render()` refaz a grade inteira
     (medido: 15–22 ms com 300 miniaturas, 47 ms com 900), e chamar isso a cada
     quadro guardado seria trabalho ao quadrado disputando a máquina com a
     própria varredura. A cada 700 ms o custo fica abaixo de 3% e o olho não
     distingue de contínuo. */
  let ultimoParcial = 0, jaLevouAoPrimeiro = false;
  function mostrarParcial(forcar){
    const agora2 = performance.now();
    if (!forcar && agora2 - ultimoParcial < 700) return;
    ultimoParcial = agora2;
    if ($('prevCard')) $('prevCard').classList.remove('hide');
    render();
    /* NO PRIMEIRO QUADRO, e uma vez só. Antes a página só descia para a revisão
       quando a varredura ACABAVA — a pessoa ficava olhando uma barra enquanto o
       trabalho dela já estava pronto embaixo. Agora ela desce assim que existe
       o primeiro quadro, e o resto chega com ela já lá.

       Uma vez só, e não a cada quadro: rolar a página por baixo de quem está
       lendo é a coisa mais irritante que uma tela faz. O `irPara` do fim da
       varredura continua existindo para quem subiu de volta no meio. */
    if (!jaLevouAoPrimeiro && frames.length) {
      jaLevouAoPrimeiro = true;
      irPara('prevCard', true);
    }
  }

  /* ---- a faixa fixa ----

     Ela existe por causa da melhoria acima: agora que a pessoa desce para a
     revisão em um segundo, a barra de progresso da transcrição — que mora no
     cartão 2 — fica fora da tela pelos minutos seguintes. Ela trabalha às
     cegas, e trabalhar às cegas numa espera longa é o que faz alguém fechar a
     aba.

     Ela NÃO tem texto próprio: mostra o mesmo que a linha de status de quem
     está trabalhando. Um segundo texto seria uma segunda verdade para manter,
     e este projeto já sabe o preço disso. */
  function pintarFaixa(){
    const el = $('faixa');
    if (!el) return;
    /* Qual trabalho está correndo, e onde ele já se descreve. A ordem é a da
       urgência: a transcrição é a espera longa. */
    const fontes = [
      { bar: 'abarWrap', barI: 'abar', txt: 'astatus' },   // transcrição
      { bar: 'barWrap',  barI: 'bar',  txt: 'status'   },  // varredura
      /* O PDF entra por último: é a espera mais curta das três, e a única
         que a pessoa nunca pede ao mesmo tempo que outra. */
      { bar: 'pdfBarWrap', barI: 'pdfBar', txt: 'pdfStatus' }
    ];
    /* A FAIXA SÓ FALA DE TRABALHO QUE A PESSOA COMEÇOU.
       O DEFEITO, relatado ao abrir uma sessão nova: a aba nova mostrava a faixa
       de progresso sem nada rodando nela. A causa não era a aba nova — era o
       `adiantarModelo()`, que baixa o modelo sozinho ao abrir a página para o
       clique em Gravar não esperar. Esse download é uma CORTESIA, e ele
       acendia a mesma barra que uma transcrição acende; a faixa, que é global,
       repetia a cortesia como se fosse tarefa.
       O download adiantado já tem onde se descrever: a barra e a mensagem do
       passo 1. `ocupado` é o que distingue os dois, e ele já existia — é o
       mesmo estado que decide avisar antes de fechar a aba. */
    const viva = ocupado && fontes.find(f => {
      const w = $(f.bar);
      return w && !w.classList.contains('hide');
    });
    /* ELA FICA, e não some quando a barra de verdade aparece.

       A regra anterior era "só quando a barra de verdade está fora da vista",
       com o argumento de que duas barras dizendo a mesma coisa seriam ruído. O
       argumento era meu, e o relato de campo o desmentiu: numa transcrição de
       quarenta minutos a pessoa rola a página para conferir uma tela, a faixa
       some, ela rola de volta, a faixa volta — e o ÚNICO sinal global de que a
       máquina ainda está trabalhando pisca conforme o scroll.

       Redundância numa espera longa não é ruído. É a diferença entre saber e
       não saber que a coisa anda, e o custo de olhar duas barras é zero perto
       do custo de fechar a aba achando que travou. */
    /* ---- A FAIXA TAMBÉM DÁ A NOTÍCIA DO FIM ----
       Quando não há trabalho correndo mas existe um aviso guardado, a mesma
       faixa que a pessoa vinha olhando muda de estado e diz que acabou. Um
       segundo elemento flutuante para isso seria uma segunda coisa a
       posicionar, a esconder e a testar — e a faixa já é o lugar onde os olhos
       de quem esperou estavam. */
    if (!viva && avisoPronto) {
      el.classList.remove('hide');
      el.classList.add('pronta');
      document.body.classList.add('comFaixa');
      $('faixaTxt').textContent = avisoPronto.texto;
      if ($('faixaDica')) $('faixaDica').classList.add('hide');
      $('faixaTxt').nextElementSibling.classList.remove('solta');
      $('faixaBarI').style.width = '100%';
      $('faixaParar').classList.remove('hide');
      $('faixaParar').textContent = t('avisoFechar');
      return;
    }
    el.classList.remove('pronta');
    const mostrar = !!viva;
    el.classList.toggle('hide', !mostrar);
    document.body.classList.toggle('comFaixa', mostrar);
    if (!mostrar) return;
    $('faixaTxt').textContent = ($(viva.txt).textContent || '').trim();
    if ($('faixaDica')) $('faixaDica').classList.toggle('hide', !(trabalhos.has('transcricao') && frames.length > 0 && !liveOn));
    const larg = $(viva.barI).style.width;
    /* Sem largura definida quer dizer "não sei a porcentagem" — a barra
       listrada, e não zero por cento, que se lê como travado. */
    $('faixaTxt').nextElementSibling.classList.toggle('solta', !larg);
    $('faixaBarI').style.width = larg || '100%';
    /* O cancelar é o MESMO botão do cartão, delegado: um segundo botão de parar
       seria um segundo caminho de parar. */
    const c = $('cancel');
    const podeParar = c && !c.classList.contains('hide');
    $('faixaParar').classList.toggle('hide', !podeParar);
    if (podeParar) $('faixaParar').textContent = c.textContent;
  }
  /* O botão da faixa tem dois trabalhos porque a faixa tem dois estados: parar
     o que está correndo, ou dispensar o aviso do que terminou. */
  if ($('faixaParar')) $('faixaParar').onclick = () => {
    if ($('faixa').classList.contains('pronta')) { limparAviso(); pintarFaixa(); return; }
    const c = $('cancel'); if (c) c.click();
  };

  /* ================= O AVISO DE QUE ACABOU =================

     O RELATO: uma reunião de 40 minutos transcrevendo por 40 minutos. Ninguém
     fica olhando uma barra por quarenta minutos — a pessoa troca de aba, vai
     fazer outra coisa, e a transcrição termina para uma tela que ninguém está
     vendo. O trabalho fica pronto e continua parecendo que não.

     TRÊS CANAIS, e nenhum pede permissão:

       1. o TÍTULO da aba pisca — é o que se lê na barra de abas sem sair do
          que se está fazendo;
       2. o ÍCONE muda para o de concluído, porque numa janela com quinze abas
          o título fica cortado em seis caracteres e o ícone não;
       3. ao VOLTAR, a faixa que ela vinha olhando diz o que ficou pronto.

     Notificação do sistema ficou de fora de propósito: ela pede permissão, e
     uma permissão pedida por uma ferramenta que se vende por "não manda nada
     para lugar nenhum" custa mais confiança do que compra atenção. Som também
     não — um bipe disparando quarenta minutos depois, numa aba esquecida, toca
     no meio da reunião de outra pessoa. */
  /* O TITULO PARA ONDE VOLTAR — uma FUNCAO, e nao uma fotografia.
   *
   * Era `const TITULO_ORIG = document.title`, tirada no instante em que este
   * trecho do script e lido. E ela fotografava a coisa errada: a `<title>` do
   * HTML diz "Video -> PDF (quadros + transcricao)", enquanto o titulo de
   * verdade — o que a pessoa ve — vem de `t('docTitle')`, que e
   * "__MARCA__ — transforme video em contexto para IA". Sao textos diferentes,
   * e sempre foram.
   *
   * O resultado: depois de piscar uma vez, a aba ficava com o titulo do
   * ARQUIVO em vez do titulo do PRODUTO, para sempre. E como dependia de quem
   * corre primeiro — esta linha ou a pintura do idioma —, as vezes acertava.
   * Era essa a intermitencia de `espera2.mjs`, e eu a tinha anotado como
   * "flake" duas vezes.
   *
   * Sendo funcao, ela tambem acerta a troca de idioma no meio do piscar: parar
   * de piscar devolve o titulo NA LINGUA DE AGORA, e nao na de quando a pagina
   * abriu. */
  const tituloOriginal = () => t('docTitle');
  const ICONE_PRONTO = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>" +
    "<rect width='64' height='64' rx='14' fill='%232F9E44'/>" +
    "<path d='M17 33l10 10 20-22' fill='none' stroke='%23fff' stroke-width='8'" +
    " stroke-linecap='round' stroke-linejoin='round'/></svg>";
  let avisoPronto = null, piscaTimer = null, piscaEstado = false;

  const iconeDaAba = () => document.querySelector("link[rel='icon'][type='image/svg+xml']");

  function pararPisca(){
    if (piscaTimer) { clearInterval(piscaTimer); piscaTimer = null; }
    document.title = tituloOriginal();
    const ic = iconeDaAba();
    if (ic && ic.dataset.orig) { ic.href = ic.dataset.orig; delete ic.dataset.orig; }
  }

  function limparAviso(){
    avisoPronto = null;
    pararPisca();
  }

  /* `curto` é o que cabe numa aba estreita; `texto` é o que a faixa mostra.
     São dois textos porque são dois lugares com espaços muito diferentes — e
     cortar o longo com reticências daria "Transcrição conclu…" na aba. */
  function avisarPronto(curto, texto){
    avisoPronto = { texto };
    /* Só pisca se a pessoa NÃO estiver olhando. Piscar o título de uma aba em
       foco é enfeite irritante: quem está aqui já viu a barra chegar a 100%. */
    if (!document.hidden) { pintarFaixa(); return; }
    const ic = iconeDaAba();
    if (ic && !ic.dataset.orig) { ic.dataset.orig = ic.href; ic.href = ICONE_PRONTO; }
    if (piscaTimer) clearInterval(piscaTimer);
    piscaEstado = false;
    piscaTimer = setInterval(() => {
      piscaEstado = !piscaEstado;
      document.title = piscaEstado ? '✓ ' + curto : tituloOriginal();
    }, 1200);
    pintarFaixa();
  }

  /* Voltar para a aba encerra o piscar — mas NÃO o aviso: o piscar é para
     chamar de longe, e a faixa é para contar de perto. Quem volta precisa ler
     o que aconteceu enquanto esteve fora, e não achar uma tela que se
     recompôs sozinha como se nada tivesse corrido. */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && avisoPronto) { pararPisca(); pintarFaixa(); }
  });

  /* Os dois espelhos que `testes/espera2.mjs` usa. Eles não são um segundo
     caminho: chamam as MESMAS funções que a transcrição chama, com os mesmos
     textos do dicionário. O que eles evitam é só ter que transcrever quarenta
     minutos de áudio de verdade para conferir que o título pisca. */
  try {
    window.__avisar = () => avisarPronto(t('avisoAbaTr'), t('avisoTr', 12, '3 min'));
    window.__ocupado = v => trabalhando(!!v);
  } catch (e) {}
  /* Duas fontes de repintura: o relógio (o progresso muda sozinho) e a rolagem
     (a barra de verdade entra e sai da tela). O intervalo é curto porque a
     faixa é texto e uma largura — repintar isso custa menos que decidir se
     valia a pena. */
  setInterval(pintarFaixa, 400);
  addEventListener('scroll', pintarFaixa, { passive: true });

  /* ---- a porta das saídas ----------------------------------------------

     O defeito que isto conserta, medido: com um vídeo escolhido e nenhum quadro
     extraído, o passo 3 abria e ONZE botões ficavam clicáveis. Clicar em
     qualquer um deles não fazia absolutamente nada — cada gerador começava com
     `if (!kept.length) return;`, um `return` mudo, antes até da linha que
     escreve "gerando…". A pessoa clica, a tela não muda, ela clica de novo, e
     depois conclui que o programa está quebrado.

     São duas peças, e as duas são necessárias:

       `pintarSaidas()`  desliga o que não pode funcionar e DIZ onde os quadros
                         nascem. Botão desligado sem explicação é beco sem saída.
       `semQuadros()`    responde ao clique que escapou — teclado, `force`, ou
                         um caminho que eu não previ. Nenhum `return` mudo sobra.

     `emUso` existe porque os próprios handlers desligam o botão contra duplo
     clique e religam no `finally`: sem isso, um `counts()` no meio de uma
     geração religaria o botão por baixo dela. */
  const SAIDAS = ['go','docx','html','md','pptx','scorm','jira','capPacote',
                  'json','csv','casoCsv','zip','gdocs'];
  const emUso = new Set();

  /* Em que ponto está a transcrição, ou `null` quando não há uma correndo.

     Ela existe por causa de uma armadilha que a própria melhoria criou: agora
     que as miniaturas aparecem enquanto a varredura corre, as saídas liberam no
     primeiro quadro — medido, **1,0 segundo** depois do clique. A transcrição
     ainda vai levar minutos, e um PDF gerado nesse intervalo sai com a fala
     pela metade, em silêncio. Convidar alguém a revisar e deixar a porta da
     frente aberta para um documento incompleto é pior do que não convidar.

     Não desabilita: quem quer um documento só de telas tem esse direito, e
     desabilitar sem explicar é o `return` mudo que este projeto já pagou caro
     para não ter. Diz. */
  let transcrevendoPct = null;

  function pintarSaidas(){
    const keep = frames.filter(f => f.keep).length;
    SAIDAS.forEach(id => {
      const b = $(id);
      if (b && !emUso.has(id)) b.disabled = !keep;
    });
    const st = $('pdfStatus');
    if (!st) return;
    /* QUANTOS QUADROS ESTA LINHA JÁ DESCREVEU.
       A regra antiga era "só preenche quando está vazio", para não apagar o
       resultado de uma geração ("saiu o PDF com 12 telas"). Ela era certa
       enquanto os quadros apareciam todos de uma vez. Desde que a grade enche
       durante a varredura, a linha era escrita no PRIMEIRO quadro — "1 quadro
       pronto" — e ficava lá, mentindo, com quarenta na tela.
       Guardar o número resolve os dois: a linha é reescrita quando a contagem
       muda, e um resultado de geração também é substituído quando os quadros
       mudam — porque aí ele descreve um documento que já não corresponde. */
    const jaDito = st.dataset.n;
    if (jaDito != null && jaDito !== String(keep)) st.textContent = '';
    st.dataset.n = String(keep);
    if (!keep) st.innerHTML = `<span class="muted">${t('saidaSemQuadros')}</span>`;
    /* O aviso da transcrição em curso ganha do resto enquanto ela corre: é a
       única informação aqui que muda o que sai do documento. */
    else if (transcrevendoPct != null) {
      st.innerHTML = `<span class="err">${t('saidaSemFala', transcrevendoPct.toFixed(0))}</span>`;
      /* GUARDA O TEXTO QUE DEIXOU, e não só um "1".
         Sem marca nenhuma, o aviso ficava na tela depois de a transcrição
         terminar — dizendo "está em 100%, vai sair sem a fala" justamente
         quando a fala inteira já estava lá, porque a regra de baixo só escreve
         em campo vazio e o campo tinha o aviso.
         Com uma marca cega (`= '1'`), o conserto virou outro defeito: a volta
         apagava o campo INTEIRO, fosse o aviso ou não. Esta linha tem uns vinte
         donos, e o último escreve por cima. Quem perdia era quem tinha acabado
         de clicar: numa máquina ocupada, a transcrição terminava DEPOIS do
         clique em "usar a fala como anotação", e a resposta desse clique
         sumia — a pessoa fica sem saber se funcionou. Reprovou duas regressões
         seguidas, e as duas vezes tinha razão.
         Guardando o texto, dá para perguntar na volta se o que está na tela
         ainda é nosso. */
      st.dataset.aviso = st.textContent;
    }
    else if (st.dataset.aviso != null) {
      const nosso = st.dataset.aviso;
      delete st.dataset.aviso;
      /* Só substitui o que ainda é o nosso aviso. Se outro dono escreveu no
         meio, o recado dele fica: ele é mais novo, e é a resposta a um clique
         que alguém deu. */
      if (!st.textContent.trim() || st.textContent === nosso)
        st.innerHTML = `<span class="muted">${t('saidaPronta', keep)}</span>`;
    }
    /* Só preenche quando está vazio: o resultado de uma geração ("saiu o PDF
       com 12 telas") mora aqui, e sobrescrevê-lo apagaria a resposta que a
       pessoa acabou de receber. */
    else if (!st.textContent.trim()) st.innerHTML = `<span class="muted">${t('saidaPronta', keep)}</span>`;
  }

  /** Devolve `true` quando NÃO dá para seguir, e nesse caso já explicou por quê.
   *  A leitura no chamador fica `if (semQuadros()) return;` — o mesmo tamanho
   *  do `return` mudo que havia antes, com a diferença de que este fala. */
  function semQuadros(onde){
    if (frames.filter(f => f.keep).length) return false;
    const el = $(onde || 'pdfStatus');
    if (el) el.innerHTML = `<span class="err">${t('saidaSemQuadros')}</span>`;
    return true;
  }

  /* Quem mexeu no resultado manda. Sem esta marca, a próxima repintura do
     placar devolveria "Falhou" por cima de quem acabou de escolher "Passou". */
  if ($('evRes')) $('evRes').addEventListener('change', (e) => { e.target.dataset.mao = '1'; });

  function counts(){
    passos();
    const keep = frames.filter(f => f.keep);
    $('nKeep').textContent = keep.length;
    $('nOff').textContent = frames.length - keep.length;
    /* Os erros contados aqui, da MESMA lista de quem fica: um quadro descartado
       não é um erro que sobrou — ele não vai para o documento. */
    const erros = keep.filter(f => f.tipo === 'defeito').length;
    $('nErros').textContent = erros;
    $('tagErros').classList.toggle('hide', erros === 0);
    /* ---- E O RESULTADO DO DOCUMENTO PASSA A SUGERIR "FALHOU" ----
       O campo Passou/Falhou/Bloqueado já existia, e é do documento inteiro. Um
       documento que traz três telas marcadas como defeito e diz "— não
       informado" no resultado é a ferramenta se contradizendo na primeira
       página.
       SUGERE, e não decide: `dataset.mao` guarda quem escolheu à mão, e a
       partir daí a escolha é dela. Quem assina uma evidência é quem responde
       por ela — inclusive para dizer que, apesar do erro, o caso passou. */
    const res = $('evRes');
    if (res && erros > 0 && !res.dataset.mao && !res.value) res.value = 'nok';
    const bytes = keep.reduce((s, f) => s + pesoDe(f.img), 0) * razaoArquivo + 40000;
    $('size').textContent = (bytes/1048576).toFixed(1);
    /* O HTML pesa OUTRO número, e ele é derivado deste — nunca contado à parte:
       o mesmo JPEG, em base64, que são quatro bytes de texto para cada três de
       binário. O aviso só acende perto do limite de anexo de e-mail, que é onde
       a diferença deixa de ser curiosidade e vira o e-mail voltando. */
    const pHtml = $('htmlPeso');
    if (pHtml) {
      const mb = bytes * (4 / 3) / 1048576;
      const grande = keep.length > 0 && mb >= 8;
      pHtml.classList.toggle('hide', !grande);
      pHtml.textContent = grande ? t('htmlPeso', mb.toFixed(1)) : '';
    }
    medirRazaoArquivo(keep[0]);
    pintarSaidas();
    // o botão da fala só faz sentido com transcrição marcada no tempo
    $('falaNota').disabled = !keep.length || !parseTranscript($('tr').value).cues.length;
    if ($('vozCmd')) $('vozCmd').disabled = !frames.length || !parseTranscript($('tr').value).cues.length;
    if (typeof pintarRevisar === 'function') pintarRevisar();
    if (typeof pintarNovoFluxo === 'function') pintarNovoFluxo();
    pintarClipeRow();
    if (typeof pintarSubpassos === 'function') pintarSubpassos();
    pintarCapitulos();
    if (frames.length) buildPrompt();
  }

  /* O resumo das tarefas. Ele existe por um motivo só: o tempo por tarefa é a
     única métrica que a pesquisa de usabilidade pede e que dá para tirar sem
     inventar nada — as horas de relógio já estão lá. Vê-lo na tela, antes de
     exportar, é o que permite perceber que uma fronteira ficou no quadro errado
     enquanto ainda é barato mover. */
  function pintarCapitulos(){
    const el = $('capMsg'); if (!el) return;
    const caps = capitulos();
    el.classList.toggle('hide', !caps.length);
    /* O botão de separar em documentos só existe quando há o que separar. Um
       botão que responde "marque onde começa cada tarefa" é uma pergunta feita
       tarde demais — a resposta certa é ele não estar ali. */
    if ($('capPacote')) $('capPacote').classList.toggle('hide', caps.length < 2);
    if (!caps.length) return;
    el.innerHTML = t('capResumo', caps.length) + ' ' +
      caps.map(c => `<b>${esc(c.nome)}</b> ${fmt(c.fim - c.ini)}`).join('  ·  ');
  }

  /* ---- os subpassos da revisão ----
     Cada um diz em que pé está e leva ao seguinte. O estado é CALCULADO, não
     guardado: um "concluído" que a pessoa marca e que depois deixa de ser
     verdade — porque ela apagou os quadros — é pior que nenhum. O botão do fim
     só fecha e abre o próximo, que é o gesto, não a verdade. */
  /* O que a pessoa DECLARA, por subpasso. Só os índices 1 e 2 (os subpassos 2 e
     3) são consultados — ver o comentário dentro de `pintarSubpassos`.

     Declarado AQUI, acima de quem usa, e não junto do botão que o escreve: o
     `esqueceuOQueGerou` roda na montagem da página, antes daquele trecho, e um
     `const` ainda não inicializado não é "indefinido" — ele ESTOURA, e até o
     `typeof` estoura. Um guarda que parecia defensivo teria derrubado o script
     inteiro na primeira carga. */
  const sbDito = [false, false, false, false];
  /* B84 (16) — "capturada" não é "conferida". O subpasso 1 acendia verde só
     por existir quadro mantido, e a tela dizia "conferido" sobre telas que
     ninguém olhou. Agora ele acende quando a revisão tela por tela chega ao fim
     ou quando a pessoa diz "Conferi". */
  let revisaoFeita = false;

  function pintarSubpassos(){
    if (!$('sb1')) return;
    const keep = frames.filter(f => f.keep);
    const cues = parseTranscript($('tr').value).cues;
    const ev = (typeof evDados === 'function') ? evDados() : { algum:false, linhas:[] };
    const n3 = ev.digitado || 0;
    const conferiu = keep.length > 0 && (sbDito[0] || revisaoFeita);
    const est = [
      keep.length ? t(conferiu ? 'sbE1c' : 'sbE1', keep.length) : t('sbE1v'),
      cues.length ? t('sbE2', cues.length) : ($('tr').value.trim() ? t('sbE2t') : t('sbE2v')),
      n3 ? t(n3 === 1 ? 'sbE3u' : 'sbE3', n3) : t('sbE3v'),
      baixouAlgo ? t('sbE4') : t('sbE4v')
    ];
    /* ---- verde por cálculo OU por declaração ----

       O estado nasceu calculado, e por um bom motivo: um "concluído" que a
       pessoa marca e que depois deixa de ser verdade — porque ela apagou os
       quadros — é pior que nenhum.

       Mas dois dos quatro subpassos podem estar legitimamente VAZIOS. Uma
       gravação sem fala não tem transcrição; um cenário genérico não tem
       identificação para preencher. Neles o cálculo respondia "não feito" para
       sempre, e apertar "Pronto — ir para gerar" fechava o bloco deixando a
       bolinha cinza — a tela dizendo que faltava coisa numa etapa que não tinha
       o que fazer.

       Então: nos subpassos 2 e 3, apertar Pronto também vale. Nos subpassos 1 e
       4 não vale, e isso não é inconsistência — é a mesma regra. "Zero quadros"
       e "nada gerado" não são estados legítimos de um passo concluído, são
       trabalho que falta; declarar o contrário seria a bolinha mentindo.

       E a declaração é apagada junto com os quadros (`esqueceuOQueGerou`), pelo
       motivo do primeiro parágrafo. */
    const feito = [conferiu,
                   cues.length > 0 || !!$('tr').value.trim() || sbDito[1],
                   n3 > 0 || sbDito[2],
                   baixouAlgo];
    est.forEach((txt, i) => {
      const el = $('sbEst' + (i + 1)); if (el) el.textContent = txt;
      const d = $('sb' + (i + 1)); if (d) d.classList.toggle('feito', feito[i]);
    });
    /* B84 (4) — o "Pronto" do subpasso 1 leva a baixar. A fala e a
       identificação são complementos opcionais; conduzir até elas era um desvio
       entre a conferência e o PDF. Nos cenários com identificação (evidência,
       sessão de usabilidade) ela faz parte do documento, e o caminho antigo
       continua. */
    try { pintarAntesDeGerar(); } catch (e) {}
    const ok1 = document.querySelector('.sbOk[data-sb="1"]');
    if (ok1) ok1.textContent = t(sbOk1Direto() ? 'sbOk1b' : 'sbOk1');
  }
  /* B103 — A REVISÃO ANTES DE GERAR. Cada item conta o que falta e leva até
     onde se resolve. Nada aqui bloqueia o botão de gerar. */
  /* B109 — TEMA ESCURO. A leitura do texto (OCR) erra mais em letra clara
     sobre fundo escuro, e o Fiori tem tema escuro. A assinatura de cada tela
     (32×18) já diz o brilho médio, sem custo. Escura = brilho mediano < 80. */
  function telasEscuras(kept){
    const br = kept.filter(f => f.sig && f.sig.length).map(f => {
      let soma = 0; for (let i = 0; i < f.sig.length; i += 3) soma += 0.299 * f.sig[i] + 0.587 * f.sig[i + 1] + 0.114 * f.sig[i + 2];
      return soma / (f.sig.length / 3);
    }).sort((a, b) => a - b);
    return br.length > 0 && br[Math.floor(br.length / 2)] < 80;
  }
  function pintarOcrEscuro(kept){
    const p = $('ocrEscuro'); if (!p) return;
    p.classList.toggle('hide', !telasEscuras(kept || frames.filter(f => f.keep)));
  }
  window.__telasEscuras = () => telasEscuras(frames.filter(f => f.keep));

  function pintarAntesDeGerar(){
    const cx = $('antesGerar'); if (!cx) return;
    const kept = frames.filter(f => f.keep);
    if (!kept.length || liveOn) { cx.classList.add('hide'); return; }
    const itens = [];
    let passos = []; try { passos = listaDePassos(); } catch (e) {}
    const m = (typeof MODELOS !== 'undefined' && $('modelo')) ? (MODELOS[$('modelo').value] || {}) : {};
    const querNota = ['tutorial', 'evidencia', 'usabilidade'].includes($('modelo') ? $('modelo').value : '');
    const semNota = passos.filter(p => !(p.quadros[0].nota || '').trim()).length;
    if (querNota && semNota) itens.push({ txt: t('agSemNota', semNota), ir: () => { const b = $('revisar'); if (b) b.click(); } });
    const errSem = kept.filter(f => f.tipo === 'defeito' && !(f.nota || '').trim()).length;
    if (errSem) itens.push({ txt: t('agErroSemNota', errSem), ir: () => { const b = $('revisar'); if (b) b.click(); } });
    /* B106 — ROTEIRO × GRAVAÇÃO. Com roteiro colado, o que ficou sem tela e o
       que foi gravado fora dele. Compara pelo título (o roteiro é o título). */
    if (typeof roteiro !== 'undefined' && roteiro.length) {
      const norm = x => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const titulos = new Set(passos.map(p => norm(p.quadros[0].nota)));
      const falta = roteiro.filter(r => !titulos.has(norm(r)));
      if (falta.length) itens.push({ txt: t('agRotFalta', falta.length, falta[0]), ir: () => irPara('thumbs', true) });
      const doRot = new Set(roteiro.map(norm));
      const fora = passos.filter(p => { const n2 = norm(p.quadros[0].nota); return n2 && !doRot.has(n2); }).length;
      if (fora) itens.push({ txt: t('agRotFora', fora), ir: () => irPara('thumbs', true) });
    }
    try { pintarOcrEscuro(kept); } catch (e) {}
    const pErros = kept.filter(f => f.sugErro && f.tipo !== 'defeito');
    if (pErros.length) itens.push({ txt: t('agErroSug', pErros.length), ir: () => abrirLente(frames.indexOf(pErros[0])) });
    let sens = 0; try { sens = alvosSensiveis().total || 0; } catch (e) {}
    if (sens) itens.push({ txt: t('agSens', sens), ir: () => irPara('sensAviso', true) });
    let fax = 0; try { fax = planoDaFaxina().todos.length; } catch (e) {}
    if (fax) itens.push({ txt: t('agFaxina', fax), ir: () => irPara('barraConf', true) });
    let ev = null; try { ev = (typeof evDados === 'function') ? evDados() : null; } catch (e) {}
    // vazia = caso, sistema e quem executou em branco (o ambiente vem preenchido por padrão)
    if (m.ev && ev && !(ev.caso || ev.sistema || ev.quem)) itens.push({ txt: t('agEvId'), ir: () => { const d = $('sb3'); if (d) d.open = true; irPara('sb3', true); } });
    $('agTit').textContent = t('agH');
    const ul = $('agLista'); ul.innerHTML = '';
    if (!itens.length) {
      const li = document.createElement('li'); li.className = 'agOk'; li.textContent = t('agOk'); ul.appendChild(li);
    } else itens.forEach(it => {
      const li = document.createElement('li');
      const sp = document.createElement('span'); sp.textContent = it.txt; li.appendChild(sp);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost sm'; b.textContent = t('agVer');
      b.onclick = it.ir; li.appendChild(b); ul.appendChild(li);
    });
    cx.classList.toggle('agTudoCerto', !itens.length);
    cx.classList.remove('hide');
  }
  function sbOk1Direto(){
    const m = (typeof MODELOS !== 'undefined' && $('modelo')) ? MODELOS[$('modelo').value] : null;
    return !(m && m.ev);
  }
  /* A ÚNICA das quatro bolinhas que é guardada, e não calculada — porque "esta
     pessoa já baixou alguma coisa" não dá para deduzir olhando a tela. Por ser
     guardada, ela precisa ser apagada à mão quando os quadros somem: uma
     bolinha verde dizendo "documento gerado" em cima de um documento que não
     existe mais é pior que bolinha nenhuma. */
  let baixouAlgo = false;
  /* SAIU UM DOCUMENTO. Uma função e não uma atribuição, porque três coisas
     dependem deste instante e elas estavam em lugares diferentes: a bolinha 4
     do passo 3, a medição, e agora o espelho no disco, que existe até aqui e
     não além.

     Escrevendo isto encontrei um defeito velho: o PDF — a saída principal —
     nunca acendia a bolinha 4. `baixarBlob` acendia, o Jira acendia, o Google
     Docs acendia, e o `#go` chamava `doc.save()` direto do jsPDF, que não passa
     por porta nenhuma. Quem gerava o PDF via o passo 3 dizer que nada tinha
     sido gerado. */
  /* ---- AS TRES ETAPAS, DERIVADAS ----

     Nao ha variavel de etapa. A etapa e uma LEITURA do que ja existe: nao ha
     quadro nenhum, entao a pessoa esta na entrada; ha quadros e nada saiu,
     entao ela esta conferindo; saiu documento, entao ela esta em baixar.

     Isto e o contrario de um controlador com estado proprio, e a diferenca
     aparece no unico dia que importa: quando a pessoa apaga todos os quadros. A
     barra volta sozinha para a entrada, porque a resposta nunca esteve guardada
     em lugar nenhum para ficar velha. */
  function etapaAtual(){
    if (baixouAlgo) return 3;
    if (frames.some(f => f.keep) && (revisaoFeita || sbDito[0])) return 3;
    return frames.length ? 2 : 1;
  }
  /* A ETAPA ANTERIOR, para saber quando houve TRAVESSIA.

     Ela existe para uma coisa só: a barra mudava e a pagina ficava onde estava.
     Quem terminava de extrair as telas via o "2 Conferir" acender la em cima e
     continuava olhando para o cartao da entrada — a barra virou um letreiro
     informando sobre uma etapa que ninguem levou a pessoa ate. */
  let etapaAnterior = null;
  function pintarEtapas(){
    const nav = $('etapas'); if (!nav) return;
    const atual = etapaAtual();
    /* "Feita" nao e "visitada": e ter produzido o que aquela etapa produz. A
       entrada produz material; conferir e baixar so terminam quando um
       documento sai. Marcar como feita uma etapa por onde a pessoa passou seria
       a bolinha mentindo, que e a mesma regra dos subpassos. */
    /* B90: conferir termina quando alguém confere (revisão até o fim ou o
       "Conferi"), e não só quando o documento sai — como no mock. */
    const conferiu = frames.some(f => f.keep) && (revisaoFeita || sbDito[0]);
    const feita = { 1: frames.length > 0, 2: baixouAlgo || conferiu, 3: baixouAlgo };
    /* BLOQUEADA sai do `inert` do cartao, e nao de uma regra escrita de novo
       aqui. `passos()` ja decidiu quem pode ser tocado; a barra le a decisao
       dele. Duas regras para "da para agir nesta etapa?" e o jeito de um dia a
       barra dizer que da e o cartao recusar. */
    const bloqueada = (n) => {
      const c = $(CARTAO_DA_ETAPA[n - 1]);
      return !!(c && c.hasAttribute('inert'));
    };
    /* COM ATENCAO: ha o que agir, e o que agir esta escrito na frase de baixo.
       Hoje so a etapa de conferir tem esse sinal — telas repetidas ou sem fala,
       que e a mesma conta do botao de faxina. Nao invento um segundo calculo:
       se `planoDaFaxina` mudar, a barra muda junto. */
    /* B90: a limpeza virou SUGESTÃO (B85, item 5); um "!" na barra e "remover
       N telas" como próxima ação a tratavam como pendência. Fica desligado. */
    const atencao = () => false;
    nav.querySelectorAll('.etapa').forEach(b => {
      const n = +b.dataset.etapa;
      const trancada = bloqueada(n);
      /* CONCLUÍDA GANHA DE COM ATENÇÃO. Depois que o documento saiu, cutucar
         sobre telas repetidas é discutir uma decisão que a pessoa já tomou —
         ela olhou, escolheu manter, e baixou. Antes de baixar, o aviso é ajuda;
         depois, é segunda opinião não pedida. */
      const atenta = !trancada && !feita[n] && atencao(n);
      b.classList.toggle('feita', !!feita[n] && !atenta);
      b.classList.toggle('atencao', atenta);
      if (trancada) b.setAttribute('aria-disabled', 'true');
      else b.removeAttribute('aria-disabled');
      if (n === atual) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
      /* O numero entra no rotulo acessivel porque ele esta na tela: quem
         controla por voz diz "clicar em 2 Conferir", e um nome que nao contem
         o que se ve nao atende. E "feita" entra por PALAVRA — o visto verde
         some para quem nao o distingue. */
      /* O ESTADO ENTRA POR PALAVRA. O visto verde, o "!" ambar e o cinza da
         bloqueada somem para quem nao distingue cor — e "bloqueada" e a unica
         informacao que explica por que o clique nao levou a lugar nenhum. */
      const est = trancada ? t('etBloqueada')
                : atenta   ? t('etAtencao')
                : feita[n] ? t('etFeita')
                : n === atual ? t('etAtual') : '';
      b.setAttribute('aria-label',
        n + '. ' + t('et' + n) + (est ? ' \u2014 ' + est : ''));
    });
    /* A frase do celular. `de 3` sai da contagem de botoes, e nao de um 3
       escrito a mao: o dia em que existir uma quarta etapa, ela conta sozinha. */
    const curta = $('etapaCurta');
    if (curta) curta.textContent =
      t('etapaDe', atual, nav.querySelectorAll('.etapa').length) + ' \u00b7 ' + t('et' + atual);
    /* ---- A TRAVESSIA ----

       SO PARA FRENTE, e nunca durante a captura. As duas restricoes sao o que
       separa "a pagina te acompanha" de "a pagina te arranca de onde voce
       estava":

       - PARA TRAS nao leva. Descartar o ultimo quadro devolve a barra para a
         entrada, e rolar a pagina para cima nesse instante puniria a pessoa por
         ter apagado alguma coisa.
       - DURANTE A GRAVACAO nao leva. Os quadros entram um a um; a primeira
         chegada cruzaria a fronteira 1 -> 2 e a tela saltaria no meio da
         gravacao, justamente quando quem grava esta olhando para outra janela.

       E na PRIMEIRA pintura nao leva, porque `etapaAnterior` nasce nulo: abrir
       a pagina nao e travessia. */
    if (etapaAnterior !== null && atual > etapaAnterior && !liveOn && !emCauda) {
      levarAEtapa(atual);
    }
    etapaAnterior = atual;
  }
  /* A ALTURA DO CABECALHO, medida e nao chutada.
   *
   * A barra das etapas gruda logo abaixo do `header.topo`, que tambem e
   * `sticky`. Cravar um `top: 78px` daria certo em portugues a 1440 e erraria
   * no alemao a 900, onde o menu quebra em duas linhas. E erraria de novo no
   * dia em que alguem acrescentar um item ao menu.
   *
   * `ResizeObserver` e nao `resize`: o cabecalho muda de altura sem a janela
   * mudar de tamanho — trocar de idioma reescreve o menu, e no alemão ele
   * quebra em duas linhas. */
  function medirTopo(){
    const alto = (el) => (el ? Math.round(el.getBoundingClientRect().height) : 0);
    const r = document.documentElement.style;
    r.setProperty('--altTopo',   alto(document.querySelector('header.topo')) + 'px');
    /* A altura da propria barra entra no `scroll-padding`, e ela muda: a frase
       da proxima acao quebra em duas linhas quando o texto e longo, e no celular
       ganha a linha do "Etapa 2 de 3". */
    r.setProperty('--altEtapas', alto($('etapasFixa')) + 'px');
  }
  medirTopo();
  try {
    if (window.ResizeObserver) {
      const ob = new ResizeObserver(medirTopo);
      const h = document.querySelector('header.topo'); if (h) ob.observe(h);
      const e = $('etapasFixa'); if (e) ob.observe(e);
    }
  } catch (e) {}
  window.addEventListener('resize', medirTopo);

  const CARTAO_DA_ETAPA = ['cardVideo', 'prevCard', 'cardBaixar'];
  function levarAEtapa(n){
    const alvo = $(CARTAO_DA_ETAPA[n - 1]); if (!alvo) return;
    const suave = !(window.matchMedia &&
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    alvo.scrollIntoView({ block: 'start', behavior: suave ? 'smooth' : 'auto' });
    /* O FOCO SO VAI SE NINGUEM ESTIVER ESCREVENDO. Rolar a pagina de quem
       digita ja e limite; tirar o cursor do campo no meio de uma frase seria
       perder texto na cara da pessoa. A rolagem acontece de qualquer jeito —
       ela e reversivel com um gesto, o foco perdido nao e. */
    const escrevendo = document.activeElement &&
      /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (escrevendo) return;
    const h = alvo.querySelector('h2');
    if (h) h.focus({ preventScroll: true });
  }
  /* A frase da proxima acao.

     A GUARDA DO `textContent` NAO E OTIMIZACAO. O paragrafo e `role="status"`,
     e `passos()` roda a cada carga de video, cada quadro descartado, cada tecla
     na transcricao. Reescrever o mesmo texto faz o leitor de tela repetir a
     frase inteira toda vez — a diferenca entre uma dica e um papagaio. */
  function pintarProxAcao(){
    const el = $('proxTxt'); if (!el) return;
    const rot = $('proxRot');
    if (rot && rot.textContent !== t('proxRotulo') + ':') rot.textContent = t('proxRotulo') + ':';
    let txt;
    if (liveOn)               txt = t('proxGravando');
    else if (baixouAlgo)      txt = t('proxFim');
    else if (frames.length) {
      /* B90: a próxima ação é conferir e baixar. A limpeza é sugestão, e mora
         no resumo — não é mais a "próxima ação". */
      const kept = frames.filter(f => f.keep).length;
      txt = ((revisaoFeita || sbDito[0]) && kept) ? t('proxConferido') : t('proxTelas', kept);
    }
    else if (modoAtual() === 'arquivo') txt = t('proxVideo', t('autoBtn'));
    else                      txt = t('proxNada');
    if (el.textContent !== txt) el.textContent = txt;
  }
  /* O clique da barra e amarrado UMA vez, e nao a cada pintura: `pintarEtapas`
     roda dezenas de vezes por sessao, e reamarrar `onclick` a cada uma seria
     trocar o mesmo manipulador por ele mesmo para sempre. */
  if ($('etapas')) $('etapas').onclick = (e) => {
    const b = e.target.closest('.etapa'); if (!b) return;
    /* Bloqueada nao leva a lugar nenhum — nao ha nada la. Ela continua no
       caminho do teclado de proposito (`aria-disabled`, e nao `disabled`), para
       quem tabula saber que a etapa existe e por que ainda nao da. */
    if (b.getAttribute('aria-disabled') === 'true') return;
    const alvo = $(b.dataset.alvo); if (!alvo) return;
    const suave = !(window.matchMedia &&
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    alvo.scrollIntoView({ block: 'start', behavior: suave ? 'smooth' : 'auto' });
    /* O foco vai para o cabecalho, e nao para o cartao: um `<div>` focado nao
       e anunciado por nada. `preventScroll` porque a rolagem ja aconteceu, com
       a animacao que a pessoa pediu. */
    const h = alvo.querySelector('h2');
    if (h) h.focus({ preventScroll: true });
  };

  function registrarSaida(){
    baixouAlgo = true;
    espelhoEntregue();
    if (typeof pintarSubpassos === 'function') setTimeout(pintarSubpassos, 0);
    /* E A BARRA DAS ETAPAS. Este e o unico instante em que a pessoa passa para
       a etapa 3, e ele nao chama `passos()` — que e onde a barra repinta. Sem
       esta linha, baixar o documento deixava a barra dizendo "voce esta
       conferindo" para sempre, e a unica coisa que a moveria seria mexer nos
       quadros depois. Quem pegou foi `etapas.mjs`, no bloco [6]. */
    if (typeof pintarEtapas === 'function') setTimeout(() => {
      pintarEtapas(); pintarProxAcao();
    }, 0);
  }
  function esqueceuOQueGerou(){
    baixouAlgo = false;
    /* Pelo mesmo motivo da linha de cima, e na direcao contraria: apagar os
       quadros desfaz o "baixado", e a barra tem que voltar junto. */
    if (typeof pintarEtapas === 'function') setTimeout(() => {
      pintarEtapas(); pintarProxAcao();
    }, 0);
    /* O que a pessoa declarou vale para ESTE material. Sumindo os quadros,
       some a declaração junto — senão a bolinha verde de "identificação
       preenchida" sobreviveria a um documento que não existe mais, que é
       exatamente o defeito que o cálculo existia para evitar. */
    sbDito.fill(false);
    revisaoFeita = false;
    const st = $('pdfStatus'); if (st) st.textContent = '';
  }

  document.querySelectorAll('.sbOk').forEach(b2 => {
    b2.onclick = () => {
      const n = +b2.dataset.sb;
      sbDito[n - 1] = true;
      if (n === 1) { pintarResumoRev(); pintarEtapas(); pintarProxAcao(); }
      const eu = $('sb' + n);
      const prox = (n === 1 && sbOk1Direto()) ? $('sb4') : $('sb' + (n + 1));
      if (eu) eu.open = false;
      if (prox) { prox.open = true; irPara(prox.id, true); }
      /* O quarto não tem "próximo" dentro do cartão: o que vem depois dele é o
         cartão 4, o prompt para a IA. Sem esta linha o caminho conduzia até o
         penúltimo passo e largava no último — o que é pior do que não conduzir,
         porque ensina a esperar uma mão que não vem. */
      else if (n === 4) irPara('promptCard', true);
      pintarSubpassos();
    };
  });

  $('clipeApagar').onclick = () => {
    const n = clipesDescartar();
    if (!n) return;
    clipesDescartadosEm = dataHora(Date.now());
    $('clipeMsg').innerHTML = `<span class="ok">${t('clipeDescartou', n)}</span>`;
    render();
    buildPrompt();
  };

