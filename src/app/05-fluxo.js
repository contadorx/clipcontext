
  /* Endereço do repositório. Se ficar vazio, o convite a reportar não aparece
     e o usuário vê apenas a mensagem de erro. */
  /* O endereço de contato entra pelo build, junto com o domínio. Antes aqui
     havia um repositório: relatar defeito abrindo issue no GitHub funciona
     para quem é programador e exclui todo o resto do público. */
  const CONTATO = '__CONTATO__';
  const SUPORTE = '__SUPORTE__';
  /* ABRIR O PROGRAMA DE E-MAIL, num lugar só. Desde o Build 69 o recado e a
     indicação saem por aqui, e não por servidor nosso. O espelho é para a
     régua: um `mailto:` não é um pedido de rede, e o navegador de teste não
     abre programa nenhum — sem ele, "abriu o e-mail" seria uma frase que nada
     confere. */
  function abrirEmail(href){
    try { window.__ultimoEmail = href; } catch (e) {}
    location.href = href;
  }

  /* ---------------- Google Drive ----------------
     Nasce DESLIGADO: enquanto estes três campos estiverem vazios o botão não é
     renderizado e nada do Google é carregado. Os valores NÃO se digitam aqui —
     eles vêm do build.py, como a marca e o domínio, para haver um lugar só onde
     a identidade do projeto mora (veja GOOGLE-DRIVE.md).

     Os três valores são públicos por natureza — quem protege a chave é a lista
     de origens autorizadas no console, não o segredo do arquivo.

     O escopo usado é drive.file, o mais restrito que existe: o app enxerga
     unicamente os arquivos que a pessoa escolher no seletor, nunca o Drive
     inteiro. É também o que dispensa a auditoria de segurança que o Google
     exige dos escopos amplos. */
  const GOOGLE_CLIENT_ID = '__GCLIENT__';   // ...apps.googleusercontent.com
  const GOOGLE_API_KEY   = '__GKEY__';      // chave de API restrita ao seu domínio
  const GOOGLE_APP_ID    = '__GAPP__';      // número do projeto (só dígitos)

  const LANGS = ['pt','en','es','de','fr'];
  /* O LOCALE DE FORMATAÇÃO de cada idioma — data, hora e número.
     Ele era `{pt,en,es}` com `|| 'pt-BR'` de reserva, num produto que fala
     cinco: alemão e francês caíam em português, e a DATA DE VALIDADE saía em
     português dentro do documento que o cliente alemão anexa a uma auditoria.
     A reserva era a parte perigosa — ela fazia o buraco parecer intencional.
     Derivado de `LANGS` para que um idioma novo entre aqui no mesmo gesto: o
     que não estiver mapeado vira `undefined`, e `toLocaleDateString(undefined)`
     usa o do navegador, que é um palpite honesto — melhor que o palpite
     errado de sempre devolver português. */
  const LOCALE_DE = { pt:'pt-BR', en:'en-US', es:'es-ES', de:'de-DE', fr:'fr-FR' };
  const faltando = LANGS.filter(L => !LOCALE_DE[L]);
  if (faltando.length) console.warn('idioma sem locale de formatação:', faltando.join(', '));
  /* O vídeo de exemplo: um sistema de compras sendo percorrido — abrir a lista,
     criar um pedido, LEVAR UMA RECUSA do sistema, corrigir e sair com um número
     de protocolo.

     Antes era a gravação de um relatório trimestral, slides passando. Aquilo
     mostrava a ferramenta funcionando e mostrava o produto errado: quem procura
     "evidência de teste" ou "instrução de trabalho" não grava slides, grava um
     sistema. Um exemplo que não parece o trabalho de quem chega faz a pessoa
     concluir que a ferramenta é para outra coisa.

     Nas cinco línguas, e a tela do sistema também: um documento em alemão de um
     sistema em português deixa a costura à mostra. */
  const DEMO_LANGS = ['pt','en','es','de','fr'];
  const demoLang = () => (DEMO_LANGS.includes(LANG) ? LANG : 'en');
  const qLang = new URLSearchParams(location.search).get('lang');
  let LANG = LANGS.includes(qLang) ? qLang
           : LANGS.includes((navigator.language || 'pt').slice(0,2).toLowerCase())
             ? (navigator.language).slice(0,2).toLowerCase() : 'en';

  function t(k, ...a){
    let v = I18N[LANG][k];
    if (v === undefined) v = I18N.pt[k];
    if (typeof v !== 'string') return v;
    return v.replace(/\{(\d)\}/g, (_, i) => a[i] !== undefined ? a[i] : '');
  }

  const tr = t;   // alias: no laço de varredura a variável de tempo sombreia t()

  /* Medidor de nível: pico, não média — média esconde a fala. Guarda também o
     maior valor que já viu, e é isso que permite avisar no fim que um dos lados
     nunca se mexeu, em vez de deixar a pessoa descobrir lendo a transcrição. */
  function medidor(ctx, node, alvo){
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    node.connect(an);
    const buf = new Uint8Array(an.frequencyBinCount);
    const f = () => {
      an.getByteTimeDomainData(buf);
      let pico = 0;
      for (let i = 0; i < buf.length; i++) pico = Math.max(pico, Math.abs(buf[i] - 128));
      if (pico > f.maior) f.maior = pico;
      f.agora = pico;
      if (alvo) alvo.style.width = Math.min(100, pico / 60 * 100) + '%';
    };
    f.maior = 0; f.agora = 0;
    return f;
  }

  /* ================= o documento saiu =================

     Até o Build 68 aqui morava a medição: marcos anônimos (abriu, carregou
     vídeo, baixou saída) mandados a um banco nosso. No 69 o produto ficou
     inteiramente grátis e sem servidor, e a medição saiu inteira — nada sai
     daqui, nem anônimo.

     Sobrou o que ela carregava de carona. "Um documento saiu" é o único lugar
     por onde TODA saída passa, e é ali que moram o convite para compartilhar e
     o aviso de fim de trabalho: pendurá-los aqui evita catorze lugares para
     lembrar de chamar, e um deles esquecido. */
  function documentoSaiu(formato){
    try { convidarACompartilhar(); } catch (e) {}
    try { mostrarFim(formato || ''); } catch (e) {}
  }

  /* Enquanto algo longo está rodando, avisa antes de fechar a aba: como tudo
     acontece no navegador, sair significa perder o trabalho. */
  let ocupado = false;
  /* "A pessoa pediu a fala ao abrir este vídeo." Vive fora do `load` porque
     quem a consome é o fim da varredura, que acontece muito depois. */
  let falaPedida = false;
  /* "A fala que está no campo acabou porque a pessoa mandou parar."

     Sem isto, o painel de conclusão contaria os trechos e diria "fala
     completa" sobre uma transcrição que parou aos doze minutos de quarenta —
     e essa é exatamente a perda silenciosa que o botão de parar existe para
     não causar. Quem para de propósito sabe que parou; quem abre o documento
     três dias depois, não. */
  let falaParcial = false;
  /* ---- QUEM ESTÁ TRABALHANDO, e não SE alguém está ----

     `ocupado` era um booleano, e isso bastava enquanto houvesse um trabalho por
     vez. Não há mais: a varredura dos quadros corre JUNTO da transcrição de
     propósito — elas não disputam nada —, e a montagem do modelo começa junto
     da extração do áudio.

     Com um booleano, o primeiro a terminar apaga o estado do outro. O sintoma é
     exatamente o que foi relatado: **a faixa de progresso aparece e some
     sozinha**, no meio de uma transcrição que continua correndo. Numa varredura
     de dez segundos ao lado de uma transcrição de quarenta minutos, a faixa
     vive dez segundos.

     E o estrago maior não é a faixa: é o `beforeunload`. Com `ocupado` falso, a
     aba fecha SEM AVISAR durante a transcrição — que é a única coisa nesta
     ferramenta que não dá para refazer sem pagar o tempo de novo.

     Um CONJUNTO de nomes resolve os dois e é idempotente: ligar duas vezes é
     ligar uma, e desligar quem não estava ligado não faz nada. É mais seguro
     que um contador, onde um `false` sem par derruba o trabalho alheio. */
  const trabalhos = new Set();
  function trabalhando(v, quem){
    const nome = quem || 'geral';
    if (v) trabalhos.add(nome); else trabalhos.delete(nome);
    ocupado = trabalhos.size > 0;
    $('keepOpen').classList.toggle('hide', !ocupado);
    if ($('esperaDica')) $('esperaDica').classList.toggle('hide', !ocupado);
    /* O botão de parar é DERIVADO daqui, pela mesma razão que `ocupado` deixou
       de ser booleano. Ele era mostrado e escondido à mão pela varredura — e a
       varredura corre JUNTO da transcrição de propósito. Numa varredura de dez
       segundos ao lado de uma transcrição de quarenta minutos, quem terminava
       primeiro escondia o botão de parar do outro: a transcrição seguia
       correndo por quarenta minutos sem nenhum jeito de pará-la, que é
       exatamente o defeito que este build veio consertar.

       Quem está trabalhando manda no botão; ninguém mais o esconde. */
    pintarParar();
  }

  /* ---- PARAR SEM PERDER ----

     A interface convidava a deixar rodando — "pode deixar em segundo plano" —
     e não oferecia jeito nenhum de encerrar ficando com o que já saiu. As duas
     saídas eram esperar até o fim ou fechar a aba, e fechar a aba perde tudo.
     Numa reunião de quarenta minutos em que os dez primeiros já respondem a
     pergunta, isso custa meia hora de espera por nada.

     `pararPedido` é um PEDIDO, e não um abort: a inferência que está correndo
     termina. Prometer interromper o trecho corrente seria mentira — o modelo
     não tem por onde ser cortado no meio — e uma promessa que não se cumpre
     numa tela de espera é o que faz a pessoa clicar quatro vezes. O rótulo diz
     a verdade: "parando após este trecho". */
  let pararPedido = false;

  /* Um botão de parar, derivado de quem está trabalhando. O rótulo é o da
     transcrição quando ela corre, porque é ela que guarda o parcial — e é a
     espera longa, a que alguém quer encurtar. */
  function pintarParar(){
    const c = $('cancel'); if (!c) return;
    const fala = trabalhos.has('transcricao');
    const telas = trabalhos.has('varredura');
    c.classList.toggle('hide', !(fala || telas));
    c.textContent = pararPedido ? t('trParando') : fala ? t('trPararBtn') : t('stopBtn');
    c.disabled = pararPedido;
    /* A faixa fixa copia este rótulo. Repintá-la aqui evita que ela fique
       dizendo "Parar" enquanto o botão do cartão já diz "parando". */
    if (typeof pintarFaixa === 'function') { try { pintarFaixa(); } catch (e) {} }
  }
  /* Para a régua: qual trabalho está correndo agora, e não só quantos. */
  try { window.__trabalhos = () => [...trabalhos]; } catch (e) {}
  /* A SESSÃO NOVA, numa aba.
     Quem tem cinco gravações para documentar não pode ficar refém da primeira.
     A aba nova é uma sessão independente — nada é compartilhado entre elas,
     porque nada sai do navegador —, e o aviso de que a máquina será dividida
     está no texto: duas transcrições ao mesmo tempo não terminam na metade do
     tempo, terminam nas duas somadas, e o modelo é baixado outra vez. */
  if ($('novaSessao')) {
    $('novaSessao').onclick = () => {
      window.open(location.pathname + location.search, '_blank', 'noopener');
    };
  }
  /* O AVISO DE SAÍDA COBRIA O MOMENTO ERRADO.
   *
   * Ele só existia enquanto algo estava RODANDO — gravação, varredura,
   * transcrição. Mas o momento de maior risco é o desprotegido: a meia hora
   * DEPOIS, com a grade na tela, anotando quadro a quadro. Nada está ocupado,
   * e um Ctrl+W leva tudo.
   *
   * A condição passa a ser "há trabalho em curso OU há trabalho feito que não
   * foi guardado". `projetoGuardado` já existia (:20376) e é ligado quando o
   * .json recuperável é baixado — é exatamente a pergunta certa.
   *
   * E ele NÃO avisa quando não há o que perder: quem só abriu um vídeo e
   * desistiu sai direto. Avisar demais treina a pessoa a clicar "sair" sem ler,
   * e aí o aviso que importa passa junto. */
  window.addEventListener('beforeunload', e => {
    const temQuadros = typeof frames !== 'undefined' && frames.length > 0;
    const naoGuardado = temQuadros && !guardadoEmDia();
    if (!ocupado && !naoGuardado) return;
    e.preventDefault();
    /* Duas frases, porque são dois riscos diferentes: "está rodando, você perde
       o que falta" e "está pronto e não foi guardado, baixe o .json". A segunda
       diz o que fazer; a primeira só pede paciência. (Os navegadores atuais
       mostram o texto deles e não o nosso — mas quem lê este código merece ver
       a distinção, e o dia em que voltarem a mostrar já está resolvido.) */
    e.returnValue = ocupado ? t('leaveWarn') : t('leaveFeito');
    return e.returnValue;
  });

  function duracao(seg){
    return seg < 90 ? t('etaS', Math.ceil(seg)) : t('etaM', Math.ceil(seg/60));
  }

  /* O botão Transcrever tem dois estados de rótulo: o normal, que vem do
     data-i18n, e o de "não há o que transcrever", que explica por que ele está
     cinza. Guardado numa variável porque applyLang() reescreve todo data-i18n
     ao trocar de idioma e apagaria a explicação. */
  let autoTravado = null;
  function pintarAuto(){
    const b = $('auto'); if (!b) return;
    if (!autoTravado) { b.title = ''; return; }
    b.textContent = t(autoTravado);
    b.title = t(autoTravado + 'Dica');
  }

  /* ---- o convite para contar a alguém ----

     Sem cadastro, sem anúncio e sem rastrear ninguém, o único canal que este
     produto tem é uma pessoa contando para outra. E a hora não é quando ela
     chega: é quando o arquivo acabou de sair e a tarde que ele poupou ainda
     está fresca na cabeça.

     Aparece UMA vez por sessão. Um convite que reaparece a cada documento vira
     ruído em quem gera trinta por dia — e ruído é o que se aprende a não ver. */
  let jaConvidou = false;
  /* ================= O FIM DO TRABALHO ==========================

     Pendurado no `documentoSaiu()`, que é o único lugar por onde TODA
     saída passa — o mesmo argumento que já pendurou o convite ali: catorze
     lugares para lembrar de chamar, e um deles esquecido.

     O que ele responde, e a tela não respondia: acabou? o que saiu? o que
     ainda NÃO está guardado? */
  function mostrarFim(formato){
    const cx = $('fimCx'); if (!cx) return;
    /* O projeto recuperável não é documento: ele é o que permite reabrir. Sair
       com ele não é terminar, é salvar — e anunciar "documento pronto" aqui
       faria a pessoa achar que já tem o que entregar. Ele muda uma LINHA do
       checklist, e só. */
    if (formato === 'json') { projetoGuardado = true; assinaturaGuardada = assinaturaProjeto(); }
    if (NAO_E_DOC.has(formato)) {
      /* Repinta se o painel já estava na tela; não o abre se não estava. */
      if (!cx.classList.contains('hide')) pintarFim();
      return;
    }
    ultimaSaida = saidaCrua;
    pintarFim();
    cx.classList.remove('hide');
  }

  function pintarFim(){
    const cx = $('fimCx'); if (!cx) return;
    const telas = frames.filter(f => f.keep).length;
    let trechos = 0;
    try { trechos = parseTranscript($('tr').value).cues.length; } catch (e) {}
    /* A fala tem QUATRO estados, e não dois. "Sem fala" quando a pessoa mandou
       transcrever e ainda está rodando seria uma mentira sobre o próprio
       documento que ela acabou de baixar — e "{n} trechos de fala", seco,
       sobre uma transcrição que ela mesma interrompeu seria a mesma mentira
       com um número na frente. O documento saiu sem o fim da gravação; o
       painel que declara o fim do trabalho é o lugar onde isso tem de estar
       escrito. */
    const indo = trabalhos.has('transcricao') || trabalhos.has('varredura');
    const fala = indo ? t('fimFalaIndo')
               : !trechos ? t('fimFalaNao')
               : falaParcial ? t('fimFalaParcial', trechos)
               : t('fimFalaOk', trechos);

    $('fimTit').textContent = t('fimTit');
    $('fimArq').textContent = (ultimaSaida && ultimaSaida.nome) || '';
    $('fimResumo').textContent = t('fimResumo', telas) + ' · ' + fala;

    /* O checklist. Ele existe por causa de UMA confusão real: documento
       baixado e projeto guardado são coisas diferentes, e quem baixou o PDF
       acha que guardou tudo. Fechar a aba depois disso perde a possibilidade
       de reabrir e corrigir uma tela. */
    const linhas = [
      { sim: true, txt: t('fimDoc') },
      { sim: guardadoEmDia(), txt: guardadoEmDia() ? t('fimProjSim') : t('fimProjNao') },
      { sim: true, txt: t('fimVideo') },
    ];
    $('fimLista').innerHTML = linhas
      .map(l => `<li class="${l.sim ? 'sim' : 'nao'}">${esc(l.txt)}</li>`).join('');

    $('fimDeNovo').textContent = t('fimDeNovo');
    $('fimDeNovo').disabled = !ultimaSaida;
    $('fimProjeto').textContent = guardadoEmDia() ? t('fimProjDeNovo') : t('fimProjBtn');
    $('fimDepoisTit').textContent = t('fimDepoisTit');
    $('fimPrompt').textContent = t('fimPromptBtn');
  }

  function convidarACompartilhar(){
    if (jaConvidou) return;
    const cx = $('compCx'); if (!cx) return;
    jaConvidou = true;
    /* A home do idioma sai da MESMA tabela do rodapé. Antes ela era montada
       aqui à mão ('/' + LANG), e no pacote da HostGator, onde o site só existe
       em pt e en, o convite em alemão apontaria para um /de que não existe. */
    const casa = (ROTAS_SITE.home && (ROTAS_SITE.home[LANG] || ROTAS_SITE.home.pt)) || '/';
    const url = '__SITE__' + (casa === '/' ? '' : casa);
    $('compTit').textContent = t('compTit');
    $('compCopiar').textContent = t('compCopiar');
    /* O logo do LinkedIn, em SVG e à mão.

       Não é enfeite: um botão escrito "LinkedIn" ao lado de "Copiar" e
       "E-mail" é lido como mais uma palavra; o quadradinho azul é reconhecido
       antes de ser lido. E vai INLINE porque a ferramenta abre de file:// no
       pacote offline — uma imagem externa não carregaria, e um botão de
       compartilhar sem ícone é pior que um sem imagem nenhuma.

       A cor é a da marca deles (#0A66C2) e não a nossa: um logo repintado na
       cor de outra empresa é um logo que não se reconhece. */
    $('compLinkedin').innerHTML =
      '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" ' +
      'style="vertical-align:-2px;margin-right:6px" fill="#0A66C2">' +
      '<path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67' +
      'H9.35V9h3.41v1.56h.05c.48-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43' +
      'a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.55V9h3.57v11.45z' +
      'M22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72' +
      'V1.72C24 .77 23.2 0 22.22 0z"/></svg>LinkedIn';
    $('compEmailAbrir').textContent = t('compEmail');
    $('compNota').textContent = t('compNota');
    $('compLinkedin').href =
      'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url);
    /* PELO PROGRAMA DE E-MAIL DA PESSOA, e só por ele. Até o Build 68 o convite
       ia por um servidor nosso, que mandava a mensagem em nome dela, com o
       `mailto:` de reserva. No 69 o produto ficou sem servidor, e a reserva
       virou o caminho: a pessoa escreve para quem quiser, do endereço dela, e
       vê exatamente o que vai — além de funcionar igual no pacote offline. */
    const mailto = 'mailto:?subject=' + encodeURIComponent(t('compAssunto')) +
      '&body=' + encodeURIComponent(t('compCorpo') + '\n\n' + url);
    $('compEmailAbrir').onclick = () => abrirEmail(mailto);
    $('compCopiar').onclick = () => {
      /* O endereço da FERRAMENTA. Nunca o documento: ele não sai desta máquina,
         e é essa a promessa que o produto vende. */
      const escrever = navigator.clipboard && navigator.clipboard.writeText
        ? navigator.clipboard.writeText(url) : Promise.reject();
      escrever.then(() => {
        $('compMsg').innerHTML = '<span class="ok">' + t('compCopiado') + '</span>';
        setTimeout(() => { $('compMsg').textContent = ''; }, 2600);
      }, () => { $('compMsg').textContent = url; });
    };
    cx.classList.remove('hide');
  }


  /* Os endereços do site também são traduzidos, e a ferramenta apontava para os
     de português em qualquer idioma. Quem lia em inglês e clicava em
     "Information security" ia parar numa página que, em inglês, tem outro
     endereço. O `data-rota` diz qual página é; o `applyLang` monta o endereço
     do idioma em que a pessoa está. */
  /* A tabela vem do `build.py`, e nao escrita aqui.

     Escrita aqui, ela tinha QUATRO paginas — seguranca, comparativo, precos,
     ajuda — de dezesseis. O rodape novo precisa das dezesseis, e uma tabela
     que se escreve a mao a cada pagina nova e uma tabela que fica para tras:
     era exatamente o que estava acontecendo, com o resto do site apontando
     para o portugues em qualquer idioma. */
  const ROTAS_SITE = __ROTAS_SITE__;
  /* Os rotulos do rodape, tambem do `build.py`, do dicionario do SITE: as duas
     telas dizem as mesmas palavras porque leem a mesma fonte. */
  const RODAPE_TXT = __RODAPE_TXT__;


  /* O rodape, montado a cada troca de idioma.
   *
   * As tres colunas sao as MESMAS do site, na mesma ordem e com os mesmos
   * rotulos — os dois leem do mesmo dicionario. `app` e especial: e esta
   * propria pagina. "Precos" e "Sua conta" sairam no Build 71, com o que
   * eles abriam. */
  const RODAPE_COLS = [
    ['fColProduto',   [['app', 'navApp'], ['ajuda', 'fAjuda'],
                       ['blog', 'fBlog'], ['comparativo', 'fComp']]],
    ['fColCasos',     [['casoEv', 'casoEvT'], ['casoIn', 'casoInT'], ['casoAta', 'casoAtaT'],
                       ['casoUx', 'casoUxT'], ['casoIa', 'casoIaT']]],
    ['fColConfianca', [['seguranca', 'fSec'], ['verificar', 'fVerif'], ['privacidade', 'fPriv'],
                       ['termos', 'fTerms'], ['steps', 'fPsr']]],
  ];

  function pintarRodape(){
    const cx = $('rodapeCols');
    if (!cx || typeof RODAPE_TXT === 'undefined') return;
    const tx = RODAPE_TXT[LANG] || RODAPE_TXT.pt || {};
    const seg = (v) => String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const alvo = (pg) => {
      if (pg === 'app') return '?lang=' + LANG;
      const r = ROTAS_SITE[pg];
      return '__SITE__' + ((r && (r[LANG] || r.pt)) || '/');
    };
    cx.innerHTML = RODAPE_COLS.map(([tit, itens]) =>
      '<div><h3>' + seg(tx[tit] || '') + '</h3>' +
      itens.map(([pg, chave]) =>
        '<a href="' + seg(alvo(pg)) + '">' + seg(tx[chave] || chave) + '</a>').join('') +
      '</div>').join('');
    const fim = $('rodapeFim');
    /* A versão fica AQUI e no diagnóstico, e em nenhum outro lugar. No rodapé
       porque é onde se procura versão de qualquer coisa, e porque quem abriu o
       arquivo offline guardado ano passado precisa poder responder "qual é a
       sua?" sem abrir o diagnóstico. */
    if (fim) fim.textContent = '__EMPRESA__ · CNPJ __CNPJ__ · v' + VERSAO;
  }

  /* Erguida pelo `change` do seletor de fala; ver `applyLang`. */
  let idiomaDaFalaManual = false;
  if ($('lang')) $('lang').addEventListener('change', () => { idiomaDaFalaManual = true; });

  /* ---- O QUE O ARQUIVO ÚNICO NÃO OFERECE, E POR QUÊ ----

     `file:` é o carimbo, e não um sinal novo do build: é de lá que o pacote de
     arquivo único é aberto, e é o mesmo teste que a antecipação do modelo, o
     `compartilhar` e a licença já usam. Na web nada muda.

     Some a escolha de TRANSCREVER (baixa o modelo de voz) e o botão de LER O
     TEXTO DA IMAGEM (baixa o Tesseract). Ficam de pé, e é o ponto, as duas que
     funcionam sem rede: trazer uma transcrição já pronta, e não transcrever.
     E se a que sumiu era a marcada, a escolha cai para a transcrição pronta —
     um rádio marcado e invisível é a pior das duas metades. */
  function pintarSoOffline(){
    if (location.protocol !== 'file:') return;
    const escondeLabel = (id) => {
      const el = $(id);
      const cx = el && el.closest('label.opt');
      if (cx) cx.style.display = 'none';
      return el;
    };
    const rec = escondeLabel('recTr');
    if ($('recTrNote')) $('recTrNote').style.display = 'none';
    if (rec && rec.checked) {
      const pronta = $('usarPronta');
      if (pronta) { pronta.checked = true; pronta.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    const ocr = $('ocr');
    if (ocr) ocr.style.display = 'none';
    const stop = $('ocrStop');
    if (stop) stop.style.display = 'none';

    /* O aviso é escrito uma vez e reescrito a cada troca de idioma. Ele explica
       o que sumiu e o que continua funcionando — sem isso, a ausência das duas
       escolhas lê como defeito. */
    let av = $('avisoOffline');
    if (!av) {
      av = document.createElement('p');
      av.id = 'avisoOffline';
      av.className = 'note';
      av.style.margin = '6px 0 12px';
      const semTr = $('semTr') && $('semTr').closest('label.opt');
      if (semTr && semTr.parentNode) semTr.parentNode.insertBefore(av, semTr.nextSibling);
      else if (rec && rec.closest('label.opt')) {
        const c = rec.closest('label.opt');
        c.parentNode.insertBefore(av, c);
      }
    }
    av.innerHTML = '<b>' + t('soRedeTit') + '</b> ' + t('soRede');
  }

  function applyLang(){
    document.documentElement.lang = LANG;
    document.title = t('docTitle');
    document.querySelectorAll('[data-rota]').forEach(a2 => {
      const r = ROTAS_SITE[a2.getAttribute('data-rota')];
      if (r) a2.href = '__SITE__' + (r[LANG] || r.pt);
    });
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    /* `data-site` lê o dicionário do SITE, e não o da ferramenta. São dois
       dicionários porque são dois produtos de tradução — mas as palavras do
       menu pertencem ao site, e é de lá que elas têm que vir. */
    if (typeof RODAPE_TXT !== 'undefined') {
      const tx = RODAPE_TXT[LANG] || RODAPE_TXT.pt || {};
      document.querySelectorAll('[data-site]').forEach(el => {
        const k = el.getAttribute('data-site');
        if (tx[k]) el.textContent = tx[k];
      });
    }
    /* "Como funciona" é uma âncora DENTRO da home, e não uma página. O
       `data-rota` monta o endereço da home no idioma certo; a âncora entra
       aqui, depois, porque ela é a mesma nos cinco. */
    if ($('navHow')) $('navHow').href = $('navHow').href.replace(/#como$/, '') + '#como';
    pintarRodape();
    /* Campos de texto não têm textContent para traduzir — têm placeholder. */
    document.querySelectorAll('[data-i18n-ph]').forEach(el => {
      el.placeholder = t(el.getAttribute('data-i18n-ph'));
    });
    /* E na aba flutuante o texto some numa tela estreita: sobra o símbolo, e o
       `title` passa a ser a única coisa que diz o que ele faz. */
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      el.title = t(el.getAttribute('data-i18n-title'));
      if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.title);
    });
    /* Rotulo acessivel SEM titulo visivel. A barra das etapas e um `<nav>`: ela
       precisa de nome para o leitor de tela poder saltar para ela, e nao de um
       balaozinho no passar do mouse. */
    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    pintarAuto();
    /* O rótulo do parar deixou de vir do `data-i18n`: ele tem dois textos e um
       terceiro estado. Sem esta linha, trocar de idioma no meio de uma
       transcrição o devolveria para "Parar", que é o rótulo da varredura. */
    pintarParar();
    $('tr').placeholder = t('trPh');
    $('goalFree').placeholder = t('freePh');
    $('sensV').textContent = t('sens')[+$('sens').value];
    dicaModelo(); pintarBloco(); pintarObjetivos(); pintarRotulo(); pintarScorm();
    /* As letras do passo 1 não mudam com o idioma, mas a visibilidade do
       roteiro precisa ser decidida uma vez ao abrir — e é por aqui que todo
       carregamento passa. */
    if (typeof pintarPartes === 'function') { try { pintarPartes(); } catch (e) {} }
    /* O PACOTE OFFLINE NÃO OFERECE O QUE NÃO PODE FAZER.
       Ele é vendido como "nada nele fala com servidor nenhum", e a página de
       segurança já diz, com todas as letras, que nele você perde a transcrição
       automática e a leitura de texto da imagem. Faltava o produto obedecer:
       as duas escolhas continuavam na tela, e clicar numa delas ia buscar 206 MB
       no jsDelivr — de dentro do arquivo que promete não buscar nada.
       Oferecer o que não se pode entregar é pior que não oferecer: a pessoa
       escolhe, espera, e recebe um erro que não sabe ler.
       Passa por aqui porque é por aqui que todo carregamento e toda troca de
       idioma passam — e o aviso precisa estar no idioma de quem lê. */
    if (typeof pintarSoOffline === 'function') { try { pintarSoOffline(); } catch (e) {} }
    /* O aviso do OCR some depois que o leitor já veio: na segunda vez não há
       download nenhum, e a frase passaria a anunciar uma espera que não existe
       mais. Um aviso que sobrevive ao motivo dele é ruído — e ruído ao lado de
       um botão ensina a não ler o que está ao lado dos botões. */
    const oc = $('ocrCusto');
    if (oc) oc.classList.toggle('hide', !!window.Tesseract);
    /* O estado da câmera é ASSÍNCRONO — `permissions.query` e
       `enumerateDevices` devolvem promessa. Ele não pode segurar o
       `applyLang()`, que pinta a tela inteira: disparado e esquecido, ele se
       corrige sozinho alguns milissegundos depois, e o `.catch` existe porque
       uma promessa rejeitada aqui derrubaria a repintura de tudo. */
    if (typeof pintarApoio === 'function') { pintarApoio().catch(() => {}); }
    /* O resumo da conferência também: sem telas o `render()` não roda, e sem
       ele os dois botões do resumo ficariam mudos esperando para aparecer. */
    if (typeof pintarResumoRev === 'function') { try { pintarResumoRev(); } catch (e) {} }
    /* Também na troca de idioma: o nome sugerido dos canais é palavra
       traduzida, e deixá-la em português numa página em inglês é o tipo de
       resto que faz a pessoa duvidar do resto da tradução. */
    if (typeof pintarClipe === 'function') { pintarClipe(); pintarCanais(); }
    if (!frames.length) { $('promptOut').textContent = t('promptPh'); pintarTamanhoDoPrompt(); }
    // render() e não só buildPrompt(): "Passo 3" e o texto de apoio da anotação
    // ficariam no idioma anterior dentro de cada miniatura
    else render();
    if (currentFile) showMeta();
    $('idiomas').querySelectorAll('a[data-l]').forEach(a =>
      a.classList.toggle('atual', a.dataset.l === LANG));
    /* O IDIOMA DA FALA SÓ ACOMPANHA A INTERFACE ENQUANTO NINGUÉM O ESCOLHEU.
       Era uma linha sem condição: trocar a interface para inglês reescrevia,
       em silêncio, o idioma da TRANSCRIÇÃO — e uma transcrição de quarenta
       minutos saía em inglês fonético. O custo é o tempo inteiro da inferência,
       pago de novo, e a pessoa não tem como saber o que aconteceu.
       O padrão continua sendo acompanhar, porque na maioria dos casos ele
       acerta. O que muda é que a escolha explícita ganha. */
    if (!idiomaDaFalaManual) $('lang').value = LANG;
    notaTr();
    pintarAjustesRec();
    passos();                 // as dicas dos passos não têm data-i18n: são escritas aqui
    /* O bloco da gravação guardada também é escrito à mão, com número dentro
       ("15 telas, de …"), e por isso não tem `data-i18n` para o laço acima
       traduzir. Sem esta linha ele ficaria no idioma anterior — e é justamente
       o bloco que alguém lê quando acabou de perder duas horas de trabalho. */
    if (typeof pintarEspelho === 'function') pintarEspelho();
  }


  /* ================= passo a passo =================
     A queixa era justa: cinco cartões abertos ao mesmo tempo, todos com
     controles ativos, e nenhuma indicação de por onde começar. Agora o que
     ainda não pode ser usado fica cinza e inerte, e a página leva a pessoa ao
     próximo passo assim que ele destrava.

     `temMaterial` e não `currentFile`: a gravação de tela não produz arquivo
     nenhum, e mesmo assim libera a revisão. */
  /* O erro da primeira versão: destravar os cartões 2 e 3 depois de uma gravação.
     Eles ficavam coloridos e convidativos com TODOS os botões mortos por dentro
     — "Transcrever automaticamente" desabilitado, "Extrair frames" desabilitado
     — e nada na tela explicava por quê. Era o pior dos dois mundos.

     A causa de fundo é que a ferramenta faz dois trabalhos com os mesmos cinco
     cartões. Com arquivo, os passos 2 e 3 são o trabalho. Com gravação, os dois
     já aconteceram sozinhos enquanto a pessoa gravava, e não há vídeo guardado
     para refazer. Então o estado não é "aberto ou travado": é o modo. */
  const modoAtual = () => {
    if (liveOn) return 'gravando';
    if (gravou)  return 'gravado';
    if (currentFile || (video && video.videoWidth)) return 'arquivo';
    return 'nada';
  };

  /* Cartão fechado precisa de um jeito de abrir. Sem isto, escolher o modelo ou
     ligar a placa de vídeo ANTES de gravar era impossível: esses controles
     moram no passo 2, e o passo 2 só destravava com um vídeo carregado — que
     na gravação nunca existe antes. Um clique no cabeçalho resolve, e vale para
     qualquer passo. */
  const abertoNaMao = new Set();

  function ligarCabecalhos(){
    /* `cardFrames` não existe no HTML — sobrou de quando a extração era um
       cartão à parte. Um id inventado numa lista de ids é o tipo de coisa que
       faz o próximo leitor procurar meia hora por um cartão que nunca houve. */
    ['cardTr','prevCard','promptCard'].forEach(id => {
      const el = $(id); if (!el) return;
      const h = el.querySelector('h2'); if (!h || h.dataset.clicavel) return;
      h.dataset.clicavel = '1';
      h.style.cursor = 'pointer';
      h.setAttribute('role', 'button');
      h.setAttribute('tabindex', '0');
      const alterna = () => {
        if (abertoNaMao.has(id)) abertoNaMao.delete(id); else abertoNaMao.add(id);
        passos();
      };
      h.onclick = alterna;
      h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alterna(); } };
    });
  }

  /* CUIDADO COM O NOME. `passos()` aqui NÃO devolve os passos do documento —
     ele repinta o estado dos CARTÕES (aberto, fechado, travado) e as dicas de
     cada um. Quem procura a lista de passos do documento quer `listaDePassos`.

     Isto não é zelo: eu declarei uma segunda `passos()` neste mesmo arquivo e a
     última venceu, porque duas declarações de função no mesmo escopo não
     brigam — a segunda simplesmente apaga a primeira, em silêncio. O passo 4
     deixou de travar e nenhum erro apareceu no console. Quem pegou foi o
     `passos.mjs`. */
  function passos(){
    /* A recomendação repinta na mesma batida das travas. Ela ESPELHA o estado
       do botão original — desligada enquanto não há quadro —, e um espelho
       pintado só na carga mostraria para sempre o estado do primeiro instante. */
    try { pintarRecomendado(); } catch (e) {}
    /* B134: o estado "sem material" acompanha as travas na mesma batida, e
       não só no relógio de 0,7 s — senão o conferir fica escondido logo depois
       de escolher o arquivo. */
    try { if (typeof pintarEntrada === 'function') pintarEntrada(); } catch (e) {}
    const modo = modoAtual();
    const trancar = (id, aberto) => {
      const el = $(id); if (!el) return;
      if (aberto) el.removeAttribute('inert'); else el.setAttribute('inert', '');
    };
    const dica = (id, chave) => {
      const el = $(id); if (!el) return;
      el.textContent = chave ? t(chave) : '';
      el.classList.toggle('hide', !chave);
    };
    /* Fechado ≠ travado. Fechado é sobre atenção — mostra só o cabeçalho e a
       dica, para a página não abrir com vinte controles antes da primeira
       decisão. Travado é sobre poder — `inert`, que tira da ordem de foco. */
    const dobrar = (id, aberto) => {
      const el = $(id); if (!el) return;
      el.classList.toggle('fechado', !(aberto || abertoNaMao.has(id)));
    };

    if (modo === 'arquivo') {
      trancar('trAuto', true); trancar('trManual', true); trancar('framesCorpo', true);
      dica('hintTr', null);
      dobrar('cardTr', true);
    } else if (modo === 'gravando') {
      trancar('trAuto', false); trancar('trManual', false); trancar('framesCorpo', false);
      dica('hintTr', 'lockRec');
      dobrar('cardTr', false);
    } else if (modo === 'gravado') {
      /* O bloco automático fica travado — não há áudio guardado. O texto, não:
         é o resultado da gravação, e a pessoa pode corrigir e exportar. */
      trancar('trAuto', false); trancar('trManual', true); trancar('framesCorpo', false);
      /* Gravação só de frames é outra história: não houve transcrição para
         explicar, e o que a pessoa precisa saber é que ainda dá para colar uma. */
      dica('hintTr', liveCues.length ? 'lockTrDone' : 'lockTrNone');
      /* Fechado: com a gravação pronta não há mais nada a ajustar aqui, e o
         que interessa é a revisão logo abaixo. */
      dobrar('cardTr', false);
    } else {
      /* Fechado, mas alcançável: o que está aqui são AJUSTES (modelo, placa de
         vídeo, idioma), e eles precisam poder ser mexidos antes de gravar — a
         gravação nunca tem "vídeo carregado" antes de começar. A ação em si
         (`#auto`) continua desabilitada, que é a trava que faz sentido. */
      /* Ajustes, e não ações: modelo, placa, sensibilidade e limites precisam
         estar ao alcance ANTES de gravar — a sensibilidade vale para a captura
         ao vivo também. O que fica travado é o botão, que é onde a trava faz
         sentido. */
      trancar('trAuto', true); trancar('trManual', true); trancar('framesCorpo', true);
      dica('hintTr', 'lockHint');
      /* ABERTO, mesmo sem vídeo. Fechado, o passo 2 era uma faixa cinza que não
         dizia o que ele faz — e a pergunta que ele gerava era "isto só serve
         para vídeo enviado?". Não serve: o modelo de voz, o idioma, a placa e a
         sensibilidade valem igual para a gravação ao vivo, e a resposta certa a
         essa pergunta é mostrar os dois botões, não escondê-los.

         Isto só passou a caber depois que os ajustes viraram gaveta: aberto, o
         cartão agora são dois botões e uma linha, não dezesseis controles. */
      dobrar('cardTr', true);
    }
    /* O passo 4 não some mais. Escondê-lo deixava a numeração visível em
       1, 2, 3, 5 — um buraco que a pessoa lê como defeito, e que ficou gritante
       depois que os outros passaram a aparecer colapsados. Agora ele existe
       sempre, fechado e com a explicação, como os irmãos. */
    /* Frames OU texto. Depois que a transcrição desceu para cá, uma gravação
       só de som deixava a revisão trancada com o resultado dentro dela — a
       pessoa via o texto pela fresta e não podia tocar nele. */
    const temFrames = frames.length > 0;
    const temTexto  = !!($('tr') && $('tr').value.trim());
    const temAlgo   = temFrames || temTexto;
    /* Inerte é diferente de fechado, e aqui a diferença passou a doer: a caixa
       de texto da transcrição mora dentro deste cartão. Travá-lo enquanto não
       houver frames impediria justamente quem quer COLAR uma transcrição de
       chegar ao campo. Então basta haver material — vídeo ou gravação — para
       ele poder ser tocado; ele só não abre sozinho antes da hora. */
    /* Enquanto a captura roda, e enquanto a cauda termina de transcrever, os
       passos seguintes ficam FECHADOS de verdade.

       Não é zelo: durante a gravação os quadros entram no array um a um, e
       durante a cauda a transcrição ainda está sendo costurada às falas. Quem
       abre a revisão nessa janela edita uma lista que está mudando debaixo dele
       — descarta um quadro e outro toma o lugar, corrige uma fala que a próxima
       janela de áudio vai reescrever. E a chance de alguém tentar é alta
       justamente porque a espera é chata.

       O que NÃO trava junto: o botão de parar e o de pular, que moram no passo
       1. Uma espera sem saída seria pior do que a bagunça que isto evita. */
    const emAndamento = liveOn || emCauda;
    /* O passo 2 entra na mesma trava. Durante a gravação ele não tem o que
       fazer: a transcrição está acontecendo sozinha, ao vivo, e a extração de
       quadros também. Mexer nos ajustes no meio disso muda o que já está
       correndo — e o cartão ficava lá, aberto pelo cabeçalho, convidando.
       Depois que a gravação termina ele volta, porque aí sim há trabalho:
       colar uma transcrição que não veio, corrigir uma sigla, traduzir. */
    trancar('cardTr',     !emAndamento);
    /* Só MEXE na dica do passo 2 durante a captura. Fora dela quem manda é o
       ramo do modo, logo acima, que já escolheu entre "escolha um vídeo no
       passo 1", "a gravação acabou" e nenhuma. Sobrescrever com `null` aqui
       apagava a primeira — e a primeira é a única coisa que explica, numa
       página recém-aberta, por que o passo 2 está fechado. */
    if (emAndamento) {
      dobrar('cardTr', false);
      dica('hintTr', liveOn ? 'lockGravando' : 'lockCauda');
    }
    trancar('prevCard',   (temAlgo || modo !== 'nada') && !emAndamento);
    /* Aberto assim que existe material, mesmo sem quadro nenhum: é aqui que se
       cola uma transcrição pronta, e um cartão fechado é um campo que não
       existe para quem não sabe que o cabeçalho abre. */
    dobrar('prevCard',    temAlgo || modo === 'arquivo' || modo === 'gravado');
    dica('hintPrev',      liveOn ? 'lockGravando' : emCauda ? 'lockCauda'
                                 : temAlgo ? null : 'lockPrev');
    /* A etapa 3 segue o mesmo relogio da 2: ela e a outra metade do mesmo
       trabalho, e travar uma sem a outra deixaria a pessoa conferindo telas com
       o botao de baixar inerte logo abaixo. */
    trancar('cardBaixar',  (temAlgo || modo !== 'nada') && !emAndamento);
    dobrar('cardBaixar',   temAlgo);
    dica('hintBaixar',     liveOn ? 'lockGravando' : emCauda ? 'lockCauda'
                                  : temAlgo ? null : 'lockBaixar');
    trancar('promptCard', temAlgo && !emAndamento);
    /* Os botões de saída seguem o mesmo relógio das travas dos cartões. Antes
       eles só eram acertados dentro de `counts()`, que só roda a partir de
       `render()` — e nem a abertura da página nem o carregar de um vídeo
       chamam `render()`. Era essa a janela em que onze botões ficavam
       clicáveis sem ter o que fazer. */
    if (typeof pintarSaidas === 'function') pintarSaidas();
    /* A barra e a frase repintam AQUI, e nao num relogio proprio: `passos()` ja
       e o lugar por onde passa toda mudanca de estado da pagina. Um segundo
       gatilho seria um segundo momento em que as duas podem discordar da tela. */
    try { pintarEtapas(); pintarProxAcao(); } catch (e) {}
    dobrar('promptCard',  temAlgo);
    dica('hintPrompt',    liveOn ? 'lockGravando' : emCauda ? 'lockCauda'
                                : temAlgo ? null : 'lockPrompt');
    sincAmbos();
  }

  /* O rótulo do botão das telas. Ele diz "extrair" enquanto não há nenhuma e
     "refazer" depois que a varredura automática já trouxe as suas — a mesma
     ação, e duas frases diferentes, porque a segunda avisa que existe algo a
     perder. `sincAmbos` era o nome de quando havia um terceiro botão; ficou o
     nome, porque é ele que os quatro lugares chamam, e trocar cinco linhas para
     renomear uma função não é conserto. */
  function sincAmbos(){
    const b = $('extract'); if (!b) return;
    b.textContent = t(frames.length ? 'refazerTelas' : 'extractBtn');
  }

  /* ================= as telas saem sozinhas =================

     O QUE MUDA. Antes, um vídeo carregado dava numa parede: dezesseis controles
     de afinação e três botões, e nada acontecia até alguém escolher entre eles.
     A pessoa que só quer o documento tinha que aprender a diferença entre
     "Ambos", "Só transcrever" e "Só frames" antes de ver uma única tela.

     Agora a varredura começa sozinha. Ela é barata (medido: 33 s para uma hora
     de vídeo, 110× o tempo real), roda inteira no computador de quem usa, e é o
     que a ferramenta existe para fazer. O caminho vira **vídeo → telas →
     documento**, e a fala chega por cima quando alguém pedir.

     TRÊS REGRAS, e as três existem para ela não atrapalhar:

     1. **Ela espera.** Um segundo e meio antes de começar. Quem chegou com uma
        configuração na cabeça — mudar o critério, o limite, o trecho — mexe
        primeiro, e mexer CANCELA o agendamento. A ferramenta não disputa o
        volante com quem já está dirigindo.
     2. **Ela nunca refaz o trabalho de ninguém.** Se já há quadros, não roda.
     3. **Ela é cancelável**, com o mesmo botão de sempre, e diz o que está
        fazendo na mesma linha de status de sempre. */
  let varreduraAgendada = null;
  function agendarVarredura(){
    cancelarVarreduraAgendada();
    varreduraAgendada = setTimeout(() => {
      varreduraAgendada = null;
      if (frames.length || liveDur || liveOn) return;
      const b = $('extract');
      if (!b || b.disabled) return;
      b.click();
    }, 1500);
  }
  function cancelarVarreduraAgendada(){
    if (varreduraAgendada) { clearTimeout(varreduraAgendada); varreduraAgendada = null; }
  }
  /* Qualquer toque nos ajustes de imagem, ou nos botões, cancela. Delegado no
     cartão inteiro em vez de amarrado a cada controle: um controle novo amanhã
     entra na regra sem ninguém lembrar de acrescentá-lo a uma lista. */
  ['pointerdown', 'keydown', 'change'].forEach(ev =>
    $('cardTr').addEventListener(ev, cancelarVarreduraAgendada, true));

  /* Rolagem suave até o próximo passo. Respeita quem pediu menos movimento no
     sistema — para essas pessoas o salto é seco, e não uma animação. */
  let ultimoAlvo = '';
  function irPara(id, forcar){
    const el = $(id); if (!el) return;
    if (!forcar && ultimoAlvo === id) return;
    ultimoAlvo = id;
    const seco = window.matchMedia &&
                 window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: seco ? 'auto' : 'smooth', block: 'start' });
    /* A18 — o foco vai junto, como no `levarAEtapa`: quem navega por teclado ou
       leitor de tela via a página rolar e continuava lendo do botão que
       apertou, lá em cima. Mesma regra de lá: nunca tira o cursor de quem está
       escrevendo, e só foca o título que já aceita foco. */
    const escrevendo = document.activeElement &&
      /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    const h = !escrevendo && el.querySelector('h2[tabindex]');
    if (h) h.focus({ preventScroll: true });
  }

  const pad2 = n => String(n).padStart(2,'0');
  function fmt(t){
    t = Math.max(0, t|0);
    const h = (t/3600)|0, m = ((t%3600)/60)|0, s = t%60;
    return (h ? h+':' : '') + pad2(m) + ':' + pad2(s);
  }

  /* ================= hora de relógio =================
     `00:14` é tempo decorrido, e auditoria não aceita tempo decorrido: uma
     evidência precisa dizer o dia e a hora. O instante zero é anotado quando a
     gravação começa; para um arquivo que já existia ele é estimado pela data do
     arquivo e a pessoa corrige à mão. O campo é a fonte da verdade justamente
     para que a correção valha — e quando ele está vazio nada de hora aparece,
     porque inventar um horário numa evidência é pior do que não ter nenhum.

     Formato ISO (AAAA-MM-DD hh:mm:ss) nos três idiomas de propósito: um
     documento que circula entre times não pode deixar dúvida se 08/09 é agosto
     ou setembro. */
  function origemReal(){
    const v = $('evInicio') && $('evInicio').value;
    if (!v) return null;
    const ms = new Date(v).getTime();
    return isNaN(ms) ? null : ms;
  }
  function porOrigem(ms, estimada){
    const campo = $('evInicio');
    if (!campo) return;
    if (ms == null || isNaN(ms)) { campo.value = ''; }
    else {
      const d = new Date(ms);
      campo.value = d.getFullYear() + '-' + pad2(d.getMonth()+1) + '-' + pad2(d.getDate()) +
                    'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    }
    $('evEst').classList.toggle('hide', !(estimada && campo.value));
  }
  const dataHora = ms => {
    const d = new Date(ms);
    return d.getFullYear() + '-' + pad2(d.getMonth()+1) + '-' + pad2(d.getDate()) + ' ' +
           pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  };
  /* O deslocamento do fuso, escrito como o resto do mundo escreve: UTC-03:00.
     Sem ele, "12:58:45" num documento que atravessa times em países diferentes é
     ambíguo — e evidência ambígua vira pergunta na auditoria. Calculado sobre a
     data da gravação, e não sobre hoje, porque horário de verão muda o valor. */
  function fuso(ms){
    const off = -new Date(ms == null ? Date.now() : ms).getTimezoneOffset();
    const a = Math.abs(off);
    return 'UTC' + (off < 0 ? '-' : '+') + pad2((a / 60) | 0) + ':' + pad2(a % 60);
  }
  /* Data e hora do frame; string vazia quando não se sabe o início — ou quando o
     modelo de saída não pede hora, como no passo a passo. */
  /* Arredondar para o segundo, e não truncar: o instante de um frame tem casas
     decimais, e `dataHora` corta os milissegundos. Sem o arredondamento, corrigir
     a hora de um passo para 15:00:00 devolvia 14:59:59 na tela — um segundo de
     erro que, numa evidência, é exatamente o tipo de coisa que gera pergunta. */
  const msDoFrame = (base, tSeg) => base + Math.round(tSeg) * 1000;
  function horaDe(tSeg){
    const base = origemReal();
    return (base == null || !querHora()) ? '' : dataHora(msDoFrame(base, tSeg));
  }
  /* Só a hora, para a legenda da miniatura, onde a data não cabe. */
  function horaCurta(tSeg){
    const c = horaDe(tSeg);
    return c ? c.slice(11) : '';
  }

  /* ================= vídeo ================= */
  $('drop').onclick = () => { if (!capturando()) $('file').click(); };
  /* O <input type=file> está escondido por CSS e a zona de arraste era uma div:
     sem mouse, não havia como escolher um vídeo. Isto invalidava o produto
     inteiro no teclado. */
  $('drop').onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('drop').click(); }
  };
  ['dragenter','dragover'].forEach(e => $('drop').addEventListener(e, ev => {
    ev.preventDefault(); $('drop').classList.add('over');
  }));
  ['dragleave','drop'].forEach(e => $('drop').addEventListener(e, ev => {
    ev.preventDefault(); $('drop').classList.remove('over');
  }));
  $('drop').addEventListener('drop', ev => { const f = ev.dataTransfer.files[0]; if (f && !capturando()) load(f); });
  $('file').onchange = e => { const f = e.target.files[0]; if (f && !capturando()) load(f); };

  function load(f, origem){
    /* O cenário vale para a porta do vídeo tanto quanto para a da gravação: um
       arquivo enviado sem cenário produz o mesmo documento errado. A única
       porta que não passa por aqui é a de reabrir um documento — e ela não
       precisa, porque o cenário vem escrito dentro do arquivo. */
    if (!exigirCenario()) { try { $('file').value = ''; } catch (e) {} return; }
    /* Carregar outro vídeo descarta o que está na tela. O quarto caminho
       destrutivo, e o mais silencioso dos quatro: os outros três a pessoa pede
       ("varrer", "gravar", "abrir"); este ela pede por engano, arrastando o
       arquivo errado. */
    if (!podeRecomecar()) { try { $('file').value = ''; } catch (e) {} return; }
    /* Sem isto, a duração e os rótulos de uma captura anterior contaminariam o
       arquivo novo: o PDF diria 30 s para um vídeo de 10 min, e o prompt
       explicaria canais de áudio que não existem neste material. */
    limparLive();
    gravou = false;          // um arquivo entrou: os passos 2 e 3 voltam a valer
    fileName = f.name; fileSize = f.size; currentFile = f;
    video.src = URL.createObjectURL(f);
    video.onloadedmetadata = async () => {
      await corrigirDuracao();
      /* Estimativa do relógio de parede: a data de modificação do arquivo é o
         momento em que a gravação terminou de ser escrita, então o começo é ela
         menos a duração. É um palpite bom o bastante para poupar digitação e
         ruim o bastante para ser anunciado como palpite — daí o aviso ao lado. */
      porOrigem(f.lastModified && isFinite(video.duration)
                  ? f.lastModified - video.duration * 1000 : null, true);
      $('playerBox').classList.remove('hide');
      /* Um arquivo aberto QUER o vídeo à vista: é nele que a pessoa procura o
         trecho. O disfarce da captura ao vivo não pode sobreviver a isso. */
      $('playerBox').classList.remove('soCaptura');
      $('auto').disabled = false;
      st('');
      $('extract').disabled = false;
      sincAmbos();
      showMeta();
      buildPrompt();          // o texto anterior falava de outro vídeo
      $('count').value = Math.min(80, Math.max(12, Math.round(video.duration/15)));
      /* Aqui e não no começo da função: só conta o vídeo que o navegador
         realmente conseguiu abrir. O que cai no onerror é outro número, e
         misturar os dois esconderia justamente a dor dos formatos recusados. */
      passos();
      irPara('cardTr');          // o vídeo abriu: o próximo passo são os ajustes
      agendarVarredura();        // e as telas começam a sair sozinhas
      /* A fala também começa sozinha — mas DEPOIS das telas, e não agora.
         Ver `falaDepoisDaVarredura`, no fim da varredura. */
      falaPedida = !!($('recTr') && $('recTr').checked);
    };
    video.onerror = () => {
      let extra = '';
      /* Formato que não abriu é assunto de SUPORTE, não de privacidade: até o
         Build 72 este link escrevia para o canal do encarregado. */
      if (SUPORTE) {
        const ext = (fileName.match(/\.([^.]+)$/) || ['', '?'])[1].toLowerCase();
        const assunto = encodeURIComponent('Formato nao suportado: .' + ext);
        const corpo = encodeURIComponent(
          'Extensao: .' + ext + '\nTamanho: ' + (fileSize/1048576).toFixed(1) + ' MB' +
          '\nNavegador: ' + navigator.userAgent +
          '\n\n(Nada foi enviado automaticamente — este texto foi montado no seu navegador ' +
          'e so sai daqui se voce enviar o e-mail.)');
        extra = ` <a href="mailto:${SUPORTE}?subject=${assunto}&body=${corpo}" ` +
                `style="color:var(--accent)">${t('reportar')}</a>${t('reportarDica')}`;
      }
      $('status').innerHTML = `<span class="err">${t('videoErr')}</span>${extra}`;
    };
  }

  /* Arquivos gravados pelo próprio navegador (MediaRecorder) saem sem a duração
     no cabeçalho: o vídeo reporta Infinity. Buscar um instante muito à frente
     obriga o navegador a percorrer o arquivo e calcular a duração real. */
  function corrigirDuracao(){
    if (isFinite(video.duration) && video.duration > 0) return Promise.resolve();
    return new Promise(res => {
      let pronto = false;
      const fim = () => {
        if (pronto) return;
        pronto = true;
        video.removeEventListener('timeupdate', ao);
        video.currentTime = 0;
        res();
      };
      const ao = () => { if (video.currentTime > 0) fim(); };
      video.addEventListener('timeupdate', ao);
      video.currentTime = 1e6;
      setTimeout(fim, 6000);
    });
  }

  function showMeta(){
    if (!video.videoWidth && !liveW) return;
    $('meta').innerHTML =
      `<span>${t('mDur')} <b>${fmt(duracaoTotal())}</b></span>` +
      `<span>${t('mRes')} <b>${resolucao()}</b></span>` +
      `<span>${t('mFile')} <b>${fileSize ? (fileSize/1048576).toFixed(0) + ' MB' : t('pNoFile')}</b></span>`;
  }

  $('grab').onclick = () => {
    if (!video.videoWidth) return;
    /* Numa captura ao vivo não há a que voltar depois: o instante é guardado
       na hora, como frame. Num arquivo, só anotamos o momento e a varredura
       busca depois. */
    if (liveOn) {
      frames.push({ t: liveAgora(), img: snap(0, parseFloat($('quality').value)),
                    keep: true, manual: true });
      $('grabbed').textContent = t('marked', frames.filter(f => f.manual).length);
      atualizarLive();
      return;
    }
    manual.push(video.currentTime);
    $('grabbed').textContent = t('marked', manual.length);
  };

  $('mode').onchange = () => {
    const m = $('mode').value;
    $('sceneBox').classList.toggle('hide', m !== 'scene');
    $('countBox').classList.toggle('hide', m !== 'count');
    $('intBox').classList.toggle('hide', m !== 'interval');
  };
  $('sens').oninput = () => { $('sensV').textContent = t('sens')[+$('sens').value]; };
  $('reset').onclick = () => location.reload();   // o recarregamento devolve os passos ao início

  /* O "começar outro" do FIM da página. Ele recarrega, como o de cima — mas
     PERGUNTA antes, e o de cima não precisa: lá em cima não há nada feito para
     perder; aqui há um documento inteiro. Um botão que apaga trinta telas
     conferidas sem perguntar é o botão que ninguém clica duas vezes. */
  /* ---- os botões do fim ---- */
  if ($('fimDeNovo')) $('fimDeNovo').onclick = () => {
    /* SEM REPROCESSAR. O blob que saiu está guardado; montar um PDF de quarenta
       telas de novo levaria quase um minuto, e quem clicou no lugar errado da
       caixa de download do navegador não deveria pagar esse minuto. E não
       passa pelo `medir`: o segundo clique não é um segundo documento
       produzido, e contá-lo estragaria o número que decide o roadmap. */
    if (ultimaSaida) entregar(ultimaSaida.blob, ultimaSaida.nome);
  };
  if ($('fimProjeto')) $('fimProjeto').onclick = () => {
    /* O MESMO botão do passo 3, e não uma segunda porta: o `.json` recuperável
       tem um dono só. Duas funções gerando o mesmo arquivo é como dois formatos
       divergirem sem ninguém notar. */
    const b = $('json'); if (b) b.click();
  };
  if ($('fimPrompt')) $('fimPrompt').onclick = () => {
    const cx = $('promptBox');
    const cartao = $('goal') && $('goal').closest('.card');
    if (cartao) cartao.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (cx) cx.open = true;
    if ($('goal')) setTimeout(() => $('goal').focus(), 300);
  };

  /* ================= A SAÍDA RECOMENDADA =========================

     Qual formato resolve o trabalho de cada cenário. Não é gosto: é o que o
     formato FAZ. A segunda opção é sempre a resposta ao "mas eu preciso mexer"
     ou "mas eu preciso publicar".

     O `id` aponta para o botão QUE JÁ EXISTE. Nenhuma lógica de geração é
     duplicada aqui — duas funções produzindo o mesmo arquivo é como dois
     formatos divergirem sem ninguém notar. */
  const RECOMENDA = {
    evidencia:   { prim: 'go',   seg: 'docx' },
    tutorial:    { prim: 'go',   seg: 'docx' },   // Build 78: quem grava passos usa o PDF
    ata:         { prim: 'docx', seg: 'go'   },
    usabilidade: { prim: 'docx', seg: 'go'   },
    ia:          { prim: 'go',   seg: 'docx' },
    outro:       { prim: 'go',   seg: 'docx' },
  };
  const SAIDAS_CHAVE = '__MARCA__.saidasAbertas';
  const PESO_CHAVE = '__MARCA__.pdfPeso';
  try {
    const guardado = localStorage.getItem(PESO_CHAVE);
    if ($('pdfPeso') && (guardado === 'leve' || guardado === 'completo')) $('pdfPeso').value = guardado;
    if ($('pdfPeso')) $('pdfPeso').addEventListener('change', () => {
      try { localStorage.setItem(PESO_CHAVE, $('pdfPeso').value); } catch (e) {}
    });
  } catch (e) {}

  function pintarRecomendado(){
    const cx = $('recCx'); if (!cx) return;
    const cen = ($('modelo') && $('modelo').value) || '';
    const r = RECOMENDA[cen] || RECOMENDA.outro;
    const rot = id => { const b = $(id); return (b && b.textContent) || ''; };
    cx.classList.remove('hide');
    $('recTit').textContent = t('recTit');
    $('recPor').textContent = t('recPor_' + r.prim);
    $('recPrim').textContent = rot(r.prim);
    $('recSeg').textContent  = rot(r.seg);
    $('recPrim').dataset.alvo = r.prim;
    $('recSeg').dataset.alvo  = r.seg;
    /* Desligados pelo mesmo motivo que os originais: sem quadro não há
       documento. Espelhar o estado evita um botão que promete e não cumpre. */
    $('recPrim').disabled = !!($(r.prim) && $(r.prim).disabled);
    /* Build 78: quando o PDF é a recomendação, as escolhas de peso e extensão
       vão junto dele, onde a pessoa vai clicar; senão voltam para a gaveta. */
    const op = $('pdfOpcoes');
    if (op) {
      const casaGaveta = $('saidasTodas') && $('saidasTodas').querySelector('.saidaGrupo .row');
      /* B127: as opções do PDF moram em "Opções do PDF"; só o peso fica ao
         lado do botão, e só quando o botão é o PDF. */
      if (op.parentNode === cx && casaGaveta) casaGaveta.insertBefore(op, casaGaveta.firstChild);
      if ($('pesoRec')) $('pesoRec').hidden = r.prim !== 'go';
    }
    $('recSeg').disabled  = !!($(r.seg)  && $(r.seg).disabled);
    /* O BOTAO DA GAVETA NAO ENTRA AQUI, e isso e uma decisao.
       Desabilita-lo parecia coerente — sem material, "ver todos os formatos"
       abriria uma gaveta de botoes mortos. Mas o cartao inteiro ja e `inert`
       nesse estado, entao a trava seria a segunda numa porta que ja esta
       fechada; e ela custava caro: `_navegador.mjs` abre a gaveta CLICANDO
       neste botao, e um botao desabilitado nao responde a clique — cinquenta
       reguas perderiam o acesso as saidas de uma vez.

       Quem responde por este estado e a divisao das etapas: com `Baixar` num
       cartao proprio, `passos()` o deixa inerte enquanto nao ha o que baixar.
       Dentro da antiga "Revisao" isso nao era possivel — o mesmo cartao
       precisava estar vivo para conferir os quadros. */
  }

  function abrirSaidas(abrir){
    const cx = $('saidasTodas'), bt = $('recTodos');
    if (!cx || !bt) return;
    cx.classList.toggle('hide', !abrir);
    bt.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    bt.textContent = abrir ? t('recMenos') : t('recTodosBtn');
    try { abrir ? localStorage.setItem(SAIDAS_CHAVE, '1')
                : localStorage.removeItem(SAIDAS_CHAVE); } catch (e) {}
  }

  if ($('recPrim')) {
    /* Clicar no botão de verdade, e não chamar a função dele: assim qualquer
       trava, aviso ou confirmação que o original tenha vale igual aqui. */
    const proxy = e => { const b = $(e.currentTarget.dataset.alvo || ''); if (b) b.click(); };
    $('recPrim').onclick = proxy;
    $('recSeg').onclick  = proxy;
  }
  /* B127: os dois blocos do baixar lembram se a pessoa os deixou abertos
     (o mesmo argumento da gaveta: quem abriu uma vez é quem mexe sempre). */
  ['opOutros', 'opPdf'].forEach((id) => {
    const d = $(id); if (!d) return;
    const k = SAIDAS_CHAVE + '.' + id;
    try { if (localStorage.getItem(k) === '1') d.open = true; } catch (e) {}
    d.addEventListener('toggle', () => { try { d.open ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch (e) {} });
  });
  if ($('recTodos')) {
    $('recTodos').onclick = () => abrirSaidas($('saidasTodas').classList.contains('hide'));
    /* Quem abriu uma vez quase sempre é quem mexe sempre — o mesmo argumento da
       gaveta de ajustes. */
    let abre = false;
    try { abre = localStorage.getItem(SAIDAS_CHAVE) === '1'; } catch (e) {}
    abrirSaidas(abre);
  }
  if ($('modelo')) $('modelo').addEventListener('change', () => {
    try { pintarRecomendado(); } catch (e) {}
  });

  if ($('novoFluxo')) $('novoFluxo').onclick = () => {
    if (frames.filter(f => f.keep).length && !confirm(t('novoFluxoConf'))) return;
    location.reload();
  };
  /* Ele acompanha a existência de documento, pela mesma conta do placar. */
  function pintarNovoFluxo(){
    const cx = $('novoFluxoCx'); if (!cx) return;
    cx.classList.toggle('hide', frames.filter(f => f.keep).length === 0);
  }
  /* ---- adiantar o modelo ----
     A queixa foi justa: marcar "transcrever enquanto gravo" e só descobrir o
     download de 77 MB ao clicar em Gravar transforma "vou gravar agora" em
     "espera aí". Marcar a caixa passa a começar o download NAQUELE momento, em
     segundo plano, enquanto a pessoa ainda está escolhendo a tela e ajeitando
     a janela. Quando ela clicar em Gravar, ou já acabou, ou está bem adiantado.

     Em segundo plano de verdade: o botão continua clicável, e a promessa de
     "paro antes de pedir a sua tela se o modelo falhar" continua valendo,
     porque o clique espera esta mesma promessa terminar. */
  let adiantando = null;

  function adiantarModelo(){
    if (!$('recTr') || !$('recTr').checked) return;
    const modelId = $('model').value;
    if (pipeServe(modelId) || adiantando) return;
    try { window.__adiantou = true; } catch (e) {}
    adiantando = (async () => {
      try {
        $('recMsg').textContent = t('recAdiantando');
        await trocarPipe(modelId);
        prog(null); st('');
        $('recMsg').textContent = t('recPronto');
      } catch (e) {
        /* Silêncio aqui de propósito: o erro pertence ao clique em Gravar, que
           é onde a pessoa decide o que fazer com ele. Adiantar não pode virar
           uma caixa vermelha para quem nem começou. */
        prog(null); st('');
        $('recMsg').textContent = t('recHint');
      } finally {
        adiantando = null;
        /* O FIM DA CORTESIA, para a régua poder esperar por ele.
           `__adiantou` já dizia que ela COMEÇOU; faltava dizer que acabou — e é
           o fim que importa, porque é ele que chama `prog(null)` e apaga a
           barra. Sem este sinal, qualquer teste que acenda a barra à mão corre
           contra um relógio que ninguém controla: foi assim que o `espera2`
           passou a reprovar três vezes em três, e a primeira leitura foi
           "flake" — que estava errada. */
        try { window.__adiantouFim = true; } catch (e) {}
      }
    })();
  }

  /* ---- A ESCOLHA DA TRANSCRIÇÃO, EM UM LUGAR SÓ ----
     Eram dois tratadores que se desmarcavam mutuamente. Com `radio` a exclusão
     é do navegador, então sobra o que é NOSSO: repintar as notas e começar (ou
     não) o download do modelo.
     E o `dataset.mao` que ficava no `recTr` saiu: ele era escrito e ninguém o
     lia — o mecanismo existe de verdade só na caixa da placa de vídeo, que é
     repintada por outro caminho. Uma bandeira que ninguém lê é uma promessa de
     comportamento que não existe. */
  /* ---- E A ESCOLHA É LEMBRADA ----
     Isto saiu de uma medição, e não de um pedido. A régua nova mostrou que o
     download do modelo começa 1,2 s depois de a página abrir, com "transcrever
     aqui" marcado por padrão — e a escolha não era guardada em lugar nenhum.
     Quer dizer: quem NUNCA quer transcrever pagava 206 MB em toda visita, e a
     única saída era escolher a terceira opção dentro do primeiro segundo e
     dois décimos, em toda vez.
     Com a escolha guardada, a segunda visita já abre no que a pessoa decidiu, e
     o adiantamento nem começa — ele consulta o `recTr`, que agora chega marcado
     ou desmarcado conforme a última decisão dela.
     O que esta memória NÃO faz: cancelar um download que já estava vindo. Isso
     é outro trabalho, e prometer não fazendo seria pior do que não fazer. */
  const TR_MODO_CHAVE = '__MARCA__.transcricaoModo';
  {
    let guardado = null;
    try { guardado = localStorage.getItem(TR_MODO_CHAVE); } catch (e) {}
    const porValor = { auto: 'recTr', pronta: 'usarPronta', nenhuma: 'semTr' };
    if (guardado && $(porValor[guardado])) $(porValor[guardado]).checked = true;
  }
  /* ---- O "TROCAR" DA FICHA ----
     Ele leva o FOCO para a escolha que está marcada, e não para o topo do
     bloco: quem clica em "trocar" quer mexer no que está valendo, e chegar com
     o foco no primeiro rádio faria a tecla de espaço mudar a escolha antes de
     a pessoa ler as outras.
     `preventScroll` + `scrollIntoView({block:'center'})`: o foco sozinho
     encosta o elemento na borda da janela, e um rádio colado no rodapé com as
     três opções cortadas é pior do que não rolar. */
  if ($('trTrocar')) $('trTrocar').onclick = () => {
    if ($('cardVideo')) $('cardVideo').classList.add('verTr');
    const marcado = ['recTr', 'usarPronta', 'semTr'].map($).find((e) => e && e.checked)
                 || $('recTr') || $('usarPronta');
    if (!marcado) return;
    const cx = marcado.closest('label.opt') || marcado;
    try { cx.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { cx.scrollIntoView(); }
    try { marcado.focus({ preventScroll: true }); } catch (e) { marcado.focus(); }
  };

  /* ---- B131: O PIX NO APP ----
     O Pix mora no WordPress (a chave é configurada no tema). O app, no mesmo
     domínio, busca o código pronto no endereço que o tema oferece e desenha o
     QR com a mesma biblioteca do site, servida pelo site. Aberto fora do site
     (o arquivo offline, outro endereço) ou sem chave configurada, nada de Pix
     aparece: nenhuma promessa que não se cumpre. */
  let pixApp = null;
  function pixDesenhar(){
    if (!pixApp || typeof qrcode !== 'function') return;
    document.querySelectorAll('.pixApp').forEach((cx) => {
      const alvo = cx.querySelector('.pixQr');
      if (alvo && !alvo.firstChild) {
        try { const q = qrcode(0, 'M'); q.addData(pixApp.codigo); q.make();
              alvo.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true, alt: t('pixQrAria') }); }
        catch (e) { alvo.hidden = true; }
      }
    });
    if ($('pixFim')) $('pixFim').classList.remove('hide');
    if ($('ajudaPix')) $('ajudaPix').classList.remove('hide');
  }
  async function pixCarregar(){
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      const r = await fetch(location.origin + '/?rest_route=/walkstamp/v1/pix', { credentials: 'omit', cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      if (!d || !d.ok || !d.codigo || !d.qrjs) return;
      const u = new URL(d.qrjs, location.href);
      if (u.origin !== location.origin) return;          // só a biblioteca do próprio site
      pixApp = d;
      if (typeof qrcode === 'function') { pixDesenhar(); return; }
      const sc = document.createElement('script'); sc.src = u.href; sc.onload = pixDesenhar; document.head.appendChild(sc);
    } catch (e) {}
  }
  document.querySelectorAll('.pixApp .pixCopiar').forEach((bt) => {
    bt.onclick = async () => {
      if (!pixApp) return;
      const msg = bt.parentNode.querySelector('.pixMsg');
      let foi = false;
      try { await navigator.clipboard.writeText(pixApp.codigo); foi = true; } catch (e) {}
      if (!foi) { try { const ta = document.createElement('textarea'); ta.value = pixApp.codigo; ta.style.position = 'fixed'; ta.style.opacity = '0';
                        document.body.appendChild(ta); ta.select(); foi = document.execCommand('copy'); ta.remove(); } catch (e) {} }
      if (msg) msg.textContent = foi ? t('pixCopiado') : pixApp.codigo;
    };
  });
  if ($('ajudaPix')) $('ajudaPix').onclick = (e) => {
    e.stopPropagation();
    const p = $('pixAjuda'); p.classList.toggle('hide');
    $('ajudaPix').setAttribute('aria-expanded', String(!p.classList.contains('hide')));
  };
  setTimeout(pixCarregar, 1500);
  try { window.__pix = () => pixApp; } catch (e) {}

  /* ---- B130: A JANELINHA FORA DAS TELAS, NO MAC ----
     Só no Mac: no Windows o Chrome já tira a janelinha da captura sozinho, e
     no Linux o recurso não existe (prometer ali seria mentir). */
  const ehMac = (() => {
    try { const ud = navigator.userAgentData; if (ud && ud.platform) return /mac/i.test(ud.platform); } catch (e) {}
    return /Mac/i.test(navigator.platform || '') && !/iPhone|iPad/i.test(navigator.userAgent || '');
  })();
  try { window.__ehMac = () => ehMac; } catch (e) {}
  const PIP_MAC_CHAVE = '__MARCA__.pipMacFeito';
  const pipMacFeito = () => { try { return localStorage.getItem(PIP_MAC_CHAVE) === '1'; } catch (e) { return false; } };
  if ($('pipMac')) $('pipMac').classList.toggle('hide', !(ehMac || /[?&]mac=1\b/.test(location.search)) || pipMacFeito());
  if ($('pipMacFeito')) $('pipMacFeito').onclick = () => { try { localStorage.setItem(PIP_MAC_CHAVE, '1'); } catch (e) {} $('pipMac').classList.add('hide'); };
  if ($('pipMacCopiar')) $('pipMacCopiar').onclick = async () => {
    const end = $('pipMacEnd').textContent.trim();
    let foi = false;
    try { await navigator.clipboard.writeText(end); foi = true; } catch (e) {}
    if (!foi) { try { const r = document.createRange(); r.selectNodeContents($('pipMacEnd')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); foi = document.execCommand('copy'); } catch (e) {} }
    $('pipMacMsg').textContent = t(foi ? 'pipMacCopiado' : 'pipMacSelecione');
  };

  /* ---- B129: SÓ AS TELAS QUE EU MARCAR ----
     Escolhido no cartão de gravar e lembrado neste navegador: quem só usa as
     telas que marca não precisa limpar as automáticas toda vez. */
  const SO_MARC_CHAVE = '__MARCA__.soMarcadas';
  function soMarcadasLigado(){ const c = $('soMarcRec'); return !!(c && c.checked); }
  if ($('soMarcRec')) {
    try { $('soMarcRec').checked = localStorage.getItem(SO_MARC_CHAVE) === '1'; } catch (e) {}
    $('soMarcRec').onchange = () => { try { $('soMarcRec').checked ? localStorage.setItem(SO_MARC_CHAVE, '1') : localStorage.removeItem(SO_MARC_CHAVE); } catch (e) {} };
  }

  /* ---- B122: A LINHA "TAMBÉM:" DA ENTRADA ----
     O que não é o caminho principal (Drive, abrir projeto, transcrição de
     reunião, ajustes da gravação) vira link, como na mock. Cada link aciona o
     controle de verdade, que continua no mesmo lugar e com o mesmo dono: um
     segundo caminho que chama a mesma função não pode discordar dela. */
  if ($('maisDrive')) $('maisDrive').onclick = () => { document.body.classList.add('verDrive'); if ($('drive')) $('drive').click(); };
  if ($('maisProjeto')) $('maisProjeto').onclick = () => { if ($('reabrir')) $('reabrir').click(); };
  if ($('maisMeet')) $('maisMeet').onclick = () => {
    const r = $('usarPronta'); if (!r) return;
    $('cardVideo').classList.add('verTr');
    if (!r.checked) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    const cx = r.closest('label.opt') || r;
    try { cx.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    try { r.focus({ preventScroll: true }); } catch (e) {}
  };
  if ($('maisAjustes')) $('maisAjustes').onclick = () => {
    const cv = $('cardVideo'); const abre = !cv.classList.contains('verAjustes');
    cv.classList.toggle('verAjustes', abre);
    $('maisAjustes').setAttribute('aria-expanded', String(abre));
    if (abre && $('recAjustes')) { $('recAjustes').open = true; try { $('recAjustes').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
  };

  for (const id of ['recTr', 'usarPronta', 'semTr']) {
    if ($(id)) $(id).onchange = (ev) => {
      try { localStorage.setItem(TR_MODO_CHAVE, ev.target.value); } catch (e) {}
      notaTr();
      if ($('recTr') && $('recTr').checked) adiantarModelo();
    };
  }
  /* B137: "Sem transcrição — só as telas" à vista no cartão de gravar. É o
     mesmo rádio `semTr` lá de baixo: marcar escolhe ele, desmarcar volta a
     transcrever aqui. O estado vem sempre dos rádios (`pintarSemTr`). */
  if ($('semTrRec')) $('semTrRec').onchange = () => {
    const alvo = $('semTrRec').checked ? $('semTr') : $('recTr');
    if (alvo && !alvo.checked) { alvo.checked = true; alvo.dispatchEvent(new Event('change', { bubbles: true })); }
    pintarSemTr();
  };
  if ($('model')) $('model').addEventListener('change', () => {
    // trocar de modelo com a caixa marcada recomeça o adiantamento
    if ($('recTr') && $('recTr').checked) adiantarModelo();
  });

  /* ---- começar a baixar ao CHEGAR na página ----

     É o último pedaço da espera. O download já corria em paralelo com o
     seletor de tela; agora ele começa antes disso, enquanto a pessoa ainda
     está lendo a tela e escolhendo o cenário — meio minuto que não estava
     sendo usado para nada.

     E aqui vem a parte que não é óbvia, porque baixar sozinho pode ser um
     desserviço. A promessa da ferramenta é "grátis, sem instalar nada"; puxar
     249 MB no celular de quem só abriu para ver o que é seria cobrar uma conta
     de dados sem avisar. Então há três recusas, cada uma com motivo:

       - `saveData` ligado: a pessoa DISSE ao navegador que quer economizar
         dados. Ignorar isso é decidir por ela;
       - rede 2g ou lenta: o download não terminaria a tempo de ajudar e
         atrapalharia o resto da página enquanto isso;
       - conexão medida (`metered`, quando o navegador informa): dado pago.

     Nesses três casos tudo continua funcionando como antes — o download
     acontece no clique em Gravar. O que se perde é a antecipação, não a
     função. E desmarcar a caixa da transcrição continua sendo a saída de quem
     não quer o modelo de jeito nenhum.

     Os 1200 ms não são superstição: a página acabou de montar, o service
     worker está se registrando e o vídeo de exemplo pode estar sendo buscado.
     Entrar na frente disso seria trocar uma espera por outra. */
  function podeAdiantarSozinho(){
    /* O PACOTE OFFLINE NÃO ANTECIPA NADA.
       Ele é vendido para rede fechada, e a antecipação o fazia buscar o modelo
       no jsDelivr 1,2 s depois de aberto — sem clique nenhum, e antes de a
       pessoa ter feito coisa alguma. Medido: a promessa "nada nele fala com
       servidor nenhum" caía no primeiro segundo e meio.

       O `file:` responde por isso sem carimbo novo no build: é dele que o
       pacote de arquivo único é aberto, e é o mesmo teste que `compartilhar` e
       `licença` já usam. Na web nada muda — a antecipação continua, porque lá
       ela paga uma espera real na primeira transcrição. */
    if (location.protocol === 'file:') return false;
    try {
      const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (!c) return true;                       // sem informação, o padrão é ajudar
      if (c.saveData) return false;
      if (c.metered) return false;
      if (/^(slow-)?2g$/.test(c.effectiveType || '')) return false;
    } catch (e) {}
    return true;
  }

  /* ---- A QUARTA RECUSA: NINGUÉM PEDIU AINDA ----
   *
   * Isto era um relógio: 1200 ms depois de a página montar, o modelo começava a
   * descer. As três recusas acima cuidam de quem AVISOU que não quer gastar
   * dados (`saveData`, 2g, conexão medida) — e não cuidavam de quem não avisou
   * nada porque acabou de chegar.
   *
   * O relato que trouxe isto veio pelo outro lado: quem escolhe "não
   * transcrever — só as telas" pagava o download mesmo assim, porque a escolha
   * é feita depois do segundo e dois décimos. A memória do Build 26 resolveu da
   * segunda visita em diante; a primeira continuava cobrando.
   *
   * E o remédio certo não é esperar mais tempo — é esperar a PESSOA. Quem
   * abriu para ver o que o produto é, e fechou, não deve nada a ninguém; quem
   * vai gravar mexe na página em segundos, e ganha o adiantamento igual. O
   * sinal é o primeiro gesto de verdade: apontar, teclar ou rolar.
   *
   * `once` e `passive` em todos: o ouvinte serve uma vez só e não atrapalha a
   * rolagem. E o relógio continua existindo POR TRÁS do gesto, com o mesmo
   * 1200 ms, porque a página ainda está montando quando o primeiro clique
   * chega — entrar na frente disso seria trocar uma espera por outra. */
  {
    let jaPediu = false;
    const talvezAdiantar = () => {
      if (jaPediu) return;
      jaPediu = true;
      setTimeout(() => {
        if (!podeAdiantarSozinho()) return;
        if (liveOn || abrindoCaptura) return;    // já há coisa acontecendo
        adiantarModelo();
      }, 1200);
    };
    /* ---- QUATRO EVENTOS QUE VÊM DO DISPOSITIVO ----
       `scroll` estava nesta lista e saiu, medido: ele é disparado por MUDANÇA
       DE LAYOUT também — abrir uma gaveta que encolhe a página gera um scroll
       que ninguém rolou —, e o navegador o marca como confiável do mesmo jeito.
       Um sinal que a própria página pode fabricar não é sinal de gente.
       `wheel` e `touchmove` vêm da roda e do dedo; quem rola pelo teclado já
       entra pelo `keydown`. E o `isTrusted` fecha a porta do evento sintético,
       que é a distinção que este trecho existe para fazer. */
    const doDispositivo = (e) => { if (e && e.isTrusted) talvezAdiantar(); };
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchmove']) {
      window.addEventListener(ev, doDispositivo, { once: true, passive: true });
    }
  }

  /* Troca de idioma pelas siglas. Continua sem recarregar: a página inteira é
     repintada por applyLang(), e um vídeo já carregado não se perde. */
  $('idiomas').addEventListener('click', e => {
    const a = e.target.closest('a[data-l]');
    if (!a) return;
    e.preventDefault();
    LANG = a.dataset.l;
    const u = new URL(location);
    u.searchParams.set('lang', LANG);
    history.replaceState(null, '', u);
    applyLang();
    /* A barra da conta nao e repintada pelo `applyLang()`: os rotulos dela
       vem do servidor, nao do dicionario daqui. Sem esta linha ela ficaria
       em portugues numa tela em alemao -- a mentira pequena de sempre. */
    if (typeof montarBarraDaConta === 'function') montarBarraDaConta();
  });

  /* Vídeo de demonstração.
     Caminho relativo é frágil: dependendo de como o servidor trata a barra final,
     'demo/x' a partir de /app pode virar /app/demo/x e dar 404. Tentamos os
     caminhos possíveis, incluindo o absoluto do site, que também faz o exemplo
     funcionar a partir do arquivo offline quando há internet. */
  const DEMO_BASES = ['/demo/', 'demo/', '__SITE__/demo/'];

  async function acharDemo(arq){
    const erros = [];
    for (const base of DEMO_BASES) {
      try {
        const r = await fetch(base + arq);
        if (r.ok) return { base, r };
        erros.push(base + ' -> HTTP ' + r.status);
      } catch (e) { erros.push(base + ' -> ' + (e && e.message)); }
    }
    throw new Error(erros.join(' | '));
  }

  $('demo').onclick = async () => {
    if (capturando()) return;
    /* ---- o exemplo escolhe o cenário, se ninguém escolheu ----

       O cenário é obrigatório, e com razão: ele decide o documento inteiro.
       Mas quem clica em "usar vídeo de exemplo" está pedindo para VER a
       ferramenta funcionar, não para responder um formulário — e travar o
       exemplo numa pergunta é perder a pessoa no primeiro clique.

       Então o exemplo responde por ela: evidência de teste, que é o cenário do
       vídeo (um pedido de compra sendo homologado, com a recusa do sistema no
       meio). Escolher em silêncio seria voltar ao padrão invisível que a gente
       acabou de tirar — por isso a caixa PISCA e a linha ao lado diz que a
       escolha foi feita e pode ser trocada. */
    if (semCenario()) {
      $('modelo').value = 'evidencia';
      $('modelo').dispatchEvent(new Event('change'));
      const cx = $('modelo');
      cx.classList.add('pede');
      setTimeout(() => cx.classList.remove('pede'), 2000);
      avisar(t('demoCenario'), 7);
    }
    $('demo').disabled = true;
    $('demoMsg').textContent = t('demoLoading');
    try {
      // alguns navegadores (Firefox em certos sistemas) não decodificam H.264
      const h264 = !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"');
      /* O exemplo existe em pt, en e es. Em alemão e francês ele cairia num
         404, e a pessoa leria "não consegui baixar o exemplo" — que soa como
         defeito da ferramenta, e não como um vídeo que ninguém gravou ainda. */
      const arq = 'exemplo.' + demoLang() + (h264 ? '.mp4' : '.webm');
      const tipo = h264 ? 'video/mp4' : 'video/webm';

      const { base, r: vr } = await acharDemo(arq);
      const blob = await vr.blob();
      if (!blob.size) throw new Error('arquivo vazio (0 bytes)');

      // espera o vídeo realmente abrir, para não dizer "pronto" se o codec falhar
      const ok = new Promise((res, rej) => {
        const limpa = () => { video.removeEventListener('loadedmetadata', s1); video.removeEventListener('error', s2); };
        const s1 = () => { limpa(); res(); };
        const s2 = () => { limpa(); rej(new Error('o navegador não decodificou o arquivo (' + tipo + ')')); };
        video.addEventListener('loadedmetadata', s1);
        video.addEventListener('error', s2);
        setTimeout(() => { limpa(); rej(new Error('tempo esgotado ao abrir o vídeo')); }, 20000);
      });
      load(new File([blob], 'walkstamp-' + arq, { type: tipo }), 'exemplo');
      await ok;

      /* A LEGENDA segue o idioma da PÁGINA; o vídeo segue o que foi gravado.
         São duas coisas diferentes e por muito tempo foram tratadas como uma.

         O vídeo do exemplo existe em três idiomas — regravá-lo em alemão e
         francês custa um estúdio. A legenda custa um arquivo de 700 bytes. E é
         a legenda que aparece na tela: ela vira o texto do documento, é o que a
         pessoa lê no passo 2 e o que sai no PDF. Deixar a fala em inglês numa
         página em alemão fazia o exemplo inteiro parecer um pedaço solto de
         outro produto.

         Cai no idioma do vídeo se a legenda daquela língua não existir — o que
         é a situação de antes, e não um erro novo. */
      try {
        let sr = await fetch(base + 'exemplo.' + LANG + '.vtt');
        if (!sr.ok) sr = await fetch(base + 'exemplo.' + demoLang() + '.vtt');
        if (sr.ok) { $('tr').value = await sr.text(); refreshTr(); }
      } catch (e) {}

      $('demoMsg').innerHTML = `<span class="ok">${t('demoReady')}</span>`;
      st(t('demoHasAudio'));
    } catch (e) {
      $('demoMsg').innerHTML = `<span class="err">${t('demoErr')} [${(e && e.message) || e}]</span>`;
    } finally { $('demo').disabled = false; }
  };

  /* ================= Google Drive =================
     O arquivo trafega do Google para o navegador e para por aí: nenhum byte
     passa por servidor nosso, então a promessa da página continua valendo.

     Nada do Google é carregado até alguém clicar no botão. Enquanto isso a
     página segue sem nenhuma requisição a terceiros — que é justamente o que
     se promete na landing. */
  /* Os três campos são obrigatórios: sem o App ID o seletor abre normalmente e
     todo download morre em 404, porque é ele que faz o Google conceder a
     permissão por arquivo escolhido. Melhor não mostrar o botão. */
  const DRIVE_ON = !!(GOOGLE_CLIENT_ID && GOOGLE_API_KEY && GOOGLE_APP_ID)
                   && /^https?:/.test(location.protocol);
  /* A caixa inteira do Drive aparece ou não aparece — antes era só a fileira
     de dentro, e quem não tinha o Drive ligado via um caminho a menos sem
     saber que ele existia. */
  if (DRIVE_ON) { $('viaDrive').classList.remove('hide'); }
  /* O envio para o Google Docs só precisa do client_id: quem abre o seletor
     de arquivos é a chave de API e o App ID, e criar um arquivo novo não passa
     pelo seletor. Então o botão de enviar pode existir mesmo sem eles. */
  const DOCS_ON = !!GOOGLE_CLIENT_ID && /^https?:/.test(location.protocol);
  if (DOCS_ON) $('gdocs').classList.remove('hide');

  function tamanho(b){
    b = Number(b) || 0;
    return b >= 1073741824 ? (b/1073741824).toFixed(2) + ' GB'
         : b >= 1048576    ? (b/1048576).toFixed(1) + ' MB'
         : Math.max(1, Math.round(b/1024)) + ' KB';
  }

  /* O aviso de arquivo grande precisa sobreviver ao progresso do download, que
     repinta a mesma linha várias vezes por segundo. Fica preso aqui e é
     reimpresso junto de cada mensagem. */
  let driveAviso = '';
  function dMsg(txt, cls){
    const corpo = cls ? `<span class="${cls}">${txt}</span>` : txt;
    $('driveMsg').innerHTML = driveAviso
      ? corpo + `<br><span class="err">${driveAviso}</span>` : corpo;
  }

  /* Carrega um script de terceiro sob demanda, uma única vez por endereço.
     Usada tanto aqui quanto pelo OCR mais abaixo. Se algum endereço falhar, a
     mensagem diz qual — vale para o Google e para o CDN do Tesseract. */
  const carregados = {};
  function carregarScript(src){
    if (carregados[src]) return carregados[src];
    return carregados[src] = new Promise((ok, erro) => {
      const el = document.createElement('script');
      el.src = src; el.async = true;
      el.onload = ok;
      el.onerror = () => { delete carregados[src]; erro(new Error('não carregou ' + src)); };
      document.head.appendChild(el);
    });
  }

  let driveToken = null, driveAbort = null;

  /* Pede o token ao Google. drive.file só dá acesso ao que for escolhido no
     seletor — o resto do Drive continua invisível para esta página. */
  function pedirToken(forcar){
    return new Promise((res, rej) => {
      const cli = google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: r => r && r.access_token ? res(r.access_token)
                                           : rej(new Error(t('driveDenied'))),
        error_callback: e => rej(new Error(
          e && e.type === 'popup_failed_to_open' ? t('driveBlocked') : t('driveDenied')))
      });
      cli.requestAccessToken({ prompt: forcar ? 'consent' : '' });
    });
  }

  /* Se o domínio não estiver autorizado no console, ou se cookies de terceiros
     estiverem bloqueados, o seletor nunca devolve PICKED nem CANCEL — a
     promessa ficaria pendente para sempre e o botão travaria até recarregar a
     página. Daí o prazo. */
  function abrirSeletor(token){
    return new Promise((res, rej) => {
      let respondeu = false;
      const limite = setTimeout(() => { if (!respondeu) rej(new Error(t('drivePicker'))); }, 90000);
      const terminar = v => { respondeu = true; clearTimeout(limite); res(v); };
      const view = new google.picker.DocsView(google.picker.ViewId.DOCS_VIDEOS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false);
      const b = new google.picker.PickerBuilder()
        .setAppId(GOOGLE_APP_ID)
        .setOAuthToken(token)
        .setDeveloperKey(GOOGLE_API_KEY)
        .setOrigin(location.protocol + '//' + location.host)
        .addView(view);
      /* Drives compartilhados: o nome da constante já mudou uma vez, então
         só liga se ela existir nesta versão do SDK. */
      if (google.picker.Feature && google.picker.Feature.SUPPORT_DRIVES)
        b.enableFeature(google.picker.Feature.SUPPORT_DRIVES);
      b.setCallback(d => {
          const acao = d[google.picker.Response.ACTION];
          if (acao === google.picker.Action.PICKED) terminar(d[google.picker.Response.DOCUMENTS][0]);
          else if (acao === google.picker.Action.CANCEL) terminar(null);
      });
      b.build().setVisible(true);
    });
  }

  /* Baixa em pedaços para poder mostrar progresso e permitir cancelar: um
     vídeo de 1 GB numa chamada única deixa a interface muda por minutos. */
  async function baixarDoDrive(doc, token){
    driveAbort = new AbortController();
    const url = 'https://www.googleapis.com/drive/v3/files/' +
                encodeURIComponent(doc.id) + '?alt=media&supportsAllDrives=true';
    const r = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
      signal: driveAbort.signal
    });
    /* O token do Google vive cerca de uma hora. Não dá para renovar aqui: pedir
       token abre um pop-up, e o navegador só permite pop-up logo depois de um
       clique. No meio de um download essa permissão já expirou e a janela
       seria bloqueada. Então descartamos o token e pedimos outro clique. */
    if (r.status === 401) { driveToken = null; throw new Error(t('driveExpired')); }
    /* Sob drive.file, arquivo fora da permissão responde 404, não 403 — é o
       caso do atalho do Drive e o do App ID errado. */
    if (r.status === 403 || r.status === 404) throw new Error(t('driveNoScope'));
    if (!r.ok) throw new Error(t('driveErr') + ' (HTTP ' + r.status + ')');

    const total = Number(r.headers.get('content-length')) || Number(doc.sizeBytes) || 0;
    if (!r.body) return await r.blob();          // navegador sem streams: espera tudo

    const leitor = r.body.getReader();
    const partes = [];
    let lido = 0, ultimo = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value);
      lido += value.length;
      const agora = performance.now();
      if (agora - ultimo > 120) {                // não repintar a cada chunk
        ultimo = agora;
        dMsg(total ? t('driveDownPct', Math.min(99, Math.round(lido/total*100)), tamanho(total))
                   : t('driveDown', tamanho(lido)));
      }
    }
    return new Blob(partes, { type: doc.mimeType || 'video/mp4' });
  }

  $('driveStop').onclick = () => { if (driveAbort) driveAbort.abort(); };

  /* ---- A TRANSCRIÇÃO QUE ESTÁ NO DRIVE ----

     O Meet guarda a transcrição como DOCUMENTO DO GOOGLE, e não como arquivo:
     quem quer trazê-la tem que abrir o Drive, baixar como .docx e voltar. São
     três passos fora daqui para um arquivo que já é da pessoa.

     Duas diferenças em relação ao caminho do vídeo, e as duas importam:

       - a vista do seletor é de DOCUMENTOS, e não de vídeos. A mesma vista de
         vídeo não mostraria o arquivo que se procura;
       - um documento do Google não tem bytes para baixar. `alt=media` responde
         403 nele — o que existe é `/export`, que converte na hora. Para um
         .docx de verdade guardado no Drive, o caminho continua sendo `alt=media`.

     O escopo continua sendo `drive.file`: só o arquivo escolhido no seletor, e
     nada mais da conta de ninguém. */
  const MIME_DOC_GOOGLE = 'application/vnd.google-apps.document';

  function abrirSeletorDoc(token){
    return new Promise((res, rej) => {
      let respondeu = false;
      const limite = setTimeout(() => { if (!respondeu) rej(new Error(t('drivePicker'))); }, 90000);
      const terminar = v => { respondeu = true; clearTimeout(limite); res(v); };
      const view = new google.picker.DocsView(google.picker.ViewId.DOCS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)
        .setMimeTypes([MIME_DOC_GOOGLE,
                       'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                       'text/plain'].join(','));
      const b = new google.picker.PickerBuilder()
        .setAppId(GOOGLE_APP_ID).setOAuthToken(token).setDeveloperKey(GOOGLE_API_KEY)
        .setOrigin(location.protocol + '//' + location.host)
        .addView(view);
      if (google.picker.Feature && google.picker.Feature.SUPPORT_DRIVES)
        b.enableFeature(google.picker.Feature.SUPPORT_DRIVES);
      b.setCallback(d => {
        const acao = d[google.picker.Response.ACTION];
        if (acao === google.picker.Action.PICKED) terminar(d[google.picker.Response.DOCUMENTS][0]);
        else if (acao === google.picker.Action.CANCEL) terminar(null);
      });
      b.build().setVisible(true);
    });
  }

  async function baixarDocDoDrive(doc, token){
    const google2 = doc.mimeType === MIME_DOC_GOOGLE;
    /* Documento do Google exporta como TEXTO, e não como .docx: o texto já é o
       que o `parseTranscript` lê, e pular a volta pelo zip é uma peça a menos
       para quebrar. */
    const url = google2
      ? 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(doc.id) +
        '/export?mimeType=text%2Fplain&supportsAllDrives=true'
      : 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(doc.id) +
        '?alt=media&supportsAllDrives=true';
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (r.status === 401) { driveToken = null; throw new Error(t('driveExpired')); }
    if (r.status === 403 || r.status === 404) throw new Error(t('driveNoScope'));
    if (!r.ok) throw new Error(t('driveErr') + ' (HTTP ' + r.status + ')');
    if (google2) return { texto: await r.text() };
    const blob = await r.blob();
    return { arquivo: new File([blob], doc.name || 'transcricao.docx',
                               { type: doc.mimeType || 'application/octet-stream' }) };
  }

  if ($('pickDrive')) {
    /* O botão só aparece onde o Drive existe. `DRIVE_ON` é a MESMA condição
       que decide o caminho do vídeo — as três chaves e um endereço http. Uma
       segunda regra aqui seria a segunda lista ao lado da lista de verdade, e
       um dia elas discordariam sobre se o Drive está ligado. */
    if (DRIVE_ON) $('pickDrive').classList.remove('hide');
    $('pickDrive').onclick = async () => {
      const msg = (m, c) => { $('trFonteMsg').innerHTML = c ? `<span class="${c}">${m}</span>` : m; };
      $('pickDrive').disabled = true;
      try {
        msg(t('driveAuth'));
        await Promise.all([
          carregarScript('https://accounts.google.com/gsi/client'),
          carregarScript('https://apis.google.com/js/api.js')
        ]);
        if (!driveToken) driveToken = await pedirToken(false);
        msg(t('driveOpening'));
        await new Promise((res, rej) => gapi.load('picker', { callback: res, onerror: rej }));
        const doc = await abrirSeletorDoc(driveToken);
        if (!doc) return msg('');
        msg(t('trLendo'));
        const r = await baixarDocDoDrive(doc, driveToken);
        if (r.texto) {
          $('tr').value = r.texto;
          refreshTr();
          const { cues, fonte } = parseTranscript(r.texto);
          msg(cues.length ? t(fonte === 'blocos' ? 'trLeuReuniao' : 'trLeuCues', cues.length)
                          : t('trLeuSemTempo'), cues.length ? 'ok' : '');
          if (cues.length && frames.length) render();
        } else {
          /* Um .docx de verdade guardado no Drive passa pelo MESMO leitor do
             botão de arquivo. Um segundo caminho de leitura seria a segunda
             lista ao lado da lista de verdade. */
          await readSub(r.arquivo);
        }
      } catch (e) {
        msg(t('trLerErro', (e && e.message) || e), 'err');
      } finally { $('pickDrive').disabled = false; }
    };
  }

  $('drive').onclick = async () => {
    if (capturando()) return;
    $('drive').disabled = true;
    driveAviso = '';
    let travei = false;          // só devolve o aviso de "não feche a aba" se fui eu que liguei
    try {
      dMsg(t('driveAuth'));
      await Promise.all([
        carregarScript('https://accounts.google.com/gsi/client'),
        carregarScript('https://apis.google.com/js/api.js')
      ]);
      if (!driveToken) driveToken = await pedirToken(false);

      dMsg(t('driveOpening'));
      await new Promise((res, rej) => gapi.load('picker', { callback: res, onerror: rej }));
      const doc = await abrirSeletor(driveToken);
      if (!doc) { dMsg(t('driveHint')); return; }

      if (Number(doc.sizeBytes) > 1610612736) driveAviso = t('driveBig', tamanho(doc.sizeBytes));
      $('driveStop').classList.remove('hide');
      trabalhando(true, 'drive'); travei = true;

      const blob = await baixarDoDrive(doc, driveToken);
      if (!blob.size) throw new Error(t('driveErr') + ' (0 bytes)');

      /* Como no vídeo de exemplo: só dizer "pronto" depois que o navegador
         realmente decodificar. O Drive entrega HEVC e ProRes sem avisar, e
         anunciar sucesso em verde ao lado de um erro vermelho é pior que
         nada. */
      const abriu = new Promise((res, rej) => {
        const limpa = () => { video.removeEventListener('loadedmetadata', s1); video.removeEventListener('error', s2); };
        const s1 = () => { limpa(); res(); };
        const s2 = () => { limpa(); rej(new Error(t('videoErr'))); };
        video.addEventListener('loadedmetadata', s1);
        video.addEventListener('error', s2);
        setTimeout(() => { limpa(); rej(new Error(t('videoErr'))); }, 30000);
      });
      load(new File([blob], doc.name || 'video', { type: doc.mimeType || 'video/mp4' }), 'drive');
      await abriu;

      driveAviso = '';
      dMsg(t('driveReady', doc.name || '', tamanho(blob.size)), 'ok');
    } catch (e) {
      const cancelou = e && e.name === 'AbortError';
      dMsg(cancelou ? t('driveCancelled') : ((e && e.message) || t('driveErr')),
           cancelou ? '' : 'err');
    } finally {
      $('drive').disabled = false;
      $('driveStop').classList.add('hide');
      driveAbort = null;
      if (travei) trabalhando(false, 'drive');
    }
  };

  /* ================= transcrição: texto e arquivo ================= */
  function toSec(s){
    const p = s.trim().replace(',', '.').split(':').map(parseFloat);
    return p.length === 3 ? p[0]*3600 + p[1]*60 + p[2]
         : p.length === 2 ? p[0]*60 + p[1] : p[0];
  }

  /* ---- A TRANSCRIÇÃO DE REUNIÃO: Google Meet, Teams, Zoom ----

     O Meet — e o "Anotações do Gemini" que sai dele — não escreve um tempo por
     fala. Escreve um tempo por BLOCO, sozinho na linha, e embaixo dele as falas
     com o nome de quem falou:

         00:02:04

         LUCINELIA GONCALVES DA SILVA: na nas reuniões…
         LEANDRO OLIVEIRA: Tá bom. Tira aí do

         00:03:25

     O parser pedia tempo e texto NA MESMA LINHA. Diante deste arquivo ele
     achava zero marcações e caía no caminho "texto solto" — e é por isso que
     uma transcrição de reunião perfeitamente boa entrava SEM MINUTAGEM, e
     nenhum quadro saía pareado com o que foi dito ali. O sintoma não é um erro
     na tela: é um documento em que a fala não acompanha as telas, que é
     justamente o que esta ferramenta existe para fazer.

     ---- O TEMPO DENTRO DO BLOCO É ESTIMADO, E ISSO É DITO NA TELA ----

     Um bloco carrega um instante só e várias falas. Distribuí-las pelo TAMANHO
     do texto é a aproximação honesta — quem fala mais ocupa mais tempo — e é
     melhor que dar a todas o mesmo instante, que empilharia seis falas no mesmo
     segundo e teria cara de precisão. Inventar precisão sem avisar é o que esta
     ferramenta não faz: `trBlocos` diz, ao lado do texto, que a minutagem veio
     por bloco.

     Dois blocos são o mínimo para acreditar no formato. Com um só, o que existe
     é um texto solto com uma data em cima — e tratá-lo como transcrição
     minutada seria adivinhar. */
  const SO_TEMPO = /^\s*((?:\d{1,3}:)?\d{1,2}:\d{2})\s*$/;

  function parseBlocos(txt){
    const blocos = [];
    let atual = null;
    for (const l of txt.split('\n')) {
      const mt = l.match(SO_TEMPO);
      if (mt) { atual = { a: toSec(mt[1]), falas: [] }; blocos.push(atual); continue; }
      const corpo = l.replace(/\s+/g, ' ').trim();
      /* Antes do primeiro tempo vem o cabeçalho do arquivo — a data e o nome da
         reunião. Ele não é fala, e não tem onde ser pendurado. */
      if (!corpo || !atual) continue;
      atual.falas.push(corpo);
    }
    const cheios = blocos.filter(b => b.falas.length);
    if (cheios.length < 2) return [];
    const cues = [];
    for (let i = 0; i < cheios.length; i++) {
      const b = cheios[i];
      /* O fim do bloco é o começo do seguinte. No último, uma estimativa por
         tamanho: ~14 caracteres por segundo é a fala corrida em português. */
      const fim = i + 1 < cheios.length ? cheios[i + 1].a
                : b.a + Math.max(10, b.falas.join(' ').length / 14);
      const total = b.falas.reduce((n, f) => n + f.length, 0) || 1;
      let t0 = b.a;
      for (const f of b.falas) {
        const dur = Math.max(0.4, (fim - b.a) * (f.length / total));
        cues.push({ a: t0, b: t0 + dur, t: f });
        t0 += dur;
      }
    }
    return cues;
  }

  /* ---- LER UM .docx NO NAVEGADOR, SEM BIBLIOTECA ----

     O Meet entrega a transcrição como documento do Google, e quem baixa recebe
     um `.docx`. Pedir "converta para txt antes" é empurrar trabalho para quem
     veio pedir ajuda.

     Um `.docx` é um `.zip` com um XML dentro, e o navegador já sabe as duas
     partes: `DecompressionStream('deflate-raw')` é o mesmo algoritmo do zip, e
     o índice do arquivo são vinte linhas de leitura. Uma biblioteca aqui seria
     mais um endereço de CDN para cair — e este arquivo funciona de `file://`,
     onde CDN nenhum existe. */
  async function lerDocx(file){
    const buf = new Uint8Array(await file.arrayBuffer());
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    /* O fim do índice central, procurado de trás para frente: o comentário do
       zip pode ter até 64 KB, e a assinatura é o único jeito de achar o começo. */
    let eocd = -1;
    for (let i = buf.length - 22; i >= 0 && i > buf.length - 66000; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('zip');
    const n = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const td = new TextDecoder();
    for (let k = 0; k < n && p + 46 < buf.length; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const metodo = dv.getUint16(p + 10, true);
      const comp = dv.getUint32(p + 20, true);
      const nomeLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const comLen = dv.getUint16(p + 32, true);
      const desloc = dv.getUint32(p + 42, true);
      const nome = td.decode(buf.subarray(p + 46, p + 46 + nomeLen));
      if (nome === 'word/document.xml') {
        /* O cabeçalho local tem o SEU tamanho de nome e de extra, e eles podem
           não ser os do índice — ler os do índice aqui é o erro clássico. */
        const nl = dv.getUint16(desloc + 26, true), el = dv.getUint16(desloc + 28, true);
        const ini = desloc + 30 + nl + el;
        const cru = buf.subarray(ini, ini + comp);
        if (metodo === 0) return td.decode(cru);
        if (typeof DecompressionStream !== 'function') throw new Error('sem DecompressionStream');
        const fluxo = new Blob([cru]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return await new Response(fluxo).text();
      }
      p += 46 + nomeLen + extraLen + comLen;
    }
    throw new Error('sem word/document.xml');
  }

  /* O XML do Word para texto. Um parágrafo por linha, que é a unidade que o
     `parseBlocos` lê — e é o que o Meet escreve: o tempo é um parágrafo, cada
     fala é outro. */
  function textoDeDocx(xml){
    return xml
      .replace(/<w:tab\/>/g, '\t')
      .replace(/<w:br\s*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\r/g, '')
      .split('\n').map(l => l.trim()).join('\n')
      .trim();
  }

  function parseTranscript(raw){
    const txt = (raw || '').trim();
    if (!txt) return { cues: [], plain: '' };
    const cues = [];
    const TS = /((?:\d{1,3}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\s*-->\s*((?:\d{1,3}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)/;

    if (TS.test(txt)) {
      txt.split(/\n\s*\n/).forEach(block => {
        const lines = block.split('\n');
        const i = lines.findIndex(l => TS.test(l));
        if (i < 0) return;
        const m = lines[i].match(TS);
        const body = lines.slice(i+1).join(' ').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
        if (body) cues.push({ a: toSec(m[1]), b: toSec(m[2]), t: body });
      });
    }
    let fonte = cues.length ? 'vtt' : '';
    /* O formato de reunião vem ANTES do "tempo e texto na mesma linha": ele é
       mais específico, e o outro nunca casaria com um tempo sozinho na linha. */
    if (!cues.length) {
      const b = parseBlocos(txt);
      if (b.length) { cues.push(...b); fonte = 'blocos'; }
    }
    if (!cues.length) {
      txt.split('\n').forEach(line => {
        const m = line.match(/^\s*((?:\d{1,3}:)?\d{1,2}:\d{2})\s+(.+)$/);
        if (m && m[2].trim()) cues.push({ a: toSec(m[1]), b: null, t: m[2].trim() });
      });
      for (let i = 0; i < cues.length; i++)
        cues[i].b = i+1 < cues.length ? cues[i+1].a : cues[i].a + 10;
      if (cues.length) fonte = 'linhas';
    }
    cues.sort((x,y) => x.a - y.a);
    return { cues, fonte: fonte || 'texto',
             plain: cues.length ? cues.map(c => c.t).join(' ') : txt };
  }

  function refreshTr(){
    /* O estado do subpasso da fala muda com o TEXTO, e o texto muda sem passar
       por render(). Sem esta linha, colar uma transcrição deixava o subpasso 2
       dizendo "sem transcrição" com a transcrição na tela. */
    if (typeof pintarSubpassos === 'function') pintarSubpassos();
    /* Os filtros contam quadros sem fala, e isso muda quando a transcrição
       muda. Sem esta linha o botão dizia "Descartar sem fala" sem número até
       alguém mexer nos quadros. */
    if (typeof pintarFiltros === 'function' && frames.length) pintarFiltros();
    const { cues, fonte } = parseTranscript($('tr').value);
    const n = $('tr').value.trim().length;
    /* A minutagem por BLOCO é dita, e não escondida. Ela é a do Meet e a do
       Teams: um instante por bloco, várias falas dentro. Os trechos são
       distribuídos pelo tamanho da fala, o que é estimativa — e uma estimativa
       que se apresenta como medida é a única coisa aqui pior que não ter. */
    $('trInfo').innerHTML = !n ? '' : cues.length
      ? `<span class="ok">${t('trCues', cues.length)}</span>` +
        (fonte === 'blocos' ? t('trBlocos') : t('trCues2'))
      : t('trPlain');
    /* `expRow` foi removida com os botões de baixar a legenda solta. A linha
       fica aqui, guardada, para o dia em que alguém procurar por onde a
       transcrição saía. */
    $('tradRow').classList.toggle('hide', !n || !TEM_TRADUTOR);
    if (n && !TEM_TRADUTOR && !$('tradMsg').textContent) $('tradMsg').textContent = t('tradSemApi');
    /* O resumo na aba fechada. Sem ele a pessoa não tem como saber se há texto
       lá dentro sem abrir — e abre por desconfiança, toda vez. */
    const cx = $('trBox');
    if (cx) {
      const linhas = $('tr').value.trim().split(/\n+/).filter(Boolean).length;
      $('trBoxSub').textContent = n ? t('trBoxCheia', linhas) : t('trBoxVazio');
      if (n && !cx.dataset.mexido) cx.open = true;
    }
    if (typeof passos === 'function') passos();
    /* E a GRADE, porque desde agora cada cartão mostra a primeira linha da fala
       daquele quadro. Sem esta linha, colar uma transcrição deixava quarenta
       cartões mudos com o texto na tela logo ao lado — e a pessoa concluía que
       a ferramenta não pareou nada.

       Com atraso, e coalescido: `refreshTr` roda a cada tecla digitada dentro
       da caixa da transcrição, e `render()` reconstrói a grade inteira.
       Redesenhar trezentas miniaturas por tecla seria trocar um defeito por
       outro. O caso real é colar de uma vez; quem edita letra a letra ali
       dentro espera parar de digitar.

       O foco não corre risco: `render()` só o devolve para `.nota` e `.toque`,
       e quem está digitando aqui está fora do `#thumbs`. */
    if (frames.length) {
      clearTimeout(repintarGrade);
      repintarGrade = setTimeout(() => { if (frames.length) render(); }, 180);
    }
  }
  let repintarGrade = 0;
  $('tr').oninput = refreshTr;
  /* Espelhos para a régua. A MESMA análise que o documento consome — medir uma
     cópia dela no teste mediria a cópia. `falaEm` responde a pergunta que o
     pareamento faz de verdade: o que estava sendo dito neste segundo. */
  try {
    window.__cues = () => parseTranscript($('tr').value).cues;
    window.__falaEm = seg => {
      const { cues } = parseTranscript($('tr').value);
      const c = cues.find(x => seg >= x.a && seg < x.b) ||
                cues.filter(x => x.a <= seg).pop();
      return c ? c.t : '';
    };
  } catch (e) {}
  if ($('trBox')) $('trBox').addEventListener('toggle', () => { $('trBox').dataset.mexido = '1'; });

  /* ================= tradução no aparelho =================
     A pergunta era "dá para usar o Google Tradutor?". A API paga do Google
     Cloud não serve aqui por duas razões: a chave ficaria no código, à vista de
     qualquer um, e a transcrição sairia do computador — que é exatamente o que
     este produto promete que não acontece.

     O que serve é o tradutor que o Chrome passou a embutir: é o modelo do
     Google, mas rodando NO APARELHO, sem chave e sem enviar nada. Ele baixa o
     par de idiomas na primeira vez e depois fica no navegador.

     Onde ele não existe (Firefox, Safari, celular), a linha some e sobra o
     caminho do Whisper — que traduz para inglês enquanto ouve, sem download
     extra. Nenhum dos dois manda texto para servidor nenhum. */
  const TEM_TRADUTOR = typeof self !== 'undefined' && 'Translator' in self;

  function origemTrad(){
    // o idioma da transcrição é a melhor pista; no automático, cai no da página
    const l = $('lang') && $('lang').value;
    return l || LANG || 'pt';
  }

  async function traduzirTudo(){
    const alvo = $('tradPara').value;
    const de = origemTrad();
    if (de === alvo) { $('tradMsg').innerHTML = `<span class="err">${t('tradMesmo')}</span>`; return; }
    const { cues } = parseTranscript($('tr').value);
    const notas = frames.filter(f => f.nota);
    if (!cues.length && !notas.length) { $('tradMsg').textContent = t('tradNada'); return; }

    $('trad').disabled = true;
    $('tradMsg').textContent = t('tradPrep');
    try {
      const pode = await Translator.availability({ sourceLanguage: de, targetLanguage: alvo });
      if (pode === 'unavailable') throw new Error(t('tradSemPar', de, alvo));

      const tr = await Translator.create({
        sourceLanguage: de, targetLanguage: alvo,
        monitor(m){
          m.addEventListener('downloadprogress', e => {
            $('tradMsg').textContent = t('tradBaixando', ((e.loaded || 0) * 100).toFixed(0));
          });
        }
      });

      const total = cues.length + notas.length;
      let feitos = 0;
      const andar = () => { feitos++; $('tradMsg').textContent = t('tradIndo', feitos, total); };

      for (const c of cues) { c.t = await tr.translate(c.t); andar(); }
      // as anotações também: elas viram o texto do passo no documento, e um PDF
      // metade em inglês e metade em português não serve para entregar a ninguém
      for (const f of notas) { f.nota = await tr.translate(f.nota); andar(); }

      if (cues.length) {
        $('tr').value = 'WEBVTT\n\n' + cues.map(c =>
          `${tempoLegenda(c.a,false)} --> ${tempoLegenda(c.b,false)}\n${c.t}`).join('\n\n') + '\n';
        refreshTr();
      }
      if (frames.length) render();
      if (tr.destroy) tr.destroy();
      $('tradMsg').innerHTML = `<span class="ok">${t('tradFeito', total, alvo.toUpperCase())}</span>`;
    } catch (e) {
      $('tradMsg').innerHTML = `<span class="err">${(e && e.message) || t('tradErro')}</span>`;
    } finally { $('trad').disabled = false; }
  }

  if (TEM_TRADUTOR) $('trad').onclick = traduzirTudo;

  /* ---- o mesmo documento em N idiomas, num pacote só ---- */
  const MULTI = [['pt','Português'], ['en','English'], ['es','Español'],
                 ['de','Deutsch'], ['fr','Français']];

  function montarMultiCaixas(){
    const cx = $('multiLinguas'); if (!cx || cx.children.length) return;
    MULTI.forEach(([cod, nome]) => {
      const l = document.createElement('label');
      l.className = 'chk';
      l.innerHTML = `<input type="checkbox" value="${cod}"><span>${nome}</span>`;
      cx.appendChild(l);
    });
  }

  $('multiModo').onclick = () => {
    montarMultiCaixas();
    const cx = $('multiBox');
    cx.classList.toggle('hide');
    if (!cx.classList.contains('hide') && !TEM_TRADUTOR)
      $('multiMsg').innerHTML = `<span class="err">${t('tradSemApi')}</span>`;
  };

  $('multiGerar').onclick = async () => {
    const alvos = [...$('multiLinguas').querySelectorAll('input:checked')].map(i => i.value);
    if (!alvos.length) { $('multiMsg').innerHTML = `<span class="err">${t('multiVazio')}</span>`; return; }
    const kept = frames.filter(f => f.keep);
    if (semQuadros('multiMsg')) return;
    if (!TEM_TRADUTOR) { $('multiMsg').innerHTML = `<span class="err">${t('tradSemApi')}</span>`; return; }

    $('multiGerar').disabled = true;
    await aplicarTarjas(kept);
    await calcularHashes(kept);

    /* O estado original guardado ANTES de qualquer tradução, e devolvido no
       fim. A alternativa — traduzir e reverter idioma por idioma — acumula erro:
       traduzir de volta não devolve o texto de partida, devolve outro texto. */
    const trOriginal = $('tr').value;
    const notasOriginais = frames.map(f => f.nota || '');
    const de = origemTrad();
    const entradas = [];
    let feitos = 0;
    try {
      for (const alvo of alvos) {
        $('multiMsg').textContent = t('multiIndo', alvo.toUpperCase(), ++feitos, alvos.length);
        if (alvo !== de) {
          const pode = await Translator.availability({ sourceLanguage: de, targetLanguage: alvo });
          if (pode === 'unavailable') {
            $('multiMsg').innerHTML = `<span class="err">${t('tradSemPar', de, alvo)}</span>`;
            continue;
          }
          const tr = await Translator.create({ sourceLanguage: de, targetLanguage: alvo });
          const { cues } = parseTranscript(trOriginal);
          for (const c of cues) c.t = await tr.translate(c.t);
          for (let i = 0; i < frames.length; i++)
            if (notasOriginais[i]) frames[i].nota = await tr.translate(notasOriginais[i]);
          if (cues.length) {
            $('tr').value = 'WEBVTT\n\n' + cues.map(c =>
              `${tempoLegenda(c.a,false)} --> ${tempoLegenda(c.b,false)}\n${c.t}`).join('\n\n') + '\n';
            refreshTr();
          }
          if (tr.destroy) tr.destroy();
        } else {
          $('tr').value = trOriginal;
          frames.forEach((f, i) => { f.nota = notasOriginais[i]; });
          refreshTr();
        }
        /* Só HTML. O Markdown saía junto e dobrava o pacote: os dois embutem
           as imagens em base64, então três idiomas de um documento de quarenta
           telas viravam seis arquivos gigantes onde bastavam três. Quem quer
           Markdown para colar numa wiki continua tendo — pelo botão "Traduzir",
           um idioma por vez, que é como esse uso acontece de verdade. */
        entradas.push({ nome: nomeBase() + '-' + alvo + '.html', dados: bytesDe(await montarHtml()) });
      }
    } catch (e) {
      $('multiMsg').innerHTML = `<span class="err">${(e && e.message) || t('tradErro')}</span>`;
    } finally {
      $('tr').value = trOriginal;
      frames.forEach((f, i) => { f.nota = notasOriginais[i]; });
      refreshTr(); render();
      $('multiGerar').disabled = false;
    }
    if (!entradas.length) return;
    baixarBlob(await zipar(entradas), 'idiomas-' + nomeBase() + '.zip');
    documentoSaiu('zip');
    $('multiMsg').innerHTML = `<span class="ok">${t('multiFeito', entradas.length)}</span>`;
  };

  /* ---- um documento por tarefa ----

     Uma tarde de teste com quatro casos vira quatro documentos, de uma captura
     só. O truque é o mesmo do pacote de idiomas: esconder os quadros que não
     são do capítulo, montar o documento, e devolver tudo no `finally`. Sair
     pelo meio com metade dos quadros descartados seria pior do que não ter o
     botão. */
  $('capPacote').onclick = async () => {
    const caps = capitulos();
    if (!caps.length) { $('pdfStatus').innerHTML = `<span class="err">${t('capPacoteNao')}</span>`; return; }
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    $('capPacote').disabled = true; emUso.add('capPacote');
    $('pdfStatus').textContent = t('pkgBuilding');
    /* O PACOTE DE TAREFAS NÃO GANHOU O AGUARDE NESTE BUILD, e é decisão.
       O `finally` dele fecha um bloco INTERNO — a restauração dos quadros — e
       o zip é montado depois, fora dele. Soltar o aviso ali o apagaria antes
       de o arquivo existir; deixá-lo sem par o prenderia para sempre. Meia
       fiação é pior que nenhuma: um aguarde que mente sobre estar acabado, ou
       um que nunca acaba. Fica na fila, com o motivo. */
    await new Promise(r => setTimeout(r, 40));
    await aplicarTarjas(kept);
    await calcularHashes(kept);

    const guardados = frames.map(f => f.keep);
    const casoOriginal = $('evCaso').value;
    const entradas = [];
    try {
      for (const c of caps) {
        const doCap = kept.slice(c.de, c.ate + 1);
        frames.forEach(f => { f.keep = doCap.includes(f); });
        /* O nome da tarefa vira o título do documento — é o que a pessoa
           procura na pasta depois, não "gravação de terça". */
        $('evCaso').value = c.nome;
        const base = nomeBase();
        entradas.push({ nome: base + '.html', dados: bytesDe(await montarHtml()) });
        entradas.push({ nome: base + '.md',   dados: bytesDe(await montarMd()) });
        entradas.push({ nome: base + '.csv',  dados: bytesDe(await montarCsv()) });
      }
    } catch (e) {
      $('pdfStatus').innerHTML = `<span class="err">${t('pkgErr', (e && e.message) || e)}</span>`;
    } finally {
      frames.forEach((f, i) => { f.keep = guardados[i]; });
      $('evCaso').value = casoOriginal;
      render();
      emUso.delete('capPacote'); $('capPacote').disabled = false;
    }
    if (!entradas.length) return;
    baixarBlob(await zipar(entradas), 'tarefas-' + nomeBase() + '.zip');
    documentoSaiu('zip');
    $('pdfStatus').innerHTML = `<span class="ok">${t('capPacoteOk', caps.length)}</span>`;
  };

