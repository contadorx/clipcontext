  /* ================= modelo de saída =================
     O produto tem mais de um caso de uso, e cada um quer um documento diferente.
     Antes isso estava espalhado: o layout num seletor, o objetivo do prompt em
     outro, os dados da evidência num terceiro — e a pessoa tinha que adivinhar a
     combinação. Agora é uma escolha só, no começo do cartão, e ela acerta os
     quatro, inclusive o prefixo do nome do arquivo, que é a primeira coisa que
     alguém vê quando aquilo chega anexado num chamado. */
  const MODELOS = {
    ia:        { layout:'auto', ev:false, goal:'resumo',    prefixo:'analise',       dica:'mIaH'  },
    evidencia: { layout:'full', ev:true,  goal:'evidencia', prefixo:'evidencia',     dica:'mEvH'  },
    tutorial:  { layout:'full', ev:false, goal:'passos',    prefixo:'passo-a-passo', dica:'mTutH' },
    ata:       { layout:'grid', ev:false, goal:'ata',       prefixo:'ata',           dica:'mAtaH' },
    /* Sessão de pesquisa: layout cheio (a tela do participante é o dado),
       identificação própria e um objetivo de prompt que não existe nos outros —
       relatório de sessão não é ata nem evidência. */
    usabilidade:{ layout:'full', ev:true,  goal:'sessao',    prefixo:'sessao',        dica:'mUxH' },
    /* "Outro" é o genérico com outro nome, e isso é a coisa toda.

       Ele se comporta exatamente como o `ia` — sequência com a fala, sem
       cabeçalho de nenhum ofício — porque é o único formato que não promete o
       que não sabe. O que muda é a HONESTIDADE da escolha: quem tem um sexto
       caso de uso escolhia o que menos incomodava e recebia um documento com
       cara de outra coisa. Agora ele diz "não é nenhum destes" e recebe o
       formato neutro, sabendo que é neutro.

       O prefixo do arquivo é 'documento' e não 'analise': quem escolheu Outro
       não fez uma análise. */
    outro:     { layout:'full',   /* B142: duas por página, e não a grade miúda */ ev:false, goal:'resumo',    prefixo:'documento',     dica:'mOutroH' }
  };
  const modeloAtual = () => MODELOS[$('modelo').value] || MODELOS.ia;

  /* ---- como se chama uma unidade do documento ----

     "Passo" cabe numa evidência de teste e num passo a passo. Numa ata de
     reunião não: ali o que existe é um MOMENTO, e chamar de passo faz o
     documento parecer outra coisa. No contexto para IA é um TRECHO.

     O rótulo segue o modelo de saída por padrão, e a pessoa pode trocar — há
     empresa que chama de "evidência", de "etapa" ou de "print", e brigar com o
     vocabulário de quem usa é uma briga que não se ganha. O campo fica ao lado
     do modelo, e trocar repinta as miniaturas e todos os documentos.

     Trocado à mão, o valor não é mais reescrito ao trocar de modelo — senão a
     escolha de alguém seria apagada pela primeira mexida num select. */
  const ROTULO_PADRAO = { ia:'unIa', outro:'unPasso',  /* B137: o genérico é "só as telas": passos */ evidencia:'unPasso', tutorial:'unPasso', ata:'unMomento',
                          usabilidade:'unMomento' };
  let rotuloManual = null;

  function rotuloUnidade(){
    if (rotuloManual) return rotuloManual;
    return t(ROTULO_PADRAO[$('modelo').value] || 'unPasso');
  }
  /* Substitui o "Passo" de stepN pelo rótulo em vigor. Uma função só, para os
     dezoito lugares que numeram um quadro contarem a mesma história. */
  const passoN = n => rotuloUnidade() + ' ' + n;

  /* ================= O PASSO COM VÁRIAS TELAS =================

     O QUE ESTAVA ERRADO. Um quadro era um passo. Isso não é como teste
     funciona: "preencher o cabeçalho do pedido" precisa de três telas, e a
     pessoa tinha que escolher entre dois erros — marcar três quadros, e uma
     ação virar "Passo 5, Passo 6, Passo 7", cada um pedindo um título que ela
     não tem; ou marcar um, e perder duas telas de prova.

     O NÍVEL NOVO NÃO TEM PALAVRA NOVA. O rótulo que já existe — Passo, Momento,
     Trecho, ou o que a empresa chamar — é o do nível de CIMA. O que entra por
     baixo são as telas daquele passo, e telas de um passo não precisam de
     substantivo próprio: no documento sai um título e N imagens. Nada de
     "sub-passo 3.1" em cinco idiomas vezes seis cenários.

     A BANDEIRA É `junto`, E NÃO `novoPasso`. A diferença decide a
     compatibilidade: sem bandeira nenhuma, cada quadro é um passo — que é
     exatamente o comportamento de hoje e exatamente o que está guardado em
     todo `.json` já gerado. Um documento reaberto de antes volta certo sem
     nenhuma conversão, porque a ausência da bandeira já quer dizer a coisa
     certa. A bandeira inversa obrigaria a marcar 100% dos quadros existentes.

     E A LISTA DE PASSOS É DERIVADA, nunca guardada. Guardar a lista ao lado
     dos quadros seria a segunda lista à mão que já custou caro a este projeto:
     descartar um quadro, mover, colar, reabrir e juntar arquivos teriam que
     lembrar de mexer nas duas. Aqui o passo é o que se LÊ da sequência. */
  function listaDePassos(){
    const kept = frames.filter(f => f.keep);
    const out = [];
    kept.forEach((f, i) => {
      /* O primeiro quadro mantido abre um passo mesmo marcado como `junto`:
         não há anterior a que se juntar, e um passo zero não existe. */
      if (!out.length || !f.junto) out.push({ n: out.length + 1, quadros: [f], i });
      else out[out.length - 1].quadros.push(f);
    });
    return out;
  }

  /* O número do passo a que um quadro pertence. É por aqui que os dez
     formatos de saída contam a MESMA história: enquanto todos liam `i + 1` do
     índice na lista, um documento agrupado e uma planilha plana diriam números
     diferentes para a mesma tela — e uma evidência que se contradiz entre dois
     arquivos do mesmo pacote não vale nada. */
  function numeroDoQuadro(f){
    for (const p of listaDePassos()) if (p.quadros.includes(f)) return p.n;
    return 0;
  }
  /* A primeira tela de um passo é a que carrega o título; as outras são telas
     dele. Uma pergunta só, para a grade e para os dez renderizadores. */
  const abrePasso = f => { const p = listaDePassos().find(p => p.quadros.includes(f)); return !!p && p.quadros[0] === f; };

  /* O TÍTULO É DO PASSO, e mora no primeiro quadro dele — e não numa terceira
     estrutura. A anotação dos demais quadros continua existindo e vira legenda
     da imagem, que é o que ela já era: uma frase sobre aquela tela. */
  const tituloDoPasso = p => (p.quadros[0].nota || '').trim();

  /* ================= A IDENTIDADE DO DOCUMENTO =================

     O DEFEITO, visto num documento real de 68 páginas: o título era "Análise de
     vídeo" e o subtítulo era o nome do arquivo. "Análise de vídeo" é o nome que
     a MÁQUINA dá ao processo — não é o nome do artefato. Quem recebe por e-mail
     lê "Análise de vídeo — captura de tela" e não sabe do que se trata.

     A regra agora tem três degraus, e o terceiro é o que faltava:
       1. o caso de teste, se houver — é o que a pessoa procura na pasta depois;
       2. o nome do arquivo de vídeo, se ele existir e não for genérico;
       3. o NOME DO ARTEFATO mais a data — "Registro de tela — 19/08/2026".
          Um documento sempre pode dizer o que ele é e de quando ele é. */
  function tituloDoDoc(){
    const ev = evDados();
    if (ev.caso) return ev.caso;
    const arq = (fileName || '').replace(/\.[^.]+$/, '').trim();
    /* "captura de tela", "gravacao", "video": nomes que o sistema operacional
       inventa. Eles não dizem nada, e como TÍTULO enganam mais do que ajudam. */
    const generico = /^(captura|screen|grava|record|video|v[íi]deo|untitled|sem[- ]t[íi]tulo)/i;
    if (arq && arq.length > 3 && !generico.test(arq)) return arq;
    return t('pArtefato') + ' — ' + dataCurtaDoDoc();
  }
  /* A data do documento: a do início informado da gravação, quando houver — é
     ela que a evidência afirma —, e a de hoje quando não houver. */
  function dataCurtaDoDoc(){
    const ev = evDados();
    const d = ev.inicio != null ? new Date(ev.inicio) : new Date();
    try { return d.toLocaleDateString(LANG || 'pt', { day:'2-digit', month:'2-digit', year:'numeric' }); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }
  /* O subtítulo só existe quando há arquivo de verdade E ele não é o título.
     Repetir o título logo abaixo dele é ruído com cara de informação. */
  function subtituloDoDoc(){
    const arq = (fileName || '').trim();
    if (!arq) return '';
    /* Compara SEM a extensão: quando o título já saiu do nome do arquivo,
       "amostra" com "amostra.webm" logo abaixo é a mesma palavra duas vezes
       com um ponto no meio. */
    const semExt = arq.replace(/\.[^.]+$/, '');
    const tit = tituloDoDoc();
    return (arq === tit || semExt === tit) ? '' : arq;
  }

  /* ---- A FICHA TÉCNICA, UMA VEZ SÓ ----

     Ela estava escrita duas vezes — no PDF e no Word — e as duas cópias já
     tinham divergido: uma dizia `pFrames` ("Frames neste PDF") e a outra
     `wFrames`. Além de a palavra ser inglesa num documento que chama tudo de
     "Passo", ela é a mesma pergunta respondida por duas listas à mão.

     E LINHA SEM VALOR NÃO ENTRA. "Tamanho: nenhum arquivo guardado" é um campo
     cujo conteúdo é "isto não existe" — ele ocupa uma linha da identificação
     para não dizer nada, numa gravação ao vivo, que é o caso mais comum. */
  function fichaDoDoc(kept, dur, cues, plain){
    const linhas = [
      [t('pDur'), fmt(dur)],
      [t('pRes'), resolucao()],
      /* O rótulo em vigor, no plural: "119 passos", "119 momentos", "119
         trechos" — a mesma palavra que o corpo do documento usa. */
      [t('pQuadros', rotuloUnidade()), String(totalDePassosDe(kept))]
    ];
    if (fileSize) linhas.splice(2, 0, [t('pSize'), (fileSize / 1048576).toFixed(1) + ' MB']);
    linhas.push([t('pTr'), cues.length ? t('pTrCues', cues.length)
                                       : (plain ? t('pTrPlain') : t('pTrNone'))]);
    return linhas;
  }
  /* Quantos PASSOS, e não quantas imagens: com telas agrupadas os dois números
     são diferentes, e é o passo que o documento numera. */
  /* ================= A MARCA DO DOCUMENTO =================

     A pergunta é feita UMA vez, e os dez formatos leem a mesma resposta. Até o
     Build 68 ela tinha três níveis — grátis, Personal e Time — e cada nível
     destravava uma parte. No 69 o produto ficou inteiramente grátis, e sobrou
     uma regra só: o que a pessoa preencher, sai.

       - nome e/ou logotipo do cliente → no alto de TODOS os formatos, e a
         nossa marca desce para o rodapé;
       - classificação (Interno, Confidencial, Restrito) → em toda página;
       - "Emitido por" → na identificação. Era o nome da conta pagante; agora
         é um campo que a pessoa escreve.

     A marca do cliente NUNCA substitui a nossa: ela ocupa o alto, e a nossa
     desce. O documento diz de quem ele é antes de dizer com o que foi feito. */
  function marcaDoDoc(){
    const nome = (marcaCliente.nome || '').trim();
    const img  = marcaCliente.img;
    const cls  = ($('docClass') && $('docClass').value) || '';
    return {
      temCliente: !!(nome || img),
      nome, img,
      /* A classificação sai em TODA página. Uma tarja de confidencialidade que
         só aparece na capa não protege nada: quem imprime uma folha do meio
         leva uma folha sem marca nenhuma. */
      classificacao: cls ? t('clsN' + cls) : '',
      /* Quem emite — uma equipe, uma empresa. Escrito pela pessoa, e por isso
         nunca um e-mail que a ferramenta tenha guardado. */
      emissor: ($('docEmissorCampo') && $('docEmissorCampo').value || '').trim().slice(0, 80)
    };
  }

  /* ---- A LINHA DO EMISSOR, DECIDIDA UMA VEZ ----
   *
   * A decisão "há emissor? então mostre" estava repetida em CINCO geradores —
   * zip, Markdown, PowerPoint, Word e PDF —, cada um na sua própria língua. E
   * no sexto, o HTML, ela simplesmente não estava: um cliente de Team que
   * exportasse HTML recebia o documento sem o campo que ele paga, e nada
   * reprovava, porque as réguas afirmavam sobre o TEXTO DA FONTE e não sobre o
   * arquivo gerado.
   *
   * Cinco cópias de uma decisão é o desenho que produz o sexto esquecimento.
   * O DADO passa a ser um só; o desenho continua de cada formato, porque uma
   * linha de tabela no Word e um item de lista no Markdown não são a mesma
   * coisa e não devem fingir que são. */
  const linhaEmissor = (m) => (m && m.emissor) ? [[t('docEmissor'), m.emissor]] : [];

  /* ---- O TIPO DO MOMENTO, DECIDIDO UMA VEZ ----
   *
   * O mapa `friccao/desistiu/elogiou/defeito -> palavra` estava escrito em
   * DOIS lugares (a miniatura da grade e a linha do documento), e ia para um
   * terceiro agora que o PDF, o Word e o PowerPoint também precisam dele.
   * Três cópias de um vocabulário é o desenho que produz a quarta divergindo.
   *
   * E o SELO é o mesmo dado dito com outra voz: no cabeçalho de um passo ele
   * entra em caixa alta, porque quem lê um documento de evidência lê os
   * cabeçalhos primeiro para achar o que interessa — e o que interessa, quase
   * sempre, é onde deu errado. */
  /* ---- O RESUMO DE ERROS ----
   *
   * "3 de 12 telas com defeito" na identificação do documento. Ele não
   * acrescenta prova — a prova são as telas —, ele poupa quem lê de contar.
   * Foi de plano pago até o Build 68; desde o 69 sai para todo mundo.
   *
   * Uma linha, e no mesmo lugar das outras: quem quiser tirar, tira daqui. */
  const linhaErros = (m) => {
    if (!m) return [];
    /* A LISTA VEM DA MESMA CONTA DE SEMPRE, e não de um argumento: cada gerador
       chama `frames.filter(f => f.keep)` com nomes diferentes, e receber a lista
       por parâmetro já produziu um `kept` que não existia no `montarHtml`.
       Perguntar aqui é uma resposta só para os seis. */
    const kept = frames.filter(f => f.keep);
    const n = kept.filter(f => f.tipo === 'defeito').length;
    return n ? [[t('docErros'), t('docErrosN', n, kept.length)]] : [];
  };

  const CHAVE_TIPO = { friccao: 'uxT1', desistiu: 'uxT2', elogiou: 'uxT3', defeito: 'uxT4' };
  const nomeDoTipo = (tipo) => tipo ? t(CHAVE_TIPO[tipo] || 'uxT0') : '';
  const seloDoTipo = (f) => (f && f.tipo) ? '   ·   ' + nomeDoTipo(f.tipo).toUpperCase() : '';

  function totalDePassosDe(kept){
    const r = reguaDePassos();
    return kept.filter(f => r.abre(f)).length || kept.length;
  }

  /* ================= O ROTEIRO QUE A PESSOA JÁ TEM =================

     Uma linha, um passo. Ele não é guardado dentro do documento nem some ao
     recarregar: fica em `sessionStorage`, como o vocabulário — é material de
     trabalho da sessão, não conteúdo da evidência.

     `roteiroPos` NÃO é um segundo lugar onde mora "em que passo estou". Ele é
     só quantos títulos já foram entregues; quem manda no número do passo
     continua sendo a lista derivada dos quadros. */
  const ROT_CHAVE = '__MARCA__.roteiro';
  let roteiro = [], roteiroPos = 0;

  /* B108: uma linha pode trazer o RESULTADO ESPERADO depois de uma tabulação
     (colado do Excel), de " => " ou de " | ". O título é o que vem antes; o
     esperado vai para o caso de teste. */
  const SEP_ESPERADO = /\t|\s=>\s|\s\|\s/;
  const linhaDoRoteiro = l => l.replace(/^\s*(?:passo\s*)?\d+[.)\-:\s]\s*/i, '');
  const lerRoteiro = txt => (txt || '').split(/\r?\n/)
    .map(l => linhaDoRoteiro(l).split(SEP_ESPERADO)[0].trim())
    .filter(l => l.length > 1).slice(0, 400);
  function esperadosDoRoteiro(txt){
    const m = new Map();
    (txt || '').split(/\r?\n/).forEach(l => {
      const partes = linhaDoRoteiro(l).split(SEP_ESPERADO);
      const tit = (partes[0] || '').trim(), esp = partes.slice(1).join(' ').replace(/\s+/g, ' ').trim();
      if (tit.length > 1 && esp) m.set(tit.toLowerCase().replace(/\s+/g, ' '), esp);
    });
    return m;
  }

  function pintarRoteiro(){
    const cx = $('roteiroConta'); if (!cx) return;
    cx.textContent = roteiro.length ? t('rotConta', roteiro.length) : '';
    if ($('roteiroTirar')) $('roteiroTirar').classList.toggle('hide', !roteiro.length);
    if ($('roteiroMsg')) $('roteiroMsg').textContent =
      roteiro.length ? t('rotPronto', roteiro.length) : t('rotDica');
    /* Um roteiro que acabou de entrar precisa da caixa na tela, mesmo num
       cenário que normalmente não a mostra: ver `pintarPartes`. */
    pintarPartes();
  }

  /* ---- QUAIS CENÁRIOS TÊM PASSOS PARA ROTEIRIZAR ----

     A pergunta do roteiro é "você já tem a lista de passos escrita?". Ela só
     tem resposta possível onde existe uma lista de passos: uma evidência de
     teste tem, um tutorial tem, uma sessão de usabilidade tem (o roteiro de
     tarefas). Uma ATA não tem — ninguém roteiriza uma reunião antes dela — e
     um contexto genérico para IA também não.

     Nesses dois a caixa era uma pergunta sem resposta, fixa no caminho de quem
     só queria apertar Gravar. Ela não sumiu do produto: aparece no instante em
     que o cenário passa a ser um que a usa. */
  const CENARIOS_COM_ROTEIRO = new Set(['evidencia', 'tutorial', 'usabilidade']);

  /* ---- AS PARTES DO PASSO 1, NUMERADAS PELO QUE ESTÁ NA TELA ----

     As letras eram digitadas no HTML: "a" no cenário, "b" no recuperar, "c" no
     roteiro. Com o recuperar fora da sequência e o roteiro aparecendo só às
     vezes, isso deixaria "a" e "c" na tela com um buraco no meio — e uma
     sequência com buraco manda procurar o que falta, que é o oposto do que
     esconder um bloco deveria conseguir.

     Aqui elas são escritas, na ordem em que os blocos estão e contando só os
     que estão visíveis. Um bloco a mais amanhã entra na conta sozinho. */
  function pintarPartes(){
    const cx = $('cardVideo'); if (!cx) return;
    const rot = $('roteiroBloco');
    if (rot) {
      const cen = $('modelo') ? $('modelo').value : '';
      /* O TEXTO DA PESSOA MANDA MAIS QUE O CENÁRIO. Quem colou uma lista e
         depois trocou o cenário veria a caixa — e o que ela escreveu dentro —
         desaparecer da tela. Esconder um bloco vazio é limpeza; esconder um
         bloco com o trabalho de alguém dentro é perda. */
      let temTexto = false;
      try { temTexto = roteiro.length > 0; } catch (e) {}
      if (!temTexto && $('roteiroTxt')) temTexto = !!$('roteiroTxt').value.trim();
      rot.classList.toggle('hide', !(temTexto || CENARIOS_COM_ROTEIRO.has(cen)));
    }
    /* Só os blocos que pedem letra, e só os que estão na tela. */
    let n = 0;
    cx.querySelectorAll('.cenario > .sbN, .cenario .row > .sbN').forEach(el => {
      const bloco = el.closest('.cenario');
      if (!bloco || bloco.classList.contains('hide') || bloco.offsetParent === null) {
        el.textContent = ''; return;
      }
      el.textContent = String.fromCharCode(97 + n++);
    });
  }

  /* O ROTEIRO COLADO QUE NINGUÉM MANDOU USAR.

     A caixa aceitava o texto e ficava com ele; sem o clique em "Usar este
     roteiro", `roteiro` continuava vazio. Quem colou a lista e apertou Gravar
     via a janelinha sem passo nenhum, os títulos não entravam no documento, e
     não havia erro em lugar nenhum para explicar — a lista estava ali, na
     tela, aparentemente aceita. Um campo preenchido que não vale nada é pior
     do que um campo ausente.

     Então o começo da gravação adota o que está escrito. Não é adivinhação:
     é o mesmo texto, lido pela mesma função, no único instante em que a
     resposta ainda serve para alguma coisa. */
  function garantirRoteiro(){
    const cx = $('roteiroTxt'); if (!cx) return;
    const escrito = (cx.value || '').trim();
    if (!escrito) return;
    if (roteiro.length && roteiro.join('\n') === lerRoteiro(escrito).join('\n')) return;
    /* Só adota o que ainda não virou passo: se já há quadros com título, mexer
       agora reescreveria trabalho feito. */
    if (roteiroPos > 0) return;
    roteiro = lerRoteiro(escrito);
    guardarRoteiro();
    pintarRoteiro();
  }

  function guardarRoteiro(){
    try {
      if (roteiro.length) sessionStorage.setItem(ROT_CHAVE, ($('roteiroTxt') && $('roteiroTxt').value.trim()) || roteiro.join('\n'));
      else sessionStorage.removeItem(ROT_CHAVE);
    } catch (e) {}
  }

  /* Entrega o próximo título ao quadro que acabou de abrir um passo. Só a ele:
     uma tela a mais do mesmo passo não consome linha do roteiro, senão os
     títulos andariam mais rápido que os passos e o documento sairia trocado —
     que é pior do que sair sem título. */
  function proximoTituloDoRoteiro(f){
    if (!f || !roteiro.length || f.nota) return;
    if (roteiroPos >= roteiro.length) return;
    f.nota = roteiro[roteiroPos++];
  }

  function pintarRotulo(){
    const el = $('unNome'); if (!el) return;
    if (document.activeElement !== el) el.value = rotuloUnidade();
    el.placeholder = t(ROTULO_PADRAO[$('modelo').value] || 'unPasso');
  }

  /* Cada modelo pede uma identificação diferente — e o "Contexto para IA" não
     pede nenhuma: o leitor é uma máquina, e caso de teste, chamado e resultado
     não significam nada para ela. Os campos são os mesmos; o que muda são os
     rótulos e quais aparecem. */
  const BLOCOS = {
    evidencia: { h:'evH',   sub:'evHsub',   caso:'evCaso',    sis:'evSis',   quem:'evQuem',
                 chamado:'evChamado', ini:'evIni',  res:true,  hash:true,  temIni:true, amb:true,
                 /* Só a evidência de teste pede condição. Numa ata ou numa
                    instrução de trabalho, "pré-condição" não quer dizer nada. */
                 cond:true },
    tutorial:  { h:'guiaH', sub:'guiaHsub', caso:'guiaTit',   sis:'guiaSis', quem:'guiaAutor',
                 chamado:'guiaVer',   ini:'evIni',  res:false, hash:false, temIni:false, amb:true, proc:true },
    ata:       { h:'ataH',  sub:'ataHsub',  caso:'ataAssunto',sis:'ataLocal',quem:'ataOrg',
                 chamado:'ataPart',   ini:'ataIni', res:false, hash:false, temIni:true },
    usabilidade:{ h:'uxH', sub:'uxHsub', caso:'uxEstudo', sis:'uxTarefa', quem:'uxModer',
                 chamado:'uxPart',    ini:'uxIni',  res:false, hash:false, temIni:true },
    ia:        null
  };
  const blocoAtual = () => BLOCOS[$('modelo').value] || null;

  function pintarBloco(){
    const b = blocoAtual();
    $('evBox').classList.toggle('hide', !b);
    if (!b) return;
    $('evBoxH').textContent   = t(b.h);
    $('evBoxSub').textContent = t(b.sub);
    $('lblCaso').textContent    = t(b.caso);
    $('lblSis').textContent     = t(b.sis);
    $('lblQuem').textContent    = t(b.quem);
    $('lblChamado').textContent = t(b.chamado);
    $('lblIni').textContent     = t(b.ini);
    $('cxRes').classList.toggle('hide', !b.res);
    $('cxCond').classList.toggle('hide', !b.cond);
    /* Escondido é o mesmo que não existir: trocar de cenário sem limpar deixaria
       a pré-condição de um teste dentro de uma ata, invisível na tela e visível
       no documento — que é a pior das duas. */
    if (!b.cond) { $('evPre').value = ''; $('evEsperado').value = ''; }
    $('cxAmb').classList.toggle('hide', !b.amb);
    if (!b.amb) $('evAmb').value = '';
    $('cxDono').classList.toggle('hide', !b.proc);
    $('cxValido').classList.toggle('hide', !b.proc);
    if (!b.proc) { $('evDono').value = ''; $('evValido').value = ''; }
    $('cxIni').classList.toggle('hide', !b.temIni);
    $('cxHash').classList.toggle('hide', !b.hash);
    // o resultado e o hash só existem na evidência: se ficassem preenchidos ao
    // trocar de modelo, apareceriam num guia sem que ninguém os tivesse pedido
    if (!b.res)  $('evRes').value = '';
    if (!b.hash) $('evHash').checked = false;
  }

  /* O passo 5 oferecia os seis objetivos em qualquer modelo. Agora oferece os
     que fazem sentido para a saída escolhida — "produzir uma ata" num passo a
     passo era uma opção que só podia dar errado. */
  const OBJETIVOS = {
    ia:        ['resumo','revisao','passos','livre'],
    evidencia: ['evidencia','revisao','livre'],
    tutorial:  ['passos','resumo','livre'],
    ata:       ['ata','resumo','revisao','livre'],
    usabilidade:['sessao','resumo','revisao','livre'],
    // mesmos objetivos do genérico: quem escolheu Outro não descartou nenhum
    outro:     ['resumo','revisao','passos','livre']
  };
  const ROTULO_OBJ = { resumo:'gSum', passos:'gSteps', ata:'gMinutes',
                       evidencia:'gEvid', revisao:'gReview', livre:'gFree',
                       sessao:'gSessao' };

  function pintarObjetivos(){
    const lista = OBJETIVOS[$('modelo').value] || OBJETIVOS.ia;
    const atual = $('goal').value;
    const sel = $('goal');
    sel.innerHTML = '';
    lista.forEach(v => {
      const o = document.createElement('option');
      o.value = v; o.textContent = t(ROTULO_OBJ[v]);
      sel.appendChild(o);
    });
    // mantém a escolha se ela ainda existe; senão cai no padrão do modelo
    sel.value = lista.includes(atual) ? atual : (modeloAtual().goal || lista[0]);
    $('goalFree').classList.toggle('hide', sel.value !== 'livre');
  }
  /* Um tutorial não quer saber que dia era: hora de relógio é dado de evidência,
     e no passo a passo ela só suja o título. */
  /* Num documento consolidado não existe UMA hora de relógio: são cinco
     sessões, cada uma com o seu início, e a linha do tempo contínua que o
     documento mostra é montada por nós. Imprimir "09:412:03" ao lado de um
     quadro da terceira sessão seria inventar um horário — que é a única coisa
     que uma evidência não pode fazer. O tempo DENTRO de cada sessão continua
     verdadeiro, e é ele que vira o tempo por tarefa. */
  let sessoesJuntadas = 0;
  const querHora = () => $('modelo').value !== 'tutorial' && !sessoesJuntadas;
  const ehTutorial = () => $('modelo').value === 'tutorial';
  /* Ninguém escolheu ainda. Não é o mesmo que "escolheu o padrão": o documento
     inteiro depende disto, e a tela tem que dizer que a pergunta continua
     aberta em vez de fingir uma resposta. */
  const semCenario = () => !$('modelo') || !$('modelo').value;

  const dicaModelo = () => {
    /* A explicação do cenário mora no passo 1, ao lado da escolha. A linha da
       revisão continua existindo para quem chegou lá sem passar pelo topo. */
    const txt = semCenario() ? t('cenPorQue') : t(modeloAtual().dica);
    if ($('cenDica')) $('cenDica').textContent = txt;
    if ($('cenDica')) $('cenDica').classList.toggle('pede', semCenario());
    if ($('modeloDica')) $('modeloDica').textContent =
      t('cenTroca', $('modelo').selectedOptions[0] ? $('modelo').selectedOptions[0].textContent : '');
  };

  /* ---- O SELETOR DO TAMANHO DA JANELINHA ----
     Ele vale NA HORA, e não só na próxima gravação: o incômodo com o tamanho
     aparece durante a captura, e mandar esperar a próxima é mandar terminar
     de trabalhar incomodado. Com gravação rolando, a janelinha é fechada e
     reaberta no tamanho novo — a captura não passa por aqui, então ela não
     sente. O `pagehide` da janela antiga acenderia o botão de "trazer de
     volta"; por isso ele é repintado depois que a nova já existe. */

  /* Quem mexeu no ritmo à mão manda: o cenário sugere, e para de sugerir a
     partir do instante em que a pessoa discordou. Sobrescrever a escolha dela
     na próxima troca de cenário é o jeito mais rápido de um controle parecer
     quebrado. */
  let ritmoManual = false, ritmoAutomatico = false;
  /* `e.isTrusted` não serve como sinal aqui: ele distingue clique humano de
     evento sintético, e o que precisa ser distinguido é OUTRA coisa — a troca
     que o cenário fez da troca que qualquer outro caminho fez. A bandeira é
     erguida por quem sabe a resposta: o próprio `ritmoDoCenario`. */
  if ($('ritmo')) $('ritmo').addEventListener('change', () => {
    if (!ritmoAutomatico) ritmoManual = true;
  });
  function ritmoDoCenario(){
    if (ritmoManual || !$('ritmo')) return;
    const r = RITMO_DO_CENARIO[$('modelo').value];
    if (!r || $('ritmo').value === r) return;
    ritmoAutomatico = true;
    $('ritmo').value = r;
    try { $('ritmo').dispatchEvent(new Event('change', { bubbles: true })); } finally { ritmoAutomatico = false; }
  }

  $('modelo').onchange = () => {
    /* B86 (26) — o tipo escolhido fica lembrado NESTE navegador, para quem volta
       na semana seguinte. Só a escolha; nada do conteúdo. */
    try { if ($('modelo').value) localStorage.setItem('ws_cenario', $('modelo').value); } catch (e) {}
    /* B84: o rótulo do "Pronto" do subpasso 1 depende do cenário. */
    setTimeout(() => { if (typeof pintarSubpassos === 'function') pintarSubpassos(); }, 0);
    const m = modeloAtual();
    ritmoDoCenario();
    $('layout').value = m.layout;
    pintarBloco();
    $('goal').value   = m.goal;
    pintarObjetivos();
    $('goalFree').classList.add('hide');   // o modelo já escolheu o objetivo
    $('evBox').open   = m.ev;
    dicaModelo();
    pintarRotulo();                        // "Passo" vira "Momento" numa ata
    notaTr();                              // e o selo "recomendado" muda de dono numa ata
    pintarScorm();
    pintarHesitar();
    pintarClipe();
    pintarCanais();
    /* O aviso de rosto e nome depende do CENÁRIO, e não do texto lido da tela:
       ele tem que aparecer no instante em que a pessoa diz "isto é uma
       reunião", e não só depois de uma varredura de OCR que pode nunca
       acontecer. */
    try { avisarPessoas(); } catch (e) {}
    /* O roteiro entra ou sai AQUI: ele é complemento do cenário, e o cenário
       acabou de mudar. */
    pintarPartes();
    if (frames.length) render();           // a legenda da miniatura muda com o modelo
    else buildPrompt();
  };
  /* B86 (26) — quem volta encontra o tipo que usou da última vez. Na primeira
     visita a caixa continua pedindo a escolha, e Gravar sem escolher continua
     assumindo "Outro" (o pedido de 2026: "quando não colocar cenário,
     considerar o outros"). */
  setTimeout(() => {
    try {
      const sel = $('modelo'); const v = localStorage.getItem('ws_cenario');
      /* B137: o genérico vem escolhido de saída; o lembrado ganha dele. */
      if (sel && (!sel.value || sel.value === 'outro') && v && MODELOS[v] && [...sel.options].some(o => o.value === v)) {
        sel.value = v; sel.onchange();
      }
    } catch (e) {}
  }, 0);

  /* O clipe nasce ligado na sessão de pesquisa e desligado no resto, e isso é
     uma afirmação sobre para que ele serve. Numa evidência de teste o vídeo do
     momento não prova nada além do que a tela já prova, e é peso; numa pesquisa
     ele É o resultado. Quem quiser o contrário desmarca — só o padrão muda. */
  function pintarClipe(){
    const cx = $('recClipe'); if (!cx) return;
    const ux = String($('modelo').value === 'usabilidade');
    /* Só mexe na caixa quando o CENÁRIO muda. Reafirmar o padrão a cada
       repintura desfaria a escolha de quem marcou à mão, que é a maneira mais
       irritante de um padrão existir. */
    if (ux !== cx.dataset.ux) { cx.checked = (ux === 'true'); cx.dataset.ux = ux; }
    frasesDoClipe();
    pintarBotaoClipe();
  }

  /* Duas frases do cartão de gravar afirmam "nada de vídeo é guardado" — e com o
     clipe ligado isso deixa de ser verdade. Uma página que se contradiz a três
     centímetros de distância não perde só a frase: perde a promessa inteira, que
     é a única coisa que este produto tem de estrutural. */
  function frasesDoClipe(){
    const lig = $('recClipe') && $('recClipe').checked;
    const p = document.querySelector('[data-i18n="viaRecP"]');
    const w = document.querySelector('[data-i18n="recWarn"]');
    if (p) p.textContent = t(lig ? 'viaRecPclipe' : 'viaRecP');
    if (w) w.textContent = t(lig ? 'recWarnClipe' : 'recWarn');
    /* A frase do topo é a que fica visível; a de dentro da ajuda muda junto
       para quem abrir. As duas afirmam a mesma coisa e não podem divergir. */
  }
  /* ---- o modal do clipe ----
     Clipe e webcam saíram da lista de opções e viraram um botão. Os dois
     servem a um cenário só e são os que mais precisam de explicação; juntos
     ocupavam metade do cartão de gravar para a maioria que nunca os liga. */
  /* ---- O RECURSO DIZ O QUE ELE É ANTES DE SER TENTADO ----

     Medido: com `MediaRecorder` ausente, a caixa "Guardar um clipe" ficava
     VISÍVEL E LIGADA. A pessoa marcava, gravava a reunião inteira e só então
     recebia "este navegador não grava clipe" — depois de a gravação ter
     acontecido sem o que ela pediu. O mesmo com a webcam.

     O `usar a placa de vídeo` já fazia certo, mas ESCONDENDO o controle. Aqui
     esconder seria pior: quem veio procurar o clipe e não acha nada conclui
     "isto não existe no produto", e não "o meu navegador não faz". É a mesma
     razão que está escrita no CSS do botão de mover — não ver controle nenhum
     responde a pergunta errada.

     Então o controle FICA, desligado, com o motivo do lado. Desligado e dito é
     informação; ausente é mistério, e ligado é promessa falsa.

     A CÂMERA RECUSADA continua sendo descoberta no uso, e está certo assim:
     não há como saber se alguém vai negar a permissão sem pedir a permissão.
     O que dá para saber antes é se o navegador tem a porta — e é isso que esta
     função responde. */
  /* ---- A WEBCAM: TRÊS "NÃOS" DIFERENTES, E ELES NÃO SE TRATAM IGUAL ----

     O clipe tem uma pergunta só: este navegador grava? A webcam tem três, e
     juntá-las num "não disponível" seria trocar um defeito por outro.

       `semApi`      o navegador não tem `getUserMedia`. Não há conceito, e não
                     há o que explicar — a opção SOME, como a da placa de vídeo.
       `negada`      a pessoa bloqueou a câmera para este site. Esconder aqui
                     seria cruel: ela negou, talvez sem querer, e a opção sumir
                     sem dizer por quê a deixa sem saber que existe um caminho
                     de volta. Fica visível, desabilitada, com o motivo.
       `semCamera`   não há nenhum dispositivo de vídeo. Também fica visível:
                     "sumiu" não ensina a plugar uma câmera.
       `indeterminado` o navegador não responde a `permissions.query` para a
                     câmera (o Firefox é assim). Aqui NÃO se afirma nada: a
                     opção fica normal e o "não dá" continua chegando na hora
                     de gravar, como sempre chegou. Uma régua que adivinha é
                     pior que uma que cala.

     E UMA CORREÇÃO DO QUE EU MESMO TINHA ESCRITO NA FILA: `enumerateDevices()`
     NÃO dispara pedido de permissão. O que ele faz sem permissão é devolver os
     dispositivos com o `label` VAZIO — dá para contar, não dá para nomear. Era
     essa a cautela certa, e ela não impede a contagem.

     `permissions.query` é assíncrono e pode não existir; por isso tudo aqui
     está em try/catch e o padrão é o `indeterminado`, que não afirma nada. */
  async function estadoDaCamera(){
    const md = navigator.mediaDevices;
    if (!(md && md.getUserMedia)) return 'semApi';
    let perm = null;
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const st = await navigator.permissions.query({ name: 'camera' });
        perm = st.state;
        /* Se a pessoa liberar a câmera na barra do navegador, a tela se
           corrige sozinha — sem recarregar e sem ela ter que descobrir que
           precisa recarregar. */
        if (!st.__ligado) { st.__ligado = true; st.onchange = () => { pintarApoio().catch(() => {}); }; }
      }
    } catch (e) { /* nome não suportado: segue sem afirmar nada */ }
    if (perm === 'denied') return 'negada';
    try {
      const ds = await md.enumerateDevices();
      if (ds && ds.length && !ds.some((d) => d.kind === 'videoinput')) return 'semCamera';
    } catch (e) { /* sem lista, não se afirma nada */ }
    return perm === 'granted' || perm === 'prompt' ? 'ok' : 'indeterminado';
  }

  async function pintarApoio(){
    const marcar = (idCaixa, apoia, motivo) => {
      const cx = $(idCaixa); if (!cx) return;
      const rot = cx.closest('label');
      cx.disabled = !apoia;
      if (!apoia && cx.checked) cx.checked = false;
      if (rot) rot.classList.toggle('semApoio', !apoia);
      /* O motivo vai no `title` E no `aria-label` do rótulo: quem passa o mouse
         lê, e quem usa leitor de tela ouve junto com o nome do controle. Uma
         caixa desligada sem motivo é a mesma pergunta sem resposta. */
      if (rot) {
        if (apoia) { rot.removeAttribute('title'); rot.removeAttribute('aria-label'); }
        else {
          const txt = t(motivo);
          rot.setAttribute('title', txt);
          rot.setAttribute('aria-label', (rot.textContent || '').trim() + ' — ' + txt);
        }
      }
      const nota = $(idCaixa + 'Aviso');
      if (nota) { nota.textContent = apoia ? '' : t(motivo); nota.classList.toggle('hide', apoia); }
    };
    /* O CLIPE tem duas perguntas, e a segunda faltava: ter `MediaRecorder` não
       é gravar — é preciso um formato que ele aceite. `clipeTipoBom()` é
       síncrono e já existia; ele só nunca tinha sido perguntado antes da hora. */
    marcar('recClipe', clipeDaPara(), 'recClipeSemApoio');

    /* A CÂMERA TEM TRÊS "NÃOS", e juntá-los num só seria trocar um defeito por
       outro:
         `semApi`     o navegador não tem `getUserMedia`. Não há conceito e não
                      há o que explicar — some, como a opção da placa de vídeo.
         `negada`     a pessoa bloqueou a câmera para este site. Esconder aqui
                      seria cruel: ela negou, talvez sem querer, e a opção sumir
                      sem dizer por quê a deixa sem saber que há volta.
         `semCamera`  não há dispositivo de vídeo. "Sumiu" não ensina a plugar
                      uma câmera.
       E há um quarto caso, que é o de NÃO AFIRMAR NADA: quando o navegador não
       responde a `permissions.query` para a câmera — o Firefox é assim —, o
       controle fica normal e o "não dá" continua chegando no uso, como sempre
       chegou. Uma régua que adivinha é pior que uma que cala.

       O comentário acima desta função dizia que a câmera recusada "continua
       sendo descoberta no uso, e está certo assim, porque não há como saber se
       alguém vai negar sem pedir". Isso é verdade para quem AINDA NÃO decidiu —
       e falso para quem JÁ negou: aí a resposta está guardada, e dá para lê-la
       sem pedir nada. É essa metade que entra agora. */
    /* E A OPÇÃO NÃO SOME EM NENHUM DOS TRÊS — nem quando o navegador não tem a
       porta. Eu a tinha escondido no caso `semApi`, por analogia com a placa de
       vídeo, e a esteira completa me reprovou com a régua que já guardava a
       decisão: clipe e webcam são recursos que a pessoa VEIO BUSCAR, e quem
       procura e não acha nada conclui "isto não existe no produto", não "o meu
       navegador não faz". O WebGPU some porque ninguém procura por ele — é
       ajuste de motor, e a diferença é deliberada.
       Desligado e dito é informação; ausente é mistério. */
    const est = await estadoDaCamera();
    marcar('recCam', est === 'ok' || est === 'indeterminado',
           est === 'negada' ? 'recCamNegada'
         : est === 'semCamera' ? 'recCamSemCamera' : 'recCamSemApoio');
    if (est !== 'ok' && est !== 'indeterminado' && $('camOpts')) {
      $('camOpts').classList.add('hide');
    }
  }

  const abrirClipeModal = (abrir) => {
    $('clipeModal').classList.toggle('hide', !abrir);
    /* Repintado A CADA abertura, e não uma vez no carregamento: o suporte é do
       navegador, mas a permissão da câmera pode mudar entre uma abertura e
       outra — e um estado calculado uma vez envelhece calado. */
    if (abrir) pintarApoio();
    modalPrender($('clipeModal'), abrir);
    /* O foco daqui é DELE, e não o do `modalPrender`: ao fechar, o clipe volta
       para o botão que o abre e não para o que estava focado antes — são o
       mesmo na prática, e esta linha é a que já existia. */
    if (abrir) { $('recClipe').focus(); }
    else { pintarBotaoClipe(); $('clipeAbrir').focus(); }
  };
  if ($('clipeAbrir')) {
    $('clipeAbrir').onclick = () => abrirClipeModal(true);
    $('clipeModalFechar').onclick = () => abrirClipeModal(false);
    $('clipeModal').addEventListener('click', e => {
      if (e.target === $('clipeModal')) abrirClipeModal(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('clipeModal').classList.contains('hide')) abrirClipeModal(false);
    });
  }

  /* O botão diz o estado, e não só o nome: "clipe de 15 s" já responde a
     pergunta que o rótulo antigo deixava aberta — quanto tempo é o clipe. */
  /* ---- O CLIPE DIZ "NÃO DÁ" ANTES, E NÃO NO MEIO DA GRAVAÇÃO ----

     A sondagem já existia: `clipeSuportado()` e `clipeTipoBom()` são síncronas,
     não pedem permissão nenhuma e custam microssegundos. O que não existia era
     chamá-las na hora certa. Elas eram consultadas dentro do `clipeAbrir()`,
     que roda DEPOIS de o relógio zerar — ou seja, a pessoa marcava a caixa,
     escolhia o cenário, clicava em Gravar, escolhia a tela no diálogo do
     navegador, esperava a contagem de três segundos, a gravação COMEÇAVA, e só
     então o "este navegador não grava clipe" entrava na lista de avisos da
     gravação em curso. Ela está gravando; parar para entender custa a tomada.

     O texto do "não dá" já existia nos cinco idiomas. Ele só nunca foi dito na
     hora em que ainda dava para fazer alguma coisa a respeito.

     A caixa fica VISÍVEL e desabilitada, e não escondida: o clipe é anunciado
     na página de recursos, e uma opção que some sem explicação vira "sumiu o
     recurso que eu vim usar". Escondido é para quando o navegador nem tem o
     conceito — é o caso do WebGPU, que some porque `navigator.gpu` não existe e
     não há o que explicar. */
  const clipeDaPara = () => clipeSuportado() && !!clipeTipoBom();

  function pintarBotaoClipe(){
    const b2 = $('clipeAbrir'); if (!b2) return;
    /* ESTE AQUI PINTA SÓ O RÓTULO DO BOTÃO. Quem liga e desliga a caixa, e quem
       escreve o motivo, é o `pintarApoio()` — ele já era o dono disso, já punha
       o `title` e o `aria-label` no rótulo, e eu quase entreguei um segundo
       pintor ao lado dele. Foi a medição que pegou: com a webcam negada, o meu
       pintava e o dele repintava por cima, e o resultado era nenhum dos dois.
       Dois donos do mesmo estado é a lista paralela de sempre, e desta vez fui
       eu que a escrevi. */
    const pode = clipeDaPara();
    const cx = $('recClipe');
    const cl = cx && cx.checked;
    const cam = $('recCam') && $('recCam').checked;
    b2.textContent = !pode ? t('clipeBotaoNao')
                   : cl ? t('clipeBotaoOn', CLIPE_JANELA) + (cam ? t('clipeBotaoCam') : '')
                        : t('clipeBotaoOff');
    b2.classList.toggle('ghost', !cl);
    /* O botão continua clicável quando não dá: dentro do modal está o MOTIVO.
       Um botão morto não explica nada, e "não disponível" sem porquê é a mesma
       coisa que o silêncio de antes. */
  }

  if ($('recCam')) $('recCam').onchange = () => {
    $('recCamNota').classList.toggle('hide', !$('recCam').checked);
    $('camOpts').classList.toggle('hide', !$('recCam').checked);
    pintarBotaoClipe();
  };

  /* A ajuda: as duas frases longas continuam existindo, atrás de um "?".
     Uma delas declara um custo real — os megabytes do modelo — e a outra é a
     promessa do produto; nenhuma das duas precisa ser lida para gravar. */
  if ($('recAjuda')) $('recAjuda').onclick = () => {
    const cx = $('recAjudaCx');
    const abre = cx.classList.contains('hide');
    cx.classList.toggle('hide', !abre);
    $('recAjuda').setAttribute('aria-expanded', String(abre));
  };

  if ($('recClipe')) $('recClipe').onchange = () => {
    frasesDoClipe();
    pintarBotaoClipe();
  };

  /* ---- o nome dos dois canais ----
     O padrão vem do cenário; o que a pessoa escreve ganha. A distinção importa:
     repintar o padrão em cima de um nome digitado seria apagar trabalho toda
     vez que alguém trocasse de cenário para conferir uma coisa e voltasse. */
  const spkPadrao = lado => {
    const ux = $('modelo').value === 'usabilidade';
    return t(lado === 'mic' ? (ux ? 'spkModer' : 'spkMic') : (ux ? 'spkPart' : 'spkSys'));
  };
  function nomeDoCanal(lado){
    const el = $(lado === 'mic' ? 'spkMicNome' : 'spkSysNome');
    return (el && el.value.trim()) || spkPadrao(lado);
  }
  function pintarCanais(){
    [['mic','spkMicNome'],['sys','spkSysNome']].forEach(([lado, id]) => {
      const el = $(id); if (!el) return;
      el.placeholder = spkPadrao(lado);
      // o campo em branco SEGUE o cenário; o campo escrito manda
      if (!el.dataset.mao) el.value = '';
      el.oninput = () => { el.dataset.mao = el.value.trim() ? '1' : ''; };
    });
  }

  /* O SCORM só aparece onde faz sentido. Um pacote de LMS de uma EVIDÊNCIA de
     teste não existe — ninguém "conclui" uma evidência —, e um botão que não
     serve ao cenário escolhido é um botão que a pessoa clica uma vez, não
     entende, e desconfia do resto. Instrução de trabalho e passo a passo são o
     conteúdo que termina num LMS; é lá que ele fica. */
  function pintarScorm(){
    const b = $('scorm'); if (!b) return;
    b.classList.toggle('hide', $('modelo').value !== 'tutorial');
  }

  /* Trocar à mão trava o rótulo: a partir daí ele não é mais reescrito pelo
     modelo de saída. Apagar o campo devolve o padrão. */
  $('unNome').oninput = () => {
    const v = ($('unNome').value || '').trim();
    rotuloManual = v || null;
    if (frames.length) render(); else buildPrompt();
  };
  $('unNome').onblur = pintarRotulo;
  pintarRotulo();

  /* ================= dados da evidência =================
     Tudo opcional. Nada daqui vai para `localStorage`: a política promete que não
     existe identificador que sobreviva à VISITA, e "Executado por: Fulano"
     guardado lá seria exatamente isso.

     `sessionStorage` é outra coisa, e por isso é usado: ele morre junto com a
     aba. Quem faz cinco casos numa tarde não redigita o próprio nome cinco
     vezes, e a promessa continua verdadeira ao pé da letra — fechou a aba,
     acabou. Só o que descreve a PESSOA é guardado; caso de teste, chamado e
     resultado descrevem o CASO, e um chamado velho reaparecendo no caso
     seguinte seria um defeito de evidência, não uma comodidade. */
  const evCampos = ['evCaso','evSis','evQuem','evChamado','evRes','evInicio','evPre','evEsperado'];
  const PERFIL_CHAVE = '__MARCA__.perfil';
  /* ================= vocabulário do domínio =================

     O Whisper não conhece SAP. "ME21N" volta como *emê vinte e um ene*, "KI235"
     como *cá i duzentos e trinta e cinco*, e uma evidência com o código da
     transação escrito por extenso não é evidência — é um texto que o auditor não
     reconhece e que a busca do Jira não acha.

     Não dá para ensinar o modelo. Dá para corrigir depois, e a correção é
     barata: a pessoa lista os termos que existem no sistema dela, e o produto
     procura a FORMA FALADA de cada um.

     A forma falada é gerada, não digitada. Para ME21N o código monta sozinho
     "eme e vinte e um ene", "eme vinte e um ene", "m e 21 n", "me21n" — soletrando
     letra por letra no idioma da transcrição e escrevendo os números por extenso,
     com o "e" do português opcional no meio ("vinte e um" e "vinte um").

     É uma feature do plano gratuito de propósito: transcrição que erra o código
     da transação não é um incômodo de equipe, é uma evidência que não serve — e
     o que faz a evidência de UMA pessoa ser aceita é grátis, por regra. */
  const LETRAS = {
    pt: { a:'a', b:'bê', c:'cê', d:'dê', e:'é', f:'éfe', g:'gê', h:'agá', i:'i', j:'jota',
          k:'ká', l:'éle', m:'eme', n:'ene', o:'ó', p:'pê', q:'quê', r:'erre', s:'ésse',
          t:'tê', u:'u', v:'vê', w:'dáblio', x:'xis', y:'ípsilon', z:'zê' },
    en: { a:'ay', b:'bee', c:'see', d:'dee', e:'ee', f:'ef', g:'gee', h:'aitch', i:'eye',
          j:'jay', k:'kay', l:'el', m:'em', n:'en', o:'oh', p:'pee', q:'cue', r:'ar',
          s:'ess', t:'tee', u:'you', v:'vee', w:'double u', x:'ex', y:'why', z:'zee' },
    es: { a:'a', b:'be', c:'ce', d:'de', e:'e', f:'efe', g:'ge', h:'hache', i:'i', j:'jota',
          k:'ka', l:'ele', m:'eme', n:'ene', o:'o', p:'pe', q:'cu', r:'erre', s:'ese',
          t:'te', u:'u', v:'uve', w:'doble u', x:'equis', y:'i griega', z:'zeta' },
    de: { a:'ah', b:'beh', c:'tseh', d:'deh', e:'eh', f:'eff', g:'geh', h:'hah', i:'ih',
          j:'jott', k:'kah', l:'ell', m:'emm', n:'enn', o:'oh', p:'peh', q:'kuh', r:'err',
          s:'ess', t:'teh', u:'uh', v:'fau', w:'weh', x:'iks', y:'ypsilon', z:'tsett' },
    fr: { a:'a', b:'bé', c:'cé', d:'dé', e:'e', f:'effe', g:'gé', h:'ache', i:'i', j:'ji',
          k:'ka', l:'elle', m:'emme', n:'enne', o:'o', p:'pé', q:'ku', r:'erre', s:'esse',
          t:'té', u:'u', v:'vé', w:'double vé', x:'iks', y:'i grec', z:'zède' }
  };

  /* OS NÚMEROS FALADOS, NOS CINCO IDIOMAS — reescrito em 24/08.
   *
   * O que existia funcionava em DOIS dos cinco, e ninguém sabia. Medido, o
   * termo "235" falado virava:
   *
   *     pt  duzentos e trinta e cinco     → 235          certo
   *     es  doscientos treinta y cinco    → 235          certo
   *     en  two hundred thirty five       → 2hundred35
   *     de  zweihundertfuenfunddreissig   → (nada)
   *     fr  deux cent trente-cinq         → 2135
   *
   * E as três causas eram diferentes:
   *
   *   INGLÊS  a tabela guardava nove chaves com ESPAÇO dentro ('two hundred'),
   *           e o texto é quebrado em palavras antes da consulta — nenhuma das
   *           nove podia casar, nunca. `hundred` sozinho não estava no mapa.
   *   ALEMÃO  a dezena composta é uma palavra só, com a unidade na frente. O
   *           mapa tinha as partes separadas; o token inteiro não existia.
   *   FRANCÊS `soixante-dix` é 60+10 e `quatre-vingt-onze` é 4×20+11. A soma
   *           improvisada só sabia somar em dezena redonda.
   *
   * A SAÍDA NÃO É REMENDAR OS TRÊS: é escrever, para cada idioma, como aquela
   * língua DIZ um número — e gerar de 0 a 999 a partir disso. O casamento passa
   * a ser por sequência de palavras, e não por aritmética adivinhada. Alemão
   * colado e francês composto caem no mesmo mecanismo do português.
   *
   * O QUE ISTO NÃO PROVA, e está dito porque alguém vai procurar: que o
   * reconhecimento de fala ESCREVA assim. Estas são as grafias corretas. O
   * Whisper escreve do jeito dele, e foi exatamente isso que derrubou a
   * primeira versão deste recurso em português — o `k` dito "cá" que o modelo
   * grafa com C, que está no `APELIDOS` até hoje. Para `de` e `fr` não houve
   * teste com voz de verdade: quando houver, a lista de apelidos cresce.
   */
  const NUMS = {
    pt: { u:['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove'],
          d:['dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'],
          z:['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'],
          c:['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'],
          cem:'cem', e:'e' },
    en: { u:['zero','one','two','three','four','five','six','seven','eight','nine'],
          d:['ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'],
          z:['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'],
          cem:'hundred', e:'and' },
    es: { u:['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve'],
          d:['diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve'],
          v:['','veintiuno','veintidós','veintitrés','veinticuatro','veinticinco','veintiséis','veintisiete','veintiocho','veintinueve'],
          z:['','','veinte','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'],
          c:['','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos'],
          cem:'cien', e:'y' },
    de: { u:['null','ein','zwei','drei','vier','fünf','sechs','sieben','acht','neun'],
          d:['zehn','elf','zwölf','dreizehn','vierzehn','fünfzehn','sechzehn','siebzehn','achtzehn','neunzehn'],
          z:['','','zwanzig','dreißig','vierzig','fünfzig','sechzig','siebzig','achtzig','neunzig'],
          cem:'hundert', e:'und' },
    fr: { u:['zéro','un','deux','trois','quatre','cinq','six','sept','huit','neuf'],
          d:['dix','onze','douze','treize','quatorze','quinze','seize','dix-sept','dix-huit','dix-neuf'],
          z:['','','vingt','trente','quarante','cinquante','soixante','','',''],
          cem:'cent', e:'et' },
  };

  /* COMO CADA LÍNGUA DIZ O NÚMERO. Devolve as formas possíveis — mais de uma
     quando a língua aceita ("vinte e um" e "vinte um"). É daqui que sai a
     tabela; escrever a tabela à mão seria mil linhas por idioma. */
  const NUM_FALA = {
    pt(n, T){
      if (n < 10) return [T.u[n]];
      if (n < 20) return [T.d[n - 10]];
      if (n < 100) { const t = T.z[(n / 10) | 0], r = n % 10;
        return r ? [`${t} ${T.e} ${T.u[r]}`, `${t} ${T.u[r]}`] : [t]; }
      const h = (n / 100) | 0, r = n % 100;
      if (!r) return [h === 1 ? T.cem : T.c[h]];
      return this.pt(r, T).flatMap((x) => [`${T.c[h]} ${T.e} ${x}`, `${T.c[h]} ${x}`]);
    },
    en(n, T){
      if (n < 10) return [T.u[n]];
      if (n < 20) return [T.d[n - 10]];
      if (n < 100) { const t = T.z[(n / 10) | 0], r = n % 10;
        return r ? [`${t} ${T.u[r]}`] : [t]; }
      const h = (n / 100) | 0, r = n % 100;
      const cab = `${T.u[h]} ${T.cem}`;
      if (!r) return [cab];
      /* "and" no meio é britânico e some no americano; as duas entram. */
      return this.en(r, T).flatMap((x) => [`${cab} ${T.e} ${x}`, `${cab} ${x}`]);
    },
    es(n, T){
      if (n < 10) return [T.u[n]];
      if (n < 20) return [T.d[n - 10]];
      /* 21 a 29 são UMA palavra em espanhol: `veintiuno`, e não `veinte y uno`. */
      if (n < 30) return n === 20 ? [T.z[2]] : [T.v[n - 20]];
      if (n < 100) { const t = T.z[(n / 10) | 0], r = n % 10;
        return r ? [`${t} ${T.e} ${T.u[r]}`] : [t]; }
      const h = (n / 100) | 0, r = n % 100;
      if (!r) return [h === 1 ? T.cem : T.c[h]];
      return this.es(r, T).map((x) => `${T.c[h]} ${x}`);
    },
    /* ALEMÃO: tudo colado, e a unidade ANTES da dezena.
       21 sai como uma palavra só, e 235 também — e é por isso que ter as partes
       separadas no mapa nunca funcionou. */
    de(n, T){
      const ate99 = (m) => {
        if (m < 10) return m === 1 ? 'eins' : T.u[m];
        if (m < 20) return T.d[m - 10];
        const t = T.z[(m / 10) | 0], r = m % 10;
        return r ? `${T.u[r]}${T.e}${t}` : t;
      };
      if (n < 100) {
        /* `eins` sozinho, `ein` dentro do composto: as duas formas entram, e o
           mapa não se importa de ter dois caminhos para o mesmo número. */
        return n === 1 ? ['eins', 'ein'] : [ate99(n)];
      }
      const h = (n / 100) | 0, r = n % 100;
      const cab = h === 1 ? [`${T.cem}`, `ein${T.cem}`] : [`${T.u[h]}${T.cem}`];
      if (!r) return cab;
      return cab.map((c) => `${c}${ate99(r)}`);
    },
    /* FRANCÊS: 70 é 60+10, 80 é 4×20, 90 é 4×20+10. E o `et` só aparece em 21,
       31, 41, 51, 61 e 71 — em 81 e 91 não, que é a pegadinha da língua. */
    fr(n, T){
      if (n < 10) return [T.u[n]];
      if (n < 20) return [T.d[n - 10]];
      if (n < 70) { const t = T.z[(n / 10) | 0], r = n % 10;
        if (!r) return [t];
        return r === 1 ? [`${t} ${T.e} ${T.u[1]}`, `${t} ${T.u[1]}`] : [`${t} ${T.u[r]}`]; }
      if (n < 80) { const r = n - 60;
        const resto = this.fr(r, T)[0];
        return r === 11 ? [`${T.z[6]} ${T.e} ${resto}`, `${T.z[6]} ${resto}`]
                        : [`${T.z[6]} ${resto}`]; }
      if (n < 100) { const r = n - 80;
        const cab = `${T.u[4]} ${T.z[2]}`;
        if (!r) return [cab, `${cab}s`];
        return [`${cab} ${this.fr(r, T)[0]}`]; }
      const h = (n / 100) | 0, r = n % 100;
      const cab = h === 1 ? T.cem : `${T.u[h]} ${T.cem}`;
      if (!r) return h === 1 ? [cab] : [cab, `${cab}s`];
      return this.fr(r, T).map((x) => `${cab} ${x}`);
    },
  };

  const semAcento = txt => txt.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /* ---- O ALEMÃO ESCRITO SEM TECLADO ALEMÃO ----

     `semAcento` decompõe em NFD e joga fora o que for acento combinante. Isso
     resolve `é` → `e` e `ü` → `u`, e NÃO resolve o alemão: o `ß` não decompõe
     em nada, e a forma que um alemão escreve quando não tem a tecla não é `u`,
     é `ue`. São duas grafias legítimas da MESMA palavra, e a tabela só tinha
     uma.

     Medido antes do conserto, com o código do produto:

         dreißig                       → 30       certo
         dreissig                      → dreissig NADA
         zweihundertfünfunddreißig     → 235      certo
         zweihundertfuenfunddreissig   → falhava inteiro

     Ou seja: quem transcreve alemão sem trema perdia o recurso todo, e isso
     não é lacuna de escuta — é ortografia alemã documentada, do mesmo tipo do
     hífen francês que a tabela já trata. O comentário do `APELIDOS` até
     anunciava a regra do `ß`; ela nunca tinha sido escrita em lugar nenhum.

     A troca NÃO entra no `semAcento`: lá ela quebraria os outros idiomas, onde
     `ü` → `u` é o certo (o `aiguë` francês viraria `aigue` + `e`). Ela gera uma
     chave A MAIS na tabela, e as duas grafias passam a achar o mesmo número. */
  const TRANSLIT_DE = { 'ä':'ae', 'ö':'oe', 'ü':'ue', 'ß':'ss' };
  function chavesExtras(txt, L){
    if (L !== 'de') return [];
    const t2 = String(txt).toLowerCase()
      .replace(/[äöüß]/g, (c) => TRANSLIT_DE[c]);
    const norm = semAcento(t2).toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    const base = semAcento(String(txt)).toLowerCase()
      .replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    return (norm && norm !== base) ? [norm] : [];
  }

  /* O caminho inverso: pegar o que foi FALADO e reduzir a uma sigla comparável.

     A primeira versão gerava todas as formas faladas de "ME21N" e procurava por
     elas. Falhou no primeiro teste com fala de verdade, e o motivo é simples:
     ninguém soletra igual. "ME21N" sai como *eme vinte e um ene* — o M virou
     "eme", o E sumiu dentro dele, o N virou "ene". Gerar combinações nunca vai
     cobrir como cada pessoa lê uma sigla.

     Então o sentido se inverteu. Em vez de adivinhar como o termo é dito, o
     código normaliza o TEXTO e compara por proximidade:

       1. números por extenso viram dígitos  → "vinte e um" vira "21"
       2. nome de letra vira a letra         → "eme" vira "m"
       3. janelas de até cinco palavras são coladas e comparadas com o termo,
          aceitando pequena distância de edição — é o que absorve o "e" que
          ninguém pronuncia.

     Exigir dígito na janela quando o termo tem dígito é o que impede o
     tropeço mais provável: trocar uma palavra comum por um código parecido. */
  /* Como o reconhecimento de voz REALMENTE escreve o nome de cada letra.

     A tabela de cima é a grafia correta; esta é a que aparece na prática. O caso
     que derrubou o primeiro teste: em português o K é dito "cá", e o modelo
     escreve com C — a tabela dizia "ká", tirar o acento dava "ka", e nada casava.
     Grafia certa não serve para reconhecer fala. */
  const APELIDOS = {
    /* SEIS ENTRADAS SAÍRAM DAQUI, e nenhuma delas fazia nada — 24/08.
       `pt h:'aga'` é o que `semAcento('agá')` já devolve; `pt y:'ipsilon'` idem;
       `pt e:'e'` idem; `pt w` tinha `'dabliu'` DUAS vezes na mesma lista;
       `es k:'ka'` e `es y:'i griega'` são a própria grafia do `LETRAS`.
       Um apelido que repete a grafia correta não acrescenta chave nenhuma ao
       `NOME_LETRA` — ele só faz a lista parecer maior do que é, e uma lista que
       mente sobre o próprio tamanho é a que esconde o buraco seguinte. O
       `numeros.mjs [7]` passou a reprovar isso. */
    pt: { k:['ca','kappa','cappa'], w:['dabliu','double u'],
          y:['ypsilon','i grego'], q:['ke','ku'], r:['er'], s:['es'],
          x:['chis','shis'], z:['zeta'], j:['jotta'], g:['je'] },
    en: { k:['kei'], w:['double you','doubleu'], y:['wai'], z:['zed'], h:['aich'] },
    es: { k:['ca'], w:['doble ve','uve doble'], y:['ye'],
          z:['ceta'], h:['ache'], j:['jotta'] },
    /* ALEMÃO E FRANCÊS: A GRAFIA DE DICIONÁRIO, E NÃO A ESCUTA — 24/08.
       Isto continua sendo uma lacuna dita, e a lacuna não fechou.

       O `APELIDOS` existe porque a grafia CERTA não serve para reconhecer fala:
       em português o K é dito "cá" e o modelo escreve com C, e foi isso que
       derrubou a primeira versão deste recurso. Cada linha das três de cima
       veio de ouvir o Whisper errar. Para `de` e `fr` essa escuta não existe —
       o modelo não roda na máquina onde estas listas são escritas.

       O QUE A PRIMEIRA VERSÃO DIZIA, E ESTAVA ERRADO: que as entradas de baixo
       vinham do `ß` escrito como `ss` e das compostas francesas com e sem
       hífen. Nenhuma delas tratava disso. O hífen já era resolvido na tabela de
       números, e o `ß` não estava resolvido em lugar NENHUM — era um defeito, e
       está consertado no `chavesExtras`, que é onde ele sempre pertenceu.

       O que estas listas são, dito com o nome certo: as grafias que o Duden e a
       Académie registram para o nome de cada letra. Não são medição, e um
       modelo pode perfeitamente escrever outra coisa. São o palpite mais
       defensável que existe sem microfone — um modelo treinado em texto escrito
       tende a produzir a grafia que o texto escrito usa —, e são ADITIVAS: a
       grafia do `LETRAS` continua valendo, e nenhuma delas tira nada.

       Quando alguém falar num microfone nesses idiomas, esta lista muda. */
    de: { b:['be'], c:['ce','zeh'], d:['de'], f:['ef'], g:['ge'], h:['ha'],
          j:['jot'], k:['ka'], l:['el'], m:['em'], n:['en'], p:['pe'],
          q:['qu','ku'], r:['er'], s:['es'], t:['te'], v:['vau'],
          w:['we','ve'], x:['ix'], y:['upsilon'], z:['zett','tset'] },
    fr: { f:['ef'], h:['hache'], j:['gi'], k:['kappa'], l:['el'], m:['em'],
          n:['en'], q:['qu','cu'], r:['er'], s:['es'],
          w:['doublevé','double v'], x:['ix','ixe'], y:['igrec','i grecque'],
          z:['zed'] }
  };

  const NOME_LETRA = {};
  for (const L in LETRAS) {
    NOME_LETRA[L] = {};
    for (const letra in LETRAS[L]) {
      NOME_LETRA[L][semAcento(LETRAS[L][letra])] = letra;
      for (const e of chavesExtras(LETRAS[L][letra], L)) NOME_LETRA[L][e] = letra;
    }
    const ap = APELIDOS[L] || {};
    for (const letra in ap) ap[letra].forEach(w => {
      NOME_LETRA[L][semAcento(w)] = letra;
      for (const e of chavesExtras(w, L)) NOME_LETRA[L][e] = letra;
    });
  }

  /* A TABELA: sequência de palavras → valor, de 0 a 999.
     Mil entradas por idioma, geradas — e não escritas. Chave normalizada como o
     texto da transcrição vai chegar: sem acento, minúscula, e o hífen valendo
     como espaço, porque é assim que `palavras()` quebra. */
  const numTabela = {};
  function tabelaNumeros(L){
    if (numTabela[L]) return numTabela[L];
    const T = NUMS[L];
    if (!T || !NUM_FALA[L]) return (numTabela[L] = { mapa: {}, maxPalavras: 1 });
    const mapa = {};
    let maxPalavras = 1;
    for (let n = 0; n <= 999; n++) {
      for (const forma of NUM_FALA[L](n, T)) {
        const chave = semAcento(String(forma)).toLowerCase()
          .replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
        if (!chave) continue;
        /* O MENOR número ganha a chave: em francês, `quatre vingts` é 80 e
           também poderia ser lido como 4 e depois 20. Gerando em ordem
           crescente e não sobrescrevendo, a leitura curta e comum vence. */
        if (!(chave in mapa)) mapa[chave] = n;
        maxPalavras = Math.max(maxPalavras, chave.split(' ').length);
        /* E a mesma palavra escrita sem trema, quando a língua tem as duas. */
        for (const extra of chavesExtras(String(forma), L)) {
          if (!(extra in mapa)) mapa[extra] = n;
          maxPalavras = Math.max(maxPalavras, extra.split(' ').length);
        }
      }
    }
    /* O `e` NÃO volta daqui, e a ausência é o ponto: o conector já está DENTRO
       das chaves ("vinte e um" é uma chave só). A versão anterior o devolvia
       para o casador pular toda palavra igual a ele — e em português isso
       apagava o E de `ME21N`, porque a letra E e o conector são a mesma
       palavra. Quem sobrou pulando o conector foi a tabela, que o gerou junto. */
    return (numTabela[L] = { mapa, maxPalavras });
  }

  /* Distância de edição, limitada: acima do teto devolve o teto e para. */
  function distancia(a, b, teto){
    if (Math.abs(a.length - b.length) > teto) return teto + 1;
    let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let ant = linha[0]; linha[0] = i; let melhor = i;
      for (let j = 1; j <= b.length; j++) {
        const tmp = linha[j];
        linha[j] = Math.min(linha[j] + 1, linha[j-1] + 1, ant + (a[i-1] === b[j-1] ? 0 : 1));
        ant = tmp;
        if (linha[j] < melhor) melhor = linha[j];
      }
      if (melhor > teto) return teto + 1;
    }
    return linha[b.length];
  }

  const compacto = t2 => semAcento(String(t2)).toLowerCase().replace(/[^a-z0-9]/g, '');

  /* Quebra o texto em palavras guardando onde cada uma começa e termina, para
     poder devolver o texto com a troca no lugar exato. */
  function palavras(texto){
    const out = []; const re = /[0-9]+|[A-Za-zÀ-ÿ]+/g; let m;
    while ((m = re.exec(texto))) out.push({ t: m[0], i: m.index, f: m.index + m[0].length });
    return out;
  }

  /* Uma janela de palavras vira uma sigla candidata: número por extenso vira
     dígito, nome de letra vira letra, o resto entra como está. */
  function siglaDaJanela(js, L){
    const { mapa, maxPalavras } = tabelaNumeros(L);
    const nomes = NOME_LETRA[L] || {};
    const ws = js.map((p2) => semAcento(p2.t).toLowerCase());
    let saida = '', temDigito = false;
    /* SEQUÊNCIA MAIS LONGA PRIMEIRO, e não soma improvisada.
       A versão anterior acumulava com regras de aritmética escritas à mão — e
       elas só descreviam o português e o espanhol. `soixante dix` virava 6010,
       `two hundred thirty five` virava 2hundred35, e o alemão colado não casava
       com nada.
       Agora a tabela tem a frase inteira ("soixante dix" → 70), e aqui só se
       procura a maior que couber. A gulosa é a certa: `quatre vingt onze` tem
       de ganhar de `quatre`, senão 91 vira 4. */
    for (let i = 0; i < ws.length; ) {
      let achou = false;
      for (let larg = Math.min(maxPalavras, ws.length - i); larg >= 1; larg--) {
        const chave = ws.slice(i, i + larg).join(' ');
        if (chave in mapa) {
          saida += mapa[chave];
          temDigito = true;
          i += larg;
          achou = true;
          break;
        }
      }
      if (achou) continue;
      const w = ws[i];
      if (/^\d+$/.test(w)) { saida += w; temDigito = true; i++; continue; }
      saida += (w in nomes) ? nomes[w] : w;
      i++;
    }
    return { sigla: saida, temDigito };
  }

  /* Troca as formas faladas dos termos pelo termo escrito. Devolve o texto novo
     e o número de trocas — sem o número, "apliquei" é indistinguível de "não
     achei nada". */
  function aplicarVocabulario(texto, termos, L){
    /* Idioma sem tabela NÃO vira português — ver `tabelaNumeros`. O termo
       ainda é achado quando a transcrição escreve a sigla em letras e dígitos;
       o que não acontece é a caça a números por extenso de outra língua. */
    const alvos = termos.map(t2 => ({ termo: t2, comp: compacto(t2) }))
                        .filter(a => a.comp.length >= 2)
                        .sort((a, b) => b.comp.length - a.comp.length);
    if (!alvos.length) return { texto, trocas: 0 };

    const ps = palavras(texto);
    const usada = new Array(ps.length).fill(false);
    const trocasList = [];

    const MAXJ = 8;                 // "cá i duzentos e trinta e cinco" tem sete palavras

    /* Duas passadas, e a ordem é o que impede o erro mais bobo.

       A primeira aceita SÓ acerto exato, da janela menor para a maior. Sem ela,
       "a ME21N" casaria com "ME21N" por distância 1 e o artigo seria engolido —
       o termo já estava escrito certo e mesmo assim a frase mudava.

       A segunda aceita distância, da janela maior para a menor: "eme vinte e um
       ene" tem que ganhar de "eme". */
    const varrer = (larguras, tolerar) => {
      for (const larg of larguras) {
        for (let i = 0; i + larg <= ps.length; i++) {
          if (usada.slice(i, i + larg).some(Boolean)) continue;
          const js = ps.slice(i, i + larg);
          const { sigla, temDigito } = siglaDaJanela(js, L);
          if (sigla.length < 2 || sigla.length > 24) continue;
          for (const alvo of alvos) {
            if (/\d/.test(alvo.comp) && !temDigito) continue;
            /* Teto proporcional: uma letra a mais ou a menos numa sigla curta,
               duas numa longa. Mais que isso vira chute. */
            const teto = tolerar ? (alvo.comp.length <= 5 ? 1 : 2) : 0;
            if (distancia(sigla, alvo.comp, teto) > teto) continue;
            for (let k = i; k < i + larg; k++) usada[k] = true;
            /* Já está escrito certo? Marca como usada e não troca. */
            const cru = texto.slice(js[0].i, js[js.length-1].f);
            if (cru !== alvo.termo) {
              trocasList.push({ i: js[0].i, f: js[js.length-1].f, termo: alvo.termo });
            }
            break;
          }
        }
      }
    };
    const cresc = Array.from({ length: MAXJ }, (_, k) => k + 1);
    varrer(cresc, false);                       // exato, do menor para o maior
    varrer(cresc.slice().reverse(), true);      // com tolerância, do maior para o menor
    if (!trocasList.length) return { texto, trocas: 0 };
    trocasList.sort((a, b) => b.i - a.i);           // de trás para frente: os índices não se movem
    let saida = texto;
    trocasList.forEach(tr => { saida = saida.slice(0, tr.i) + tr.termo + saida.slice(tr.f); });
    return { texto: saida, trocas: trocasList.length };
  }

  const PERFIL_CAMPOS = ['evSis','evQuem'];

  function pintarPerfil(){
    const tem = PERFIL_CAMPOS.some(id => ($(id).value || '').trim());
    $('evLimpar').classList.toggle('hide', !tem);
  }
  function gravarPerfil(){
    try {
      const p = {};
      PERFIL_CAMPOS.forEach(id => { const v = ($(id).value || '').trim(); if (v) p[id] = v; });
      if (Object.keys(p).length) sessionStorage.setItem(PERFIL_CHAVE, JSON.stringify(p));
      else sessionStorage.removeItem(PERFIL_CHAVE);
    } catch (e) {}     // aba anônima com armazenamento bloqueado: segue sem perfil
    pintarPerfil();
  }
  function lerPerfil(){
    try {
      const cru = sessionStorage.getItem(PERFIL_CHAVE);
      if (cru) {
        const p = JSON.parse(cru);
        PERFIL_CAMPOS.forEach(id => { if (p[id]) $(id).value = p[id]; });
      }
    } catch (e) {}
    lerDaUrl();
    pintarPerfil();
    try { pintarRecomendado(); } catch (e) {}
  }

  /* ---- link já preenchido ----

     `?modelo=evidencia&caso=CT-014&chamado=NAT-1234&sistema=S4P/100`

     Quem coordena o teste manda o link pronto — de uma automação do Jira, de uma
     planilha, do próprio chamado — e quem executa não digita nada. É o que faz um
     time inteiro produzir evidência no mesmo padrão sem ninguém ser treinado.

     Vem DEPOIS do perfil da aba de propósito: um link explícito é uma instrução
     de agora, e ganha do que estava guardado de antes.

     Um aviso que o produto precisa dar, e dá na política: o que vai na URL fica
     no histórico do navegador e nos registros de quem servir a página. Nome de
     sistema e número de chamado tudo bem; dado pessoal, não. */
  function lerDaUrl(){
    let q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    /* `pre` e `esperado` chegam do link do caso, montado pelo roteiro. São a
       CONDIÇÃO que alguém escreveu na planilha; o resto do documento é a que
       aconteceu. Ter as duas lado a lado é o ponto inteiro. */
    const mapa = { caso:'evCaso', chamado:'evChamado', sistema:'evSis',
                   quem:'evQuem', resultado:'evRes',
                   pre:'evPre', esperado:'evEsperado' };
    let veio = 0;
    const md = q.get('modelo');
    if (md && $('modelo') && [...$('modelo').options].some(o => o.value === md)) {
      $('modelo').value = md;
      $('modelo').dispatchEvent(new Event('change'));
      veio++;
    }
    for (const k in mapa) {
      const v = q.get(k); const el = $(mapa[k]);
      if (!v || !el) continue;
      if (el.tagName === 'SELECT') {
        if ([...el.options].some(o => o.value === v)) { el.value = v; veio++; }
      } else {
        /* A pré-condição é um parágrafo, e cortá-la em 120 seria entregar meia
           condição — pior do que nenhuma, porque parece completa. */
        const teto = (el.tagName === 'TEXTAREA') ? 2000 : 120;
        el.value = v.slice(0, teto); veio++;
      }
    }
    if (veio) {
      /* Dizer que veio do link, e não deixar a pessoa achar que a ferramenta
         adivinhou — ou pior, que outra pessoa mexeu na máquina dela. */
      const el = $('evNota') || $('lblChamado');
      if ($('evDica')) $('evDica').textContent = t('urlPreenchido', veio);
    }
  }
  /* ---- levar o perfil embora ----
     Quem quer persistência de verdade — entre visitas, entre máquinas, entre a
     equipe — leva um arquivo. É a única forma de oferecer isso sem que a gente
     guarde nada: o arquivo é dele, fica onde ele quiser, e não existe conta
     nossa para vazar. */
  $('evSalvar').onclick = () => {
    const p = {};
    ['evSis','evQuem'].forEach(id => { const v = ($(id).value || '').trim(); if (v) p[id] = v; });
    p.gerador = '__MARCA__';
    baixarBlob(new Blob([JSON.stringify(p, null, 2)], { type:'application/json' }),
               'perfil-__MARCA__.json'.toLowerCase());
  };
  $('evAbrir').onclick = () => $('evArq').click();
  $('evArq').onchange = e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const p = JSON.parse(r.result);
        ['evSis','evQuem'].forEach(id => { if (typeof p[id] === 'string') $(id).value = p[id]; });
        gravarPerfil();
        if (frames.length) buildPrompt();
        $('evArq').value = '';
      } catch (err) {
        $('evArq').value = '';
      }
    };
    r.readAsText(f);
  };

  $('evLimpar').onclick = () => {
    PERFIL_CAMPOS.forEach(id => { $(id).value = ''; });
    try { sessionStorage.removeItem(PERFIL_CHAVE); } catch (e) {}
    pintarPerfil();
    if (frames.length) buildPrompt();
  };
  /* "2027-03-01" não é data para ninguém ler num procedimento. O formato sai do
     idioma da página, que é o mesmo de quem vai executar. */
  function dataLegivel(iso){
    try {
      const [a, m, d] = String(iso).split('-').map(Number);
      return new Date(a, m - 1, d).toLocaleDateString(
        LOCALE_DE[LANG],
        { year:'numeric', month:'long', day:'numeric' });
    } catch (e) { return iso; }
  }

  function evDados(){
    const b = blocoAtual();
    const vazio = { caso:'', sistema:'', quem:'', chamado:'', resultado:'', inicio:null,
                    horaVisivel:false, hash:false, linhas:[], linhasCompletas:[], algum:false };
    // "Contexto para IA" não tem identificação: o que estiver digitado fica
    // guardado no campo, mas não entra no documento sem alguém pedir
    if (!b) return vazio;
    const v = id => ($(id).value || '').trim();
    const res = b.res ? $('evRes').value : '';
    /* O caso de teste não entra nesta lista: ele vira o título do documento, e
       repeti-lo na primeira linha é ruído logo no que alguém lê primeiro. */
    const amb = (b.amb && $('evAmb')) ? $('evAmb').value : '';
    const linhas = [
      [t(b.sis),     v('evSis')],
      [t('evAmb'),   amb],
      [t('guiaDono'),   b.proc ? v('evDono') : ''],
      [t('guiaValido'), b.proc && $('evValido').value ? dataLegivel($('evValido').value) : ''],
      [t(b.quem),    v('evQuem')],
      [t(b.chamado), v('evChamado')],
      /* A CONDIÇÃO VEM ANTES DO RESULTADO, e a ordem é o argumento: quem lê a
         evidência precisa saber em que situação a regra deveria valer antes de
         ler se ela valeu. Um resultado sem condição é uma opinião. */
      [t('evPre'),      b.cond ? v('evPre') : ''],
      [t('evEsperado'), b.cond ? v('evEsperado') : ''],
      [t('evRes'),   res ? t({ ok:'evR1', nok:'evR2', blq:'evR3' }[res]) : ''],
      // a hora só entra na identificação se o modelo pedir hora: num passo a
      // passo, "Início da gravação" é dado que ninguém foi buscar
      // a hora vem com o fuso colado: é uma coluna a menos para o auditor perguntar
      [t(b.ini),     (origemReal() == null || !querHora() || !b.temIni)
                       ? '' : dataHora(origemReal()) + '  (' + fuso(origemReal()) + ')'],
      /* O descarte da gravação é linha de identificação e não rodapé: quem
         audita um estudo com participante procura essa data na primeira página,
         e escondê-la no fim do documento é o mesmo que não tê-la. */
      [t('clipeDescarta'), clipesDescartadosEm || ''],
      /* Um documento consolidado tem que se declarar consolidado logo na
         abertura. Quem recebe cinco sessões costuradas num arquivo e não é
         avisado lê os passos como se fossem de uma pessoa só — que é a
         conclusão errada mais fácil de tirar de um estudo de usabilidade. */
      [t('juntarLinha'), sessoesJuntadas ? t('juntarLinhaV', sessoesJuntadas) : '']
    ].filter(([, val]) => val);
    return {
      caso: v('evCaso'), sistema: v('evSis'), quem: v('evQuem'),
      chamado: v('evChamado'), resultado: res, ambiente: amb, inicio: origemReal(),
      precondicao: b.cond ? v('evPre') : '', esperado: b.cond ? v('evEsperado') : '',
      horaVisivel: origemReal() != null && querHora(),
      hash: b.hash && $('evHash').checked,
      linhas,                       // o que entra na primeira página do documento
      // o zip não tem título onde pendurar o caso de teste, então lá ele volta
      linhasCompletas: (v('evCaso') ? [[t(b.caso), v('evCaso')]] : []).concat(linhas),
      algum: linhas.length > 0 || !!v('evCaso'),
      /* `algum` diz se o documento TEM bloco de identificação — e ele tem, mesmo
         que a pessoa não tenha digitado nada, porque a hora de início é deduzida
         da data do arquivo. Usar isso para acender a bolinha do passo 3 fazia a
         tela dizer "identificado" para quem nunca tocou no bloco.

         `digitado` é a outra pergunta, e é a que a bolinha faz: a pessoa
         escreveu ou escolheu alguma coisa aqui? Datas deduzidas não contam. */
      digitado: [v('evCaso'), v('evSis'), v('evQuem'), v('evChamado'), res, amb,
                 b.cond ? v('evPre') : '', b.cond ? v('evEsperado') : '',
                 b.proc ? v('evDono') : '', b.proc ? $('evValido').value : '']
                .filter(Boolean).length
    };
  }
  $('evRes').addEventListener('change', () => { if (typeof pintarSubpassos === 'function') pintarSubpassos(); });
  $('evAmb').addEventListener('change', () => { if (typeof pintarSubpassos === 'function') pintarSubpassos(); });
  evCampos.forEach(id => $(id).addEventListener('input', () => {
    if (id === 'evInicio') { $('evEst').classList.add('hide'); render(); }
    else if (frames.length) buildPrompt();
    if (PERFIL_CAMPOS.includes(id)) gravarPerfil();
    /* A bolinha do passo 3 é o retorno de ter preenchido o bloco — e ela não
       acendia ao digitar. Só repintava quando ALGUMA OUTRA coisa chamasse
       `counts()`: extrair de novo, mexer num quadro. Quem preenchia e ficava
       olhando via a bolinha continuar apagada, que é o oposto do que ela existe
       para dizer. */
    if (typeof pintarSubpassos === 'function') pintarSubpassos();
  }));
  lerPerfil();

  /* ---- o espelho, na partida ----
     A pergunta "sobrou alguma coisa aqui?" é feita uma vez, ao abrir, e é ela
     que faz o bloco do passo 1 aparecer. Sem `await`: ler o disco não pode
     atrasar a primeira tela de quem só quer apertar Gravar. */
  /* A caixa que ligava e desligava o espelho saiu do cartão de gravar: ele é
     padrão. `espelhoQuer()` continua lendo a mesma chave — quem já tinha
     desligado continua desligado, e o botão "jogar fora" do bloco de recuperação
     continua apagando o que está no disco. O que deixou de existir é a pergunta
     antes de cada gravação. */
  /* ---- o roteiro: ligar a caixa ---- */
  if ($('roteiroAbrir')) {
    $('roteiroAbrir').onclick = () => {
      const cx = $('roteiroCx');
      cx.classList.toggle('hide');
      if (!cx.classList.contains('hide')) $('roteiroTxt').focus();
    };
    $('roteiroUsar').onclick = () => {
      roteiro = lerRoteiro($('roteiroTxt').value);
      roteiroPos = 0;
      guardarRoteiro();
      pintarRoteiro();
      /* Já há quadros na mesa? Então o roteiro se aplica aos passos que existem,
         em ordem — é o caso de quem gravou primeiro e colou o roteiro depois. E
         só onde não há título: sobrescrever o que a pessoa escreveu à mão seria
         apagar trabalho dela com um clique. */
      const ps = listaDePassos();
      if (ps.length) {
        ps.forEach((pp, i) => {
          if (roteiro[i] && !tituloDoPasso(pp)) pp.quadros[0].nota = roteiro[i];
        });
        roteiroPos = Math.min(roteiro.length, ps.length);
        render();
      }
    };
    $('roteiroArqBtn').onclick = () => $('roteiroArq').click();
    $('roteiroArq').onchange = async () => {
      const f = $('roteiroArq').files[0]; if (!f) return;
      /* Uma planilha de casos exportada em `.csv` traz o passo na primeira
         coluna e o resultado esperado nas outras. Fica a primeira: o que vira
         título de passo é o que se FAZ, não o que se espera. */
      const txt = await f.text();
      /* B108: a segunda coluna (o resultado esperado) vem junto, depois de uma
         tabulação; o título continua sendo só a primeira. */
      $('roteiroTxt').value = txt.split(/\r?\n/)
        .map(l => l.split(/[;\t]|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(c => (c || '').trim().replace(/^"|"$/g, '')))
        .map(c => c[1] ? c[0] + '\t' + c[1] : (c[0] || ''))
        .join('\n');
      $('roteiroCx').classList.remove('hide');
      $('roteiroUsar').click();
      $('roteiroArq').value = '';
    };
    $('roteiroTirar').onclick = () => {
      roteiro = []; roteiroPos = 0;
      $('roteiroTxt').value = '';
      guardarRoteiro(); pintarRoteiro();
    };
    try {
      const v = sessionStorage.getItem(ROT_CHAVE);
      if (v) { $('roteiroTxt').value = v; roteiro = lerRoteiro(v); }
    } catch (e) {}
    pintarRoteiro();
  }

  /* ---- a gaveta de ajustes do passo 2 ----
     Fechada por padrão, e ela LEMBRA: quem abriu uma vez quase sempre é quem
     mexe sempre (troca o modelo de voz, usa a placa), e fechar de novo a cada
     recarga seria fazer essa pessoa procurar todo dia o que ela usa todo dia. */
  const AJUSTES_CHAVE = '__MARCA__.ajustes';
  if ($('ajustesBtn')) {
    const pintarGaveta = a => {
      $('ajustesCx').classList.toggle('aberta', a);
      $('ajustesBtn').setAttribute('aria-expanded', String(a));
    };
    let aberta = false;
    try { aberta = localStorage.getItem(AJUSTES_CHAVE) === 'sim'; } catch (e) {}
    pintarGaveta(aberta);
    $('ajustesBtn').onclick = () => {
      aberta = !aberta;
      pintarGaveta(aberta);
      try { localStorage.setItem(AJUSTES_CHAVE, aberta ? 'sim' : 'nao'); } catch (e) {}
      /* Abrir a gaveta é mexer nos ajustes: quem abre está dirigindo, e a
         varredura automática não disputa o volante. */
      cancelarVarreduraAgendada();
    };
  }

  if ($('espelhoAbrir')) $('espelhoAbrir').onclick = () => {
    if (espelhoLista[0]) trazerDoEspelho(espelhoLista[0]);
  };
  if ($('espelhoJogar')) $('espelhoJogar').onclick = async () => {
    if (!espelhoLista[0]) return;
    await descartarEspelho(espelhoLista[0].id);
    await pintarEspelho();
  };
  if ($('espelhoTodas')) $('espelhoTodas').onclick = () => {
    const ul = $('espelhoLista');
    ul.classList.toggle('hide');
    $('espelhoTodas').setAttribute('aria-expanded', String(!ul.classList.contains('hide')));
  };
  pintarEspelho();

  /* ---- impressão digital das imagens ----
     SHA-256 do JPEG exatamente como ele sai no documento. Prova que o arquivo
     não foi editado depois; NÃO prova conformidade com 21 CFR Part 11, SOX ou
     CSV, e o produto não diz em lugar nenhum que prova. */
  async function calcularHashes(kept, forcar){
    /* `forcar` existe para o roteiro de casos: a planilha registra a impressão
       das telas de cada execução, e essa é uma promessa dela — não do
       documento. Sem isso, a coluna saía vazia justamente para quem não marcou
       "hash" no bloco de identificação, que é a maioria. O documento continua
       imprimindo o hash só quando alguém pede. */
    if ((!forcar && !evDados().hash) || !(crypto.subtle && crypto.subtle.digest)) return;
    for (const f of kept) {
      if (f.hash) continue;
      try {
        const d = await crypto.subtle.digest('SHA-256', await bytesDoArquivo(telaDe(f)));
        f.hash = [...new Uint8Array(d)].map(b => pad2(b.toString(16))).join('');
      } catch (e) { f.hash = ''; }
    }
  }

  /* ================= aviso de dado sensível =================
     O OCR já lê a tela para pôr o texto no documento. Usar essa mesma leitura
     para procurar padrões de dado pessoal custa quase nada e resolve o pior
     jeito de descobrir o problema: pelo destinatário do PDF.

     A varredura é local, como todo o resto, e ela NÃO tarja sozinha — só diz
     onde olhar. Tarjar sem perguntar apagaria justamente o número que às vezes
     é a prova (um pedido, uma nota). Quem decide é quem executou o teste.

     Os padrões são deliberadamente conservadores: preferem deixar passar a
     gritar em cima de qualquer sequência de números. Um aviso que erra sempre
     vira um aviso que ninguém lê. */
  /* Extrai [{txt, x, y, w, h}] normalizado de qualquer um dos dois formatos que
     o Tesseract.js já usou. Sem caixas, devolve lista vazia — e a tarja
     automática se explica em vez de sumir. */
  /* B105 — O TÍTULO DO PASSO PELA BARRA DO FIORI. No Fiori não há código de
     transação: o nome do app fica na barra superior ("Gerenciar pedidos de
     compra"), sempre no mesmo lugar e com letra grande. Depois que a leitura
     da tela roda, cada passo SEM anotação ganha esse nome como título
     sugerido — editável, e nunca por cima do que a pessoa escreveu. Fora a
     marca (à esquerda) e o canto do usuário (à direita). */
  function tituloDaTela(f){
    const ps = (f && f.palavras) || [];
    const barra = ps.filter(w => (w.y + w.h / 2) < 0.075 && w.x > 0.06 && (w.x + w.w) < 0.86)
                    .sort((a, b) => a.x - b.x)
                    .map(w => String(w.txt || '').trim())
                    .filter(x => x.length >= 2 && /[A-Za-zÀ-ú]/.test(x));
    const t2 = barra.join(' ').replace(/\s+/g, ' ').trim();
    return (t2.length >= 4 && t2.length <= 80) ? t2 : '';
  }
  function sugerirTitulos(){
    let n = 0;
    let passos = []; try { passos = listaDePassos(); } catch (e) {}
    passos.forEach(p => {
      const f = p.quadros[0];
      if ((f.nota || '').trim()) return;
      const tt = tituloDaTela(f) || p.quadros.map(tituloDaTela).find(Boolean) || '';
      if (tt) { f.nota = tt; f.notaAuto = true; n++; }
    });
    if (n) render();
    return n;
  }
  try { window.__sugerirTitulos = () => sugerirTitulos(); } catch (e) {}
  function palavrasDoOcr(r, f){
    const d = r && r.data; if (!d) return [];
    let brutas = Array.isArray(d.words) ? d.words : null;
    if (!brutas && Array.isArray(d.blocks)) {
      brutas = [];
      d.blocks.forEach(b => (b.paragraphs || []).forEach(pa => (pa.lines || []).forEach(li =>
        (li.words || []).forEach(w => brutas.push(w)))));
    }
    if (!brutas || !brutas.length) return [];
    const W = f.img.w, H = f.img.h;
    return brutas.map(w => {
      const bb = w.bbox || {};
      if (bb.x1 == null) return null;
      return { txt: String(w.text || ''),
               x: bb.x0 / W, y: bb.y0 / H,
               w: (bb.x1 - bb.x0) / W, h: (bb.y1 - bb.y0) / H };
    }).filter(w => w && w.w > 0 && w.h > 0);
  }

  const PADROES = [
    { k:'cpf',      re:/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g },
    { k:'cnpj',     re:/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g },
    { k:'email',    re:/\b[\w.+-]+@[\w-]+\.[\w.-]{2,}\b/g },
    { k:'cartao',   re:/\b(?:\d[ -]?){13,16}\b/g },
    /* Telefone precisa PARECER telefone.
       A versão anterior aceitava dez dígitos seguidos sem pontuação nenhuma —
       e um número de pedido do SAP tem exatamente essa cara (4500001234). O
       aviso apontava "telefone" num número de documento, e depois que a tarja
       automática existiu isso deixou de ser barulho e virou risco: cobrir o
       número do pedido é apagar a prova que a evidência foi produzir.
       Agora exige pontuação de telefone, ou o 9 do celular com DDD colado. */
    { k:'telefone', re:/(?:\(\d{2}\)\s?9?\d{4}[- ]?\d{4}|\b\d{2}[ -]9?\d{4}[- ]\d{4}\b|\b\d{2}9\d{8}\b)/g }
  ];

  /* ---- ROSTO E NOME NUMA GRAVAÇÃO DE REUNIÃO ----

     O ACHADO, num documento real de 68 páginas: uma reunião de 14:50 com onze
     participantes virou 119 telas, e em quase todas há a fita de quadradinhos
     de vídeo — rosto, nome completo e cargo de onze pessoas, num arquivo que
     depois circula por e-mail. Nada disso é "dado sensível" para a varredura
     de texto: não está escrito, está desenhado.

     A pergunta que este aviso responde não é "tem rosto na imagem?" — para
     isso seria preciso um modelo de visão, e baixar um modelo contradiz a
     promessa. É "houve outra pessoa nesta gravação?", e essa a própria pessoa
     já respondeu: escolhendo o cenário de reunião ou de sessão com
     participante, ou gravando o áudio do computador, que numa chamada é a voz
     dos outros. Um aviso que se baseia no que foi declarado é honesto; um que
     adivinha rosto e erra é pior do que aviso nenhum.

     E ele não tarja nada sozinho. A tarja é queimada na imagem e não tem
     desfazer — cobrir automaticamente a fita de participantes apagaria, em
     algumas gravações, exatamente a prova de quem estava presente. */
  function motivoDePessoas(){
    const m = $('modelo').value;
    if (m === 'ata') return 'ata';
    if (m === 'usabilidade') return 'ux';
    const sys = ($('spkSysNome') && $('spkSysNome').value.trim()) || '';
    const txt = $('tr') ? $('tr').value : '';
    /* O canal do computador é a voz que não é a de quem grava. Se ela aparece
       na transcrição, havia gente do outro lado — em qualquer cenário. */
    if (sys && txt.indexOf(sys) >= 0) return 'canal';
    return '';
  }

  function avisarPessoas(){
    const cx = $('pessoasAviso'); if (!cx) return;
    const motivo = frames.filter(f => f.keep).length ? motivoDePessoas() : '';
    if (!motivo) { cx.classList.add('hide'); cx.innerHTML = ''; return; }
    cx.classList.remove('hide');
    cx.innerHTML = `<b>${esc(t('pessoasH'))}</b> ${esc(t('pessoas_' + motivo))} ` +
                   esc(t('pessoasP'));
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ghost sm'; b.id = 'pessoasTarjar';
    b.style.marginTop = '10px';
    b.textContent = t('pessoasBtn');
    /* Abre a lente no PRIMEIRO quadro mantido, já em modo de tarja: o aviso
       termina no lugar onde se faz a coisa, e não numa instrução para
       procurar o botão. */
    b.onclick = () => {
      const f = frames.find(x => x.keep); if (!f) return;
      abrirLente(frames.indexOf(f));
      setTimeout(() => { try { modoTarja(true); } catch (e) {} }, 120);
    };
    cx.appendChild(document.createElement('br'));
    cx.appendChild(b);
  }

  function varrerSensivel(){
    avisarPessoas();
    const kept = frames.filter(f => f.keep);
    const achados = {};        // tipo -> lista de números de passo
    kept.forEach((f, i) => {
      if (!f.ocr) return;
      PADROES.forEach(p => {
        p.re.lastIndex = 0;
        if (p.re.test(f.ocr)) (achados[p.k] = achados[p.k] || []).push(i + 1);
      });
    });
    const tipos = Object.keys(achados);
    const cx = $('sensAviso');
    if (!tipos.length) { cx.classList.add('hide'); cx.innerHTML = ''; return; }
    const partes = tipos.map(k => t('sens_' + k) + ' (' + t('sensPassos', achados[k].join(', ')) + ')');
    cx.classList.remove('hide');
    /* Quantas dessas ocorrências dá para cobrir com um clique. O número entra no
       botão porque um botão que diz só "tarjar tudo" não deixa ninguém decidir
       nada: cobrir 12 é uma coisa, cobrir 2 é outra. */
    const alvos = alvosSensiveis();
    cx.innerHTML = `<b>${t('sensH')}</b> ${t('sensP', partes.join('; '))}`;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ghost sm'; b.id = 'tarjarTudo';
    b.style.marginTop = '10px';
    if (alvos.total) {
      b.textContent = t(alvos.total === 1 ? 'sensTarjar1' : 'sensTarjar', alvos.total);
      b.onclick = () => tarjarAchados();
    } else {
      /* Dois motivos diferentes para não haver o que tarjar, e eles pedem
         explicações diferentes: ou o leitor não devolveu posição nenhuma, ou
         devolveu e o padrão não bateu em cima de nenhuma palavra. Dizer
         "indisponível" no segundo caso manda a pessoa procurar defeito onde não
         há. */
      const temCaixas = frames.some(f => f.palavras && f.palavras.length);
      b.textContent = t(temCaixas ? 'sensNaoAchou' : 'sensSemCaixa');
      b.disabled = true;
      b.title = t(temCaixas ? 'sensNaoAchouDica' : 'sensSemCaixaDica');
    }
    cx.appendChild(document.createElement('br'));
    cx.appendChild(b);
  }

  /* ---- tarjar tudo o que o aviso encontrou ----

     O aviso já sabe QUE existe um CPF na tela; as caixas do OCR sabem ONDE. O
     que faltava era o clique entre as duas coisas — e ele continua sendo um
     clique da pessoa, nunca automático: tarjar sozinho apagaria justamente o
     número que às vezes é a prova. */
  function alvosSensiveis(){
    let total = 0;
    const porFrame = new Map();
    frames.filter(f => f.keep).forEach(f => {
      if (!f.palavras || !f.palavras.length) return;
      /* O padrão quase nunca cabe numa palavra só. "(11) 98888-7777" chega do
         OCR como dois pedaços, e um CPF costuma vir partido no ponto. Então a
         busca é por JANELAS de até três palavras vizinhas da mesma linha — e a
         tarja cobre a união das caixas, que é o retângulo que a pessoa
         desenharia à mão. */
        const ps = f.palavras;
      const usada = new Array(ps.length).fill(false);
      const lista = [];
      for (let tam = 3; tam >= 1; tam--) {
        for (let i = 0; i + tam <= ps.length; i++) {
          if (usada.slice(i, i + tam).some(Boolean)) continue;
          const grupo = ps.slice(i, i + tam);
          // mesma linha: as caixas têm que se sobrepor verticalmente
          const mesmaLinha = grupo.every(w =>
            Math.abs((w.y + w.h / 2) - (grupo[0].y + grupo[0].h / 2)) < grupo[0].h * 0.8);
          if (!mesmaLinha) continue;
          const txt = grupo.map(w => w.txt).join(' ');
          const bate = PADROES.some(p => { p.re.lastIndex = 0; return p.re.test(txt); });
          if (!bate) continue;
          for (let k = i; k < i + tam; k++) usada[k] = true;
          const x0 = Math.min(...grupo.map(w => w.x)), y0 = Math.min(...grupo.map(w => w.y));
          const x1 = Math.max(...grupo.map(w => w.x + w.w)), y1 = Math.max(...grupo.map(w => w.y + w.h));
          lista.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
        }
      }
      if (lista.length) { porFrame.set(f, lista); total += lista.length; }
    });
    return { total, porFrame };
  }

  function tarjarAchados(){
    const { total, porFrame } = alvosSensiveis();
    if (!total) return;
    let novas = 0;
    porFrame.forEach((lista, f) => {
      f.tarjas = f.tarjas || [];
      lista.forEach(w => {
        /* Uma folga de 0,6% em volta: o OCR aperta a caixa nos pixels da letra,
           e uma tarja rente deixa meia perna do "9" aparecendo na borda. */
        const m = 0.006;
        const x = Math.max(0, w.x - m), y = Math.max(0, w.y - m);
        const cx2 = Math.min(1 - x, w.w + m * 2), cy2 = Math.min(1 - y, w.h + m * 2);
        const igual = f.tarjas.some(t2 => Math.abs(t2.x - x) < .004 && Math.abs(t2.y - y) < .004);
        if (!igual) { f.tarjas.push({ x, y, w: cx2, h: cy2 }); novas++; }
      });
      f.tarjado = null;   // a imagem queimada precisa ser refeita
      f.hash = null;      // e o hash descrevia a imagem sem tarja
    });
    render();
    if (lenteI >= 0) pintarLente();
    const b = $('tarjarTudo');
    if (b) { b.disabled = true; b.textContent = t('sensTarjado', novas); }
  }

  /* ================= tarjar =================
     O caso de evidência esbarra sempre no mesmo muro: a tela tem dado de
     produção. Até aqui a única saída era descartar o quadro inteiro — e com ele
     a prova. Agora dá para cobrir a área e seguir.

     Três decisões que fazem isso ser tarja de verdade, e não desenho por cima:

     1. As coordenadas são normalizadas (0 a 1). A miniatura tem 158 px, a lente
        tem 900 e o PDF tem outra escala; guardar pixels amarraria a tarja a uma
        das três.
     2. A tarja é QUEIMADA numa imagem nova, e é essa que vai para o PDF, o
        Word, o ZIP e o JSON. O original fica só na memória desta aba e nunca é
        exportado — não existe "camada" para alguém remover depois.
     3. A impressão digital é calculada sobre a imagem JÁ tarjada, senão o hash
        provaria um arquivo que ninguém recebeu. */
  /* Devolve a IMAGEM (o objeto), não a URL. O nome mudou junto — era `imgFinal`
     e devolvia string — de propósito: com um objeto no lugar de uma string,
     qualquer lugar que tivesse ficado para trás cairia em silêncio, escrevendo
     "[object Object]" num `src`. Renomear transforma esse silêncio em erro. */
  const telaDe = f => f.tarjado || f.img;

  /* ================= destaque: retângulo, seta e caneta =================

     A tarja ESCONDE; o destaque APONTA. São a mesma mecânica e propósitos
     opostos, e por isso convivem no mesmo lugar e na mesma imagem queimada:
     quem recebe o documento não tem como remover nem um nem outro.

     Numa evidência de teste o destaque é o que transforma "a tela estava assim"
     em "olhe este campo" — e é metade do valor de um passo a passo. As
     coordenadas são normalizadas de 0 a 1, como as tarjas, porque a miniatura, a
     lente e o PDF têm escalas diferentes.

     A espessura sai da MAIOR dimensão da imagem, e não de pixels fixos: um traço
     de 3 px é grosso num quadro de 640 e invisível num de 3840. */
  const MK_CORES = ['#e0281e', '#ffcc00', '#1e6ee0'];
  let mkCor = MK_CORES[0];

  /* 0,6% da maior dimensão. Medido na tela: a 0,38% o traço sumia numa captura
     de 1920 impressa em A4 — e um destaque que não se vê à primeira vista não é
     destaque. */
  function tracoDe(c){ return Math.max(3, Math.round(Math.max(c.width, c.height) * 0.006)); }

  /* Desenha um destaque num contexto de canvas já dimensionado como a imagem. */
  function desenharMarca(x, c, m){
    const W = c.width, H = c.height;
    x.strokeStyle = m.cor || MK_CORES[0];
    x.fillStyle = m.cor || MK_CORES[0];
    x.lineWidth = tracoDe(c);
    x.lineCap = 'round'; x.lineJoin = 'round';
    if (m.tipo === 'ret') {
      x.strokeRect(m.x * W, m.y * H, m.w * W, m.h * H);
      return;
    }
    if (m.tipo === 'seta') {
      const x1 = m.x1 * W, y1 = m.y1 * H, x2 = m.x2 * W, y2 = m.y2 * H;
      x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke();
      /* A ponta cresce com o traço, senão uma seta longa numa imagem grande
         termina num espeto fino que ninguém vê. */
      const ang = Math.atan2(y2 - y1, x2 - x1), L = x.lineWidth * 4.5, ab = 0.45;
      x.beginPath();
      x.moveTo(x2, y2);
      x.lineTo(x2 - L * Math.cos(ang - ab), y2 - L * Math.sin(ang - ab));
      x.lineTo(x2 - L * Math.cos(ang + ab), y2 - L * Math.sin(ang + ab));
      x.closePath(); x.fill();
      return;
    }
    if (m.tipo === 'caneta' && m.pts && m.pts.length > 1) {
      x.beginPath();
      x.moveTo(m.pts[0][0] * W, m.pts[0][1] * H);
      for (let i = 1; i < m.pts.length; i++) x.lineTo(m.pts[i][0] * W, m.pts[i][1] * H);
      x.stroke();
    }
  }

  const temSobreposicao = f => (f.tarjas && f.tarjas.length) || (f.marcas && f.marcas.length);

  /* ================= COPIAR A TELA =================
   *
   * O pedido veio do uso: apontar o defeito e colar a figura num chamado ou num
   * chat NA HORA, sem esperar o documento. O documento continua sendo a prova;
   * isto é o recado que se manda enquanto ela fica pronta.
   *
   * TRÊS COISAS QUE ESTA FUNÇÃO PRECISA RESOLVER, e nenhuma é óbvia:
   *
   * 1. COPIA A FIGURA COM AS MARCAS, e não a limpa. Copiar a tela sem as setas
   *    seria copiar exatamente o que não interessa. Ao vivo as marcas são vetor
   *    e não estão queimadas — então queima ESTE quadro, agora. É o custo de um
   *    canvas de 1920 num gesto explícito, e não a cada seta; e não se perde:
   *    o quadro fica queimado, adiantando o que o "parar" faria.
   *
   * 2. PNG, E NÃO O FORMATO DO QUADRO. Os quadros nascem WebP (ver `FORMATO`),
   *    e a área de transferência do Chrome só aceita `image/png` para imagem.
   *    Um WebP ali é recusado sem explicação.
   *
   * 3. A PROMESSA VAI DENTRO DO `ClipboardItem`. Queimar e reencodar levam mais
   *    tempo que a ativação do clique, e um `await` antes da escrita perderia o
   *    gesto — o navegador recusa com "not allowed". `ClipboardItem` aceita uma
   *    promessa de blob exatamente para isto: a escrita é PEDIDA no clique e o
   *    trabalho acontece dentro dela. */
  async function pngDoQuadro(f){
    if (temSobreposicao(f) && !f.tarjado) await queimarTarjas(f);
    const im = telaDe(f);
    await im.pronta;
    const bitmap = await carregarImagem(im.url);
    const c = document.createElement('canvas');
    c.width = im.w; c.height = im.h;
    c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
    return await new Promise((ok, err) => {
      c.toBlob((b) => (b ? ok(b) : err(new Error('PNG'))), 'image/png');
    });
  }

  function copiarTela(f){
    if (!f) return Promise.reject(new Error('sem quadro'));
    if (!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem))
      return Promise.reject(new Error(t('copSemSuporte')));
    return navigator.clipboard.write([
      new ClipboardItem({ 'image/png': pngDoQuadro(f) })
    ]);
  }

  async function queimarTarjas(f){
    if (!temSobreposicao(f)) { f.tarjado = null; f.hash = null; f.ocr = f.ocr || ''; recolherImagens(); return; }
    await f.img.pronta;
    const im = await carregarImagem(f.img.url);
    const c = document.createElement('canvas');
    c.width = f.img.w; c.height = f.img.h;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0, c.width, c.height);
    /* A tarja vem PRIMEIRO e o destaque depois: uma seta apontando para um campo
       coberto continua fazendo sentido; um preto por cima da seta, não. */
    x.fillStyle = '#000';
    (f.tarjas || []).forEach(t => x.fillRect(
      Math.round(t.x * c.width), Math.round(t.y * c.height),
      Math.max(1, Math.round(t.w * c.width)), Math.max(1, Math.round(t.h * c.height))));
    (f.marcas || []).forEach(m => desenharMarca(x, c, m));
    f.tarjado = novaImagem(c, parseFloat($('quality').value) || 0.8);
    await f.tarjado.pronta;
    recolherImagens();             // a queimada anterior deste quadro, se havia
    f.hash = null;                 // a imagem mudou: o hash antigo não vale mais
    /* E o texto lido antes da tarja some junto. Ele foi lido da imagem inteira e
       pode conter exatamente o que acabou de ser coberto — mantê-lo publicaria o
       dado no documento com a tarja aplicada ao lado. Basta reler. */
    f.ocr = '';
  }

  /* Antes de qualquer exportação: garante que toda tarja desenhada virou pixel
     preto. É barato quando não há tarja nenhuma — sai na primeira linha. */
  async function aplicarTarjas(lista){
    for (const f of lista) {
      if (temSobreposicao(f) && !f.tarjado) await queimarTarjas(f);
    }
  }

  const temTarja = () => frames.some(f => f.tarjas && f.tarjas.length);

  /* ================= recortar =================
     Gravação de tela inteira traz barra de tarefas, notificação e a janela que
     ficou aberta atrás. Numa mesma gravação a área que interessa costuma ser a
     mesma, e por isso o recorte nasceu valendo para TODOS os quadros de uma vez.

     O QUE FALTAVA, e o relato de uso pegou: recortar SÓ ESTA tela. Acontece
     toda hora — uma janela de erro que abriu menor, um pop-up no canto, uma
     tela que veio de outro monitor. Aplicar em todos ali é destruir 39 quadros
     para consertar 1, e o "desfazer o corte" devolvia os 40 juntos.

     Agora são dois botões, e a diferença está escrita neles. O de sempre
     continua sendo o de sempre — quem já usava não muda de gesto.

     Ele é destrutivo como a tarja — o que sai no documento é a imagem recortada
     — mas guarda o original em memória, então "tirar o corte" devolve tudo sem
     precisar extrair de novo. É por isso que o corte de um quadro só pode
     conviver com o corte geral: cada quadro guarda o SEU original. */
  let recorte = null;         // {x,y,w,h} normalizado, ou null

  /* `alvo` vazio quer dizer "todos os quadros", que é o comportamento antigo e
     continua sendo o padrão. Com um quadro dentro, o recorte é dele e o
     `recorte` global não é tocado — senão cortar uma tela reescreveria a área
     que vale para as outras 39. */
  async function aplicarRecorte(alvo){
    const lista = alvo ? [alvo] : frames;
    for (const f of lista) {
      if (!f.orig) f.orig = f.img;                  // guarda uma vez só
      const base = f.orig;
      /* Qual área vale para ESTE quadro: a dele, se ele tiver uma própria; a
         geral, se não. Uma pergunta só, para não haver dois lugares decidindo
         a mesma coisa. */
      const area = f.recorte || (alvo ? null : recorte);
      if (!area) { f.img = base; f.tarjado = null; f.hash = null; delete f.recorte; continue; }
      /* `area`, e não uma variável chamada `recorte` de novo: sombrear aqui o
         `recorte` de fora é a mesma armadilha que uma segunda função com o
         mesmo nome — funciona, e engana quem lê. */
      await base.pronta;
      const im = await carregarImagem(base.url);
      const sx = Math.round(area.x * base.w), sy = Math.round(area.y * base.h);
      const sw = Math.max(8, Math.round(area.w * base.w));
      const sh = Math.max(8, Math.round(area.h * base.h));
      const c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
      f.img = novaImagem(c, parseFloat($('quality').value) || 0.8);
      await f.img.pronta;
      /* Tarja e recorte não se compõem bem: as coordenadas da tarja eram
         relativas à imagem inteira e deixariam de apontar o mesmo lugar. Em vez
         de recalcular e errar por um pixel numa evidência, as tarjas do quadro
         são desfeitas e a pessoa refaz sobre a imagem nova. */
      f.tarjas = []; f.tarjado = null; f.hash = null; f.ocr = '';
    }
    /* Uma vez no fim, e não a cada quadro: recortar 300 telas trocaria 300
       imagens, e varrer a lista inteira 300 vezes é trabalho ao quadrado. */
    recolherImagens();
  }

  /* ================= a lente de um passo =================
     A miniatura de 158 px serve para escolher, não para conferir. Aqui o passo
     abre grande e ganha as três correções que antes obrigavam a sair do cartão:
     a anotação, a hora, e o que o reconhecimento de voz entendeu errado. */
  let lenteI = -1, lenteVoltar = null;

  /* As falas que caem na janela deste passo, com o índice que elas ocupam na
     transcrição — é por ele que a correção volta para o texto de origem. */
  function cuesDoFrame(i){
    const { cues } = parseTranscript($('tr').value);
    if (!cues.length || !frames[i]) return [];
    const kept = frames.filter(f => f.keep);
    const k = kept.indexOf(frames[i]);
    const dur = duracaoTotal();
    const a = frames[i].t;
    // frame descartado não tem "próximo mantido": a janela vai até o frame
    // seguinte da lista, para a lente ainda mostrar alguma coisa
    const b = k >= 0
      ? (k + 1 < kept.length ? kept[k+1].t : dur + 0.001)
      : (i + 1 < frames.length ? frames[i+1].t : dur + 0.001);
    return cues.map((c, idx) => ({ ...c, idx })).filter(c => c.b > a && c.a < b);
  }

  /* Corrigir uma fala reescreve a transcrição de origem, e não uma cópia: se o
     documento dissesse ME21N e a transcrição completa continuasse dizendo
     "emê vinte e um ene", a evidência se contradiria dentro do próprio PDF. */
  function trocarFala(idx, texto){
    const { cues } = parseTranscript($('tr').value);
    if (!cues[idx]) return;
    cues[idx].t = texto.replace(/\s+/g, ' ').trim();
    $('tr').value = 'WEBVTT\n\n' + cues.filter(c => c.t).map(c =>
        `${tempoLegenda(c.a,false)} --> ${tempoLegenda(c.b,false)}\n${c.t}`).join('\n\n') + '\n';
    refreshTr();
    counts();
  }

  /* ---- desenhar e apagar tarjas dentro da lente ---- */
  let tarjando = false, cortando = false, arrasto = null;

  function pintarTarjas(){
    const f = frames[lenteI];
    const cx = $('lenteTarjas'); cx.innerHTML = '';
    if (!f) return;
    /* `caixa` e não `t`: o nome curto sombreava a função de tradução, e a
       primeira linha que chamasse t('...') dentro do laço quebraria. */
    (f.tarjas || []).forEach((caixa, i) => {
      const el = document.createElement('i');
      el.style.cssText = `left:${caixa.x*100}%;top:${caixa.y*100}%;` +
                         `width:${caixa.w*100}%;height:${caixa.h*100}%`;
      el.title = t('tarjaTirar');
      el.onclick = () => {
        if (!tarjando) return;
        f.tarjas.splice(i, 1);
        queimarTarjas(f).then(() => { pintarLente(); render(); });
      };
      cx.appendChild(el);
    });
    $('tarjaLimpar').classList.toggle('hide', !(f.tarjas && f.tarjas.length));
    $('tarjaMsg').textContent = (f.tarjas && f.tarjas.length)
      ? t('tarjaN', f.tarjas.length)
      : (tarjando ? t('tarjaComo') : '');
  }

  /* ---- destaque na lente ---- */
  let mkFerramenta = null;          // null | 'ret' | 'seta' | 'caneta'
  const marcando = () => !!mkFerramenta;
  /* As duas superfícies de marcação, criadas mais abaixo por `ligarMarcacao`.
     A da lente existe desde que a página carrega; a da janelinha nasce e morre
     com a janela de edição. Cada uma guarda o PRÓPRIO arrasto: uma variável só
     para as duas funcionaria hoje — não dá para arrastar nas duas ao mesmo
     tempo — e seria um defeito esperando o dia em que der. */
  let supLente = null, supPip = null;

  /* ---- O DESENHO DAS MARCAS, SEM SABER EM QUE DOCUMENTO ESTÁ ----
   *
   * Ele era escrito contra o `document` da aba e contra `frames[lenteI]`, e
   * isso bastava enquanto existia UMA superfície de marcação: a lente, na
   * revisão. Agora são duas — a lente e a janelinha, durante a gravação.
   *
   * A saída barata seria copiar estas trinta linhas para a segunda. Isso é a
   * lista paralela de sempre: no dia em que uma ferramenta nova nascer, ela
   * nasce numa superfície e não na outra, e o defeito só aparece quando alguém
   * tenta usá-la do lado errado.
   *
   * O VIEWBOX É 0–1000 e o `preserveAspectRatio` é `none`: a mesma marca
   * desenha igual numa figura de 300px e numa de 1920. É por isso que a
   * janelinha pode ser pequena sem que a marcação saia errada — ela guarda
   * fração, e não pixel. */
  function pintarMarcasEm(sv, marcas, emCurso){
    if (!sv) return;
    /* O DOCUMENTO SAI DO ELEMENTO, e não do `document` global. Um nó criado
       pelo documento da aba e enxertado no documento da janelinha é um nó de
       outro documento — e `ownerDocument` responde sempre pelo lugar onde o
       desenho vai morar, seja qual for a janela. */
    const doc = sv.ownerDocument;
    sv.innerHTML = '';
    const NS = 'http://www.w3.org/2000/svg';
    const cria = (tag, attrs) => {
      const el = doc.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      /* Sem isto o preserveAspectRatio="none" esticaria o traço junto com a
         imagem, e um destaque numa tela 16:9 sairia com a linha vertical fina e
         a horizontal grossa. */
      el.setAttribute('vector-effect', 'non-scaling-stroke');
      return el;
    };
    const todas = (marcas || []).slice();
    if (emCurso) todas.push(emCurso);
    todas.forEach(m => {
      const cor = m.cor || MK_CORES[0];
      if (m.tipo === 'ret') {
        sv.appendChild(cria('rect', { x: m.x*1000, y: m.y*1000, width: m.w*1000, height: m.h*1000,
          fill: 'none', stroke: cor, 'stroke-width': 4 }));
      } else if (m.tipo === 'seta') {
        sv.appendChild(cria('line', { x1: m.x1*1000, y1: m.y1*1000, x2: m.x2*1000, y2: m.y2*1000,
          stroke: cor, 'stroke-width': 4, 'stroke-linecap': 'round' }));
        const ang = Math.atan2((m.y2-m.y1), (m.x2-m.x1)), L = 26, ab = 0.45;
        sv.appendChild(cria('polygon', { points:
          `${m.x2*1000},${m.y2*1000} ` +
          `${m.x2*1000 - L*Math.cos(ang-ab)},${m.y2*1000 - L*Math.sin(ang-ab)} ` +
          `${m.x2*1000 - L*Math.cos(ang+ab)},${m.y2*1000 - L*Math.sin(ang+ab)}`,
          fill: cor }));
      } else if (m.tipo === 'caneta' && m.pts && m.pts.length > 1) {
        sv.appendChild(cria('polyline', {
          points: m.pts.map(pt => `${pt[0]*1000},${pt[1]*1000}`).join(' '),
          fill: 'none', stroke: cor, 'stroke-width': 4,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      }
    });
  }

  /* A LENTE É UMA DAS DUAS SUPERFÍCIES, e não mais a dona do desenho. O que
     sobra aqui é o que só existe nela: os dois botões que aparecem quando há
     marca para desfazer ou limpar. */
  function pintarMarcas(){
    const f = frames[lenteI];
    pintarMarcasEm($('lenteMarcas'), f && f.marcas, supLente && supLente.emCurso());
    const n = f && f.marcas ? f.marcas.length : 0;
    $('mkDesfazer').classList.toggle('hide', !n);
    $('mkLimpar').classList.toggle('hide', !n);
  }

  function pintarCores(){
    const cx = $('mkCores'); cx.innerHTML = '';
    MK_CORES.forEach(cor => {
      const b = document.createElement('button');
      b.style.background = cor;
      b.className = cor === mkCor ? 'sel' : '';
      b.title = t('mkCor');
      b.onclick = () => { mkCor = cor; pintarCores(); };
      cx.appendChild(b);
    });
  }

  function modoMarca(qual){
    if (qual) soEste('marca');
    mkFerramenta = qual;
    $('lenteImgCx').classList.toggle('marcando', !!qual);
    [['mkRet','ret'], ['mkSeta','seta'], ['mkCaneta','caneta']].forEach(([id, k]) => {
      $(id).classList.toggle('ghost', mkFerramenta !== k);
    });
    if (qual) $('tarjaMsg').textContent = t('mkComo');
    else pintarTarjas();
    pintarMarcas();
  }

  $('mkModo').onclick = () => {
    const abrir = $('mkBox').classList.contains('hide');
    $('mkBox').classList.toggle('hide', !abrir);
    if (abrir) { pintarCores(); modoMarca('ret'); }
    else modoMarca(null);
  };
  $('mkRet').onclick    = () => modoMarca(mkFerramenta === 'ret' ? null : 'ret');
  $('mkSeta').onclick   = () => modoMarca(mkFerramenta === 'seta' ? null : 'seta');
  $('mkCaneta').onclick = () => modoMarca(mkFerramenta === 'caneta' ? null : 'caneta');
  $('mkDesfazer').onclick = async () => {
    const f = frames[lenteI]; if (!f || !f.marcas || !f.marcas.length) return;
    f.marcas.pop();
    await queimarTarjas(f); pintarLente(); render();
  };
  $('mkLimpar').onclick = async () => {
    const f = frames[lenteI]; if (!f) return;
    f.marcas = [];
    await queimarTarjas(f); pintarLente(); render();
  };

  /* ---- UM MODO DE CADA VEZ ----

     O DEFEITO QUE ISTO CONSERTA: "Cortar as bordas" desenhava um retângulo em
     vez de cortar. O caminho era este — abrir "Apontar na imagem" (que já entra
     com o retângulo escolhido) e depois clicar em "Cortar as bordas". O botão
     do corte desligava a tarja e esquecia o destaque, e o `pointerdown` testa
     `marcando()` PRIMEIRO: o arrasto virava um retângulo desenhado, e o corte
     nunca acontecia.

     A causa não era o esquecimento, era o desenho: cada botão desligava à mão a
     lista dos outros dois, e essa lista mora em três lugares que ninguém
     atualiza junto. Agora existe UM lugar que sabe quem está ligado. Um modo
     novo amanhã entra aqui e os outros o respeitam sem que ninguém lembre. */
  function soEste(qual){
    if (qual !== 'tarja' && tarjando)      modoTarja(false);
    if (qual !== 'crop'  && cortando)      modoCrop(false);
    if (qual !== 'marca' && mkFerramenta)  modoMarca(null);
  }

  function modoTarja(on){
    if (on) soEste('tarja');
    tarjando = on;
    $('lenteImgCx').classList.toggle('tarjando', on);
    $('tarjaModo').textContent = t(on ? 'tarjaFim' : 'tarjaBtn');
    $('tarjaModo').classList.toggle('ghost', !on);
    pintarTarjas();
  }

  /* ---- MARCAR DEPOIS: ESTE QUADRO ABRE UM PASSO, OU JUNTA AO ANTERIOR ----
   *
   * O `junto` só nascia na captura, pelo botão "mais uma tela deste passo" da
   * janelinha — e não havia como mudar de ideia depois. Quem não conseguiu
   * marcar durante o teste (mãos no sistema, aba atrás da tela compartilhada)
   * ficava com o agrupamento que o detector adivinhou, sem apelação.
   *
   * Agora muda aqui, com a imagem grande na frente. É a mesma razão que já
   * moveu a anotação para a revisão: descrever — ou agrupar — uma tela que não
   * se está vendo é a pior hora possível para decidir qualquer coisa.
   *
   * O PRIMEIRO QUADRO MANTIDO NÃO TEM A QUEM SE JUNTAR, e o `listaDePassos` já
   * sabe disso: ele abre um passo mesmo marcado como `junto`. O botão diz isso
   * em vez de mentir que está desligado. */
  function primeiroMantido(){
    return frames.find(f => f.keep) || null;
  }
  function pintarPassoBtn(){
    const b = $('passoModo'); if (!b) return;
    const f = frames[lenteI];
    if (!f) { b.classList.add('hide'); return; }
    b.classList.remove('hide');
    const ehPrimeiro = f === primeiroMantido();
    b.disabled = ehPrimeiro;
    b.title = ehPrimeiro ? t('passoPrimeiro') : '';
    /* O rótulo diz o ESTADO, e não a ação: "Abre um passo" com o botão aceso
       significa que ele abre. Rótulo de ação num botão de duas posições é o
       que faz a pessoa apertar para conferir o que ele estava fazendo. */
    b.textContent = (!f.junto || ehPrimeiro) ? t('passoBtn') : t('passoJunta');
    b.setAttribute('aria-pressed', String(!f.junto || ehPrimeiro));
  }
  function virarPasso(){
    const f = frames[lenteI];
    if (!f || f === primeiroMantido()) return;
    if (f.junto) delete f.junto; else f.junto = true;
    /* A grade inteira é repintada: mudar um quadro renumera os passos abaixo
       dele, e uma fileira com dois "Passo 4" lê-se como defeito. */
    const i = lenteI;
    render(); lenteI = i;
    pintarLente();
  }
  if ($('passoModo')) $('passoModo').onclick = virarPasso;

  $('tarjaModo').onclick = () => modoTarja(!tarjando);

  /* `soEsta` diz se o próximo arrasto corta SÓ este quadro ou todos. Ele é uma
     propriedade do modo, e não um segundo modo: o gesto é o mesmo arrasto, e
     dois modos de arrastar seriam dois caminhos para a mesma coisa. */
  let cortarSoEsta = false;
  function modoCrop(on, soEsta){
    if (on) soEste('crop');
    cortando = on;
    cortarSoEsta = !!(on && soEsta);
    $('lenteImgCx').classList.toggle('tarjando', on || tarjando);
    $('cropModo').textContent = t(on && !cortarSoEsta ? 'cropFim' : 'cropBtn');
    $('cropModo').classList.toggle('ghost', !(on && !cortarSoEsta));
    if ($('cropUma')) {
      $('cropUma').textContent = t(cortarSoEsta ? 'cropFim' : 'cropUmaBtn');
      $('cropUma').classList.toggle('ghost', !cortarSoEsta);
    }
    if (on) $('tarjaMsg').textContent = t(cortarSoEsta ? 'cropComoUma' : 'cropComo');
    else pintarTarjas();
  }
  $('cropModo').onclick = () => modoCrop(!(cortando && !cortarSoEsta), false);
  /* ---- fixar este quadro ---- */
  function pintarFixar(){
    const b = $('fixarModo'); if (!b) return;
    const f = frames[lenteI];
    const on = !!(f && f.fixo);
    b.textContent = t(on ? 'fixarTirar' : 'fixarBtn');
    b.classList.toggle('ghost', on);
  }
  if ($('fixarModo')) $('fixarModo').onclick = () => {
    const f = frames[lenteI]; if (!f) return;
    if (f.fixo) delete f.fixo; else f.fixo = true;
    /* Fixar não muda `keep`: um quadro descartado pode ser fixado para
       sobreviver ao próximo lote quando alguém o trouxer de volta. Fixar é
       sobre o automático, e manter é sobre a pessoa. */
    pintarFixar(); render();
    $('tarjaMsg').textContent = t(f.fixo ? 'fixarFeito' : 'fixarSaiu');
  };
  if ($('cropUma')) $('cropUma').onclick = () => modoCrop(!(cortando && cortarSoEsta), true);
  /* Desfazer devolve TUDO: o corte geral e os cortes de quadro. Um botão que
     desfizesse só metade deixaria a pessoa com um documento meio cortado e sem
     nenhum jeito de saber quais telas ainda estão. */
  $('cropTirar').onclick = async () => {
    recorte = null;
    frames.forEach(f => { delete f.recorte; });
    $('tarjaMsg').textContent = t('cropIndo');
    await aplicarRecorte();
    $('cropTirar').classList.add('hide');
    pintarLente(); render();
    $('tarjaMsg').textContent = t('cropSaiu');
  };
  /* A MESMA `copiarTela` do editor ao vivo. O que muda é de onde vem o quadro e
     onde a resposta é escrita — a regra de copiar mora num lugar só. */
  if ($('copiarImg')) $('copiarImg').onclick = () => {
    const f = frames[lenteI]; if (!f) return;
    $('tarjaMsg').textContent = t('copIndo');
    copiarTela(f)
      .then(() => {
        /* A grade repinta: copiar queimou a figura, e a miniatura passa a
           mostrar as marcas. Sem isto a pessoa copiaria a tela apontada e veria
           a miniatura limpa do lado, o que se lê como defeito. */
        pintarLente(); render();
        /* A CONFIRMAÇÃO VEM DEPOIS DA REPINTAGEM, e não antes: `pintarLente`
           chama `pintarTarjas`, que é dona de `#tarjaMsg` e reescreve a linha.
           Escrita antes, a confirmação sumia no mesmo instante — é a terceira
           vez que dois escritores no mesmo espaço mordem esta feature, e das
           três esta foi a que a régua pegou sozinha. */
        $('tarjaMsg').textContent = t('copFeito');
      })
      .catch((e) => { $('tarjaMsg').textContent = t('copFalhou', (e && e.message) || String(e)); });
  };

  $('tarjaLimpar').onclick = () => {
    const f = frames[lenteI]; if (!f) return;
    f.tarjas = [];
    queimarTarjas(f).then(() => { pintarLente(); render(); });
  };

  /* ---- UM GESTO DE MARCAÇÃO, DUAS JANELAS ----
   *
   * `sup` diz ONDE: o contêiner que recebe o ponteiro, a figura que define o
   * sistema de coordenadas (a caixa DELA, e não a do contêiner — o contêiner
   * pode ter borda), o SVG onde a prévia é desenhada, e qual quadro está sendo
   * marcado. O que ele não diz é a REGRA do gesto: o que conta como arrasto, o
   * que é clique parado, de quanto em quanto a caneta guarda um ponto. Isso
   * mora aqui, uma vez, e as duas janelas obedecem.
   *
   * A FERRAMENTA E A COR SÃO AS MESMAS VARIÁVEIS nas duas: quem escolheu a
   * seta vermelha ao vivo continua com a seta vermelha na revisão. Duas
   * seleções para a mesma escolha seria pedir à pessoa que a fizesse de novo
   * por ter mudado de janela.
   *
   * `aoSoltar` é o que cada janela faz depois que a marca vale, e só isso
   * difere: a lente queima a figura e repinta a grade; a janelinha manda para
   * o espelho e não queima nada — durante a gravação a máquina está capturando
   * tela, e queimar uma imagem de 1920 a cada seta é o custo que não se pode
   * pagar ali. A queima acontece de qualquer jeito antes de qualquer
   * exportação, em `aplicarTarjas`. */
  function ligarMarcacao(sup){
    let arr = null;
    const ponto = (e) => {
      const im = sup.img();
      const r = im ? im.getBoundingClientRect() : { left:0, top:0, width:1, height:1 };
      return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width  || 1))),
               y: Math.min(1, Math.max(0, (e.clientY - r.top)  / (r.height || 1))) };
    };
    const cx = sup.cx();
    if (!cx) return null;
    cx.addEventListener('pointerdown', (e) => {
      if (!marcando() || !sup.quadro()) return;
      e.preventDefault();
      /* Numa janela de picture-in-picture a captura de ponteiro pode ser
         recusada. Se for, o arrasto ainda funciona enquanto o dedo estiver
         sobre a figura — que é onde ele está — e o `pointerup` do contêiner
         fecha a marca. Perder o traço é melhor que derrubar o gesto inteiro. */
      try { cx.setPointerCapture(e.pointerId); } catch (x) {}
      const p0 = ponto(e);
      arr = { de: p0, marca: mkFerramenta === 'caneta'
        ? { tipo:'caneta', cor: mkCor, pts: [[p0.x, p0.y]] }
        : { tipo: mkFerramenta, cor: mkCor,
            x: p0.x, y: p0.y, w: 0, h: 0, x1: p0.x, y1: p0.y, x2: p0.x, y2: p0.y } };
      sup.pintar();
    });
    cx.addEventListener('pointermove', (e) => {
      if (!arr) return;
      const a2 = arr.de, b2 = ponto(e), m = arr.marca;
      if (m.tipo === 'caneta') {
        /* Um ponto a cada 0,4% da largura: mais que isso vira um polígono
           gigante dentro do JSON e do documento, sem diferença no traço. */
        const ult = m.pts[m.pts.length - 1];
        if (Math.abs(b2.x - ult[0]) + Math.abs(b2.y - ult[1]) > 0.004) m.pts.push([b2.x, b2.y]);
      } else if (m.tipo === 'seta') {
        m.x2 = b2.x; m.y2 = b2.y;
      } else {
        m.x = Math.min(a2.x, b2.x); m.y = Math.min(a2.y, b2.y);
        m.w = Math.abs(b2.x - a2.x); m.h = Math.abs(b2.y - a2.y);
      }
      sup.pintar();
    });
    cx.addEventListener('pointerup', async () => {
      if (!arr) return;
      const m = arr.marca, f = sup.quadro();
      arr = null;
      /* Um clique parado não vira destaque de tamanho zero. */
      const vale = m.tipo === 'caneta' ? m.pts.length > 2
        : m.tipo === 'seta' ? (Math.abs(m.x2-m.x1) + Math.abs(m.y2-m.y1)) > 0.02
        : (m.w > 0.012 && m.h > 0.012);
      if (!vale || !f) { sup.pintar(); return; }
      f.marcas = (f.marcas || []).concat(m);
      await sup.aoSoltar(f);
    });
    return { pintar: () => sup.pintar(), emCurso: () => arr && arr.marca };
  }

  supLente = ligarMarcacao({
    cx: () => $('lenteImgCx'),
    img: () => $('lenteImg'),
    quadro: () => frames[lenteI],
    pintar: () => pintarMarcas(),
    aoSoltar: async (f) => { await queimarTarjas(f); pintarLente(); render(); }
  });

  /* A tarja e o corte continuam com o arrasto DELES, e continuam só na lente:
     os dois mudam a figura, e mudar figura durante a gravação é o oposto do
     que a edição ao vivo existe para fazer. O ponteiro é o mesmo elemento, mas
     os dois ouvintes não brigam — `soEste` garante que só um modo está ligado,
     e cada um sai na primeira linha quando o modo não é o seu. */
  const normal = e => {
    const r = $('lenteImg').getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
             y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  $('lenteImgCx').addEventListener('pointerdown', e => {
    if ((!tarjando && !cortando) || (tarjando && e.target.tagName === 'I')) return;
    e.preventDefault();
    $('lenteImgCx').setPointerCapture(e.pointerId);
    arrasto = { de: normal(e), el: document.createElement('i') };
    arrasto.el.className = 'nova';
    $('lenteTarjas').appendChild(arrasto.el);
  });
  $('lenteImgCx').addEventListener('pointermove', e => {
    if (!arrasto) return;
    const a = arrasto.de, b = normal(e);
    arrasto.caixa = { x: Math.min(a.x,b.x), y: Math.min(a.y,b.y),
                      w: Math.abs(b.x-a.x), h: Math.abs(b.y-a.y) };
    const c = arrasto.caixa;
    arrasto.el.style.cssText = `left:${c.x*100}%;top:${c.y*100}%;width:${c.w*100}%;height:${c.h*100}%`;
  });
  $('lenteImgCx').addEventListener('pointerup', async () => {
    if (!arrasto) return;
    const c = arrasto.caixa;
    const f = frames[lenteI];
    arrasto = null;
    // um clique sem arrastar não vira tarja nem recorte de um pixel
    if (!c || c.w < 0.012 || c.h < 0.012 || !f) { pintarTarjas(); return; }

    if (cortando) {
      const uma = cortarSoEsta;
      $('tarjaMsg').textContent = t('cropIndo');
      if (uma) {
        /* Só este quadro: a área mora NELE, e o `recorte` geral não é tocado.
           Sem essa separação, cortar uma tela redefiniria a área que vale para
           as outras — e o defeito só apareceria na próxima vez que alguém
           mexesse no corte geral. */
        f.recorte = c;
        await aplicarRecorte(f);
      } else {
        recorte = c;
        await aplicarRecorte();
      }
      modoCrop(false);
      $('cropTirar').classList.remove('hide');
      pintarLente(); render();
      $('tarjaMsg').textContent = uma ? t('cropFeitoUma') : t('cropFeito', frames.length);
      return;
    }
    f.tarjas = (f.tarjas || []).concat(c);
    await queimarTarjas(f);
    pintarLente();
    render();
  });

  /* O tamanho escolhido vale para a próxima vez: quem achou a lente grande vai
     achar de novo. Fica no localStorage porque é preferência de tela, não
     conteúdo — está descrito na política junto do idioma. */
  const LENTE_TAM = '__MARCA__.lenteTam';
  function aplicarTamLente(){
    const v = $('lenteTam').value || '980';
    document.documentElement.style.setProperty('--lenteW', v + 'px');
    try { localStorage.setItem(LENTE_TAM, v); } catch (e) {}
  }
  (() => {
    let v = null;
    try { v = localStorage.getItem(LENTE_TAM); } catch (e) {}
    if (v && [...$('lenteTam').options].some(o => o.value === v)) $('lenteTam').value = v;
    aplicarTamLente();
  })();
  $('lenteTam').onchange = aplicarTamLente;

  function pintarLente(){
    pintarPassoBtn();
    const f = frames[lenteI]; if (!f) return;
    /* O número do PASSO, e não a posição na lista de mantidos: com telas
       agrupadas, o quarto quadro mantido pode ser a segunda tela do passo 3. */
    const n = f.keep ? numeroDoQuadro(f) : 0;
    pintarEm($('lenteImg'), telaDe(f));
    $('cropTirar').classList.toggle('hide', !(recorte || frames.some(x => x.recorte)));
    pintarTarjas();
    pintarMarcas();
    pintarFixar();
    $('lenteTit').textContent = (n ? passoN(n) : t('offTag')) + '  ·  ' + fmt(f.t) +
                                (horaDe(f.t) ? '  ·  ' + horaDe(f.t) : '');
    $('lentePos').textContent = t('lentePos', lenteI + 1, frames.length);
    $('lenteNota').value = f.nota || '';
    pintarNotaResta();
    /* ---- O SELETOR DE TIPO, EM TODO CENÁRIO — COM O VOCABULÁRIO DE CADA UM ----
     *
     * Ele nasceu na pesquisa de usabilidade e só existia lá, com quatro
     * palavras: fricção, desistiu, elogiou, defeito. Numa evidência de teste as
     * três primeiras não querem dizer nada — mas a quarta é exatamente o que se
     * precisa dizer, e era a única que não tinha como ser dita.
     *
     * DUAS COISAS QUE A RÉGUA ACHOU, e as duas eram buraco de desenho meu:
     * sem este seletor, o carimbo do botão de ERRO entrava e não saía (carimbo
     * sem borracha ninguém usa); e quem revisa no fim do dia — que é quando se
     * acha o erro que passou batido ao vivo — não tinha como marcar nada.
     *
     * Então o controle aparece sempre, e o que muda é a LISTA: na usabilidade,
     * as quatro; nos outros cenários, "sem tipo" e "defeito". Uma pergunta com
     * opções que não servem ao caso é pior do que pergunta nenhuma. */
    const ux = $('modelo').value === 'usabilidade';
    const opcoes = ux ? [['', 'uxT0'], ['friccao', 'uxT1'], ['desistiu', 'uxT2'],
                         ['elogiou', 'uxT3'], ['defeito', 'uxT4']]
                      : [['', 'uxT0'], ['defeito', 'uxT4']];
    const sel = $('lenteTipo');
    const desenhado = [...sel.options].map((o) => o.value).join('|');
    if (desenhado !== opcoes.map(([v2]) => v2).join('|')) {
      sel.innerHTML = '';
      for (const [valor, chave] of opcoes) {
        const o = document.createElement('option');
        o.value = valor; o.textContent = t(chave); o.dataset.i18n = chave;
        sel.appendChild(o);
      }
    }
    $('lenteTipoCx').classList.remove('hide');
    sel.value = f.tipo || '';
    $('lenteCap').value = f.cap || '';
    /* Trocar de quadro refaz a lista e volta para a sobreposição simples: a
       diferença desenhada era ENTRE dois quadros, e um deles acabou de mudar. */
    if (comparando) { pintarComparar(); desenharComparacao(); }

    // a hora só aparece quando o modelo pede hora e o início é conhecido
    const temHora = querHora() && origemReal() != null;
    $('lenteHoraCx').classList.toggle('hide', !temHora);
    if (temHora) {
      const d = new Date(msDoFrame(origemReal(), f.t));
      $('lenteHora').value = d.getFullYear() + '-' + pad2(d.getMonth()+1) + '-' + pad2(d.getDate()) +
        'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    }

    const falas = cuesDoFrame(lenteI);
    $('lenteFalaCx').classList.toggle('hide', !falas.length);
    const cx = $('lenteFalas'); cx.innerHTML = '';
    falas.forEach(c => {
      const linha = document.createElement('div');
      linha.className = 'lenteFala';
      const hora = document.createElement('span');
      hora.textContent = fmt(c.a);
      const campo = document.createElement('input');
      campo.type = 'text';
      campo.value = c.t;
      campo.dataset.idx = c.idx;
      campo.setAttribute('aria-label', t('lenteFala') + ' ' + fmt(c.a));
      // no change, e não no input: reescrever a transcrição a cada tecla
      // reconstruiria a lista embaixo do cursor
      campo.onchange = () => { trocarFala(c.idx, campo.value); pintarLente(); };
      linha.appendChild(hora); linha.appendChild(campo);
      cx.appendChild(linha);
    });

    /* O clipe, quando existe. `src` só é reescrito quando o quadro muda: um
       `<video>` recebendo o mesmo endereço de novo reinicia do zero, e navegar
       pela lente com o clipe tocando ficaria impossível. */
    const cl = f.clipe;
    $('lenteClipeCx').classList.toggle('hide', !cl);
    const vd = $('lenteClipe');
    if (cl) {
      if (vd.dataset.url !== cl.url) {
        vd.src = cl.url; vd.dataset.url = cl.url;
        /* Um pouco antes da marca, não em cima dela: o que se quer ver é o que
           levou até ali. E só depois que o navegador souber a duração — em
           arquivo do MediaRecorder ela chega atrasada, e buscar antes disso não
           faz nada. */
        const ir = () => { try { vd.currentTime = Math.max(0, cl.em - 3); } catch (e) {} };
        if (vd.readyState >= 1) ir(); else vd.onloadedmetadata = ir;
      }
      $('lenteClipeNota').textContent = cl.reaberto
        ? t('lenteClipeVolta')
        : t('lenteClipeNota', fmt(cl.em), String(Math.round(cl.seg)));
    } else if (vd.dataset.url) { vd.removeAttribute('src'); vd.dataset.url = ''; }

    $('lentePrev').disabled = lenteI <= 0;
    $('lenteProx').disabled = lenteI >= frames.length - 1;
  }

  $('clipeBaixar').onclick = () => {
    const f = frames[lenteI]; if (!f || !f.clipe) return;
    baixarBlob(f.clipe.blob, nomeDoClipe(f, frames.filter(x => x.keep).indexOf(f) + 1));
  };

  /* O nome carrega o passo e o tipo do momento porque é assim que ele chega ao
     relatório: uma pasta com `momento-0007-friccao.webm` já conta a história
     antes de alguém abrir o arquivo. */
  function nomeDoClipe(f, n){
    const ext = /mp4/.test((f.clipe && f.clipe.tipo) || '') ? '.mp4' : '.webm';
    return [t('clipeNome'), String(n).padStart(4, '0'), f.tipo || ''].filter(Boolean).join('-')
           .replace(/[^\w.-]+/g, '-') + ext;
  }

  /* Quantos caracteres ainda cabem. O limite de 180 não é capricho: a anotação
     vira TÍTULO do passo no documento, e título não é parágrafo. Um campo que
     para de aceitar texto sem dizer por quê parece quebrado; um que conta
     explica a regra enquanto ela é aplicada. */
  /** Corta uma lista de linhas já quebradas e MARCA o corte.
   *  Devolve a lista intacta quando ela cabe — a marca só aparece quando algo
   *  ficou de fora, senão ela mesma vira ruído. */
  function cortarLinhas(linhas, teto){
    if (!linhas || linhas.length <= teto) return linhas || [];
    const corte = linhas.slice(0, teto);
    corte[teto - 1] = String(corte[teto - 1]).replace(/\s+\S*$/, '') + ' […]';
    return corte;
  }

  function pintarNotaResta(){
    const el = $('lenteNota'), c = $('lenteNotaConta');
    if (!el || !c) return;
    c.textContent = t('lenteNotaResta', TETO_NOTA - (el.value || '').length);
  }
  if ($('lenteNota')) $('lenteNota').addEventListener('input', pintarNotaResta);

  function abrirLente(i){
    if (!frames[i]) return;
    lenteI = i;
    lenteVoltar = document.activeElement;
    $('lente').classList.remove('hide');
    modalPrender($('lente'), true);
    pintarLente();
    pintarLenteRevisao();
    $('lenteFechar').focus();
  }

  /* O botão de voltar para a revisão, dentro da lente.

     Ele só existe quando a lente foi aberta DE DENTRO da revisão quadro a
     quadro. Aberta pelo `Editar` de uma miniatura, ela é só uma lente e não há
     percurso nenhum a que voltar — um botão dizendo "finalizar a revisão" ali
     seria uma porta para um lugar onde a pessoa não está. */
  function pintarLenteRevisao(){
    const b = $('lenteRev'); if (!b) return;
    const dentro = typeof revAtivo === 'function' && revAtivo();
    b.classList.toggle('hide', !dentro);
    if (!dentro) return;
    const kept = frames.filter(f => f.keep);
    const ultimo = revI === kept.length - 1;
    b.textContent = t(ultimo ? 'lenteRevFim' : 'lenteRevVolta');
    b.classList.toggle('destaque', ultimo);
    b.onclick = () => {
      if (ultimo) {
        /* Fecha a lente PRIMEIRO. `revAvancar` do último chama `revFechar`, que
           esconde o painel da revisão — e uma lente por cima de um painel que
           não existe mais é uma janela órfã. */
        fecharLente();
        revAvancar();
      } else {
        fecharLente();
      }
    };
  }
  function fecharLente(){
    if (tarjando) modoTarja(false);
    if (cortando) modoCrop(false);
    if (typeof fecharComparar === 'function') fecharComparar();
    $('lente').classList.add('hide');
    modalPrender($('lente'), false);
    lenteI = -1;
    // o foco volta para a miniatura de onde saiu; sem isso o teclado recomeça no topo
    if (lenteVoltar && document.contains(lenteVoltar)) lenteVoltar.focus();
    else { const b = $('thumbs').querySelector('.editar'); if (b) b.focus(); }
    lenteVoltar = null;
    /* Se a lente foi aberta DE DENTRO da revisão assistida, é para lá que a
       pessoa volta — e a imagem que ela vê ali tem que ser a imagem que ela
       acabou de tarjar. Sem isto o painel continuava mostrando a versão de
       antes: a tarja existia no documento e não na tela, e o que a pessoa
       concluía era que a marcação não tinha pegado. */
    if (revAtivo()) {
      revPintar();
      $('revBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
      const b2 = $('revEditar'); if (b2) b2.focus();
    }
  }
  /* ---- trocar a imagem deste passo ----

     A imagem nova entra no lugar da antiga e leva embora tudo o que era da
     antiga: tarja, destaque, hash e texto lido da tela. Não é zelo excessivo —
     as coordenadas da tarja apontavam para pixels que não existem mais, e um
     hash que descreve a imagem anterior num documento de evidência é pior que
     hash nenhum: ele afirma uma integridade que não vale. */
  async function trocarImagemDoPasso(file){
    const f = frames[lenteI];
    if (!f || !file) return;
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((ok2, erro) => {
        const x = new Image();
        x.onload = () => ok2(x); x.onerror = () => erro(new Error('img'));
        x.src = url;
      });
      const w = im.naturalWidth, h = im.naturalHeight;
      if (!w || !h) throw new Error('img');
      /* Redesenhada num JPEG nosso, e não guardada como veio: o PNG de 8 MB de
         um print de tela vira um documento que ninguém consegue mandar por
         e-mail — e o resto do documento já é JPEG na qualidade escolhida. */
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(im, 0, 0, w, h);
      f.img = novaImagem(cv, +($('quality').value || 0.85));
      await f.img.pronta;
      f.orig = null; f.tarjado = null; f.tarjas = []; f.marcas = [];
      f.hash = null; f.ocr = '';
      f.trocado = true;
      recolherImagens();          // a imagem antiga deste passo não volta
      pintarLente();
      render();
      $('tarjaMsg').innerHTML = `<span class="ok">${t('trocarOk')}</span>`;
    } catch (e) {
      $('tarjaMsg').innerHTML = `<span class="err">${t('trocarErro')}</span>`;
    } finally { URL.revokeObjectURL(url); }
  }
  $('trocarImg').onclick = () => $('trocarArq').click();
  $('trocarArq').onchange = e => {
    const f = e.target.files && e.target.files[0];
    $('trocarArq').value = '';
    if (f) trocarImagemDoPasso(f);
  };

  $('duplicar').onclick = () => {
    const f = frames[lenteI];
    if (!f) return;
    /* Cópia rasa com as listas clonadas: o destino não pode compartilhar o
       array de tarjas com a origem, senão tarjar um tarja os dois. */
    const copia = Object.assign({}, f, {
      tarjas: (f.tarjas || []).map(x => Object.assign({}, x)),
      marcas: (f.marcas || []).map(x => Object.assign({}, x)),
      hash: null, duplicado: true
    });
    frames.splice(lenteI + 1, 0, copia);
    destaqueMov = lenteI + 1;
    render();
    lenteI = lenteI + 1;
    pintarLente();
    if ($('movMsg')) $('movMsg').textContent = t('dupFeito', rotuloUnidade());
  };

  $('lenteFechar').onclick = fecharLente;
  $('lente').onclick = e => { if (e.target === $('lente')) fecharLente(); };
  $('lentePrev').onclick = () => { if (lenteI > 0) { lenteI--; pintarLente(); } };
  $('lenteProx').onclick = () => { if (lenteI < frames.length - 1) { lenteI++; pintarLente(); } };
  $('lenteTipo').onchange = () => {
    const f = frames[lenteI]; if (!f) return;
    f.tipo = $('lenteTipo').value || '';
    render();
    buildPrompt();
  };

  $('lenteNota').oninput = () => {
    if (frames[lenteI]) {
      frames[lenteI].nota = $('lenteNota').value;
      // pelo mesmo motivo do campo da grade: anotar e perder a aba não pode
      // custar as anotações
      espelharNota(lenteI + 1, frames[lenteI].nota);
    }
  };
  /* Corrigir a hora de UM passo reancora a gravação inteira: o instante zero
     passa a ser essa hora menos o tempo decorrido até aqui. É o que a pessoa
     quer — ela sabe quando o passo 3 aconteceu, não quando apertou gravar — e
     mantém uma fonte de verdade só, em vez de horas soltas por frame. */
  /* ================= comparar dois quadros =================

     A sobreposição é uma camada por cima da imagem da lente, com opacidade
     controlada por um cursor: arrastar de 0 a 100 faz a tela "piscar" entre os
     dois estados, e o que mudou é a única coisa que se mexe. É o mesmo truque
     do blink comparator com que se acharam planetas em placas fotográficas, e
     funciona pelo mesmo motivo: o olho humano é péssimo em comparar duas coisas
     lado a lado e ótimo em notar movimento.

     O botão de diferença faz a conta explícita — pinta de vermelho onde os
     pixels não batem — para quando a piscada não basta. Ele é uma leitura, não
     uma edição: nada disso entra no documento. */
  let comparando = false;

  function pintarComparar(){
    const sel = $('cmpCom');
    const atual = sel.value;
    sel.innerHTML = '';
    frames.forEach((f, i) => {
      if (i === lenteI) return;
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = passoN(numeroDoQuadro(f)) + '  ·  ' + (f.colado ? t('coladoTag') : fmt(f.t));
      sel.appendChild(o);
    });
    if (!sel.options.length) return;
    /* O anterior por padrão: "o que mudou desde o passo de trás" é a pergunta
       que se faz nove vezes em dez. */
    const prefer = String(lenteI > 0 ? lenteI - 1 : lenteI + 1);
    sel.value = [...sel.options].some(o => o.value === atual) ? atual : prefer;
  }

  function desenharComparacao(){
    const outro = frames[+$('cmpCom').value];
    const cam = $('cmpCamada');
    if (!outro || !cam) return;
    pintarEm(cam, telaDe(outro), true);
    cam.style.opacity = (+$('cmpMistura').value) / 100;
    $('cmpMsg').textContent = t('cmpMsg', $('cmpMistura').value);
  }

  function fecharComparar(){
    comparando = false;
    $('cmpBox').classList.add('hide');
    $('comparar').classList.remove('on');
    const cam = $('cmpCamada'); if (cam) cam.remove();
  }

  $('comparar').onclick = () => {
    if (comparando) return fecharComparar();
    if (frames.length < 2) { $('tarjaMsg').textContent = t('cmpSo'); return; }
    comparando = true;
    $('cmpBox').classList.remove('hide');
    $('comparar').classList.add('on');
    const cam = document.createElement('div');
    cam.id = 'cmpCamada';
    cam.style.cssText = 'position:absolute;inset:0;background-size:100% 100%;' +
                        'background-repeat:no-repeat;pointer-events:none;border-radius:inherit';
    $('lenteImgCx').appendChild(cam);
    pintarComparar();
    desenharComparacao();
  };
  $('cmpCom').onchange   = desenharComparacao;
  $('cmpMistura').oninput = desenharComparacao;

  /* A diferença calculada: onde os dois quadros discordam, vermelho. Roda num
     canvas de trabalho e nunca toca a imagem do documento. */
  $('cmpDiff').onclick = async () => {
    const f = frames[lenteI], outro = frames[+$('cmpCom').value];
    if (!f || !outro) return;
    const cam = $('cmpCamada'); if (!cam) return;
    $('cmpMsg').textContent = t('cmpIndo');
    try {
      const carregar = async im => carregarImagem((await im.pronta).url);
      const [a, b] = await Promise.all([carregar(telaDe(f)), carregar(telaDe(outro))]);
      /* No menor dos dois: quadros de tamanhos diferentes acontecem quando
         alguém trocou a imagem de um passo, e é justamente aí que se compara. */
      const W = Math.min(a.naturalWidth, b.naturalWidth);
      const H = Math.min(a.naturalHeight, b.naturalHeight);
      const ca = document.createElement('canvas'); ca.width = W; ca.height = H;
      const cb = document.createElement('canvas'); cb.width = W; cb.height = H;
      const ga = ca.getContext('2d'), gb = cb.getContext('2d');
      ga.drawImage(a, 0, 0, W, H); gb.drawImage(b, 0, 0, W, H);
      const da = ga.getImageData(0, 0, W, H), db = gb.getImageData(0, 0, W, H);
      let n = 0;
      for (let i = 0; i < da.data.length; i += 4) {
        const d = Math.abs(da.data[i] - db.data[i]) + Math.abs(da.data[i+1] - db.data[i+1]) +
                  Math.abs(da.data[i+2] - db.data[i+2]);
        if (d > 60) { da.data[i] = 230; da.data[i+1] = 30; da.data[i+2] = 60; da.data[i+3] = 235; n++; }
        else da.data[i+3] = 0;                      // igual: transparente
      }
      ga.putImageData(da, 0, 0);
      cam.style.backgroundImage = 'url(' + ca.toDataURL('image/png') + ')';
      cam.style.opacity = 1;
      $('cmpMistura').value = 100;
      const pct = (n / (W * H) * 100).toFixed(1);
      $('cmpMsg').textContent = n ? t('cmpDif', pct) : t('cmpIgual');
    } catch (e) { $('cmpMsg').textContent = t('cmpErro'); }
  };

  $('lenteCap').oninput = () => {
    const f = frames[lenteI]; if (!f) return;
    f.cap = $('lenteCap').value;
    const i = lenteI;
    render();                 // a fileira ganha o selo e o resumo se refaz
    lenteI = i;
  };

  $('lenteHora').onchange = () => {
    const v = $('lenteHora').value;
    if (!v || !frames[lenteI]) return;
    const ms = new Date(v).getTime();
    if (isNaN(ms)) return;
    porOrigem(ms - Math.round(frames[lenteI].t) * 1000, false);
    const i = lenteI;
    render();
    lenteI = i;
    pintarLente();
  };
  document.addEventListener('keydown', e => {
    if ($('lente').classList.contains('hide')) return;
    if (e.key === 'Escape') { e.preventDefault(); fecharLente(); }
    /* Setas e P só quando o foco NÃO está num campo de texto. Até o Build 84 a
       guarda olhava só o INPUT: na anotação (um TEXTAREA), digitar "passo"
       virava o passo no "p" e as setas pulavam de tela em vez de mover o
       cursor. */
    const tg = e.target;
    if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' ||
               tg.tagName === 'SELECT' || tg.isContentEditable)) return;
    if (e.key === 'ArrowLeft')  { e.preventDefault(); $('lentePrev').click(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); $('lenteProx').click(); }
    /* P de PASSO. Quem revisa quarenta quadros faz este gesto quarenta vezes,
       e alternar entre seta e mouse a cada um é o que faz a revisão custar
       mais que a gravação. Sem modificador de propósito: a lente não tem
       campo de texto em foco quando as setas andam, e é a mesma guarda. */
    if ((e.key || '').toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault(); virarPasso();
    }
  });

  /* ---- a fala vira o rascunho da anotação ----
     É a jogada que nenhum concorrente pode copiar sem trocar de arquitetura:
     eles não escutam. A pessoa narra o teste em voz alta uma vez e o que ela
     disse já chega escrito no campo que o auditor lê — em vez de sair só como
     legenda embaixo da imagem, que é onde a fala morria antes.

     Só preenche o que está vazio: sobrescrever o que alguém digitou seria
     apagar trabalho, e um botão que apaga trabalho não se usa duas vezes. */
  /* B107 — A FALA LIMPA NA ANOTAÇÃO. A transcrição fica como foi dita (é
     registro); a ANOTAÇÃO vira texto de documento. Sai o que é só som de
     hesitação ("ééé", "ahn", "euh"), as muletas entre vírgulas (", né", "tipo,",
     "aí,") e a palavra repetida colada ("o o botão"). Conservadora de
     propósito: "é" sozinho é verbo e "tipo" é substantivo, então só saem quando
     a pontuação ou a repetição mostram que eram hesitação. Depois, maiúscula no
     começo e ponto no fim. */
  const MULETAS = {
    pt: { som: ['é{2,}', 'ahn*', 'h[ãa]+', 'hu+m+', 'hm+', 'u+h+'], virgula: ['é', 'tipo', 'aí', 'então', 'assim'], fim: ['né', 'tá'] },
    en: { som: ['u+h+', 'u+m+', 'e+r+m*', 'hm+', 'a+h+'], virgula: ['like', 'you know', 'i mean', 'so', 'well'], fim: ['right'] },
    es: { som: ['e+h+', 'm{2,}', 'ehm+', 'hm+'], virgula: ['o sea', 'este', 'pues', 'bueno'], fim: ['¿no\\?', 'vale'] },
    de: { som: ['ä+h+m*', 'ö+h+m*', 'hm+', 'e+h+m*'], virgula: ['also', 'halt', 'sozusagen'], fim: ['ne', 'oder'] },
    fr: { som: ['eu+h+', 'be+n+', 'hm+', 'ba+h+'], virgula: ['genre', 'enfin', 'bon', 'voilà'], fim: ['quoi', 'hein'] }
  };
  function limparFala(txt, lng){
    let x = String(txt || '').replace(/\s+/g, ' ').trim();
    if (!x) return '';
    const m = MULETAS[lng] || MULETAS[(LANG || 'pt')] || MULETAS.pt;
    const L = '\\p{L}';   // só letras: "10 10" pode ser dado de verdade
    // 1. sons de hesitação, onde estiverem
    m.som.forEach(w => { x = x.replace(new RegExp('(^|[^\\p{L}])(' + w + ')(?=$|[^\\p{L}])[,.…]*', 'giu'), '$1'); });
    // "é, é" no pt: pode ser o verbo dito duas vezes; fica um só
    if (lng === 'pt' || !lng) x = x.replace(/(^|[^\p{L}])é(\s*,?\s*é)+(?=$|[^\p{L}])/giu, '$1é');
    // 2. muletas que só valem seguidas de vírgula ou reticências
    m.virgula.forEach(w => { x = x.replace(new RegExp('(^|[\\s,])' + w + '\\s*(,|\\.\\.\\.|…)\\s*', 'giu'), '$1 '); });
    // 3. muletas de fim de frase, depois de vírgula
    m.fim.forEach(w => { x = x.replace(new RegExp(',\\s*' + w + '(?=\\s*([.?!…,]|$))', 'giu'), ''); });
    /* "né" não tem outro sentido: sai também no meio, onde duas falas se
       juntam numa tela ("…pedidos, né depois clica"). */
    if (lng === 'pt' || !lng) x = x.replace(/,?\s*(^|[^\p{L}])né(?=$|[^\p{L}])/giu, '$1');
    // 4. palavra repetida colada ("o o botão", "clica clica")
    x = x.replace(new RegExp('(^|[^\\p{L}])(' + L + '+)(\\s+\\2)+(?=$|[^\\p{L}])', 'giu'), '$1$2');
    // 5. arrumação: espaços, vírgulas soltas, maiúscula e ponto
    x = x.replace(/\s+([,.;:!?…])/g, '$1').replace(/([,;:])(?:\s*[,;:])+/g, '$1')
         .replace(/^[\s,.;:…-]+/, '').replace(/[\s,;:-]+$/, '').replace(/\s{2,}/g, ' ').trim();
    if (!x) return '';
    x = x.charAt(0).toLocaleUpperCase(lng || undefined) + x.slice(1);
    if (/[\p{L}\p{N})"”]$/u.test(x)) x += '.';
    return x;
  }
  window.__limparFala = limparFala;
  /* B110 — COMANDOS DE VOZ. A transcrição ao vivo chega em janelas de 20 s,
     tarde demais para agir na hora: então o comando é lido DEPOIS, na
     transcrição, e aplicado à tela que estava capturada naquele instante (a
     última com tempo até o comando). Só vale a frase que é SÓ o comando
     ("Marcar." "Deu erro."): "o erro aparece aqui" é fala, não comando. O que
     vem depois de "erro" na mesma fala vira a descrição do erro. */
  const COMANDOS = {
    marcar: ['marcar', 'marca', 'marca aqui', 'marcar aqui', 'novo passo', 'próximo passo',
             'mark', 'mark this', 'mark it', 'new step', 'next step',
             'nuevo paso', 'siguiente paso', 'markieren', 'neuer schritt', 'nächster schritt',
             'marquer', 'nouvelle étape', 'étape suivante'],
    erro: ['erro', 'deu erro', 'marcar erro', 'marca erro', 'error', 'mark error', 'that is an error',
           'marcar error', 'hay un error', 'fehler', 'fehler markieren', 'erreur', 'marquer erreur']
  };
  const normCmd = x => String(x || '').toLowerCase().replace(/[.,!?¡¿;:…"“”'«»]/g, ' ').replace(/\s+/g, ' ').trim();
  function comandosDaFala(cues){
    const out = [];
    cues.forEach(c => {
      const frases = String(c.t || '').split(/(?<=[.!?…])\s+/);
      frases.forEach((fr, k) => {
        const n = normCmd(fr);
        const tipo = COMANDOS.erro.includes(n) ? 'erro' : COMANDOS.marcar.includes(n) ? 'marcar' : null;
        if (tipo) out.push({ tipo, a: c.a, resto: tipo === 'erro' ? frases.slice(k + 1).join(' ').trim() : '' });
      });
    });
    return out;
  }
  function aplicarComandosDeVoz(){
    const { cues } = parseTranscript($('tr').value);
    const cmds = comandosDaFala(cues);
    const comTempo = frames.filter(f => typeof f.t === 'number' && !f.colado).sort((x, y) => x.t - y.t);
    let marc = 0, err = 0, sem = 0;
    cmds.forEach(cm => {
      let alvo = null;
      for (const f of comTempo) { if (f.t <= cm.a + 1.5) alvo = f; else break; }
      if (!alvo) { sem++; return; }
      alvo.keep = true; delete alvo.motivoFora;
      if (alvo !== frames.find(f => f.keep)) delete alvo.junto;
      if (cm.tipo === 'erro') {
        alvo.tipo = 'defeito'; delete alvo.sugErro;
        if (cm.resto && !(alvo.nota || '').trim()) alvo.nota = limparFala(cm.resto, ($('lang') && $('lang').value) || LANG);
        err++;
      } else marc++;
    });
    render();
    return { marc, err, sem };
  }
  window.__comandosDeVoz = aplicarComandosDeVoz;
  if ($('vozCmd')) $('vozCmd').onclick = () => {
    const r = aplicarComandosDeVoz();
    $('pdfStatus').textContent = (r.marc || r.err)
      ? t('vozFeito', r.marc, r.err) + (r.sem ? ' ' + t('vozSem', r.sem) : '')
      : t('vozNada');
  };
  $('falaNota').onclick = () => {
    const { cues } = parseTranscript($('tr').value);
    const kept = frames.filter(f => f.keep);
    const dur = duracaoTotal();
    let n = 0;
    kept.forEach((f, i) => {
      if (f.nota) return;
      const fala = limparFala(falaDoFrame(kept, i, cues, dur, true), ($('lang') && $('lang').value) || LANG);
      if (!fala) return;
      f.nota = fala.length > 180
        ? fala.slice(0, 179).replace(/\s\S*$/, '') + '…'
        : fala;
      n++;
    });
    render();
    $('pdfStatus').textContent = n ? t('falaNotaN', n) : t('falaNota0');
  };

  /* ---- inserir uma tela à mão ----

     A tela que faltou — um e-mail de confirmação, um sistema legado que não
     estava na gravação, um print que alguém mandou no chat. Antes disso a única
     saída era regravar tudo.

     Ela entra no fim e a pessoa move com as setas. Não tem instante no vídeo, e
     inventar um seria mentir num documento de evidência: ela aparece com a
     etiqueta "tela anexada" no lugar do relógio, na miniatura e no documento, e
     sai marcada no JSON.

     Também aceita Ctrl+V: quem acabou de dar um print quer colar, não procurar
     um botão. */
  async function inserirTela(arquivo){
    if (!arquivo || !/^image\//.test(arquivo.type || '')) return false;
    try {
      const url = URL.createObjectURL(arquivo);
      const im = await new Promise((ok2, erro) => {
        const i = new Image(); i.onload = () => ok2(i); i.onerror = erro; i.src = url;
      });
      /* NATIVA, como os quadros capturados. Aqui havia `Math.min(900, ...)`, e
         a justificativa escrita ao lado era "senão sairia com outra escala no
         documento". A justificativa estava errada, e agora está invertida: o
         PDF, o Word e o PPTX posicionam a imagem pela PROPORÇÃO (`w/h`), nunca
         pela largura absoluta — um print de 4K e um quadro de 1920 ocupam o
         mesmo espaço na página, só que um está nítido e o outro não. Com a
         captura em nativo, encolher só a tela colada era a única coisa capaz
         de criar a diferença que o comentário dizia estar evitando. */
      const c2 = document.createElement('canvas');
      c2.width = Math.max(1, im.naturalWidth || 900);
      c2.height = Math.max(1, im.naturalHeight || Math.round(c2.width * 9 / 16));
      c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height);
      URL.revokeObjectURL(url);
      const q = parseFloat($('quality').value) || 0.8;
      const ultimo = frames.length ? frames[frames.length - 1].t : 0;
      frames.push({
        t: ultimo, img: novaImagem(c2, q),
        keep: true, colado: true, manual: true, nota: ''
      });
      render(); passos();
      $('status').innerHTML = `<span class="ok">${t('addTelaFeito', frames.length)}</span>`;
      return true;
    } catch (e) {
      $('status').innerHTML = `<span class="err">${t('addTelaErro')}</span>`;
      return false;
    }
  }

  $('addTela').onclick = () => $('addArq').click();
  $('addArq').onchange = async e => {
    const f = e.target.files && e.target.files[0];
    if (f) await inserirTela(f);
    e.target.value = '';
  };

  /* Colar. Só quando o cartão de revisão está aberto: um Ctrl+V no passo 1 é
     alguém colando uma transcrição, não uma tela. */
  document.addEventListener('paste', async ev => {
    if ($('prevCard').classList.contains('hide')) return;
    const alvo = ev.target;
    if (alvo && /^(INPUT|TEXTAREA)$/.test(alvo.tagName)) return;
    const itens = (ev.clipboardData && ev.clipboardData.items) || [];
    for (const it of itens) {
      if (it.kind !== 'file' || !/^image\//.test(it.type)) continue;
      const f = it.getAsFile();
      if (f) { ev.preventDefault(); await inserirTela(f); }
      return;
    }
  });

  $('allOn').onclick = () => {
    guardarParaDesfazer('todos');
    frames.forEach(f => f.keep = true); filtroAtivo = 'todos'; render();
  };

  /* "Manter só as marcadas". Quem apertou "marcar" durante a gravação já disse
     quais telas importam — e depois tinha que descartar as outras uma a uma. O
     botão só aparece quando existe alguma marcada, porque um botão que não faz
     nada é pior que um botão a menos. */
  /* Quantos quadros cada filtro pegaria, sem aplicá-lo.

     Um botão que diz "Descartar repetidos" e não diz quantos não dá para
     decidir: a pessoa clica para descobrir e desfaz. Com o número na cara ela
     decide antes — e o botão some quando não há nada a fazer, porque botão que
     não faz nada é pior que botão a menos. */
  /* ---- QUAIS QUADROS, E NÃO QUANTOS ----

     `contarRepetidos` e o `#dedup` tinham a MESMA regra escrita duas vezes, e
     já discordavam: a ação pulava o quadro FIXADO e o contador não. O botão
     prometia "descartar 3 repetidos", tirava 2, e a diferença era exatamente a
     tela que a pessoa tinha fixado para proteger — quer dizer, o número errado
     aparecia justo para quem já tinha tomado o cuidado de proteger alguma
     coisa. O mesmo valia para o `mute` e o `contarSemFala`.

     Agora quem responde é uma função só, e ela devolve a LISTA. Contar é ler o
     tamanho dela; agir é percorrê-la; prever é a mesma coisa que agir, sem
     escrever. Três perguntas, uma verdade. */
  /* A02 — O QUE A LIMPEZA EM LOTE NUNCA TIRA. O diagnóstico de 02/12
     reduziu 12 quadros a 2 com "Descartar repetidos", e foram junto telas que a
     pessoa tinha MARCADO durante a gravação, anotado ou tarjado. Para a
     assinatura, um centavo a mais é "quase igual"; para a evidência, é a
     prova. Quem marcou, anotou ou desenhou já disse que a tela importa: ela
     sai da limpeza em lote, como o fixado. Descartar uma a uma continua
     possível. */
  const protegidoDaLimpeza = f => !!(f.fixo || f.manual || (f.nota && String(f.nota).trim()) ||
    (f.tarja && f.tarja.length) || (f.marcas && f.marcas.length) || f.tipo === 'defeito');

  function repetidosAgora(){
    const fora = []; let prev = null;
    frames.forEach(f => {
      if (!f.sig) return;
      /* O fixado não é descartado — e também não vira a nova referência de
         comparação, senão fixar um quadro mudaria QUAIS outros são
         considerados repetidos, e a proteção de um mexeria no destino dos
         vizinhos. Fixar protege quem foi fixado, e mais ninguém. */
      if (protegidoDaLimpeza(f)) return;
      if (prev && diff(prev, f.sig) < 4) { if (f.keep) fora.push(f); }
      else prev = f.sig;
    });
    return fora;
  }
  const contarRepetidos = () => repetidosAgora().length;

  /* A janela de um quadro é (o instante dele, o instante do seguinte]. Três
     lugares faziam essa conta à mão, e uma conta repetida três vezes é uma
     conta que um dia sai diferente em um dos três. */
  function temFalaNoQuadro(i, cues, dur){
    const f = frames[i]; if (!f) return false;
    const fim = i + 1 < frames.length ? frames[i + 1].t : dur + 0.001;
    return cues.some(c => c.b > f.t && c.a < fim);
  }

  /* `null` quando não há transcrição: sem ela não dá para saber o que é mudo, e
     devolver zero seria afirmar que todas têm fala. */
  function semFalaAgora(){
    const { cues } = parseTranscript($('tr').value);
    if (!cues.length) return null;
    const dur = duracaoTotal();
    const fora = [];
    frames.forEach((f, i) => {
      if (!f.keep || protegidoDaLimpeza(f)) return;
      if (!temFalaNoQuadro(i, cues, dur)) fora.push(f);
    });
    return fora;
  }
  function contarSemFala(){
    const l = semFalaAgora();
    return l ? l.length : null;
  }
  /* Para o resumo, e não para a limpeza: aqui o fixado CONTA, porque a pergunta
     é "quanto do meu material tem fala", e não "o que dá para tirar". */
  function contarComFala(){
    const { cues } = parseTranscript($('tr').value);
    if (!cues.length) return null;
    const dur = duracaoTotal();
    let n = 0;
    frames.forEach((f, i) => { if (f.keep && temFalaNoQuadro(i, cues, dur)) n++; });
    return n;
  }

  /* ---- DESFAZER, NO MESMO LUGAR ----

     Nenhuma ação em lote tinha desfazer. Quem clicava em "descartar repetidos"
     e se arrependia tinha "manter todas" — que não é desfazer: ela também
     devolve o que a pessoa havia descartado à mão antes, e isso é perder
     trabalho para consertar um clique. O outro caminho era recarregar a página,
     que nesta ferramenta significa perder a sessão inteira.

     A memória guarda os OBJETOS dos quadros, e não posições: entre o clique e o
     arrependimento pode entrar uma tela nova, e um índice guardado apontaria
     para o vizinho. Guarda uma vez só — desfazer é para o último gesto, não um
     histórico. */
  let desfazerLote = null;
  /* `msg` é o que a linha do desfazer diz. Ela é do GESTO, e não da faxina: o
     desfazer nasceu junto do botão de limpeza recomendada, mas os quatro botões
     de lote guardam memória do mesmo jeito — e um desfazer guardado que a
     pessoa não tem como alcançar é o mesmo que desfazer nenhum. */
  function guardarParaDesfazer(rotulo, msg){
    desfazerLote = { rotulo, msg: msg || '',
                     antes: frames.map(f => ({ f, keep: f.keep })), filtro: filtroAtivo };
  }
  function esquecerDesfazer(){ desfazerLote = null; }
  function desfazerAOperacao(){
    if (!desfazerLote) return;
    const memoria = desfazerLote;
    desfazerLote = null;
    memoria.antes.forEach(({ f, keep }) => { if (frames.includes(f)) f.keep = keep; });
    filtroAtivo = memoria.filtro;
    /* Escrito ANTES do `render()`, porque é ele que pinta a linha — e com
       `desfazerLote` já nulo, o pintor deixaria a mensagem antiga na tela. */
    if ($('faxinaMsgTxt')) $('faxinaMsgTxt').textContent = t('faxinaDesfeito');
    render();
  }

  /* O filtro em vigor fica marcado. Sem isso a tela não guarda memória do que já
     foi feito, e "descartar repetidos" clicado duas vezes parece não ter
     funcionado nenhuma das duas. */
  let filtroAtivo = null;
  function pintarFiltros(){
    pintarContinuar();
    const b = $('soMarcados');
    if (b) {
      const n = frames.filter(f => f.manual).length;
      /* B129: na barra, só quando separa alguma coisa (há marcadas E não marcadas). */
      b.classList.toggle('hide', n === 0 || n === frames.length);
      b.textContent = t('keepMarked', n);
    }
    const rep = contarRepetidos();
    $('dedup').textContent = rep ? t('dropDupN', rep) : t('dropDup');
    const mudo = contarSemFala();
    $('mute').textContent = (mudo != null && mudo) ? t('dropQuietN', mudo) : t('dropQuiet');
    [['allOn','todos'], ['soMarcados','marcados'], ['dedup','repetidos'], ['mute','semfala']]
      .forEach(([id, k]) => {
        const el = $(id); if (el) el.classList.toggle('ativo', filtroAtivo === k);
      });
  }
  const pintarSoMarcados = pintarFiltros;

  /* ---- O RESUMO, E O QUE ELE PROMETE ----

     Ele responde três perguntas com números que já existiam espalhados pela
     tela, e oferece UMA ação: tirar de uma vez o que os dois botões de limpeza
     tirariam em dois cliques. Nada aqui é capacidade nova — é a mesma limpeza,
     recomendada em vez de listada.

     O que ele NÃO faz: prometer sem dizer o quanto. Quando não há nada a
     limpar, o botão some em vez de ficar cinza — um botão que não faz nada é
     pior que um botão a menos, e esta tela já aprendeu isso nos filtros. */
  function planoDaFaxina(){
    const rep = repetidosAgora();
    const mudas = semFalaAgora() || [];
    /* Um quadro pode ser repetido E mudo; ele sai uma vez só, e é contado uma
       vez só — senão a promessa ("tirar 6") não bate com o resultado (5). */
    const todos = [];
    [...rep, ...mudas].forEach(f => { if (!todos.includes(f)) todos.push(f); });
    return { rep, mudas, todos };
  }


  /* B116: os números e os filtros do conferir. O estado de cada tela é o
     mesmo do selo da miniatura (dentro, sugestão, fora). */
  let filtroTelas = '';
  function pintarKpis(){
    const cx = $('resumoKpis'); if (!cx) return;
    const kept = frames.filter(f => f.keep);
    let sug = 0; try { sug = planoDaFaxina().todos.length; } catch (e) {}
    const fora = frames.filter(f => !f.keep).length;
    const conf = (sbDito[0] || revisaoFeita) ? kept.length : kept.filter(f => f.conferida).length;
    const K = [['', frames.length, t('kTelas')], ['kOk', kept.length - sug, t('kDentro')], ['kSug', sug, t('kSug')],
               ['', fora, t('kFora')], ['', t('kDe', conf, kept.length), t('kConf')]];
    const escK = x => String(x).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const hK = K.map(k => `<div class="${k[0]}"><b>${escK(k[1])}</b><span>${escK(k[2])}</span></div>`).join('');
    /* Só reescreve quando mudou: quem chama roda a cada 0,7 s, e trocar os nós
       à toa deixa a tela "instável" para quem a mede (e para o leitor de tela). */
    if (cx.innerHTML !== hK) cx.innerHTML = hK;
    const f = $('filtroTelas'), g = $('thumbs'); if (!f || !g) return;
    f.classList.toggle('hide', !frames.length);
    f.setAttribute('aria-label', t('fTelasAria'));
    const F = [['', t('fTodas'), frames.length], ['dentro', t('fDentro'), kept.length - sug], ['sugestao', t('fSug'), sug], ['fora', t('fFora'), fora]];
    if (filtroTelas && !F.find(x => x[0] === filtroTelas && x[2] > 0)) filtroTelas = '';
    const hF = F.map(x => `<button type="button" data-f="${x[0]}" aria-pressed="${filtroTelas === x[0]}">${escK(x[1])} · ${x[2]}</button>`).join('');
    if (f.innerHTML !== hF) f.innerHTML = hF;
    if (filtroTelas) g.dataset.filtro = filtroTelas; else delete g.dataset.filtro;
  }
  if ($('filtroTelas')) $('filtroTelas').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    filtroTelas = b.dataset.f || ''; pintarKpis();
  });

  function pintarResumoRev(){
    const cx = $('resumoRev'); if (!cx) return;
    /* Os RÓTULOS são escritos sempre, mesmo com o painel escondido: eles vêm do
       idioma, e não do material. Escrevendo-os só quando há telas, trocar de
       idioma antes de gravar deixaria dois botões mudos esperando para aparecer
       — e eles aparecem no meio de um gesto, quando ninguém está olhando para
       eles com paciência. */
    $('resumoTit').textContent = t('revResumoTit');
    $('faxina').textContent = t('faxinaBtn');
    if ($('faxinaDesfazer')) $('faxinaDesfazer').textContent = t('faxinaDesfazerBtn');

    const kept = frames.filter(f => f.keep);
    /* Sem material não há o que resumir, e um resumo de zero telas na tela de
       quem ainda não gravou é ruído. */
    cx.classList.toggle('hide', kept.length === 0);
    try { pintarKpis(); } catch (e) {}
    if (!kept.length) return;

    const comFala = contarComFala();
    const partes = [t('revResumoTelas', kept.length)];
    if (comFala != null) partes.push(t('revResumoComFala', comFala));
    $('resumoConta').innerHTML = partes.map(p => `<b>${esc(p)}</b>`).join(' · ');
    /* B90: quanto já foi conferido — tela por tela, ou tudo de uma vez pelo
       "Conferi". A mesma regra do subpasso 1. */
    {
      const conf = (sbDito[0] || revisaoFeita) ? kept.length
                 : kept.filter(f => f.conferida).length;
      $('resumoProg').textContent = t('resumoProg', conf, kept.length);
      $('resumoProgBarra').style.width = Math.round(100 * conf / kept.length) + '%';
      const mais = $('resumoMais'), rc = $('recCont');
      if (mais) mais.classList.toggle('hide', !rc || rc.classList.contains('hide'));
    }

    const p = planoDaFaxina();
    $('faxina').classList.toggle('hide', p.todos.length === 0);
    /* B99: com sugestões, limpar é o passo 1 e o destaque; sem elas, o passo
       some e revisar volta a ser o primeiro gesto. */
    {
      const tem = p.todos.length > 0;
      $('faxina').classList.toggle('destaque', tem);
      $('faxina').classList.toggle('ghost', !tem);
      const rv = $('revisar');
      if (rv) { rv.classList.toggle('destaque', !tem); rv.classList.toggle('ghost', tem); }
      const pl = $('passoLimpar'); if (pl) pl.classList.toggle('semPasso', !tem);
      const n2 = $('passoRevN'); if (n2) n2.hidden = !tem;
    }
    /* B123: a contagem no próprio botão, como na mock ("Aplicar limpeza (3)"). */
    { const tx = t('faxinaBtn') + (p.todos.length ? ' (' + p.todos.length + ')' : '');
      if ($('faxina').textContent !== tx) $('faxina').textContent = tx; }
    /* A CONSEQUÊNCIA, em números, antes do clique. */
    if (p.todos.length) {
      const quais = [];
      if (p.rep.length) quais.push(p.rep.length === 1 ? t('faxinaRepetU') : t('faxinaRepet', p.rep.length));
      if (p.mudas.length) quais.push(t('faxinaSemFala', p.mudas.length));
      $('faxinaVai').textContent = p.todos.length === 1 ? t('faxinaVaiU', 0, quais.join(', '))
                                                     : t('faxinaVai', p.todos.length, quais.join(', '));
      $('faxina').title = $('faxinaVai').textContent;
    } else {
      $('faxinaVai').textContent = t('faxinaNada');
    }
    /* ---- A LINHA DO DESFAZER ----

       Ela aparece sempre que HÁ o que desfazer — não só depois da limpeza
       recomendada. Os quatro botões de lote logo abaixo mudam o que está
       incluído do mesmo jeito, e antes disto o único caminho de volta era
       "manter todas" (que devolve também o que a pessoa tinha descartado à
       mão) ou recarregar a página (que perde a sessão). Os dois são pior que
       o problema.

       Depois de desfazer, a linha fica dizendo que desfez, e o botão sai: um
       botão de desfazer que continua ali depois de desfeito convida ao segundo
       clique, e o segundo clique não tem o que fazer. */
    const d = $('faxinaDesfazer'), m = $('faxinaMsg'), mt = $('faxinaMsgTxt');
    if (d && m && mt) {
      if (desfazerLote) {
        mt.textContent = desfazerLote.msg || t('faxinaPodeDesfazer');
        m.classList.remove('hide');
        d.classList.remove('hide');
      } else {
        d.classList.add('hide');
        if (!mt.textContent) m.classList.add('hide');
      }
    }
  }

  if ($('faxina')) $('faxina').onclick = () => {
    const p = planoDaFaxina();
    if (!p.todos.length) return;
    guardarParaDesfazer('faxina', t('faxinaFeito', p.todos.length));
    p.todos.forEach(f => {
      f.keep = false;
      f.motivoFora = p.rep.includes(f) ? t('seloRepetida') : t('seloSemFala');
    });
    filtroAtivo = null;
    render();                                  // o `pintarResumoRev` mostra a linha
  };
  if ($('faxinaDesfazer')) $('faxinaDesfazer').onclick = () => desfazerAOperacao();
  /* Delegado, e não uma cópia: é o mesmo botão de sempre, que mora junto da
     grade porque é lá que ele age. */
  /* B90: ir para baixar e gravar mais, a partir do resumo. */
  if ($('irBaixar')) $('irBaixar').onclick = () => {
    const sb4 = $('sb4'); if (sb4) sb4.open = true;
    irPara('sb4', true);
    const prim = $('recPrim'); if (prim && prim.offsetParent) prim.focus({ preventScroll: true });
  };
  if ($('resumoMais')) $('resumoMais').onclick = () => {
    const b = $('recCont'); if (b && !b.classList.contains('hide')) { irPara('cardVideo', true); b.click(); }
  };
  /* ---- O QUADRO FIXADO ----

     Os três botões de limpeza — repetidos, sem fala, só os marcados — jogam
     quadros fora em lote, e não havia como salvar um do lote. O relato de uso
     é o caso exato: "descartar repetidos" levava junto a tela que a pessoa
     queria. Ela desfazia tudo com "manter todos" e recomeçava à mão.

     `fixo` é a resposta, e ela é passiva: um quadro fixado nunca é DESCARTADO
     por uma ação em lote. Ele continua podendo ser descartado com um clique na
     própria miniatura — fixar protege do automático, não da pessoa. Uma trava
     que a própria dona não consegue abrir é uma armadilha, não uma proteção. */
  /* B109 — RECORTE INTELIGENTE. Acha, em cada tela, onde o conteúdo começa e
     termina (linhas e colunas que não são da cor lisa do canto), junta as
     áreas de TODAS as telas e corta só o que é borda em todas — nada que
     apareça em alguma tela sai. Usa o mesmo recorte geral do "Cortar as
     bordas", e o "Desfazer o corte" volta tudo. */
  async function areaUtil(f){
    const base = f.orig || f.img; if (!base) return null;
    await base.pronta;
    const im = await carregarImagem(base.url);
    const W = 320, H = Math.max(8, Math.round(W * (im.naturalHeight || base.h) / (im.naturalWidth || base.w)));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    const r0 = d[0], g0 = d[1], b0 = d[2];
    const liso = k => Math.abs(d[k] - r0) < 14 && Math.abs(d[k + 1] - g0) < 14 && Math.abs(d[k + 2] - b0) < 14;
    const linhaVazia = y => { let n = 0; for (let x = 0; x < W; x++) if (!liso((y * W + x) * 4)) n++; return n < W * 0.01; };
    const colVazia = (x, y0, y1) => { let n = 0; for (let y = y0; y <= y1; y++) if (!liso((y * W + x) * 4)) n++; return n < (y1 - y0 + 1) * 0.01; };
    let y0 = 0, y1 = H - 1; while (y0 < y1 && linhaVazia(y0)) y0++; while (y1 > y0 && linhaVazia(y1)) y1--;
    let x0 = 0, x1 = W - 1; while (x0 < x1 && colVazia(x0, y0, y1)) x0++; while (x1 > x0 && colVazia(x1, y0, y1)) x1--;
    return { x0: x0 / W, y0: y0 / H, x1: (x1 + 1) / W, y1: (y1 + 1) / H };
  }
  async function cortarBordaVazia(){
    const kept = frames.filter(f => f.keep);
    if (!kept.length) return { feito: false, motivo: 'vazio' };
    if (kept.some(f => (f.tarjas || []).length)) return { feito: false, motivo: 'tarjas' };
    let u = null;
    for (const f of kept) {
      const a = await areaUtil(f); if (!a) continue;
      u = u ? { x0: Math.min(u.x0, a.x0), y0: Math.min(u.y0, a.y0), x1: Math.max(u.x1, a.x1), y1: Math.max(u.y1, a.y1) } : a;
    }
    if (!u) return { feito: false, motivo: 'nada' };
    const m = 0.006;   // um respiro, para não colar a borda no texto
    const area = { x: Math.max(0, u.x0 - m), y: Math.max(0, u.y0 - m) };
    area.w = Math.min(1, u.x1 + m) - area.x; area.h = Math.min(1, u.y1 + m) - area.y;
    if (area.w > 0.97 && area.h > 0.97) return { feito: false, motivo: 'nada' };
    if (area.w < 0.2 || area.h < 0.2) return { feito: false, motivo: 'nada' };
    recorte = area;
    await aplicarRecorte();
    if ($('cropTirar')) $('cropTirar').classList.remove('hide');
    render();
    return { feito: true, area };
  }
  window.__cortarBorda = cortarBordaVazia;
  if ($('cortarBorda')) $('cortarBorda').onclick = async () => {
    const b = $('cortarBorda'); b.disabled = true;
    if ($('movMsg')) $('movMsg').textContent = t('cropIndo');
    try {
      const r = await cortarBordaVazia();
      if ($('movMsg')) $('movMsg').textContent = r.feito
        ? t('cortarBordaFeito', Math.round((1 - r.area.w * r.area.h) * 100))
        : t(r.motivo === 'tarjas' ? 'cortarBordaTarjas' : 'cortarBordaNada');
    } finally { b.disabled = false; }
  };
  if ($('agruparApp')) $('agruparApp').onclick = () => {
    const kept = frames.filter(f => f.keep);
    if (!kept.some(f => f.palavras && f.palavras.length)) {
      if ($('movMsg')) $('movMsg').textContent = t('agruparSemOcr'); return;
    }
    let n = 0, ant = '';
    kept.forEach((f, i) => {
      const tt = tituloDaTela(f);
      /* Só junta quem não tem anotação própria: um título escrito é a pessoa
         dizendo que ali começa um passo. */
      if (i > 0 && tt && tt === ant && !f.junto && !((f.nota || '').trim() && !f.notaAuto)) {
        f.junto = true; if (f.notaAuto) { f.nota = ''; f.notaAuto = false; } n++;
      }
      if (tt) ant = tt;
    });
    render();
    if ($('movMsg')) $('movMsg').textContent = t('agruparFeito', n);
  };
  if ($('tarjarCanto')) $('tarjarCanto').onclick = () => {
    const R0 = { x: 0.86, y: 0, w: 0.14, h: 0.07 };
    let n = 0;
    frames.filter(f => f.keep).forEach(f => {
      f.tarjas = f.tarjas || [];
      if (!f.tarjas.some(t2 => Math.abs(t2.x - R0.x) < .004 && Math.abs(t2.y - R0.y) < .004)) {
        f.tarjas.push(Object.assign({}, R0)); f.tarjado = null; f.hash = null; n++;
      }
    });
    render();
    if ($('movMsg')) $('movMsg').textContent = t('tarjarCantoFeito', n);
  };
  $('soMarcados').onclick = () => {
    const n = frames.filter(f => f.manual).length;
    if (!n) return;
    guardarParaDesfazer('marcados');
    frames.forEach(f => { f.keep = !!f.manual || !!f.fixo; });
    filtroAtivo = 'marcados';
    render();
    $('status').textContent = t('keepMarkedN', n, frames.length - n);
  };
  /* A lista vem do `repetidosAgora()`, que é a mesma que dá o número no rótulo
     do botão. Enquanto eram dois laços, o rótulo prometia um número e a ação
     entregava outro. */
  $('dedup').onclick = () => {
    const fora = repetidosAgora();
    if (fora.length) guardarParaDesfazer('repetidos');
    fora.forEach(f => { f.keep = false; f.motivoFora = t('seloRepetida'); });
    filtroAtivo = 'repetidos';
    render();
    $('status').textContent = fora.length ? tr('dedupN', fora.length) : tr('dedup0');
  };

  /* Descarta os frames cujo trecho não tem fala.
     Com transcrição, é instantâneo: basta olhar se algum trecho cobre a janela.
     Sem ela, decodifica o áudio e mede a energia — silêncio é energia baixa. */
  $('mute').onclick = async () => {
    if (!frames.length) return;
    const { cues } = parseTranscript($('tr').value);
    const dur = duracaoTotal();
    const janelas = frames.map((f, i) => [f.t, i + 1 < frames.length ? frames[i+1].t : dur + 0.001]);
    let temFala;

    if (cues.length) {
      temFala = janelas.map(([a, b]) => cues.some(c => c.b > a && c.a < b));
    } else if (currentFile) {
      $('mute').disabled = true;
      $('status').textContent = t('quietAudio');
      try {
        const dados = await decodeTo16k(currentFile);
        const SR = 16000;
        // energia média de cada janela, comparada ao nível geral do áudio
        const rms = ([a, b]) => {
          const i0 = Math.max(0, Math.floor(a*SR)), i1 = Math.min(dados.length, Math.floor(b*SR));
          if (i1 <= i0) return 0;
          let soma = 0;
          const passo = Math.max(1, Math.floor((i1-i0)/4000));   // amostra, não precisa ser exato
          let n = 0;
          for (let i = i0; i < i1; i += passo) { soma += dados[i]*dados[i]; n++; }
          return Math.sqrt(soma / Math.max(1, n));
        };
        const vals = janelas.map(rms);
        const pico = Math.max(...vals);
        temFala = vals.map(v => v > pico * 0.12);              // 12% do pico: fala fica bem acima
      } catch (e) {
        $('status').innerHTML = `<span class="err">${t('quietNone')}</span>`;
        $('mute').disabled = false;
        return;
      }
      $('mute').disabled = false;
    } else {
      $('status').innerHTML = `<span class="err">${t('quietNone')}</span>`;
      return;
    }

    const fora = frames.filter((f, i) => !temFala[i] && f.keep && !f.fixo);
    if (fora.length) guardarParaDesfazer('semfala');
    fora.forEach(f => { f.keep = false; f.motivoFora = t('seloSemFala'); });
    filtroAtivo = 'semfala';
    render();
    $('status').textContent = fora.length ? t('quietN', fora.length) : t('quiet0');
  };

  /* ================= ler o texto da tela (OCR) =================
     Tudo do jsdelivr, que é a única rede que já provamos alcançar. Se algum
     endereço falhar, a mensagem diz qual — como no caso do runtime da transcrição. */
  /* O leitor de texto vinha preso a uma versão exata. Quando aquele endereço
     não responde — versão retirada do CDN, bloqueio de rede, o que for — o
     recurso inteiro morria com "não carregou". Agora são três endereços na
     ordem do mais específico para o mais tolerante, testados como já é feito
     com o wasm: o primeiro que responder é o que vale. */
  const TESS_BASES = [
    'https://cdn.jsdelivr.net/npm/tesseract.js@6/dist/',
    'https://cdn.jsdelivr.net/npm/tesseract.js@6.1.2/dist/',
    'https://cdn.jsdelivr.net/npm/tesseract.js/dist/'
  ];
  const TESS_CORES = [
    'https://cdn.jsdelivr.net/npm/tesseract.js-core@6',
    'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.1.2',
    'https://cdn.jsdelivr.net/npm/tesseract.js-core'
  ];
  const TESS_LANG = 'https://cdn.jsdelivr.net/gh/naptha/tessdata@main/4.0.0';
  let tessBase = null, tessCore = null;

  async function acharTess(){
    if (tessBase) return tessBase;
    for (let i = 0; i < TESS_BASES.length; i++) {
      try {
        const r = await fetch(TESS_BASES[i] + 'tesseract.min.js', { headers:{ Range:'bytes=0-16' } });
        if (r.ok || r.status === 206) { tessBase = TESS_BASES[i]; tessCore = TESS_CORES[i]; return tessBase; }
      } catch (e) {}
    }
    return null;
  }
  /* O MODELO DE OCR POR IDIOMA — os cinco, e não três.
     Esta tabela tinha `pt`, `en` e `es` numa ferramenta que fala cinco, e o
     `|| 'eng'` lá embaixo transformava a falta em silêncio: quem trabalha em
     alemão ou em francês lia a própria tela com o modelo INGLÊS. Não dá erro;
     dá "Bestatigen" onde estava "Bestätigen", e a evidência sai com o texto
     errado dentro. `deu` e `fra` existem no mesmo `tessdata` que os outros três
     — a falta era da tabela, e não do modelo.
     O `|| 'eng'` fica, como rede para um sexto idioma que chegue antes daqui. */
  const OCR_LANG = { pt: 'por', en: 'eng', es: 'spa', de: 'deu', fr: 'fra' };
  {
    const semModelo = LANGS.filter((L) => !OCR_LANG[L]);
    if (semModelo.length) console.warn('idioma sem modelo de OCR:', semModelo.join(', '));
  }
  let ocrParar = false;

  /* carregarScript() é declarada uma única vez, junto do bloco do Google Drive. */

  $('ocrStop').onclick = () => { ocrParar = true; };

  $('ocr').onclick = async () => {
    /* Todo clique tem que mudar alguma coisa na tela — inclusive o segundo.
       Quando a biblioteca não carrega, a mensagem de erro é a MESMA da vez
       anterior, e uma tela idêntica depois de um clique é indistinguível de um
       botão quebrado. Limpar e escrever "procurando…" antes de tentar resolve
       os dois casos: o de sucesso e o de repetir o mesmo erro. */
    $('status').textContent = t('ocrLoad');
    await aplicarTarjas(frames.filter(f => f.keep));
    const kept = frames.filter(f => f.keep);
    if (semQuadros('movMsg')) return;
    $('ocr').disabled = true;
    ocrParar = false;
    trabalhando(true, 'ocr');
    let worker = null;
    try {
      if (!window.Tesseract) {
        $('status').textContent = t('ocrLoad');
        /* Some assim que o download termina, sem esperar a próxima repintura:
           a pessoa está olhando para esta parte da tela agora. */
        setTimeout(() => { const c = $('ocrCusto');
          if (c && window.Tesseract) c.classList.add('hide'); }, 0);
        const base = await acharTess();
        if (!base) throw new Error(t('ocrSemCdn'));
        await carregarScript(base + 'tesseract.min.js');
      }
      if (!window.Tesseract) throw new Error(t('ocrSemCdn'));

      $('status').textContent = t('ocrLoad');
      worker = await window.Tesseract.createWorker(OCR_LANG[LANG] || 'eng', 1, {
        workerPath: (tessBase || TESS_BASES[0]) + 'worker.min.js',
        corePath: tessCore || TESS_CORES[0],
        langPath: TESS_LANG
      });

      $('ocrStop').classList.remove('hide');
      const inicio = performance.now();
      let comTexto = 0, feitos = 0;

      for (const f of kept) {
        if (ocrParar) break;
        /* A imagem final, e não a original: o OCR do quadro tarjado não pode
           devolver ao documento justamente o texto que a tarja cobriu. */
        const r = await worker.recognize((await telaDe(f).pronta).url);
        const txt = ((r && r.data && r.data.text) || '').replace(/\s+/g, ' ').trim();
        f.ocr = txt.length > 3 ? txt : '';
        /* As CAIXAS das palavras, normalizadas. É o que permite tarjar o padrão
           encontrado sem pedir para a pessoa desenhar o retângulo — e é de
           graça: o reconhecimento já as calculou para montar o texto.

           Nem toda versão do Tesseract.js devolve `words` no primeiro nível;
           algumas só entregam blocos. Ler os dois caminhos custa dez linhas e
           evita que o recurso simplesmente não exista em metade das máquinas. */
        f.palavras = palavrasDoOcr(r, f);
        if (f.ocr) comTexto++;
        feitos++;
        const pct = feitos / kept.length * 100;
        prog(pct);
        const resta = (performance.now() - inicio) / feitos * (kept.length - feitos) / 1000;
        const falta = (feitos >= 2 && resta > 3) ? t('etaTr', duracao(resta)) : '';
        $('status').textContent = t('ocrRun', pct.toFixed(0), feitos, kept.length, falta);
      }

      $('status').innerHTML = comTexto
        ? `<span class="ok">${t('ocrDone', comTexto, feitos)}</span>` + (ocrParar ? t('ocrStopped') : '')
        : t('ocrNone');
      /* B105: os passos sem anotação ganham o nome do app como título. */
      { const nt = sugerirTitulos(); if (nt) $('status').innerHTML += ' ' + t('ocrTitulos', nt); }
      varrerSensivel();
      buildPrompt();
    } catch (e) {
      $('status').innerHTML = `<span class="err">${t('ocrErr', (e && e.message) || e)}</span>`;
    } finally {
      if (worker) { try { await worker.terminate(); } catch (e) {} }
      $('ocr').disabled = false;
      $('ocrStop').classList.add('hide');
      prog(null);
      trabalhando(false, 'ocr');
    }
  };

  /* ================= exportar JSON =================
     Formato pensado para outro programa consumir: instantes, transcrição e as
     imagens embutidas em base64. É o mesmo conteúdo do PDF, legível por máquina. */
  $('json').onclick = async () => {
    const kept = frames.filter(f => f.keep);
    const RPj = reguaDePassos();
    if (semQuadros('movMsg')) return;
    await aplicarTarjas(kept); await calcularHashes(kept);
    /* As imagens do arquivo, uma de cada vez e em JPEG — o mesmo JPEG de sempre,
       para que um `.json` gravado hoje continue abrindo onde os de ontem abrem.
       Uma de cada vez porque em paralelo 300 quadros decodificariam 300 imagens
       ao mesmo tempo, e o pico seria pior do que o problema que a troca por Blob
       veio resolver. */
    const imagens = [];
    for (const f of kept) imagens.push(await dataUrlDoArquivo(telaDe(f)));
    const { cues, plain } = parseTranscript($('tr').value);
    const ev = evDados();
    const dados = {
      gerador: '__MARCA__',
      /* Três campos que não são para quem consome o JSON de fora, e sim para a
         própria ferramenta na hora de REABRIR o documento: sem o cenário, o
         arquivo volta com o layout errado; sem o rótulo, os quadros voltam
         chamados de outra coisa. */
      formato: 1,
      cenario: $('modelo').value,
      rotuloDoQuadro: rotuloUnidade(),
      evidencia: ev.algum ? {
        casoDeTeste: ev.caso || null,
        sistema: ev.sistema || null,
        executadoPor: ev.quem || null,
        chamado: ev.chamado || null,
        /* A CONDIÇÃO VAI NO ARQUIVO. Sem isto, reabrir um documento devolveria
           tudo menos a parte que diz em que situação a regra deveria valer — e
           quem reabre para juntar sessões ou corrigir um passo perderia a
           condição sem nenhum aviso. */
        precondicao: ev.precondicao || null,
        resultadoEsperado: ev.esperado || null,
        resultado: ev.resultado || null,
        ambiente: ev.ambiente || null,
        // ISO com fuso: quem consome o arquivo não precisa adivinhar o horário local
        inicioDaGravacao: ev.inicio == null ? null : new Date(ev.inicio).toISOString()
      } : null,
      video: {
        arquivo: fileName,
        duracaoSegundos: +duracaoTotal().toFixed(2),
        largura: video.videoWidth || liveW || reaberto.w,
        altura: video.videoHeight || liveH || reaberto.h,
        tamanhoBytes: fileSize
      },
      frames: kept.map((f, i) => ({
        indice: i + 1,
        /* `passo` é o NÚMERO DO PASSO, e `indice` é a posição na lista. Eles
           deixaram de ser a mesma coisa quando um passo passou a poder ter
           várias telas — e é essa distinção que faz o JSON concordar com o PDF
           e com a planilha em vez de contar a sua própria história. */
        passo: RPj.num(f) || (i + 1),
        telaDoPasso: RPj.telas(f) > 1 ? (RPj.ordem(f) + 1) + '/' + RPj.telas(f) : undefined,
        /* A BANDEIRA VIAJA. Sem ela, reabrir um documento agrupado devolvia
           quarenta passos de uma tela — o trabalho de agrupar, perdido no
           primeiro salvamento. E ela só é escrita quando é verdadeira, para um
           documento sem agrupamento nenhum continuar byte a byte o que era. */
        junto: f.junto ? true : undefined,
        /* O CAPÍTULO VIAJA PELO MESMO ARGUMENTO DA BANDEIRA ACIMA.
           Sem ele, um estudo com cinco tarefas separadas voltava como uma lista
           corrida de sessenta passos — e refazer o agrupamento é refazer a
           leitura do material inteiro. Escrito só quando existe, para um
           documento sem capítulo continuar byte a byte o que era. */
        capitulo: f.cap || undefined,
        segundos: +f.t.toFixed(2),
        tempo: fmt(f.t),
        horaDeRelogio: ev.inicio == null ? null : new Date(msDoFrame(ev.inicio, f.t)).toISOString(),
        anotacao: f.nota || '',
        detalhe: typeof f.detalhe === 'string' ? f.detalhe : undefined,   // B134
        tipoDoMomento: f.tipo || '',
        largura: f.img.w,
        altura: f.img.h,
        sha256: f.hash || null,
        /* A13: o que a reabertura perdia. "Marcado" é quem a pessoa marcou
           gravando (a janelinha e "Manter só as marcadas" leem isso); a
           assinatura é a miniatura que a limpeza de repetidos compara. Escritas
           só quando existem, para um documento antigo continuar o que era. */
        marcado: f.manual ? true : undefined,
        assinatura: f.sig ? btoa(String.fromCharCode.apply(null, Array.from(f.sig))) : undefined,
        textoNaTela: f.ocr || '',
        /* As caixas das palavras, quando o leitor de texto rodou. Elas custam
           alguns kilobytes ao lado de imagens que pesam megabytes, e sem elas
           um documento reaberto sabe QUE tem um CPF na tela e não sabe ONDE —
           que é o mesmo que não saber. */
        palavrasNaTela: (f.palavras && f.palavras.length)
          ? f.palavras.map(w => ({ t: w.txt, x: +w.x.toFixed(4), y: +w.y.toFixed(4),
                                   w: +w.w.toFixed(4), h: +w.h.toFixed(4) }))
          : undefined,
        imagemBase64: imagens[i],
        tarjas: (f.tarjas || []).length,
        destaques: (f.marcas || []).length,
        /* Anexada à mão: não tem instante no vídeo, e quem lê a evidência
           precisa saber disso sem depender de reparar na etiqueta. */
        telaAnexada: !!f.colado
      })),
      transcricao: cues.length
        ? cues.map(c => ({ inicio: +c.a.toFixed(2), fim: +c.b.toFixed(2),
                           tempo: fmt(c.a), texto: c.t }))
        : (plain ? [{ inicio: null, fim: null, tempo: null, texto: plain }] : []),
      observacao: 'Os frames sao amostras do video: momentos entre duas capturas nao estao aqui.'
    };
    baixar(JSON.stringify(dados, null, 2), 'json');
  };

  /* ================= atalhos de teclado =================

     Quem usa toda semana faz o mesmo caminho quarenta vezes. Três teclas
     cobrem o que se repete, e nenhuma delas rouba a tecla de ninguém: só valem
     quando o foco NÃO está num campo de texto — senão escrever "gravar" numa
     anotação começaria uma gravação. */
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const alvo = e.target;
    const digitando = alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' ||
                               alvo.tagName === 'SELECT' || alvo.isContentEditable);
    if (digitando) return;
    if (!$('lente').classList.contains('hide')) return;   // a lente tem os atalhos dela
    const k = (e.key || '').toLowerCase();
    if (k === 'g') {
      const b = liveOn ? $('recStop') : $('rec');
      if (b && !b.classList.contains('hide') && !b.disabled) { e.preventDefault(); b.click(); }
    } else if (k === 'm' && liveOn) {
      const b = $('recMark');
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    } else if (k === 'd' && liveOn && desfazerAgora) {
      e.preventDefault(); desfazerAgora();
    } else if (k === 'p' && liveOn) {
      const b = $('recPause');
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });

  /* ================= revisão assistida =================

     Ver o comentário do painel no HTML para o porquê. Aqui só a mecânica:
     percorre os quadros mantidos, um por vez, e para cada um oferece três
     saídas — continua igual, mudou (troca a imagem), ou não existe mais
     (descarta). Nada acontece sem a pessoa dizer.

     Ela roda em cima do documento que está aberto, venha ele de uma gravação
     de agora ou de um `.zip` de seis meses atrás. É o mesmo conjunto de
     quadros; o que muda é o modo de olhar para ele. */
  let revI = -1, revConta = null;

  function revAtivo(){ return revI >= 0; }

  function revAbrir(){
    const kept = frames.filter(f => f.keep);
    if (semQuadros('movMsg')) return;
    revI = 0;
    revConta = { igual: 0, trocada: 0, fora: 0, total: kept.length };
    $('revBox').classList.remove('hide');
    $('revSair').textContent = t('revSairBtn');
    revPintar();
    /* B84 (3) — direto ao quadro de revisão. Ir ao topo do cartão deixava a
       caixa depois das ferramentas de organização, e a pessoa rolava para achar
       o que tinha acabado de abrir. O foco vai para o botão principal. */
    document.body.classList.add('revendo');
    irPara('revBox', true);
    const bIg = $('revIgual'); if (bIg) bIg.focus({ preventScroll: true });
  }

  /* B84 (2) — `fim` é 'interrompida' quando a pessoa aperta "Parar a
     revisão". Antes as duas saídas diziam "Revisão concluída", e uma revisão
     parada na terceira tela de doze era anunciada como feita. */
  function revFechar(fim){
    revI = -1;
    document.body.classList.remove('revendo');
    $('revBox').classList.add('hide');
    if (fim === 'interrompida' && revConta) {
      const vistas = revConta.igual + revConta.trocada + revConta.fora;
      $('movMsg').textContent = t('revInterrompida', vistas, revConta.total);
    } else if (fim && revConta) {
      $('movMsg').textContent = t('revFim', revConta.igual, revConta.trocada, revConta.fora);
      revisaoFeita = true;
      if (typeof pintarSubpassos === 'function') pintarSubpassos();
      pintarResumoRev(); pintarEtapas(); pintarProxAcao();
      /* B85 (9) — concluir a revisão entrega a próxima ação: o bloco de gerar,
         com o foco no botão recomendado. Antes a caixa sumia e a pessoa
         procurava o PDF em outro cartão. */
      setTimeout(() => {
        const sb4 = $('sb4'); if (sb4) sb4.open = true;
        irPara('sb4', true);
        const prim = $('recPrim');
        if (prim && prim.offsetParent) prim.focus({ preventScroll: true });
      }, 0);
    }
    revConta = null;
    render();
  }

  function revPintar(){
    const kept = frames.filter(f => f.keep);
    if (!kept.length || revI >= kept.length) { revFechar(true); return; }
    const f = kept[revI];
    /* B85 (21) — o título é do PASSO, e a posição é da TELA. Antes a revisão
       contava telas e chamava cada uma de passo: num passo com três telas, a
       segunda aparecia como "Passo 2". */
    {
      const p = listaDePassos().find(p2 => p2.quadros.includes(f));
      const n = p ? p.n : revI + 1;
      $('revTit').textContent = (p && p.quadros.length > 1)
        ? t('revTitTela', passoN(n), p.quadros.indexOf(f) + 1, p.quadros.length)
        : passoN(n);
    }
    /* ---- o último quadro precisa dizer que é o último ----

       A revisão acabava sozinha: confirmava-se o último quadro e a caixa
       simplesmente sumia. Do lado de cá parece um fechamento; do lado de lá
       parece que alguma coisa deu errado — não houve um gesto de terminar, e a
       pessoa fica sem saber se percorreu tudo ou se a tela pulou.

       Agora o botão principal muda de nome no fim: "está igual" vira "está
       igual — finalizar", e a linha de posição diz que aquele é o último. As
       outras duas saídas continuam terminando também, porque avançar do último
       sempre fechou — o que faltava era avisar. */
    const ultimo = revI === kept.length - 1;
    { const conf = kept.filter(x => x.conferida).length;
      $('revPos').innerHTML = '<b>' + esc(t('revPos', revI + 1, kept.length)) + '</b> · ' + esc(t('revConferidas', conf)) +
        (ultimo ? ' · ' + esc(t('revUltimo')) : ''); }
    /* B126: hora, tempo no vídeo e a fala desta tela, ao lado da imagem. */
    if ($('revInfo')) {
      let fala = '';
      try { fala = falasPorQuadro(kept, cuesLidas(), duracaoTotal())[revI] || ''; } catch (e) {}
      const hora = horaCurta(f.t);
      const linhas = [[t('revInfoHora'), hora || '—'], [t('revInfoVideo'), f.colado ? t('coladoTag') : fmt(f.t)],
                      [t('revInfoFala'), fala ? (fala.length > 280 ? fala.slice(0, 279) + '…' : fala) : t('revInfoSemFala')]];
      $('revInfo').innerHTML = linhas.map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>').join('');
    }
    const v = docReaberto ? '' : 'N';
    $('revIgual').textContent  = t((ultimo ? 'revIgualFim' : 'revIgualBtn') + v);
    $('revTrocar').textContent = t((ultimo ? 'revTrocarFim' : 'revTrocarBtn') + v);
    $('revFora').textContent   = t((ultimo ? 'revForaFim' : 'revForaBtn') + v);
    $('revIgual').classList.toggle('destaque', ultimo);
    pintarEm($('revImg'), telaDe(f));
    /* A anotação do passo é o que diz o que aquela tela devia provar. Sem ela
       na frente, "esta tela ainda está assim?" é uma pergunta sobre pixels. */
    $('revNotaEd').value = f.nota || '';
    /* B134: o título que o documento usaria sem anotação, e o detalhe. */
    { let tx = null;
      try { tx = textosDoPasso(kept, cuesLidas(), duracaoTotal())[revI]; } catch (e) {}
      const tAuto = (!(f.nota || '').trim() && tx) ? tx.titulo : '';
      $('revNotaEd').placeholder = tAuto || t('revSemNota');
      if ($('revDetEd')) $('revDetEd').value = typeof f.detalhe === 'string' ? f.detalhe : (tx ? tx.detalheAuto : ''); }
    if ($('revAnt')) { $('revAnt').textContent = t('revAntBtn'); $('revAnt').disabled = revI === 0; }
    try { pintarFitaRev(kept); } catch (e) {}
  }
  /* B117: a fita. Os botões só são refeitos quando a lista muda; a cada passo
     muda só quem é o atual e quem já foi conferido. */
  let fitaChave = '';
  function pintarFitaRev(kept){
    const cx = $('revFita'); if (!cx) return;
    cx.setAttribute('aria-label', t('revFitaAria'));
    const chave = kept.map(f => frames.indexOf(f)).join(',');
    if (chave !== fitaChave) {
      fitaChave = chave; cx.innerHTML = '';
      kept.forEach((f, i) => {
        const b = document.createElement('button'); b.type = 'button';
        b.setAttribute('aria-label', t('revFitaItem', i + 1, kept.length));
        const im = document.createElement('img'); im.alt = ''; b.appendChild(im);
        try { pintarEm(im, telaDe(f)); } catch (e) {}
        b.onclick = () => { if (!revAtivo()) return; revI = i; revPintar(); };
        cx.appendChild(b);
      });
    }
    [...cx.children].forEach((b, i) => {
      b.setAttribute('aria-current', String(i === revI));
      b.classList.toggle('ok', !!(kept[i] && kept[i].conferida));
    });
    const cur = cx.children[revI]; if (cur) { try { cur.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
  }
  if ($('revAnt')) $('revAnt').onclick = () => { if (revI > 0) { revI--; revPintar(); } };
  document.addEventListener('keydown', e => {
    if (!revAtivo() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if ($('lente') && !$('lente').classList.contains('hide')) return;
    const a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    if (e.key === 'Escape') { e.preventDefault(); $('revSair').click(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); $('revAnt').click(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); $('revIgual').click(); }
    else if (e.key === 'Enter' && (!a || a === document.body || (a.closest && a.closest('#revFita')))) { e.preventDefault(); $('revIgual').click(); }
    else if ((e.key === 'd' || e.key === 'D' || e.key === 'Delete') && !e.repeat) { e.preventDefault(); $('revFora').click(); }
  });

  /* Escrito direto no quadro, a cada tecla — o mesmo contrato da caixa de
     comentário da gravação, e pelo mesmo motivo: guardar só no `blur` perderia
     o texto de quem sai do passo pelo botão em vez de pelo campo. */
  $('revNotaEd').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && revAtivo()) { e.preventDefault(); $('revIgual').click(); }
    /* B134: o título é uma linha; Enter leva ao detalhe. */
    else if (e.key === 'Enter' && !e.shiftKey && $('revDetEd')) { e.preventDefault(); $('revDetEd').focus(); }
  });
  if ($('revDetEd')) {
    $('revDetEd').addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && revAtivo()) { e.preventDefault(); $('revIgual').click(); }
    });
    $('revDetEd').oninput = () => {
      const kept = frames.filter(f2 => f2.keep);
      const f = kept[revI]; if (!f) return;
      f.detalhe = ($('revDetEd').value || '').slice(0, 2000);
      espelharDetalhe(frames.indexOf(f) + 1, f.detalhe);
    };
  }
  $('revNotaEd').oninput = () => {
    const kept = frames.filter(f2 => f2.keep);
    const f = kept[revI]; if (!f) return;
    f.nota = ($('revNotaEd').value || '').slice(0, TETO_NOTA);
    if (typeof f.detalhe !== 'string' && $('revDetEd')) {
      try { $('revDetEd').value = textosDoPasso(kept, cuesLidas(), duracaoTotal())[revI].detalheAuto; } catch (e) {}
    }
    /* A miniatura correspondente acompanha, sem `render()`: redesenhar a grade
       inteira a cada tecla roubaria o foco do campo que está sendo digitado —
       e o campo é este aqui. Os dois apontam para o MESMO quadro, então
       espelhar o valor é sincronizar a tela, não guardar duas verdades. */
    const espelho = $('thumbs') &&
      $('thumbs').querySelector(`input.nota[data-i="${frames.indexOf(f)}"]`);
    if (espelho && espelho.value !== f.nota) espelho.value = f.nota;
  };

  /* A porta para as ferramentas. A lente já tem tarja, destaque (retângulo,
     seta e caneta), recorte, comparar, trocar e duplicar — abrir a que já
     existe é melhor do que crescer uma segunda barra aqui. */
  $('revEditar').onclick = () => {
    const kept = frames.filter(f2 => f2.keep);
    const f = kept[revI]; if (!f) return;
    abrirLente(frames.indexOf(f));
  };

  function revAvancar(){
    revI++;
    const kept = frames.filter(f => f.keep);
    if (revI >= kept.length) { revFechar(true); return; }
    revPintar();
  }

  $('revisar').onclick = () => {
    /* Com a revisão já aberta, `revAbrir()` reiniciava a contagem em silêncio —
       a tela não mudava, e quem clicou não sabia se tinha acontecido alguma
       coisa. Se já está aberta, o clique leva o olho até ela. */
    if (typeof revAtivo === 'function' && revAtivo()) {
      /* Rolar até a caixa não basta quando ela já está à vista: a tela fica
         igual e o clique some. A frase é a resposta; a rolagem é a cortesia. */
      $('movMsg').textContent = t('revJaAberta');
      $('revBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    revAbrir();
  };
  $('revSair').onclick = () => revFechar('interrompida');

  $('revIgual').onclick = () => {
    const f = frames.filter(q => q.keep)[revI]; if (f) f.conferida = true;
    if (revConta) revConta.igual++; revAvancar();
    pintarResumoRev();
  };

  $('revFora').onclick = () => {
    const kept = frames.filter(f => f.keep);
    const f = kept[revI];
    if (f) { f.keep = false; if (revConta) revConta.fora++; }
    /* O quadro saiu da lista dos mantidos, então o índice já aponta para o
       próximo sem incrementar — incrementar aqui pularia um passo, que numa
       revisão de quarenta é o erro que ninguém percebe. */
    render();
    const restantes = frames.filter(x => x.keep);
    if (revI >= restantes.length) { revFechar(true); return; }
    revPintar();
  };

  $('revTrocar').onclick = () => $('revArq').click();
  $('revArq').onchange = async e => {
    const arq = e.target.files && e.target.files[0];
    $('revArq').value = '';
    if (!arq) return;
    const kept = frames.filter(f => f.keep);
    const f = kept[revI];
    if (!f) return;
    const url = URL.createObjectURL(arq);
    try {
      const im = await new Promise((ok2, erro) => {
        const x = new Image(); x.onload = () => ok2(x); x.onerror = () => erro(new Error('img'));
        x.src = url;
      });
      const w = im.naturalWidth, h = im.naturalHeight;
      if (!w || !h) throw new Error('img');
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(im, 0, 0, w, h);
      f.img = novaImagem(cv, +($('quality').value || 0.85));
      await f.img.pronta;
      /* Mesma regra do trocar da lente: o que descrevia a imagem antiga morre
         com ela. A anotação e o instante ficam — continuam verdadeiros. */
      f.orig = null; f.tarjado = null; f.tarjas = []; f.marcas = [];
      f.hash = null; f.ocr = ''; f.palavras = [];
      f.trocado = true;
      recolherImagens();          // a imagem antiga deste passo não volta
      if (revConta) revConta.trocada++;
      render();
      revAvancar();
    } catch (err) {
      /* O aviso ia para o `<p id="revNota">`, que virou campo de texto — e
         escrever HTML dentro de um `<input>` não mostra nada. Uma troca de
         imagem que falha em silêncio é o pior tipo de silêncio: a pessoa segue
         achando que trocou. */
      $('revPos').innerHTML = `<span class="err">${t('trocarErro')}</span>`;
    } finally { URL.revokeObjectURL(url); }
  };

  /* O botão só existe quando há documento para revisar — e agora ele diz
     QUANTAS telas vai percorrer. O bloco inteiro some junto, porque um título
     "Conferir tela por tela" sobre um botão escondido é um cabeçalho órfão. */
  function pintarRevisar(){
    const b = $('revisar'); if (!b) return;
    const n = frames.filter(f => f.keep).length;
    b.classList.toggle('hide', n === 0);
    /* O número vem da MESMA conta do placar (`nKeep`), e não de uma segunda
       varredura: dois números diferentes para "quantas telas" na mesma tela é
       a contradição que se descobre no meio da fila.

       E a PALAVRA vem de `rotuloUnidade()`, como nos outros dezoito lugares
       que nomeiam um quadro. Escrever "telas" aqui à mão faria o botão dizer
       "Conferir as 18 telas" numa ata cuja unidade é "Momento" — a mesma tela
       usando dois nomes para a mesma coisa. */
    /* Com quadros, ele diz quantos. SEM quadros ele mantém o rótulo do
       dicionário (`data-i18n="revisarBtn"`) — um botão de texto vazio antes da
       primeira pintura é o que acontece quando a contagem é a única fonte do
       texto, e ele fica vazio na tela de quem ainda não abriu vídeo. */
    if (n > 0)
      b.textContent = t('revisarBtnN', n, rotuloUnidade().toLowerCase() + (n === 1 ? '' : 's'));
  }

  /* ================= pacote SCORM =================

     Um SCORM 1.2 é um `.zip` com três coisas: o `imsmanifest.xml`, o conteúdo
     em HTML e um punhado de JavaScript que avisa o LMS que a pessoa concluiu.
     O HTML autocontido já existe — só faltava o envelope.

     Por que ele vale mais do que parece: é a porta para o LMS do CLIENTE
     (SuccessFactors Learning, Cornerstone, Moodle, TalentLMS), e o LMS é onde
     se responde "quem leu a instrução de trabalho?" — a pergunta que a
     auditoria de treinamento faz e que nós NOS RECUSAMOS a responder, porque
     responder exigiria conta, servidor e rastreamento.

     Com SCORM, quem registra é o sistema do cliente. Nós entregamos o pacote e
     continuamos sem saber quem abriu o quê. É o raro caso em que copiar o
     concorrente nos deixa MAIS fiéis à promessa, e não menos.

     O JavaScript de dentro é deliberadamente burro: acha a API do LMS subindo
     a árvore de janelas (é assim que o SCORM 1.2 manda), diz "completed" e sai.
     Se não achar API nenhuma — alguém abriu o HTML direto —, ele não faz nada e
     o documento continua legível. Um pacote que quebra fora do LMS é um pacote
     que ninguém confere antes de subir. */
  const SCORM_JS = `(function(){
  function achar(w,n){ while(w && n-- > 0){ if(w.API) return w.API; w = w.parent !== w ? w.parent : null; } return null; }
  var api = achar(window,7) || (window.opener ? achar(window.opener,7) : null);
  if(!api) return;                       // fora de um LMS: o documento vale sozinho
  /* Build 83 (A21): concluído só quando o fim do guia aparece na tela. Antes
     ele marcava "completed" ao abrir: o LMS dizia que o aluno tinha feito o
     curso quem só abriu e fechou. Ao abrir, "incomplete"; o último elemento da
     página entrando na tela vira "completed". Sem IntersectionObserver (LMS
     muito antigo), vale o comportamento de antes. */
  var feito = false;
  function concluir(){
    if (feito) return; feito = true;
    try{ api.LMSSetValue('cmi.core.lesson_status','completed'); api.LMSCommit(''); }catch(e){}
  }
  try{
    api.LMSInitialize('');
    var antes = '';
    try{ antes = api.LMSGetValue('cmi.core.lesson_status') || ''; }catch(e){}
    if (antes === 'completed' || antes === 'passed') feito = true;
    else { api.LMSSetValue('cmi.core.lesson_status','incomplete'); api.LMSCommit(''); }
    window.addEventListener('unload', function(){ try{ api.LMSFinish(''); }catch(e){} });
  }catch(e){}
  function vigiar(){
    var alvos = document.body ? document.body.children : [];
    var fim = alvos.length ? alvos[alvos.length - 1] : null;
    while (fim && fim.tagName === 'SCRIPT') fim = fim.previousElementSibling;
    if (!fim || !('IntersectionObserver' in window)) { concluir(); return; }
    var io = new IntersectionObserver(function(es){
      for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { concluir(); io.disconnect(); }
    });
    io.observe(fim);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vigiar);
  else vigiar();
})();`;

  /* O mesmo escape do .docx, que já existe mais abaixo com este nome. Aqui vale
     um nome próprio: declarar `xmlEsc` duas vezes no mesmo escopo derruba o
     arquivo inteiro na primeira linha, e a página fica em branco. */
  const scEsc = x => String(x == null ? '' : x)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&apos;');

  function manifestoScorm(titulo, id){
    return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${scEsc(id)}" version="1.2"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd
                      http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd
                      http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG-1">
    <organization identifier="ORG-1">
      <title>${scEsc(titulo)}</title>
      <item identifier="ITEM-1" identifierref="RES-1" isvisible="true">
        <title>${scEsc(titulo)}</title>
        <adlcp:masteryscore>100</adlcp:masteryscore>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES-1" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
      <file href="scorm.js"/>
    </resource>
  </resources>
</manifest>
`;
  }

  $('scorm').onclick = async () => {
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    $('scorm').disabled = true; emUso.add('scorm');
    $('pdfStatus').textContent = t('pkgBuilding');
    trabalhando(true, 'saida');
    await new Promise(r => setTimeout(r, 40));
    try {
      await aplicarTarjas(kept);
      const ev = evDados();
      const titulo = tituloDoDoc();
      /* O identificador precisa ser estável e sem espaço: alguns LMS usam o
         identifier do manifesto como chave e recusam caractere estranho. */
      const id = 'WS-' + (nomeBase() || 'doc').replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 48);
      const corpo = (await montarHtml()).replace('</body>',
        '<script src="scorm.js"><\/script>\n</body>');
      const entradas = [
        { nome: 'imsmanifest.xml', dados: bytesDe(manifestoScorm(titulo, id)) },
        { nome: 'scorm.js',        dados: bytesDe(SCORM_JS) },
        { nome: 'index.html',      dados: bytesDe(corpo) }
      ];
      baixarBlob(await zipar(entradas), 'scorm-' + nomeBase() + '.zip');
      documentoSaiu('zip');
      $('pdfStatus').innerHTML = `<span class="ok">${t('scormOk')}</span>`;
    } catch (e) {
      $('pdfStatus').innerHTML = `<span class="err">${t('pkgErr', (e && e.message) || e)}</span>`;
    } finally { trabalhando(false, 'saida'); emUso.delete('scorm'); $('scorm').disabled = false; }
  };

  /* ================= reabrir um documento =================

     A ferramenta não guarda nada entre visitas — para a evidência isso é a
     promessa inteira. Para uma instrução de trabalho seria fatal: em seis meses
     a tela mudou e o passo 7 está errado, e a resposta seria regravar os
     quarenta.

     A saída é limpa e não fere nada: o arquivo está na máquina de quem usa, e
     ela o carrega de volta. Continua não existindo servidor no caminho — é a
     mesma porta que o /verificar já abre.

     Uma coisa que precisa ser dita ao reabrir, e é dita: a TARJA VOLTA
     QUEIMADA. Ela nunca foi uma camada por cima; foi desenhada dentro da
     imagem exportada. Reabrir devolve a imagem já tarjada, e não há como
     desfazer — que é exatamente a garantia que faz a tarja valer alguma coisa. */

  /* Os pacotes desta ferramenta são gravados sem compressão (método 0), então
     ler as entradas é percorrer os cabeçalhos locais e copiar os bytes. Mesmo
     código do /verificar, e de propósito: dois leitores diferentes do mesmo
     formato divergem no dia em que alguém mexer num só. */

  /* A leitura e a escrita de PLANILHA saíram daqui.
     Elas existiam para o roteiro de casos, e o roteiro virou tela própria em
     /conta/roteiro. Quem lê o `.xlsx` agora é o `lib/planilha.ts`, no servidor,
     que é onde a planilha entra e de onde ela volta preenchida. Tirar deste
     arquivo não é asseio: é uma tonelada de código de zip e de XML que todo
     mundo que abre a ferramenta baixava sem nunca usar. */

  /* Build 82: os pacotes passaram a comprimir o que é texto (método 8), e o
     leitor só aceitava o método 0 — reabrir um .zip novo trazia as imagens e
     perdia o índice com as anotações, sem erro nenhum. Agora os dois métodos
     são lidos; os pacotes antigos continuam abrindo igual. */
  async function lerZip(buf){
    const b = new Uint8Array(buf), dv = new DataView(buf), saida = {};
    for (let i = 0; i + 30 < b.length; ) {
      if (dv.getUint32(i, true) !== 0x04034b50) { i++; continue; }
      const metodo = dv.getUint16(i + 8, true);
      const n  = dv.getUint32(i + 18, true);
      const nl = dv.getUint16(i + 26, true), el = dv.getUint16(i + 28, true);
      const nome = new TextDecoder().decode(b.subarray(i + 30, i + 30 + nl));
      const ini = i + 30 + nl + el;
      if (metodo === 0) saida[nome] = b.subarray(ini, ini + n);
      else if (metodo === 8 && typeof DecompressionStream !== 'undefined') {
        try {
          const st = new Blob([b.subarray(ini, ini + n)]).stream()
            .pipeThrough(new DecompressionStream('deflate-raw'));
          saida[nome] = new Uint8Array(await new Response(st).arrayBuffer());
        } catch (e) { /* entrada ilegível: fica de fora, como antes */ }
      }
      i = ini + n;
    }
    return saida;
  }

  /* Uma imagem que chegou de fora — de um `.json` reaberto ou de dentro de um
     `.zip`. Descobre largura e altura (o documento precisa delas para escolher
     o layout e desenhar no PDF sem deformar) e entra como Blob, pela mesma
     porta dos quadros recém-capturados.

     Reabrir um documento de 300 telas era, até aqui, 300 strings base64 no heap
     — o mesmo peso da gravação que gerou o arquivo. */
  async function imagemDeFora(u8ouUrl, tipo){
    const blob = (u8ouUrl instanceof Uint8Array)
      ? new Blob([u8ouUrl], { type: tipo || FORMATO_DOC })
      : await (await fetch(u8ouUrl)).blob();
    const url = URL.createObjectURL(blob);
    const im = await carregarImagem(url).catch(e => { URL.revokeObjectURL(url); throw e; });
    URL.revokeObjectURL(url);
    return imagemDeBlob(blob, im.naturalWidth, im.naturalHeight);
  }

  const mmss = txt => {
    const m = String(txt || '').match(/(\d+)[:\-](\d+)(?:[:\-](\d+))?/);
    if (!m) return 0;
    return m[3] ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : (+m[1]) * 60 + (+m[2]);
  };

  /* `soQuadros` existe para o consolidado: ao juntar cinco sessões, os campos
     de identificação de cada uma NÃO podem sobrescrever a tela — a quinta
     apagaria as quatro anteriores e o documento sairia com o código do último
     participante como se fosse o do estudo inteiro. */
  /* A versão de formato que esta build sabe ler. Ela é escrita em todo `.json`
     desde sempre (`formato: 1`) e NUNCA era lida — um arquivo gravado por uma
     versão futura abria calado, com o que esta build entendesse e sem uma
     palavra sobre o que ela não entendeu. */
  const FORMATO_CONHECIDO = 1;

  /* OS AVISOS DA REABERTURA SOBREVIVEM À MENSAGEM DE SUCESSO.
     Escrevê-los direto em `#reabrirMsg` não funcionaria: a linha de sucesso é
     montada depois e passaria por cima. Eles são recolhidos aqui e anexados no
     fim — do lado do aviso da tarja, que já mora lá. */
  let avisosReabrir = [];
  const avisarReabrir = (msg) => { if (msg) avisosReabrir.push(msg); };

  async function reabrirJson(j, soQuadros){
    if (!j || !Array.isArray(j.frames) || !j.frames.length) throw new Error(t('reabrirVazio'));
    if (+j.formato > FORMATO_CONHECIDO) avisarReabrir(t('reabrirNovo', j.formato, FORMATO_CONHECIDO));
    const novos = [];
    let pulados = 0;
    for (const f of j.frames) {
      /* CONTADO, E DITO. Um quadro sem imagem sumia em silêncio e a contagem na
         tela mentia junto: voltavam cinco telas de um documento de seis, e a
         ferramenta dizia que estava tudo certo. `juntarVarios` já fazia o
         certo aqui ao lado. */
      if (!f.imagemBase64) { pulados++; continue; }
      const img = await imagemDeFora(f.imagemBase64);
      novos.push({
        t: typeof f.segundos === 'number' ? f.segundos : mmss(f.tempo),
        img, keep: true,
        nota: f.anotacao || '',
        ...(typeof f.detalhe === 'string' ? { detalhe: f.detalhe } : {}),   // B134
        ocr: f.textoNaTela || '',
        palavras: Array.isArray(f.palavrasNaTela)
          ? f.palavrasNaTela.map(w => ({ txt: w.t, x: w.x, y: w.y, w: w.w, h: w.h }))
          : [],
        hash: f.sha256 || null,
        ...(f.marcado ? { manual: true } : {}),
        ...(typeof f.assinatura === 'string' ? (() => {
          try { return { sig: Uint8Array.from(atob(f.assinatura), ch => ch.charCodeAt(0)) }; }
          catch (e) { return {}; } })() : {}),
        colado: !!f.telaAnexada,
        tipo: f.tipoDoMomento || '',
        /* O agrupamento volta. Um arquivo antigo não tem esta chave, e a
           ausência dela já quer dizer "um quadro, um passo" — que é o que ele
           era. Nenhuma conversão, nenhuma versão de formato. */
        ...(f.junto ? { junto: true } : {}),
        /* E o capítulo, pelo mesmo desenho: ausente num arquivo antigo, e a
           ausência já quer dizer "sem capítulo". */
        ...(f.capitulo ? { cap: f.capitulo } : {}),
        /* Reaberto, e não capturado agora. A etiqueta serve para quem revisa
           saber que aquela imagem veio de um documento anterior — e para nós
           não fingirmos que houve uma varredura de vídeo que não houve. */
        reaberto: true
      });
    }
    if (!novos.length) throw new Error(t('reabrirSemImg'));
    if (pulados) avisarReabrir(t('reabrirPulou', pulados, j.frames.length));

    /* A26 — O HASH QUE VEM NO ARQUIVO É CONFERIDO, E NÃO COPIADO.
       O `.json` é um arquivo comum: qualquer um edita. Antes o `sha256` dele
       entrava direto no quadro, e o `calcularHashes` pula quadro que já tem
       hash — então um arquivo com 64 zeros, ou com a imagem trocada, saía no
       PDF com a impressão errada impressa como se fosse a da imagem. Agora a
       imagem que chegou é medida aqui; se não bater, vale a medida, e a pessoa
       é avisada de quantas não batiam. */
    if (crypto.subtle && crypto.subtle.digest) {
      let naoBatem = 0;
      for (const f of novos) {
        if (!f.hash) continue;
        try {
          const d = await crypto.subtle.digest('SHA-256', await bytesDoArquivo(telaDe(f)));
          const real = [...new Uint8Array(d)].map(b => pad2(b.toString(16))).join('');
          if (real !== String(f.hash).toLowerCase()) { f.hash = real; naoBatem++; }
        } catch (e) { f.hash = null; naoBatem++; }
      }
      if (naoBatem) avisarReabrir(t('reabrirHash', naoBatem));
    }

    if (soQuadros) return novos;

    /* A13: a duração e a resolução que o arquivo guarda voltam. Antes a capa
       do documento reaberto dizia "último instante + 1" e "—". */
    if (j.video) {
      reaberto = { dur: +j.video.duracaoSegundos || 0, w: +j.video.largura || 0, h: +j.video.altura || 0 };
    }

    if (j.cenario && [...$('modelo').options].some(o => o.value === j.cenario)) {
      $('modelo').value = j.cenario;
      $('modelo').dispatchEvent(new Event('change'));
    }
    const e = j.evidencia || {};
    const por = { evCaso:'casoDeTeste', evSis:'sistema', evQuem:'executadoPor', evChamado:'chamado',
                  evPre:'precondicao', evEsperado:'resultadoEsperado' };
    if (e.ambiente && $('evAmb')) $('evAmb').value = e.ambiente;
    for (const id in por) if (e[por[id]]) $(id).value = e[por[id]];
    if (e.resultado && $('evRes')) $('evRes').value = e.resultado;
    if (e.inicioDaGravacao && $('evInicio')) {
      const d = new Date(e.inicioDaGravacao);
      if (!isNaN(d)) {
        const p2 = n => String(n).padStart(2, '0');
        $('evInicio').value = `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}` +
          `T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
        $('evInicio').dispatchEvent(new Event('input'));
      }
    }
    if (Array.isArray(j.transcricao) && j.transcricao.length) {
      const temTempo = j.transcricao.some(c => typeof c.inicio === 'number');
      $('tr').value = temTempo
        ? 'WEBVTT\n\n' + j.transcricao.map(c =>
            `${tempoLegenda(c.inicio || 0)} --> ${tempoLegenda(c.fim || (c.inicio || 0) + 3)}\n${c.texto}`).join('\n\n')
        : j.transcricao.map(c => c.texto).join('\n');
      $('tr').dispatchEvent(new Event('input'));
    }
    if (j.rotuloDoQuadro && $('unNome')) {
      $('unNome').value = j.rotuloDoQuadro;
      $('unNome').dispatchEvent(new Event('input'));
    }
    if (j.video && j.video.arquivo) fileName = j.video.arquivo;
    return novos;
  }

  async function reabrirZip(buf){
    const itens = await lerZip(buf);
    const nomes = Object.keys(itens).filter(n => /\.(jpe?g|png)$/i.test(n)).sort();
    if (!nomes.length) throw new Error(t('reabrirSemImg'));
    /* O índice do zip é um TSV: arquivo, passo, instante, hora, anotação. Ele é
       opcional no pacote, e por isso é opcional aqui — sem ele voltam as
       imagens na ordem do nome, que já é a ordem dos passos. */
    const notas = {};
    if (itens['indice.txt']) {
      /* A COLUNA 5, E NÃO "A ÚLTIMA".
         "A última" era o defeito: num pacote sem anotação, ela era a hora do
         relógio — ou, sem hora, o tempo decorrido —, e a reabertura carimbava
         isso na anotação de todo quadro. A escrita passou a ter largura fixa,
         então aqui basta ler `c[4]`.

         OS PACOTES ANTIGOS CONTINUAM ABRINDO, e sem herdar o defeito. Naqueles,
         a coluna vazia sumia, então o número de colunas é a única pista — e ela
         resolve, porque as duas colunas que podiam ser confundidas com anotação
         têm formato conhecido: a hora do relógio é `AAAA-MM-DD HH:MM:SS` e o
         tempo decorrido é `MM:SS` ou `HH:MM:SS`. O que não casa com nenhum dos
         dois é anotação de verdade. */
      const RELOGIO = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
      const DECORRIDO = /^\d{1,2}:\d{2}(:\d{2})?$/;
      new TextDecoder().decode(itens['indice.txt']).split(/\r?\n/).forEach(l => {
        const c = l.split('\t');
        if (c.length < 2 || !/\.(jpe?g|png)$/i.test(c[0])) return;
        if (c.length >= 5) { notas[c[0]] = c[4] || ''; return; }   // largura fixa
        const ultima = c[c.length - 1] || '';
        notas[c[0]] = (RELOGIO.test(ultima) || DECORRIDO.test(ultima)) ? '' : ultima;
      });
    }
    const novos = [];
    for (const n of nomes) {
      const img = await imagemDeFora(itens[n], /\.png$/i.test(n) ? 'image/png' : 'image/jpeg');
      novos.push({ t: mmss(n.replace(/^\d+-/, '')), img, keep: true,
                   nota: notas[n] || '', reaberto: true });
    }
    /* Os clipes voltam junto. Sem isto, reabrir um estudo de pesquisa para
       corrigir uma anotação apagaria os vídeos — e num relatório de sessão o
       vídeo é o resultado, não um anexo dele. O número no nome do arquivo é o
       passo: é a mesma numeração que batiza as imagens.

       O que NÃO volta é a posição da marca dentro do clipe. Ela não está
       gravada em lugar nenhum que dê para ler de máquina, e escrever "aos
       00:00" seria a ferramenta afirmando o que não sabe. */
    Object.keys(itens).filter(n => /\.(webm|mp4)$/i.test(n)).forEach(n => {
      const m = n.match(/(\d{3,})/);
      if (!m) return;
      const alvo = novos[+m[1] - 1];
      if (!alvo) return;
      const blob = new Blob([itens[n]], { type: /mp4$/i.test(n) ? 'video/mp4' : 'video/webm' });
      const url = URL.createObjectURL(blob);
      clipesVivos.push(url);
      alvo.clipe = { blob, url, tipo: blob.type, em: 0, seg: 0, reaberto: true };
    });
    return novos;
  }

  $('reabrir').onclick = () => $('reabrirArq').click();
  $('reabrirArq').onchange = async ev2 => {
    const escolhidos = [...(ev2.target.files || [])];
    $('reabrirArq').value = '';
    if (!escolhidos.length) return;
    /* Abrir um projeto TROCA a lista inteira — e quem tem trabalho na tela e
       abre outro arquivo quase sempre queria a outra aba, não este descarte.
       Vale para o caminho de um arquivo e para o de juntar vários: os dois
       passam por aqui. */
    if (!podeRecomecar()) return;
    /* Dois ou mais viram capítulos de um documento só. A pessoa não escolhe
       entre "abrir" e "juntar": ela escolhe arquivos, e o número deles diz o
       que ela quis. */
    if (escolhidos.length > 1) return juntarVarios(escolhidos);
    const file = escolhidos[0];
    $('reabrirMsg').textContent = t('reabrirLendo');
    avisosReabrir = [];
    trabalhando(true, 'reabrir');
    try {
      const novos = /\.zip$/i.test(file.name)
        ? await reabrirZip(await file.arrayBuffer())
        : await reabrirJson(JSON.parse(await file.text()));
      trocarQuadros(novos);
      docReaberto = true;
      manual = [];
      if (!fileName) fileName = file.name.replace(/\.(json|zip)$/i, '');
      render();
      passos();
      buildPrompt();
      /* Um documento reaberto pode trazer o texto lido da tela — e com ele o
         aviso de dado sensível. Não repetir a varredura seria esconder na
         segunda visita o que se avisou na primeira. */
      varrerSensivel();
      $('reabrirMsg').innerHTML = `<span class="ok">${t('reabrirOk', novos.length)}</span> ` +
        `<span class="status">${t('reabrirTarja')}</span>` +
        avisosReabrir.map(m => ` <span class="err">${m}</span>`).join('');
      irPara('prevCard', true);
    } catch (err) {
      $('reabrirMsg').innerHTML =
        `<span class="err">${t('reabrirErro', (err && err.message) || err)}</span>`;
    } finally { trabalhando(false, 'reabrir'); }
  };

  /* ---- consolidar N sessões num documento ----

     Cada arquivo vira um CAPÍTULO, e é por isso que este item ficou barato: a
     máquina de capítulos, os títulos em todos os formatos e o tempo por tarefa
     já existiam. O que falta aqui é só a costura.

     A costura tem um problema real: cada sessão tem o seu próprio relógio
     começando do zero. Empilhar sem deslocar faria a segunda sessão começar
     antes da primeira terminar, e o tempo por tarefa sairia negativo. Deslocar
     resolve a ordem — e cria uma linha do tempo que nós montamos. Por isso a
     hora de relógio é DESLIGADA no consolidado e o documento diz que é
     consolidado: o tempo dentro de cada sessão continua verdadeiro, o horário
     de parede entre elas não existe. */
  /* Um arquivo abre; dois ou mais juntam. A decisão saiu da tela e virou
     consequência do que a pessoa selecionou — que é como ela já pensava. */
  async function juntarVarios(arqs){
    $('reabrirMsg').textContent = t('reabrirLendo');
    avisosReabrir = [];
    trabalhando(true, 'reabrir');
    const juntos = [], cues = [], nomes = [];
    let desloc = 0, pulados = 0;
    try {
      /* Ordem alfabética do nome do arquivo, e não a ordem em que o navegador
         entregou: quem nomeia P01, P02, P03 espera essa ordem no documento, e a
         ordem de um `input multiple` não é garantida por nada. */
      arqs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      for (const file of arqs) {
        let novos = [], meta = {};
        try {
          if (/\.zip$/i.test(file.name)) novos = await reabrirZip(await file.arrayBuffer());
          else { meta = JSON.parse(await file.text()); novos = await reabrirJson(meta, true); }
        } catch (e) { pulados++; continue; }
        if (!novos.length) { pulados++; continue; }
        const e2 = meta.evidencia || {};
        /* Do primeiro arquivo vem o que é do ESTUDO e não do participante: o
           cenário, o nome do estudo e como se chama um quadro. Sem isto o
           consolidado voltava como "contexto para IA" — cinco sessões de
           pesquisa reabertas com o layout errado e sem bloco de identificação,
           que é onde a linha "documento consolidado" precisa aparecer. */
        if (!juntos.length && meta.cenario) {
          if ([...$('modelo').options].some(o => o.value === meta.cenario)) {
            $('modelo').value = meta.cenario;
            $('modelo').dispatchEvent(new Event('change'));
          }
          if (e2.casoDeTeste) $('evCaso').value = e2.casoDeTeste;
          if (e2.sistema) $('evSis').value = e2.sistema;
          if (meta.rotuloDoQuadro && $('unNome')) {
            $('unNome').value = meta.rotuloDoQuadro;
            $('unNome').dispatchEvent(new Event('input'));
          }
          $('evBox').open = true;
        }
        /* O código do participante primeiro: num estudo é ele que identifica a
           sessão, e o padrão do campo já ensina a não usar o nome. */
        const nome = String(e2.chamado || e2.casoDeTeste ||
                            file.name.replace(/\.(json|zip)$/i, '')).trim();
        nomes.push(nome);
        const dur = novos.reduce((m, f) => Math.max(m, f.t), 0);
        novos.forEach((f, i) => { f.t = f.t + desloc; if (i === 0) f.cap = nome; });
        (Array.isArray(meta.transcricao) ? meta.transcricao : []).forEach(c => {
          if (!c || !c.texto) return;
          const a2 = (typeof c.inicio === 'number' ? c.inicio : 0) + desloc;
          cues.push({ a: a2, b: (typeof c.fim === 'number' ? c.fim : (c.inicio || 0) + 3) + desloc, t: c.texto });
        });
        juntos.push(...novos);
        /* Um segundo de folga entre sessões. Sem ele o primeiro quadro da
           seguinte cai no mesmo instante do último da anterior, e a fronteira
           do capítulo fica ambígua na ordenação. */
        desloc += dur + 1;
      }
      if (juntos.length < 1) throw new Error(t('reabrirVazio'));
      trocarQuadros(juntos);
      manual = [];
      sessoesJuntadas = nomes.length;
      porOrigem(null, false);              // não há UM início: a hora sai do documento
      if (cues.length) {
        cues.sort((x, y) => x.a - y.a);
        $('tr').value = 'WEBVTT\n\n' + cues.map(c =>
          `${tempoLegenda(c.a, false)} --> ${tempoLegenda(c.b, false)}\n${c.t}`).join('\n\n') + '\n';
        $('tr').dispatchEvent(new Event('input'));
      }
      fileName = t('juntarNome', nomes.length);
      render(); passos(); buildPrompt(); varrerSensivel();
      $('reabrirMsg').innerHTML = `<span class="ok">${t('juntarOk', nomes.length, juntos.length)}</span> ` +
        `<span class="status">${t('juntarSemHora')}</span>` +
        (pulados ? ` <span class="err">${t('juntarPulou', pulados)}</span>` : '');
      irPara('prevCard', true);
    } catch (err) {
      $('reabrirMsg').innerHTML =
        `<span class="err">${t('reabrirErro', (err && err.message) || err)}</span>`;
    } finally { trabalhando(false, 'reabrir'); }
  };

  /* ================= prompt para a IA ================= */
  function buildPrompt(){
    const keep = frames.filter(f => f.keep);
    const { cues } = parseTranscript($('tr').value);
    const g = $('goal').value;
    const tarefa = g === 'livre'
      ? ($('goalFree').value.trim() || t('prFree'))
      : t('goals')[g];

    /* O documento ganhou passo, hora de relógio e anotação. Se o prompt não
       contar isso, o modelo trata a anotação como legenda e a hora como enfeite
       — que é o mesmo erro que ele cometia com os instantes antes do pr4. */
    const ev = evDados();
    const temNota = keep.some(f => f.nota);
    const extras = [];
    if (ev.algum) extras.push(t('prEv', ev.linhas.map(([k, v]) => k + ': ' + v).join('; ')), '');
    if (origemReal() != null || temNota) {
      extras.push(t('prStep') +
        (origemReal() != null ? ' ' + t('prClock') : '') +
        (temNota ? ' ' + t('prNota') : ''), '');
    }

    const linhas = [
      t('pr1', fileName || t('prNoName')) + (duracaoTotal() ? t('pr1b', fmt(duracaoTotal())) : '.'),
      '',
      t('pr2', keep.length) + (cues.length ? t('pr2cues') : t('pr2no')) +
        (keep.some(f => f.ocr) ? ' ' + t('pr2ocr') : ''),
      '',
      ...extras,
      // captura ao vivo: sem esta linha o modelo não sabe o que os rótulos significam
      ...(liveCanais && liveCanais.length > 1 && cues.length ? [t('prSpk'), ''] : []),
      ...(keep.some(f => f.tipo) ? [t('prTipo'), ''] : []),
      t('pr3'),
      t('pr4'),
      cues.length ? t('pr5cues') : t('pr5no'),
      t('pr6'),
      t('pr7'),
      '',
      t('pr8') + tarefa
    ];
    $('promptOut').textContent = linhas.join('\n');
    $('copyPrompt').disabled = false;
    pintarTamanhoDoPrompt();
  }

  /* O tamanho no rótulo do bloco recolhido. Copiar um texto sem saber se são
     trezentos ou seis mil caracteres é copiar às cegas — e o limite de contexto
     de um modelo é uma das poucas coisas que a pessoa não descobre até colar. */
  function pintarTamanhoDoPrompt(){
    const el = $('promptTam'); if (!el) return;
    const n = ($('promptOut').textContent || '').length;
    el.textContent = n ? t('promptTam', n.toLocaleString(LANG)) : t('promptTamVazio');
  }

  $('copyPrompt').disabled = true;
  applyLang();
  notaTr();
  pintarAjustesRec();
  ligarCabecalhos();
  passos();

  /* Instalar sem instalar. O registro é silencioso e opcional: se falhar, ou se
     a página estiver rodando do disco (o arquivo offline), a ferramenta funciona
     igual — o service worker só adianta o carregamento e segura uma queda de
     rede no meio do trabalho. */
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  $('goal').onchange = () => {
    $('goalFree').classList.toggle('hide', $('goal').value !== 'livre');
    buildPrompt();
  };
  $('goalFree').oninput = buildPrompt;

  $('copyPrompt').onclick = async () => {
    const txt = $('promptOut').textContent;
    try {
      await navigator.clipboard.writeText(txt);
      $('copyMsg').innerHTML = `<span class="ok">${t('copied')}</span>`;
    } catch (e) {
      /* Abrir antes de selecionar. Num <details> fechado a seleção existe e
         não se vê — a mensagem diria "selecionado, use Ctrl+C" apontando para
         o nada, que é pior do que a falha original. */
      if ($('promptBox')) $('promptBox').open = true;
      const r = document.createRange();
      r.selectNodeContents($('promptOut'));
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      $('copyMsg').textContent = t('selected');
    }
    setTimeout(() => { $('copyMsg').textContent = ''; }, 2500);
  };

