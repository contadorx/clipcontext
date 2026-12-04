  /* ================= PDF ================= */
  /* ================= empacotamento: .zip e .docx =================
     Um .docx é um zip com XML dentro, então o mesmo escritor atende às duas
     saídas — e o projeto não ganha dependência nenhuma, o que importa porque
     o build offline precisa continuar sendo um arquivo só.

     Tudo é guardado sem compressão (método 0). As imagens já são JPEG: deflate
     sobre elas economiza quase nada e custaria segundos de espera. */

  const CRC_TAB = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8){
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = CRC_TAB[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  const bytesDe = s => new TextEncoder().encode(s);

  /* data:image/jpeg;base64,... -> bytes */
  function bytesDaImagem(dataUrl){
    const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  /* entradas: [{ nome, dados }], onde `dados` é um Uint8Array ou uma função que
     o produz. A forma de função existe por memória: com 400 frames as imagens
     somam mais de 100 MB, e decodificar todas antes de começar derruba a aba em
     navegador de celular. Assim cada imagem é decodificada, copiada para um
     Blob (que o navegador pode mandar para o disco) e liberada em seguida.

     A função pode devolver uma promessa, e desde que a imagem virou Blob ela
     sempre devolve: transcodificar para o JPEG do arquivo é assíncrono. O laço
     espera uma de cada vez, que é o mesmo motivo de antes — o pico de memória é
     o que se está protegendo aqui. */
  /* BUILD 82 (A22): COMPRIMIR O QUE É TEXTO. Os pacotes saíam todos com o
     método 0 (armazenado): o XML de um .docx ou .pptx, o HTML e o JSON
     viajavam crus. O navegador sabe comprimir (`CompressionStream`, o mesmo
     DEFLATE do zip), e o Office, o LMS e qualquer descompactador leem. Imagem e
     vídeo ficam como estão: já vêm comprimidos, e comprimir de novo só gasta
     tempo. Sem `CompressionStream`, sai armazenado, como antes. */
  const JA_COMPRIMIDO = /\.(png|jpe?g|webp|gif|mp4|webm|zip)$/i;
  async function comprimir(u8){
    if (typeof CompressionStream === 'undefined') return null;
    try {
      const st = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(st).arrayBuffer());
    } catch (e) { return null; }
  }

  async function zipar(entradas, tipo){
    const partes = [], central = [];
    let desloc = 0;
    for (const e of entradas) {
      const dados = typeof e.dados === 'function' ? await e.dados() : e.dados;
      const nome = bytesDe(e.nome), crc = crc32(dados), n = dados.length;
      const z = JA_COMPRIMIDO.test(e.nome) ? null : await comprimir(dados);
      const usa = z && z.length < n;            // comprimido só se ficou menor
      const metodo = usa ? 8 : 0, corpo = usa ? z : dados, nz = corpo.length;

      const local = new Uint8Array(30 + nome.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);          // versão mínima para extrair
      lv.setUint16(6, 0x0800, true);      // nomes em UTF-8
      lv.setUint16(8, metodo, true);      // 8: DEFLATE; 0: armazenado
      lv.setUint16(10, 0, true);          // hora
      lv.setUint16(12, 0x21, true);       // data: 1º/1/1980, fixa e reprodutível
      lv.setUint32(14, crc, true);
      lv.setUint32(18, nz, true);
      lv.setUint32(22, n, true);
      lv.setUint16(26, nome.length, true);
      lv.setUint16(28, 0, true);
      local.set(nome, 30);
      // vira Blob já: o Uint8Array pode ser coletado antes da próxima volta
      partes.push(new Blob([local, corpo]));

      const c = new Uint8Array(46 + nome.length);
      const cv = new DataView(c.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, metodo, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x21, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, nz, true);
      cv.setUint32(24, n, true);
      cv.setUint16(28, nome.length, true);
      cv.setUint32(42, desloc, true);
      c.set(nome, 46);
      central.push(c);

      desloc += local.length + nz;
    }
    const tamCentral = central.reduce((s, c) => s + c.length, 0);
    const fim = new Uint8Array(22);
    const fv = new DataView(fim.buffer);
    fv.setUint32(0, 0x06054b50, true);
    fv.setUint16(8, entradas.length, true);
    fv.setUint16(10, entradas.length, true);
    fv.setUint32(12, tamCentral, true);
    fv.setUint32(16, desloc, true);
    return new Blob([...partes, ...central, fim], { type: tipo || 'application/zip' });
  }


  /* A VOLTA DO ROTEIRO DE CASOS saiu no Build 71. O roteiro morava em
     /conta/roteiro, no servidor, e a conta saiu com o servidor: não há mais
     tela do outro lado para marcar o caso como feito. Os campos que o link
     preenche (caso, chamado, sistema, pré-condição, resultado esperado)
     continuam valendo — quem monta esse link agora é a página /link. */

  /* ---- O QUE SAIU, GUARDADO ----

     Para poder dizer o nome no fim, e para poder BAIXAR DE NOVO sem refazer o
     documento inteiro. Um PDF de quarenta telas leva quase um minuto para
     montar; quem clicou no lugar errado da caixa de download do navegador não
     deveria pagar esse minuto de novo.

     Guarda um só — o último. Segurar o histórico seria segurar dezenas de
     megabytes de blob numa aba que também tem o vídeo e os quadros. */
  /* Duas variáveis e não uma, e a régua explicou por quê: `baixar()` e
     `baixarBlob()` não sabem se o que está saindo é o DOCUMENTO ou outra coisa
     — o projeto `.json`, o vocabulário, o perfil. Guardando direto, salvar o
     projeto trocava o nome do documento no painel por `amostra.json`, e o
     "baixar de novo" passava a entregar o projeto no lugar do PDF.

     Então a porta anota em `saidaCrua`, e só o funil do `medir` — que é quem
     sabe o formato — promove. */
  let saidaCrua = null;        // o último arquivo que saiu, seja ele qual for
  let ultimaSaida = null;      // o último DOCUMENTO
  let projetoGuardado = false; // o .json recuperável já foi baixado?
  /* A01 — "GUARDADO" VALE PARA O QUE FOI GUARDADO, E NÃO PARA SEMPRE.
     `projetoGuardado` virava verdadeiro ao baixar o .json e nunca mais voltava:
     quem salvava, depois editava o título, a fala, uma nota ou descartava uma
     tela, e fechava a aba, saía sem aviso — e perdia justamente a edição. Em
     vez de caçar cada caminho de edição (são dezenas, e o próximo seria
     esquecido), o projeto guarda uma ASSINATURA do que estava no .json, e
     "guardado" passa a ser "o que está na tela é o que foi guardado". */
  let assinaturaGuardada = '';
  function assinaturaProjeto(){
    try {
      return JSON.stringify([
        frames.map(f => [f.t, f.keep ? 1 : 0, f.nota || '', f.junto ? 1 : 0, f.tipo || '', f.status || '',
                         (f.tarja || []).length, (f.marcas || []).length, f.tarjado ? 1 : 0,
                         f.img && f.img.url || '', f.colado ? 1 : 0, f.ocr || '']),
        $('tr') ? $('tr').value : '',
        typeof evDados === 'function' ? evDados() : null,
        $('unNome') ? $('unNome').value : '',
        $('modelo') ? $('modelo').value : '',
      ]);
    } catch (e) { return 'x' + Math.random(); }
  }
  const guardadoEmDia = () => projetoGuardado && assinaturaProjeto() === assinaturaGuardada;

  /* O que NÃO é documento. Lista curta e explícita, porque errar para o lado
     de "é documento" faz o painel anunciar conclusão para quem só guardou o
     vocabulário. */
  const NAO_E_DOC = new Set(['json', 'vocabulario', 'jira', 'gdocs']);

  function baixarBlob(blob, nome){
    /* Qualquer saída conclui o último subpasso: o passo 3 acaba quando um
       documento existe, e não quando alguém clica em "pronto". */
    registrarSaida();
    /* E, se a pessoa veio de um caso do roteiro, aparece o link de volta que
       marca esse caso como feito — com o nome do arquivo e a impressão das
       telas dentro. Quem grava é a conta dela, do outro lado do link. */
    saidaCrua = { blob, nome };
    entregar(blob, nome);
  }

  /* O gesto do navegador, isolado: `baixarBlob` decide e ANOTA, `entregar`
     entrega. Sem esta separação, "baixar de novo" teria que passar de novo
     pelo `registrarSaida` e pelo `medir` — e o segundo clique contaria como um
     segundo documento produzido, estragando o número que decide o roadmap. */
  function entregar(blob, nome){
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 6000);
  }

  /* O nome do arquivo é a primeira coisa que alguém vê ao anexar num chamado, e
     "captura de tela.docx" é a pior forma possível de entregar uma evidência.
     Quando há caso de teste, é ele que nomeia — com o chamado junto, se houver. */
  /* ---- numeração automática de evidência ----
     Um contador por ABA. Ele não persiste entre visitas de propósito: um número
     que continua de ontem, numa ferramenta que promete não guardar nada, seria
     a primeira contradição da política. E o número só é consumido quando um
     documento sai de verdade — marcar a caixa e desistir não queima o 001. */
  const NUM_CHAVE = '__MARCA__.contador';
  const contadorAtual = () => {
    try { return +(sessionStorage.getItem(NUM_CHAVE) || 0); } catch (e) { return 0; }
  };
  const prefixoNum = n => 'EV-' + String(n).padStart(3, '0');
  function pintarNumero(){
    const el = $('evNumAtual'); if (!el) return;
    const lig = $('evNum') && $('evNum').checked;
    el.textContent = lig ? t('evNumProx', prefixoNum(contadorAtual() + 1)) : '';
  }
  function consumirNumero(){
    if (!($('evNum') && $('evNum').checked)) return '';
    const n = contadorAtual() + 1;
    try { sessionStorage.setItem(NUM_CHAVE, String(n)); } catch (e) {}
    pintarNumero();
    return prefixoNum(n);
  }
  if ($('evNum')) $('evNum').onchange = pintarNumero;

  const nomeBase = () => {
    const ev = evDados();
    const padrao = '__MARCA__'.toLowerCase();
    const cru = [ev.caso, ev.chamado].filter(Boolean).join(' ') ||
                (fileName || padrao).replace(/\.[^.]+$/, '');
    return cru.normalize('NFD').replace(/[\u0300-\u036f]/g, '')  // acento trava anexo em sistema antigo
              .replace(/[^\w .-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 80) || padrao;
  };
  /* O prefixo vem do modelo de saída: `evidencia-UAT-4711.pdf` diz o que o
     arquivo é antes de alguém abrir, e `analise-` num anexo de chamado não diz
     nada. */
  const nomeArquivo = () => {
    const num = consumirNumero();
    return (num ? num + '-' : '') + modeloAtual().prefixo + '-' + nomeBase();
  };

  /* ---- pareamento imagem/fala, o mesmo critério usado no PDF ---- */
  /* ================= A FALA DE CADA QUADRO =================

     O DEFEITO, medido num documento real de 119 telas: o Passo 2 reimprimia a
     frase inteira do Passo 1 com "…" na frente, o Passo 3 a do 2, e assim por
     diante. Uma frase que atravessa a fronteira entre dois quadros aparecia nos
     DOIS — e numa gravação em que as telas mudam a cada dois segundos, isso é
     metade do texto do documento repetido.

     A REGRA AGORA: cada trecho de fala é impresso UMA vez, no quadro em que ele
     COMEÇA. É a atribuição honesta — "o que foi dito enquanto esta tela estava
     no ar" —, e ela é a única que soma as partes sem contar nenhuma duas vezes:
     lendo o documento inteiro de cima a baixo, sai a transcrição completa, na
     ordem, sem uma linha a mais nem a menos.

     O QUE SE PERDE, e como isso é devolvido: um quadro que cai no meio de uma
     frase longa ficaria mudo. Para esse caso — e só para ele — sai um rabicho
     do que estava sendo dito, cortado e marcado com "…", que dá o contexto sem
     reimprimir a frase que já está três centímetros acima.

     A conta é feita para a LISTA INTEIRA de uma vez, e não quadro a quadro:
     perguntar "este trecho já saiu antes?" olhando um quadro por vez é a
     definição do problema que isto conserta. */
  function falasPorQuadro(kept, cues, dur){
    const saida = kept.map(() => []);
    if (!cues.length || !kept.length) return saida.map(() => '');
    /* De qual quadro é cada trecho: o último cujo instante não passou do começo
       da fala. Um trecho que começa antes do primeiro quadro é do primeiro. */
    for (const c of cues) {
      let dono = 0;
      for (let k = 0; k < kept.length; k++) { if (kept[k].t <= c.a + 0.2) dono = k; else break; }
      saida[dono].push(c.t);
    }
    /* O rabicho sai UMA VEZ por frase, e não uma vez por quadro mudo. Com telas
       trocando a cada dois segundos, uma frase de doze segundos deixa cinco
       quadros mudos — e cinco rabichos iguais em sequência são a mesma
       repetição que este conserto veio desfazer, só que menor. */
    const jaRabicho = new Set();
    return saida.map((partes, i) => {
      if (partes.length) return partes.join(' ');
      const f = kept[i];
      const atravessa = cues.find(c => c.a < f.t && c.b > f.t);
      if (!atravessa || jaRabicho.has(atravessa)) return '';
      const t2 = (atravessa.t || '').trim();
      /* O RABICHO SÓ EXISTE PARA FRASE LONGA. Numa frase curta ele seria a
         frase inteira de novo, com reticências — exatamente a repetição que
         este conserto veio desfazer, com um disfarce. Abaixo de 90 caracteres
         a frase está a três centímetros acima e o leitor não perdeu o fio. */
      if (t2.length <= 90) return '';
      jaRabicho.add(atravessa);
      return '… ' + t2.slice(-70).replace(/^\S*\s/, '') + ' …';
    });
  }

  /* A porta antiga, agora servida pela conta de cima. Ela existe porque sete
     lugares a chamam, e trocar sete chamadas por sete cópias da lógica seria
     desfazer justamente o que este conserto faz. */
  let _falasCache = null;
  function falaDoFrame(kept, i, cues, dur){
    if (!_falasCache || _falasCache.kept !== kept || _falasCache.cues !== cues) {
      _falasCache = { kept, cues, lista: falasPorQuadro(kept, cues, dur) };
    }
    return _falasCache.lista[i] || '';
  }

  /* ---- B134: TÍTULO ACIMA DA IMAGEM, DETALHE ABAIXO ----
     Pedido de 04/12: no documento, em cima o que foi dito (a intenção do
     passo) e embaixo o detalhe do que foi feito. Uma regra só, usada por todos
     os formatos, para o PDF e a planilha não contarem histórias diferentes:
       - TÍTULO: a anotação do passo (a primeira frase dela); sem anotação, a
         primeira frase da fala daquele passo, limpa das muletas;
       - DETALHE: o que a pessoa escreveu em "O que foi feito"; se ela não
         escreveu, o resto da anotação e o resto da fala.
     Nada é gravado aqui: é calculado na hora, então editar a anotação ou
     colar a transcrição muda o documento sem deixar nada velho para trás. */
  function partirFrase(txt){
    const s0 = String(txt || '').replace(/\s+/g, ' ').trim();
    if (!s0) return ['', ''];
    const m = s0.match(/^(.{8,200}?[.!?…])\s+(\S.*)$/);
    if (m) return [m[1].trim(), m[2].trim()];
    if (s0.length <= 160) return [s0, ''];
    const corte = s0.slice(0, 140).replace(/\s\S*$/, '');
    return [corte + '…', s0.slice(corte.length).trim()];
  }
  function falaLimpaDoFrame(kept, i, cues, dur){
    if (!cues || !cues.length) return '';
    try { return limparFala(falaDoFrame(kept, i, cues, dur), ($('lang') && $('lang').value) || LANG) || ''; } catch (e) { return ''; }
  }
  function textosDoPasso(kept, cues, dur){
    return kept.map((f, i) => {
      const fala = falaLimpaDoFrame(kept, i, cues, dur);
      const nota = (f.nota || '').trim();
      /* A frase tirada do meio da fala começa minúscula ("abri a lista…"):
         o que vem da FALA começa com maiúscula. O que a pessoa digitou fica
         exatamente como foi digitado. */
      const mai = x => x ? x.charAt(0).toLocaleUpperCase() + x.slice(1) : x;
      let titulo, auto;
      if (nota) { const [a, b] = partirFrase(nota); titulo = a; auto = [b, mai(fala)].filter(Boolean).join(' '); }
      else { const [a, b] = partirFrase(fala); titulo = mai(a); auto = mai(b); }
      const detalhe = typeof f.detalhe === 'string' ? f.detalhe.trim() : auto;
      return { titulo, detalhe, detalheAuto: auto };
    });
  }
  window.__textosDoPasso = () => { const k = frames.filter(f => f.keep); return textosDoPasso(k, cuesLidas(), duracaoTotal()); };

  /* ================= zip só com as figuras ================= */
  $('zip').onclick = async () => {
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    $('zip').disabled = true; emUso.add('zip');
    $('pdfStatus').textContent = t('pkgBuilding');
    trabalhando(true, 'saida');
    // sem ceder a vez, o navegador não chega a pintar a mensagem antes de
    // congelar no trabalho síncrono — que com 400 frames leva segundos
    await new Promise(r => setTimeout(r, 40));
    try {
      await aplicarTarjas(kept); await calcularHashes(kept);
      /* Os arquivos são preparados ANTES de os nomes serem escritos, e não por
         organização: é `paraArquivo` que DECIDE o formato de cada quadro, e o
         nome carrega a extensão. Nomear primeiro seria anunciar uma extensão
         antes de saber qual. O trabalho não é extra — `dados()` faria a mesma
         codificação logo em seguida, e ela fica guardada no próprio quadro. */
      for (const f of kept) await paraArquivo(telaDe(f));
      const ev = evDados();
      const entradas = kept.map((f, i) => ({
        // ordem primeiro para o gerenciador de arquivos ordenar certo,
        // instante depois para saber de onde a imagem veio
        nome: nomeNoPacote(f, i),
        dados: () => bytesDoArquivo(telaDe(f))
      }));
      /* Um índice de texto junto das imagens: sem ele, um zip de evidência é
         uma pasta de JPEGs sem passo, sem hora e sem a anotação — exatamente o
         que a pessoa estava tentando não entregar. Só entra quando há o que
         contar, para não encher o pacote de quem só queria as figuras. */
      if (ev.algum || kept.some(f => f.nota || f.hash)) {
        /* O índice do .zip é o único documento do pacote que alguém lê antes
           de abrir as imagens — e ele saía sem dizer de quem era. */
        const mz = marcaDoDoc();
        const linhas = []
          .concat(mz.classificacao ? [mz.classificacao.toUpperCase(), ''] : [])
          .concat(mz.temCliente && mz.nome ? [mz.nome, ''] : [])
          .concat(ev.linhasCompletas.map(([k, v]) => k + ': ' + v))
          .concat(linhaEmissor(mz).concat(linhaErros(mz)).map(([k, v]) => k + ': ' + v))
          .concat(ev.algum || mz.temCliente ? [''] : []);
        const RP = reguaDePassos();
        kept.forEach((f, i) => {
          const hora = horaDe(f.t);
          /* LARGURA FIXA: cinco colunas SEMPRE, mesmo vazias.
             O `.filter(Boolean)` que estava aqui apagava a coluna vazia — e a
             leitura, do outro lado, pegava a ÚLTIMA coluna como anotação. Sem
             hora de relógio e sem anotação, a última virava o tempo decorrido;
             COM hora e sem anotação, virava a hora do relógio. Quer dizer:
             reabrir o próprio pacote escrevia "2026-08-23 14:05:11" na anotação
             de todo quadro que a pessoa não anotou — e a anotação é o TÍTULO DO
             PASSO no documento.

             E a anotação vai numa linha só: `\n` e `\t` dentro dela partiam a
             linha do TSV, e a segunda metade do texto sumia na reabertura. */
          const nota1 = (f.nota || '').replace(/[\t\r\n]+/g, ' ').trim();
          linhas.push([nomeNoPacote(f, i),
                       passoN(RP.num(f)) + (RP.telas(f) > 1 ? ' (' + (RP.ordem(f)+1) + '/' + RP.telas(f) + ')' : ''),
                       fmt(f.t), hora, nota1].join('\t'));
          if (f.hash) linhas.push('\t' + t('pHash') + ': ' + f.hash);
          if (f.clipe) linhas.push('\t' + t('lenteClipe') + ': ' + nomeDoClipe(f, i + 1) +
                                   '  (' + t('lenteClipeNota', fmt(f.clipe.em), String(Math.round(f.clipe.seg))) + ')');
        });
        entradas.unshift({ nome: 'indice.txt', dados: bytesDe(linhas.join('\r\n') + '\r\n') });
      }
      /* ---- a legenda viaja no .zip ----

         Os três botões de baixar .vtt/.srt/.txt soltos saíram da tela: eram
         mais três arquivos numa ferramenta que já entrega quinze, e transcrever
         não é o que ela faz — ela transforma gravação em documento.

         Mas tirar o botão não pode tirar o FORMATO: a home anuncia VTT e SRT
         entre as saídas, e um site que promete um formato que o produto não
         produz é o mesmo defeito do `revoke` que não revogava. (Eu tinha
         escrito num comentário que o .zip já os levava. Não levava. O
         `vitrine.mjs` — que confere ficha por ficha da home contra a ferramenta
         — pegou.)

         Então eles entram aqui, no pacote que já se baixa de qualquer jeito:
         um arquivo a menos para a pessoa e um formato a mais dentro dele. */
      const legenda = ($('tr').value || '').trim();
      if (legenda) {
        entradas.push({ nome: 'legenda.vtt', dados: bytesDe(montarLegenda('vtt')) });
        entradas.push({ nome: 'legenda.srt', dados: bytesDe(montarLegenda('srt')) });
      }
      /* Os clipes viajam junto. Sem isto, o vídeo do momento existiria só
         enquanto a aba estivesse aberta — e a sessão de pesquisa termina com a
         aba fechada. Duas marcas na mesma janela compartilham o arquivo, e ele
         entra uma vez só. */
      const jaFoi = new Set();
      for (const [i, f] of kept.entries()) {
        if (!f.clipe || jaFoi.has(f.clipe.url)) continue;
        jaFoi.add(f.clipe.url);
        const buf = new Uint8Array(await f.clipe.blob.arrayBuffer());
        entradas.push({ nome: nomeDoClipe(f, i + 1), dados: buf });
      }
      baixarBlob(await zipar(entradas), 'frames-' + nomeBase() + '.zip');
      documentoSaiu('zip');
      $('pdfStatus').innerHTML = `<span class="ok">${t('zipDone', kept.length)}</span>`;
    } catch (e) {
      $('pdfStatus').innerHTML = `<span class="err">${t('pkgErr', (e && e.message) || e)}</span>`;
    } finally { trabalhando(false, 'saida'); emUso.delete('zip'); $('zip').disabled = false; }
  };

  /* ================= HTML, Markdown e CSV =================
     Três saídas que o PDF não substitui. O HTML autocontido é o melhor formato
     para mandar por chat interno: um arquivo, abre em qualquer coisa, imprime
     bem e não depende de leitor nenhum. O Markdown existe porque documentação
     de processo termina numa wiki, não num PDF. O CSV, porque quem controla
     teste em planilha anexa o CSV nela.

     As três respeitam as mesmas regras dos modelos de saída: numeração de
     passo, hora de relógio quando há, anotação, fala do trecho — e a imagem
     JÁ TARJADA, porque `telaDe` é a única porta por onde imagem sai daqui. */
  const esc = t => String(t == null ? '' : t)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  /* ================= capítulos: vários casos numa gravação =================

     Quem testa, testa uma tarde inteira; quem pesquisa, dá quatro tarefas ao
     mesmo participante. Hoje a saída é uma gravação por caso — ou seja, parar,
     escolher a tela outra vez, e recomeçar, três vezes por tarde. O capítulo é
     a alternativa: uma captura só, cortada depois.

     O corte mora no QUADRO e não numa lista à parte de propósito. Uma lista com
     tempos de início seria uma segunda verdade para manter sincronizada com a
     revisão — descartar um quadro moveria a fronteira sem ninguém mandar. Preso
     ao quadro, o capítulo acompanha reordenar, descartar e duplicar de graça.

     E o fim de um capítulo é o começo do seguinte, nunca o último quadro dele:
     o tempo entre o último clique de uma tarefa e o primeiro da próxima é tempo
     gasto NAQUELA tarefa — é onde a pessoa ficou procurando. */
  function capitulos(){
    const kept = frames.filter(f => f.keep);
    const dur = duracaoTotal();
    const caps = [];
    kept.forEach((f, i) => {
      const nome = (f.cap || '').trim();
      if (!nome) return;
      caps.push({ nome, de: i, ini: f.t, ate: kept.length - 1, fim: dur });
    });
    caps.forEach((c, k) => {
      const prox = caps[k + 1];
      if (prox) { c.ate = prox.de - 1; c.fim = prox.ini; }
    });
    return caps;
  }

  async function linhasDoDoc(){
    const kept = frames.filter(f => f.keep);
    const { cues } = parseTranscript($('tr').value);
    const dur = duracaoTotal();
    const caps = capitulos();
    const doQuadro = i => {
      for (let k = caps.length - 1; k >= 0; k--) if (i >= caps[k].de) return caps[k];
      return null;
    };
    /* O HTML e o Markdown embutem a imagem no próprio arquivo, então aqui ela
       precisa virar data URL — em JPEG, pela mesma porta de todo o resto. Uma de
       cada vez: 300 quadros decodificando ao mesmo tempo é o pico que se está
       tentando não ter. */
    const imagens = [];
    for (const f of kept) imagens.push(await dataUrlDoArquivo(telaDe(f)));
    /* O NÚMERO DO PASSO SAI DAQUI, e daqui saem o HTML, o Markdown e a
       planilha. É o ponto único em que "qual é o passo desta tela" é
       respondido para os três — e é por isso que eles não podem se
       contradizer, que era o risco de agrupar num formato e não nos outros:
       uma evidência em que o PDF diz "Passo 3" e o CSV diz "Passo 5" para a
       mesma imagem não vale nada. */
    const mapa = new Map(), ordem = new Map(), quantas = new Map();
    listaDePassos().forEach(pp => pp.quadros.forEach((q, k) => {
      mapa.set(q, pp.n); ordem.set(q, k); quantas.set(q, pp.quadros.length);
    }));
    const TXl = textosDoPasso(kept, cues, dur);   // B134
    return kept.map((f, i) => ({
      passo: mapa.get(f) || (i + 1),
      /* `abre` é quem carrega o título; as demais são telas dele. `daOrdem` e
         `deTelas` existem para o documento poder dizer "2 de 3" sem recontar. */
      abre: (ordem.get(f) || 0) === 0,
      daOrdem: (ordem.get(f) || 0) + 1,
      deTelas: quantas.get(f) || 1,
      /* `capitulo` vai em TODA linha, e não só na primeira do capítulo: numa
         planilha, o que se faz com essa coluna é agrupar, e agrupar por uma
         coluna preenchida uma vez a cada dez linhas não funciona. Quem precisa
         saber onde o capítulo começa olha `capAbre`. */
      capitulo: (doQuadro(i) || {}).nome || '',
      capAbre: !!(f.cap || '').trim(),
      tarefa: doQuadro(i) ? fmt(doQuadro(i).fim - doQuadro(i).ini) : '',
      /* A tela anexada não tem instante no vídeo. Mostrar a etiqueta no lugar
         do relógio vale para o HTML, o Markdown e a planilha, pelo mesmo motivo
         que vale para o PDF: uma hora inventada numa evidência é pior que a
         ausência dela. */
      tempo: f.colado ? t('coladoTag') : fmt(f.t),
      hora: f.colado ? '' : horaDe(f.t),
      /* B134: `nota` é o TÍTULO (acima da imagem) e `fala` é o DETALHE (abaixo). */
      nota: TXl[i].titulo,
      tipo: nomeDoTipo(f.tipo),
      fala: TXl[i].detalhe,
      ocr: f.ocr || '',
      hash: f.hash || '',
      img: imagens[i],
      /* O formato VIAJA COM A IMAGEM. O `addImage` recebia `'JPEG'` escrito à
         mão, e com dois formatos possíveis isso seria o PDF jurando JPEG sobre
         bytes de PNG — que o jsPDF aceita e o leitor recusa. */
      imgFmt: formatoDe(telaDe(f)).pdf
    }));
  }

  /* A marca em SVG, num tamanho pedido. Uma função só porque ela aparece duas
     vezes no mesmo arquivo — e porque a versão de 34 px que existia no rodapé
     era pequena demais para ser vista: quem abria o HTML via só texto. */
  const marcaSvg = px => `<svg viewBox="0 0 64 64" width="${px}" height="${px}" aria-hidden="true">
<rect width="64" height="64" rx="15" fill="#3A3F9E"/><rect x="13" y="12" width="38" height="21" rx="3" fill="#fff"/>
<rect x="13" y="39" width="38" height="4.5" rx="2.25" fill="#fff"/><rect x="13" y="47" width="22" height="4.5" rx="2.25" fill="#fff" opacity=".62"/>
<circle cx="48" cy="48" r="9.5" fill="#fff"/><circle cx="48" cy="48" r="7.6" fill="#3A3F9E"/>
<path d="M48 43.6V48l3 2" stroke="#fff" stroke-width="1.9" stroke-linecap="round" fill="none"/></svg>`;

  /* "Passo 3 de 12" conta PASSOS, e não imagens. Com telas agrupadas, contar
     imagens faria o último passo ser o "12 de 40" — um documento que não fecha
     a própria conta. */
  const totalDePassos = linhas => linhas.reduce((n, l) => n + (l.abre ? 1 : 0), 0);

  /* A MESMA CONTA, para os formatos que percorrem os quadros com índice em vez
     de passar pelo `linhasDoDoc` — PDF, Word, PowerPoint, o índice do .zip e a
     lista da revisão. Sem isto cada um voltaria a numerar pela posição na
     lista, e o pacote sairia com o PDF dizendo "Passo 3" e a planilha dizendo
     "Passo 5" para a mesma imagem. Uma evidência que se contradiz entre dois
     arquivos do mesmo .zip é pior do que uma sem numeração. */
  function reguaDePassos(){
    const m = new Map(); const q = new Map(); const o = new Map();
    const ps = listaDePassos();
    ps.forEach(pp => pp.quadros.forEach((f, k) => {
      m.set(f, pp.n); o.set(f, k); q.set(f, pp.quadros.length);
    }));
    return { num: f => m.get(f) || 0, ordem: f => o.get(f) || 0,
             telas: f => q.get(f) || 1, abre: f => (o.get(f) || 0) === 0,
             total: ps.length };
  }

  /* ================= O ÍNDICE, UM SÓ =================

     DOIS DEFEITOS no mesmo lugar, e o segundo é o de sempre.

     1. O índice reimprimia a NARRAÇÃO — a mesma frase que aparece três
        centímetros abaixo, embaixo da imagem. Um índice que repete o corpo não
        indexa nada; ele dobra o documento de tamanho e não ajuda ninguém a
        achar coisa alguma. Quando existe passo com anotação, o índice passa a
        listar SÓ esses: quem escreveu "conferir o valor do frete" escreveu
        exatamente a linha que quer encontrar depois. A narração continua sendo
        a saída quando não há nenhuma anotação — aí ela é tudo o que há.

     2. O PDF tinha uma CÓPIA da conta da fala (`cues.filter(...)`) enquanto o
        Word chamava `falaDoFrame`. Duas verdades para a mesma pergunta: com a
        de-duplicação de fala ligada, os dois documentos do mesmo pacote
        passaram a discordar. Agora os dois leem daqui.

     3. E O TERCEIRO, que veio de produção: o enxugamento não enxugava o texto,
        ENXUGAVA O PASSO. `alvo` filtrava a lista, e o `forEach` saía fora em
        quem não estivesse nela — então bastava UM passo ter nome para todos os
        sem nome desaparecerem do índice.

        O caso real é o primeiro passo. O quadro automático do começo da
        gravação não foi marcado por ninguém: sem roteiro, ele não recebe
        título. Os passos seguintes, marcados no botão, recebem. Resultado
        medido: quatro passos no documento e TRÊS linhas no índice, começando no
        Passo 2. O corpo do documento continuava mostrando o Passo 1 — quer
        dizer, o índice e o documento discordavam sobre quantos passos existem,
        e quem lê um índice para conferir uma evidência conta pelo índice.

        Um índice que omite parte do documento é pior do que índice nenhum:
        índice nenhum manda a pessoa rolar; um índice incompleto responde a
        pergunta errada com cara de certo.

        O conserto separa as duas coisas que estavam grudadas. O que a regra
        queria evitar era a NARRAÇÃO repetida — e é só ela que fica de fora
        agora: havendo títulos de verdade, o passo sem título entra na lista
        com o travessão, e não com a fala que já está três centímetros abaixo.
        Nenhum passo sai da lista, em nenhum caso.

     Os capítulos vêm de graça com isso: com todo passo listado, cada cabeçalho
     de capítulo cai no passo em que o capítulo abre, sem precisar ser adiado
     até o próximo passo que sobreviveu ao filtro. */
  function indiceDoDoc(kept, cues, dur, limite){
    const ps = listaDePassos();
    /* Existe título de verdade em algum passo? É isto, e só isto, que decide se
       a narração pode servir de texto — nunca mais quem entra na lista. */
    const temTitulos = ps.some(p => tituloDoPasso(p));
    const TXi = textosDoPasso(kept, cues, dur);   // B134
    const caps = capitulos();
    const lim = limite || 96;
    const out = [];
    let capPend = null, k = 0;
    ps.forEach(p => {
      const f = p.quadros[0];
      const i = kept.indexOf(f);
      while (k < caps.length && caps[k].de <= i) { capPend = caps[k]; k++; }
      const nota = tituloDoPasso(p);
      /* B134: o índice usa o MESMO título do passo (a primeira frase da
         anotação ou da fala), e não a fala crua cortada. */
      let texto = (TXi[i] && TXi[i].titulo) || nota;
      if (texto.length > lim) texto = texto.slice(0, lim).replace(/\s\S*$/, '') + '…';
      out.push({
        cap: capPend ? capPend.nome : '',
        tarefa: capPend ? fmt(capPend.fim - capPend.ini) : '',
        n: p.n, quadro: f, quando: fmt(f.t), texto: texto || '—'
      });
      capPend = null;
    });
    return out;
  }

  /* O espelho do índice, pelo mesmo motivo do `__quadros`: o que o teste
     precisa afirmar é a LISTA, e conferi-la lendo o PDF comprimido não dá.
     Ele não muda caminho nenhum — chama a mesma função que os dois
     documentos chamam, com os mesmos argumentos. */
  try {
    window.__indice = () => indiceDoDoc(
      frames.filter(f => f.keep), parseTranscript($('tr').value).cues, duracaoTotal());
  } catch (e) {}

  /* ---- A BIBLIOTECA DO PDF, E O QUE FAZER QUANDO ELA NÃO ESTÁ LÁ ----
   *
   * O relato: "algumas vezes o PDF não foi gerado, e acabei utilizando apenas
   * o HTML". O gerador fazia `window.jspdf` direto — e quando a biblioteca não
   * tinha carregado, isso estourava um
   * "Cannot destructure property 'jsPDF' of 'window.jspdf'" que não diz nada a
   * ninguém, dentro de um `try` que virava uma falha genérica.
   *
   * A causa era o endereço: ela vinha do jsdelivr, num `<script>` sem queda. Um
   * proxy corporativo que bloqueie o CDN — rotina no ambiente de quem testa
   * software — derrubava o PDF e só o PDF, porque o HTML não usa biblioteca
   * nenhuma. Agora ela é servida de casa, e o CDN é a queda.
   *
   * E ELA É BUSCADA SÓ QUANDO O PDF É PEDIDO. O `<script>` fixo custava 365KB
   * a TODO mundo que abre a ferramenta, para um formato que boa parte nunca
   * exporta — e transformava um endereço que não responde num erro de página
   * em TODA visita: vinte e quatro réguas acusaram "Unexpected token '<'"
   * quando o servidor delas devolveu HTML no lugar do script. Aqui a
   * biblioteca só existe se alguém apertar Gerar PDF.
   *
   * E se as duas falharem, a frase diz O QUE ACONTECEU e o que fazer: o HTML e
   * o Word saem do mesmo documento e não dependem de nada. Uma exportação que
   * falha sem explicação faz a pessoa achar que perdeu a gravação. */
  let jspdfIndo = null;
  function garantirJsPDF(){
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf);
    if (jspdfIndo) return jspdfIndo;
    jspdfIndo = new Promise((ok, err) => {
      /* OS ENDEREÇOS SÃO INJETADOS PELO BUILD, e não escritos aqui. O pacote
         offline não pode citar endereço nenhum — é a promessa dele, e
         `TETO_CDN_OFFLINE` derruba o build quando alguém a quebra. Lá os dois
         chegam vazios e esta função nem é alcançada: a biblioteca já veio
         embutida, e a primeira linha devolve `window.jspdf`.
         DE CASA PRIMEIRO, CDN DEPOIS: o nosso endereço é o que um proxy
         corporativo não bloqueia; o CDN cobre o deploy incompleto. */
      const enderecos = ['__JSPDFLOCAL__', '__JSPDFCDN__'].filter(Boolean);
      let i = 0;
      const tentar = () => {
        if (i >= enderecos.length) { err(new Error(t('pdfSemLib'))); return; }
        const tag = document.createElement('script');
        tag.src = enderecos[i++];
        tag.onload = () => (window.jspdf && window.jspdf.jsPDF)
          ? ok(window.jspdf) : tentar();
        tag.onerror = () => tentar();
        document.head.appendChild(tag);
      };
      tentar();
    }).catch((e) => { jspdfIndo = null; throw e; });
    return jspdfIndo;
  }

  async function montarHtml(){
    const ev = evDados();
    const tut = ehTutorial();
    const linhas = await linhasDoDoc();
    const totalPassos = totalDePassos(linhas);
    const titulo = tituloDoDoc();
    const mh = marcaDoDoc();
    /* O `mh` subiu para cá porque o `cab` passou a precisar dele: a linha do
       emissor entra na MESMA tabela de identificação das outras, e não como um
       parágrafo solto. Era este o gerador em que a linha faltava. */
    const cab = ev.linhasCompletas.concat(linhaEmissor(mh)).concat(linhaErros(mh)).map(([k, v]) =>
      `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
    /* A banda da marca é uma só, e o que muda é ONDE ela entra: sem marca de
       cliente ela é o cabeçalho do documento, no alto, antes do título; com
       marca de cliente o alto é do cliente, e a nossa desce para depois da
       identificação. O alto do documento diz de quem ele é — e no caso grátis
       ele estava vazio, com a plataforma aparecendo só no rodapé. */
    const temMarcaDoCliente = mh.temCliente;
    const bandaDaMarca = `<div class="abre">${marcaSvg(46)}` +
      `<div><p class="nome"><b>__MARCAA__</b>__MARCAB__</p>` +
      `<p class="dom"><a href="__SITE__">__SITEDOM__</a> &middot; ${esc(t('ftPromo'))}</p></div></div>`;
    const blocos = linhas.map(l => `
  ${l.capAbre ? `<h2 class="cap">${esc(l.capitulo)}${l.tarefa ? ` <small>· ${esc(t('capTempo', l.tarefa))}</small>` : ''}</h2>` : ''}
  <section class="passo${l.abre ? '' : ' segue'}">
    ${l.abre
      ? `<h2>${esc(tut ? passoN(l.passo) + (l.nota ? '  —  ' + l.nota : '')
                        : t('pStep', passoN(l.passo), totalPassos) +
                          (l.nota ? '  —  ' + l.nota : '') + '   ·   ' + l.tempo +
                          (l.hora ? '   ·   ' + l.hora : ''))}` +
        (l.deTelas > 1 ? `<small class="telas"> · ${esc(t('passoTelas', l.deTelas))}</small>` : '') +
        `</h2>`
      /* A tela que continua um passo NÃO repete o cabeçalho. Repetir "Passo 3"
         em três blocos seguidos é o que o agrupamento veio desfazer: o leitor
         acha que são três ações, que é exatamente a mentira que o modelo antigo
         contava. Ela leva só o seu relógio, e a sua anotação se tiver uma —
         que aqui é legenda da imagem, e não título de nada. */
      : `<p class="segueTit">${esc(l.tempo)}${l.hora ? '  ·  ' + esc(l.hora) : ''}` +
        `  ·  ${esc(l.daOrdem + '/' + l.deTelas)}</p>` +
        (l.nota ? `<p class="nota">${esc(l.nota)}</p>` : '')}
    ${l.tipo ? `<p class="tipo">${esc(l.tipo)}</p>` : ''}
    <img src="${l.img}" alt="${esc(passoN(l.passo))}">
    ${l.fala ? `<p class="fala">${esc(l.fala)}</p>` : ''}
    ${l.ocr ? `<p class="ocr"><b>${esc(t('pOcr'))}</b> ${esc(l.ocr)}</p>` : ''}
    ${l.hash ? `<p class="hash">${esc(t('pHash'))}: ${esc(l.hash)}</p>` : ''}
  </section>`).join('');

    return `<!DOCTYPE html>
<html lang="${LANG}"><head><meta charset="utf-8">
<title>${esc(titulo)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
 body{max-width:820px;margin:0 auto;padding:32px 20px 60px;
      font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1f2430}
 h1{font-size:27px;margin:0 0 6px} .arq{color:#666;margin:0 0 22px}
 .cliente{display:flex;align-items:center;gap:11px;padding:0 0 14px;margin:0 0 18px;
   border-bottom:1px solid #e6e8ee}
 .cliente img{height:30px}
 .cliente b{font-size:16px;color:#3c3c3c}
 table.id{border-collapse:collapse;margin:0 0 26px;font-size:14.5px}
 table.id th{text-align:left;padding:5px 16px 5px 0;color:#666;font-weight:500;vertical-align:top}
 table.id td{padding:5px 0;font-weight:600}
 .passo{margin:0 0 34px;padding-top:18px;border-top:1px solid #e6e8ee}
 .passo h2{font-size:16px;margin:0 0 8px}
 /* A tela que CONTINUA um passo não abre bloco novo: sem linha em cima, colada
    na anterior e recuada. É o desenho dizendo "isto ainda é a mesma ação" antes
    de qualquer palavra — que é como alguém lê um documento de evidência: em
    diagonal, procurando onde uma coisa acaba e a outra começa. */
 .passo.segue{border-top:0;padding-top:0;margin:0 0 34px 22px;
   border-left:3px solid #e6e8ee;padding-left:16px}
 .passo h2 .telas{color:#777;font-weight:400;font-size:13.5px}
 .segueTit{margin:0 0 8px;color:#777;font-size:13px}
 .passo img{width:100%;display:block;border-radius:6px;border:1px solid #e6e8ee}
 .nota{margin:0 0 10px;font-size:15.5px}
 .tipo{margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;
   color:#7a4a00;background:#fff4e0;border-radius:99px;padding:3px 10px;display:inline-block}
 .fala{color:#444;font-size:15px;margin:10px 0 0}
 .ocr{color:#777;font-size:13.5px;margin:8px 0 0}
 .hash{color:#999;font:11px ui-monospace,Menlo,monospace;margin:6px 0 0;word-break:break-all}
 /* Bloco de autoria da abertura, o equivalente da capa do PDF. O HTML era o
    único formato em que a plataforma não aparecia com a marca — só texto de
    rodapé, minúsculo, no fim de um documento que a pessoa nem rola até o fim. */
 .abre{display:flex;gap:14px;align-items:center;margin:0 0 30px;padding:16px 18px;
   border:1px solid #e6e8ee;border-radius:10px;background:#f7f8fb}
 .abre .nome{margin:0 0 2px;font-size:21px;font-weight:700;color:#1f2430;letter-spacing:-.2px}
 .abre .nome b{color:#3A3F9E}
 .abre .dom{margin:0;font-size:13.5px;color:#5C6473}
 .abre .dom a{color:#3A3F9E;text-decoration:none}
 .pe{border-top:1px solid #e6e8ee;padding-top:18px;margin-top:38px;display:flex;gap:14px;align-items:flex-start}
 .pe .marca{margin:0 0 4px;font-size:17px;font-weight:650;color:#1f2430}
 .pe .marca b{color:#3A3F9E}
 .pe .marca a{color:#3A3F9E;text-decoration:none;font-weight:500}
 .pe .frase{margin:0;color:#777;font-size:12.5px;line-height:1.5}
 .cls{margin:0 0 14px;font:700 11.5px/1 ui-sans-serif,system-ui;letter-spacing:.09em;
   text-transform:uppercase;color:#B8501F}
 @media print{
   body{max-width:none} .passo{break-inside:avoid}
   /* A classificação em TODA folha impressa. Na tela ela aparece uma vez, no
      alto — quem rola vê a página inteira. No papel, a folha solta tirada do
      meio é justamente a que circula, e ela precisa dizer o que é. */
   .cls{position:fixed;top:6mm;right:8mm;margin:0}
 }
</style></head><body>
${mh.classificacao ? `<p class="cls">${esc(mh.classificacao.toUpperCase())}</p>` : ''}
${temMarcaDoCliente ? `<div class="cliente">` +
  (marcaCliente.img ? `<img src="${marcaCliente.img.url}" alt="">` : '') +
  (marcaCliente.nome ? `<b>${esc(marcaCliente.nome)}</b>` : '') + `</div>` : ''}
${temMarcaDoCliente ? '' : bandaDaMarca}
<h1>${esc(titulo)}</h1>
${subtituloDoDoc() ? `<p class="arq">${esc(subtituloDoDoc())}</p>` : ''}
${cab ? `<table class="id">${cab}</table>` : ''}
<p class="arq">${esc(t('pNote'))}${ev.horaVisivel ? ' ' + esc(t('pNoteRel')) : ''}</p>
${temMarcaDoCliente ? bandaDaMarca : ''}
${blocos}
<footer class="pe">
${marcaSvg(46)}
<div><p class="marca"><b>__MARCAA__</b>__MARCAB__ &middot; <a href="__SITE__">__SITEDOM__</a></p>
<p class="frase">${esc(t('ftPromo'))}</p>
<p class="frase">${esc(t('ftCapa'))}</p></div>
</footer>
</body></html>`;
  }

  async function montarMd(){
    const ev = evDados();
    const tut = ehTutorial();
    const linhas = await linhasDoDoc();
    const out = [];
    /* A marca do cliente ANTES do título, como nos outros formatos: o documento
       diz de quem ele é antes de dizer o que ele é. O Markdown não tem imagem
       embutida que preste, então entra o nome — que é o que sobrevive quando
       alguém cola isto numa wiki. */
    const mk = marcaDoDoc();
    if (mk.classificacao) out.push('**' + mk.classificacao.toUpperCase() + '**', '');
    if (mk.temCliente && mk.nome) out.push('**' + mk.nome + '**', '');
    out.push('# ' + tituloDoDoc(), '');
    if (subtituloDoDoc()) out.push('_' + subtituloDoDoc() + '_', '');
    linhaEmissor(mk).concat(linhaErros(mk)).forEach(([k, v]) => out.push('_' + k + ': ' + v + '_', ''));
    ev.linhasCompletas.forEach(([k, v]) => out.push('- **' + k + ':** ' + v));
    if (ev.linhasCompletas.length) out.push('');
    linhas.forEach(l => {
      /* O capítulo é um nível ACIMA do passo: "## Tarefa 2 — pagar" e os passos
         abaixo dele. Sair como mais um passo faria a tarefa parecer uma etapa
         da tarefa anterior, que é exatamente a confusão que o capítulo existe
         para desfazer. */
      if (l.capAbre) {
        out.push('## ' + l.capitulo + (l.tarefa ? '  ·  ' + t('capTempo', l.tarefa) : ''));
        out.push('');
      }
      out.push((l.capAbre || l.capitulo ? '### ' : '## ') + (tut
        ? passoN(l.passo) + (l.nota ? ' — ' + l.nota : '')
        : t('pStep', passoN(l.passo), totalDePassos(linhas)) + (l.nota ? ' — ' + l.nota : '')
          + ' · ' + l.tempo + (l.hora ? ' · ' + l.hora : '')
          + (l.deTelas > 1 ? ' · ' + t('passoTelas', l.deTelas) : '')));
      out.push('');
      if (l.tipo) { out.push('**' + l.tipo + '**'); out.push(''); }
      /* A imagem vai embutida em base64 no próprio Markdown: um arquivo só, que
         é o ponto de colar numa wiki sem ter que subir anexo separado. */
      out.push('![' + passoN(l.passo) + '](' + l.img + ')');
      out.push('');
      if (l.fala) { out.push('> ' + l.fala); out.push(''); }
      if (l.ocr)  { out.push('`' + t('pOcr') + '` ' + l.ocr); out.push(''); }
      if (l.hash) { out.push('`' + t('pHash') + ': ' + l.hash + '`'); out.push(''); }
    });
    out.push('---', '',
             '**__MARCA__** — <__SITE__>', '',
             t('ftPromo'), '', t('ftCapa'));
    return out.join('\n');
  }

  /* CSV com ponto e vírgula e BOM: é o que o Excel em português abre em colunas
     sem passar pelo assistente de importação. */
  async function montarCsv(){
    /* A coluna do tipo só existe onde ela significa alguma coisa: numa planilha
       de evidência, uma coluna vazia chamada "Tipo do momento" faz o auditor
       perguntar o que deveria estar ali. */
    const ux = $('modelo').value === 'usabilidade';
    /* As duas colunas do capítulo só existem quando há capítulo. Uma planilha
       de evidência de um caso só não precisa de uma coluna repetindo o mesmo
       nome em todas as linhas, nem de um "tempo da tarefa" que é a duração da
       gravação inteira. */
    const temCap = capitulos().length > 0;
    const cabec = [t('csvPasso'), t('pWhen'), t('pRelogio')]
      .concat(temCap ? [t('capCol'), t('capTempoCol')] : [])
      .concat(ux ? [t('uxTipo')] : [])
      .concat([t('colTitulo'), t('colDetalhe'), t('pOcr'), t('pHash')]);
    const campos = ['passo','tempo','hora']
      .concat(temCap ? ['capitulo','tarefa'] : [])
      .concat(ux ? ['tipo'] : [])
      .concat(['nota','fala','ocr','hash']);
    /* GUARDA DE FÓRMULA. Uma célula que começa com `=`, `+`, `-` ou `@` é
       EXECUTADA ao abrir a planilha — o Excel e o LibreOffice fazem isso desde
       sempre. Numa evidência de teste isso é duas coisas ao mesmo tempo:
       a anotação "=1+1 não bateu" chega ao auditor como o número 2, quer dizer,
       a prova mente; e uma anotação hostil vira execução na máquina de quem
       abre.
       A aspa simples na frente é o que a própria planilha entende por "isto é
       texto": ela não aparece na célula, e o conteúdo volta a ser o que a
       pessoa escreveu. */
    const semFormula = (s) => /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    const cel = v => '"' + semFormula(String(v == null ? '' : v)).replace(/"/g, '""') + '"';
    const linhas = [cabec.map(cel).join(';')];
    (await linhasDoDoc()).forEach(l => linhas.push(campos.map(c => cel(l[c])).join(';')));
    return '\ufeff' + linhas.join('\r\n') + '\r\n';
  }

  /* B108 — O CASO DE TESTE. Uma linha por PASSO (não por tela), nas colunas
     que Cloud ALM, Jira/Xray e as planilhas de QA importam: ação, resultado
     esperado (do roteiro), resultado obtido (as anotações das outras telas do
     passo) e status. O status só diz "Falhou" onde a pessoa marcou erro; a
     sugestão de erro não confirmada vira "A conferir"; o resto, "Passou". */
  async function montarCasoCsv(){
    const esp = esperadosDoRoteiro($('roteiroTxt') ? $('roteiroTxt').value : '');
    const norm = x => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const semFormula = (x) => /^[=+\-@\t\r]/.test(x) ? "'" + x : x;
    const cel = v => '"' + semFormula(String(v == null ? '' : v)).replace(/"/g, '""') + '"';
    const linhas = [[t('casoPasso'), t('casoAcao'), t('casoEsperado'), t('casoObtido'), t('casoStatus'), t('casoTelas'), t('pRelogio')].map(cel).join(';')];
    /* B134: Ação = o título do passo; Resultado obtido = o detalhe (o que foi feito). */
    const keptC = frames.filter(f => f.keep), TXc = textosDoPasso(keptC, cuesLidas(), duracaoTotal());
    const tx = q => TXc[keptC.indexOf(q)] || { titulo: (q.nota || '').trim(), detalhe: '' };
    listaDePassos().forEach(pp => {
      const q0 = pp.quadros[0];
      const acao = tx(q0).titulo;
      const daTela = q => [tx(q).titulo, tx(q).detalhe].filter(Boolean).join(' — ');
      const outras = pp.quadros.slice(1).map(daTela).filter(Boolean);
      const erro = pp.quadros.find(q => q.tipo === 'defeito');
      const obtido = [tx(q0).detalhe].concat(erro && erro !== q0 ? [daTela(erro)].concat(outras.filter(x => x !== daTela(erro))) : outras).filter(Boolean);
      const status = erro ? t('casoFalhou') : pp.quadros.some(q => q.sugErro) ? t('casoConferir') : t('casoPassou');
      linhas.push([pp.n, acao, esp.get(norm(acao)) || '', obtido.join(' / '), status, pp.quadros.length,
                   q0.colado ? '' : horaDe(q0.t)].map(cel).join(';'));
    });
    return '\ufeff' + linhas.join('\r\n') + '\r\n';
  }
  window.__casoCsv = montarCasoCsv;

  async function baixarTexto(gerar, ext, tipo){
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    $('pdfStatus').textContent = t('pkgBuilding');
    trabalhando(true, 'saida');
    await new Promise(r => setTimeout(r, 40));
    try {
      await aplicarTarjas(kept);
      await calcularHashes(kept);
      const txt = await gerar();
      baixarBlob(new Blob([txt], { type: tipo + ';charset=utf-8' }), nomeArquivo() + '.' + ext);
      documentoSaiu(ext);
      $('pdfStatus').innerHTML = `<span class="ok">${t('saiuArq', ext.toUpperCase(), kept.length)}</span>`;
    } catch (e) {
      $('pdfStatus').innerHTML = `<span class="err">${t('pkgErr', (e && e.message) || e)}</span>`;
    } finally {
      /* Sem este `finally` o aviso de "não feche esta aba" ficaria aceso para
         sempre quando a geração falhasse — e um aguarde preso é pior que nenhum,
         porque ele afirma que ainda há trabalho onde já não há. */
      trabalhando(false, 'saida');
    }
  }

  $('html').onclick = () => baixarTexto(montarHtml, 'html', 'text/html');
  $('md').onclick   = () => baixarTexto(montarMd,   'md',   'text/markdown');
  $('csv').onclick  = () => baixarTexto(montarCsv,  'csv',  'text/csv');
  $('casoCsv').onclick = () => baixarTexto(montarCasoCsv, 'caso.csv', 'text/csv');

  /* ================= documento do Word ================= */
  const xmlEsc = s => String(s == null ? '' : s)
    // além dos controles, U+FFFE e U+FFFF são proibidos em XML: aparecem quando
    // alguém cola texto de um arquivo UTF-16 lido com o endianness trocado
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  /* ---- marca no rodapé ----
     A logo do rodapé do Word vai embutida como PNG de 48 px (1,4 KB). No PDF
     ela é desenhada com primitivas, sem imagem nenhuma: o mesmo traço, com
     custo zero de arquivo. */
  const MARCA_PNG = 'iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAFSklEQVR42u2ZS2xUVRjHv++cc+/cOzPQxxREaGlpEaREUVyJYGOLD5QERW2ICTFBZeXCBYkaEo0vfESjblyoMUYEN7gEKoRHy8NEI8S2VGihFIpIW4ZHO8zMnXvO+VzcsRLs3JnOTIsLTu5qcmbO737zPf7fd5CIAAAAiICAGGLSkW0H+ve3ne3piQ4OxaRUULzFGE6rCNXVRpYtrWpYVlVSYgGA1sQYehvQAyICRACA7TtPbv3hj7PnhhFRa0lUTJr0kcgZEwBQUWE1Pz1/TfNCANBEDDEN5NEkEu6mDw+3HRrUyiFy01YjnAAgAvB+Vghh331XyRsbH6iIBD07odYEQI6jNry+p7MzptSIZ0OY+IVInHOAYFWV9fkny8vLLCJgRISIb29q7eyMAY1oTZNDAwBEKKUGutbfn3ht4x6tPSdj2LLr1KGfLxHFXDlJKNcvqYgo3nMquXlrO2PIHEd99fVvpB2tbgKNt7TWWiY2b+m4eDHO2g6eGYy6WruabhoQEWqSriu27zwpdu/pZciUn+vhaJIo+OCMDoqIAHLvvl7R0x1VygUYDcUb85jjqETCLQpQICBsW4zJpDUBuL19V8VQNE4EmWjicbempnR54xzT4ICF2Aa0ooOHz3Z0DobDZiY7aa1xScM3GWwIqZSurJz65RdPVESCRbFQIiFffmXH7+0Dtm1kYhKZiw6Lx50Vj9ZVRIKplOK8UDdSimxbrH5ywS+/ng8GjUzbhG8mBcaQiDhHzlkxfBoQEdHv3bIf4//9cdaKHOQA/M/WLaBbQLeAbj7QJKsS4Y/i5VWlCKBQLqU059xL/flYiIgsW+zb35dMStPknGOBj2lyAGjZddIwmA9SxmrvyY9YLHXf4ttXPj7PMNJtU95VTCna19q3v7XPR35kAUpLooSbSimEwisaCcFCIdO/qxHZ5DcFbSMcMoslYVW2VkJkLfVak+sWp6FmjHGO+VsIET1pVlpqZxLduVsHAGOxVDIpAwHhE2jCR7tIqSIR+/13Gmtry4AAC9PUADAweG3jm3v7+q6YZkYmPwkbiyXXv7j4nkUzlNKFK0al6I65gXXP37vh1d2WJZQafx4yDH6iOwoAxdCv4KnyY11DQviZ2i/sETGZlE2Nc+bPi5AmzKVdJCAgBLyh5BABQ+w/N7yjpUcIlifQaG50Ugpzqx2IwBlqGsP/CYAzDIfN/MMeEVxXh0LG9OkhoiwxRun9KpGQpskzuGwBecirqeGw8ezq+um3hZSkXKKMiLbv7DnWNeQTR1mAEMee2yFi0pEND1bX10+7fDlp2phLbFsB/nBT3fETUcpXtYjyUvvSFRdA3oBFBILjhQuxVEqFQkaOySZg8j/PDytFnLM8mBhDUVtXfvVoVGn1X+MHArzr+MXNW9pnzZwiVfbxJzJMJuWRo39xjuOlYQwRxcyZQfFQQ82Ro5cyvbFpsGNdQ+0dA7nXDcviecyTiAhRNCytxpERZ83abcPDmkiOWfayNeNjTnrG3WIjcs7x+29XsXDYXPvcIsYsluFYb+yV+5NPEmfIefCpVfMqZ01lWlPzMwsXLLCBBQUv/pg8F+8hsGbMYOtfWEz0Ty17763GqkoLMCg4Ik5Sn4EIQiBioKxcfPBuo20bBMS8NqC8zP7s46b6O6cgCwNwbzI0kSiECESIGJ49O/zpR0011aVaE0NMx6d396GU/m5Lx7Yfu0dikkhp7U7Y3yQQRcCClSvmvrRuUTBojl4I/ZswRj8aGIy1/HS69cCZ3tNXpHSL2ygighBidlXJkvsrH3ukrqa6BK67CgKAvwGTT81xF+3kAwAAAABJRU5ErkJggg==';
  const SITE_DOM = '__SITEDOM__';

  const EMU_POL = 914400;
  const LARG_MAX_EMU = Math.round(6.1 * EMU_POL);   // cabe na página A4 com as margens abaixo
  /* Sem teto de altura, um vídeo em retrato (celular, tela vertical) gera uma
     imagem de quase 11 polegadas: estoura a área útil de 9,7, empurra a legenda
     para outra página e corta a figura na margem. O PDF já limitava; aqui
     também. */
  const ALT_MAX_EMU = Math.round(7.2 * EMU_POL);

  function medidaImagem(img){
    let cx = LARG_MAX_EMU, cy = Math.round(cx * (img.h / img.w));
    if (cy > ALT_MAX_EMU) { cy = ALT_MAX_EMU; cx = Math.round(cy * (img.w / img.h)); }
    return { cx, cy };
  }

  /* Um parágrafo de texto. `op` aceita negrito, tamanho em meios-pontos,
     cor, espaço antes/depois e alinhamento. */
  function par(texto, op){
    op = op || {};
    /* A ordem aqui não é estética: EG_RPrBase do ECMA-376 é uma sequence, e
       w:color vem ANTES de w:sz. Fora de ordem, o LibreOffice tolera mas o
       Word recusa o arquivo inteiro com "problemas com o conteúdo". */
    const rpr = '<w:rPr>' +
      (op.b ? '<w:b/>' : '') +
      (op.i ? '<w:i/>' : '') +
      (op.cor ? `<w:color w:val="${op.cor}"/>` : '') +
      (op.sz ? `<w:sz w:val="${op.sz}"/><w:szCs w:val="${op.sz}"/>` : '') +
      '</w:rPr>';
    const ppr = '<w:pPr>' +
      `<w:spacing w:before="${op.antes || 0}" w:after="${op.depois == null ? 120 : op.depois}"/>` +
      (op.ind ? `<w:ind w:left="${op.ind}"/>` : '') +
      rpr + '</w:pPr>';
    const txt = xmlEsc(texto);
    return `<w:p>${ppr}<w:r>${rpr}<w:t xml:space="preserve">${txt}</w:t></w:r></w:p>`;
  }

  function parImagem(rid, cx, cy, n){
    return '<w:p><w:pPr><w:spacing w:before="60" w:after="60"/></w:pPr>' +
           parImagemBruta(rid, cx, cy, n, 'frame ' + n) + '</w:p>';
  }

  /* Só a run com a imagem, sem parágrafo em volta: o rodapé precisa dela no
     meio de uma linha com texto e tabulação. */
  function parImagemBruta(rid, cx, cy, n, nome){
    return '<w:r><w:drawing>' +
      `<wp:inline distT="0" distB="0" distL="0" distR="0">` +
      `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>` +
      `<wp:docPr id="${n}" name="${xmlEsc(nome)}"/>` +
      '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      `<pic:nvPicPr><pic:cNvPr id="${n}" name="${xmlEsc(nome)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
      '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }

  /* ================= PowerPoint =================

     Paridade, e a palavra é essa: ClickLearn, FlowShare e Folge exportam PPT e
     nós não. Ninguém troca de ferramenta por causa disto — mas gente deixa de
     escolher a nossa por falta dele, e treinamento de key user no Brasil é dado
     a partir de um deck que o instrutor quer editar.

     Montado à mão em OOXML, como o `.docx` já é. Uma biblioteca a mais custaria
     ~100 KB no primeiro carregamento de todo mundo — inclusive de quem nunca
     vai gerar um slide — e este arquivo é o produto inteiro.

     O desenho é deliberadamente pobre: um slide de capa e um slide por passo,
     com a imagem grande e o texto embaixo. Um deck bonito é trabalho do
     instrutor; o nosso é ele não ter que colar quarenta prints. */
  const EMU = 9525;                       // 1 px em EMU, a unidade do OOXML
  const SL_W = 12192000, SL_H = 6858000;  // 16:9 widescreen

  function pptEsc(x){
    return String(x == null ? '' : x)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function pptCaixa(id, nome, x, y, cx, cy, linhas, opc){
    const o = opc || {};
    const corpo = linhas.map(l => {
      const txt = typeof l === 'string' ? l : l.t;
      const est = typeof l === 'string' ? {} : l;
      return `<a:p><a:pPr algn="${est.algn || 'l'}"/><a:r><a:rPr lang="${LANG_OFFICE[LANG] || 'pt-BR'}" sz="${est.sz || 1400}"` +
             `${est.b ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${est.cor || '1F2430'}"/>` +
             `</a:solidFill><a:latin typeface="Aptos"/></a:rPr><a:t>${pptEsc(txt)}</a:t></a:r></a:p>`;
    }).join('');
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${pptEsc(nome)}"/>` +
      `<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
      `<p:txBody><a:bodyPr wrap="square" anchor="${o.anchor || 't'}"><a:normAutofit/></a:bodyPr>` +
      `<a:lstStyle/>${corpo}</p:txBody></p:sp>`;
  }

  function pptImagem(id, rid, x, y, cx, cy){
    return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="img${id}"/>` +
      `<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
      `<p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
      `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  }

  const pptSlide = interno =>
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
${interno}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

  function montarPptx(){
    const kept = frames.filter(f => f.keep);
    const { cues } = parseTranscript($('tr').value);
    const dur = duracaoTotal();
    const ev = evDados();
    const tut = ehTutorial();
    const titulo = tituloDoDoc();

    const slides = [], relsSlide = [], midias = [];
    const M = 640080;   // margem, ~0,7 cm

    // ---- capa
    /* A MARCA DO CLIENTE FALTAVA AQUI. O PowerPoint é o formato que mais
       circula em apresentação de resultado — e era justamente ele que saía sem
       dizer de quem o documento é. Agora ele segue a mesma regra dos outros:
       classificação no alto, cliente acima do título, a nossa no rodapé. */
    const mp = marcaDoDoc();
    const capaTopo = [];
    if (mp.classificacao)
      capaTopo.push({ t: mp.classificacao.toUpperCase(), sz: 1100, b: true, cor: 'B8501F' });
    if (mp.temCliente && mp.nome)
      capaTopo.push({ t: mp.nome, sz: 1800, b: true, cor: '1F2430' });
    const capa = [
      capaTopo.length ? pptCaixa(4, 'cli', M, 900000, SL_W - M * 2, 900000, capaTopo) : '',
      pptCaixa(2, 'titulo', M, 2000000, SL_W - M * 2, 1200000,
               [{ t: titulo, sz: 3600, b: true }]),
      pptCaixa(3, 'sub', M, 3300000, SL_W - M * 2, 1800000,
        ev.linhas.map(([k, v]) => ({ t: k + ': ' + v, sz: 1400, cor: '5C6473' }))
          .concat(linhaEmissor(mp).concat(linhaErros(mp)).map(([k, v]) => ({ t: k + ': ' + v, sz: 1300, cor: '5C6473' })))
          .concat([{ t: '__MARCA__ · __SITEDOM__', sz: 1200, cor: '3A3F9E' }]))
    ].join('');
    slides.push(pptSlide(capa));
    relsSlide.push('');

    /* ---- UM SLIDE POR PASSO, e não um slide por tela.

       O defeito, visto num deck real: 119 quadros viraram 120 slides de uma
       imagem cada, e quem apresenta passa vinte minutos clicando em "próximo"
       para mostrar a MESMA tarefa vista de quatro ângulos. Um passo é uma
       unidade de sentido — as telas dele pertencem ao mesmo slide, lado a lado,
       porque é assim que quem assiste entende que são a mesma coisa.

       Acima de QUATRO telas o passo continua num slide seguinte: seis imagens
       num 16:9 ficam do tamanho de um selo, e uma evidência ilegível não é
       evidência. O slide de continuação repete o título com "(cont.)", para
       ninguém achar que virou outro passo. */
    const RP = reguaDePassos();
    const idxDe = new Map(); kept.forEach((f, i) => idxDe.set(f, i));
    const TXpp = textosDoPasso(kept, cues, dur);   // B134
    const POR_SLIDE = 4;
    let nImg = 0;

    listaDePassos().forEach(passo => {
      const tit = tituloDoPasso(passo);
      const blocos = [];
      for (let k = 0; k < passo.quadros.length; k += POR_SLIDE)
        blocos.push(passo.quadros.slice(k, k + POR_SLIDE));

      blocos.forEach((grupo, bi) => {
        const rels = [];
        const cabec = (tit ? passoN(passo.n) + '  —  ' + tit : passoN(passo.n)) +
          (passo.quadros.length > 1 ? '  ·  ' + t('pptTelas', passo.quadros.length) : '') +
          (bi ? '  ·  ' + t('pptCont') : '') +
          (bi === 0 && !tut
            ? (querHora() && horaDe(passo.quadros[0].t)
                ? '   ·   ' + horaDe(passo.quadros[0].t)
                : '   ·   ' + fmt(passo.quadros[0].t))
            : '') +
          /* O selo do PASSO, e não da tela: um slide mostra até quatro telas do
             mesmo passo, e o cabeçalho é do slide. Se qualquer uma delas foi
             marcada, o passo carrega a marca — quem procura o erro procura no
             cabeçalho, e abrir quatro slides para achar qual é o trabalho que
             a marca existe para poupar. */
          seloDoTipo(grupo.find(f => f.tipo));

        /* A grade: uma coluna para uma tela, duas colunas daí em diante. Cada
           imagem cabe na célula com a PRÓPRIA proporção — a régua é por
           imagem, nunca a da primeira aplicada às demais. Foi esse atalho que
           deformou o PDF. */
        const n = grupo.length;
        const cols = n <= 1 ? 1 : 2, linhas = Math.ceil(n / cols);
        const areaW = SL_W - M * 2;
        const topo = 950000, fundo = 1150000;
        const areaH = SL_H - topo - fundo;
        const gap = 180000;
        const temLegenda = grupo.some(f => !RP.abre(f) && f.nota);
        const legH = temLegenda ? 260000 : 0;
        const cellW = Math.floor((areaW - gap * (cols - 1)) / cols);
        const cellH = Math.floor((areaH - gap * (linhas - 1)) / linhas) - legH;

        let corpo = '';
        grupo.forEach((f, j) => {
          nImg++;
          const rid = 'rId' + (9 + j);
          const nome = 'img' + String(nImg).padStart(4, '0') + '.' + extDe(telaDe(f));
          midias.push({ nome: 'ppt/media/' + nome, dados: () => bytesDoArquivo(telaDe(f)) });
          rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${nome}"/>`);

          const lin = Math.floor(j / cols), col = j % cols;
          const naLinha = Math.min(cols, n - lin * cols);
          const larguraDaLinha = naLinha * cellW + (naLinha - 1) * gap;
          const x0 = Math.round((SL_W - larguraDaLinha) / 2);
          const cx = x0 + col * (cellW + gap);
          const cy = topo + lin * (cellH + legH + gap);

          const prop = (f.img && f.img.w && f.img.h) ? f.img.w / f.img.h : 16 / 9;
          let iw = cellW, ih = Math.round(cellW / prop);
          if (ih > cellH) { ih = cellH; iw = Math.round(cellH * prop); }
          const ix = cx + Math.round((cellW - iw) / 2);
          const iy = cy + Math.round((cellH - ih) / 2);

          corpo += pptImagem(10 + j * 2, rid, ix, iy, iw, ih);
          const leg = !RP.abre(f) && f.nota ? f.nota
                    : (passo.quadros.length > 1 ? t('pptTelaDe', RP.ordem(f) + 1, passo.quadros.length) : '');
          if (leg)
            corpo += pptCaixa(11 + j * 2, 'leg' + j, cx, cy + cellH + 40000, cellW, legH || 240000,
                              [{ t: leg, sz: 1000, cor: '5C6473', algn: 'ctr' }]);
        });

        /* O rodapé leva o título do passo (quando não é tutorial, onde ele já
           está no alto) e a fala do trecho — uma vez só, do passo inteiro. */
        const rodape = [];
        if (!tut && tit && bi === 0) rodape.push({ t: tit, sz: 1400, b: true });
        {
          /* B134: o detalhe do que foi feito, e não a fala crua. */
          const det = grupo.map(f => (TXpp[idxDe.get(f)] || {}).detalhe).filter(Boolean).join(' ');
          if (det) rodape.push({ t: det, sz: 1200, cor: '5C6473' });
        }

        slides.push(pptSlide(
          pptCaixa(2, 'cab', M, 300000, SL_W - M * 2, 500000, [{ t: cabec, sz: 1800, b: true }]) +
          corpo +
          (rodape.length ? pptCaixa(5, 'pe', M, SL_H - fundo + 60000, SL_W - M * 2,
                                    fundo - 200000, rodape) : '')
        ));
        relsSlide.push(rels.join(''));
      });
    });

    const n = slides.length;
    const idsSlide = slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('');
    const relsPres = slides.map((_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`;

    const entradas = [
      { nome: '[Content_Types].xml', dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Default Extension="jpeg" ContentType="image/jpeg"/>
<Default Extension="jpg" ContentType="image/jpeg"/>
<Default Extension="png" ContentType="image/png"/>
<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}
</Types>`) },
      { nome: '_rels/.rels', dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`) },
      { nome: 'ppt/presentation.xml', dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId${n + 1}"/></p:sldMasterIdLst>
<p:sldIdLst>${idsSlide}</p:sldIdLst>
<p:sldSz cx="${SL_W}" cy="${SL_H}"/><p:notesSz cx="${SL_H}" cy="${SL_W}"/>
</p:presentation>`) },
      { nome: 'ppt/_rels/presentation.xml.rels', dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsPres}</Relationships>`) },
      { nome: 'ppt/slideMasters/slideMaster1.xml', dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
</p:spTree></p:cSld>
<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`) },
      { nome: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`) },
      { nome: 'ppt/slideLayouts/slideLayout1.xml', dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
<p:cSld name="Em branco"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`) },
      { nome: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`) },
      { nome: 'ppt/theme/theme1.xml', dados: bytesDe(temaOOXML()) }
    ];

    slides.forEach((xml, i) => {
      entradas.push({ nome: `ppt/slides/slide${i + 1}.xml`, dados: bytesDe(xml) });
      entradas.push({ nome: `ppt/slides/_rels/slide${i + 1}.xml.rels`, dados: bytesDe(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
${relsSlide[i]}</Relationships>`) });
    });
    midias.forEach(m => entradas.push(m));
    return entradas;
  }

  /* Um tema mínimo, mas COMPLETO: o PowerPoint recusa o arquivo se faltar
     qualquer uma das doze cores ou dos dois esquemas de fonte. */
  function temaOOXML(){
    const cores = ['dk1','FF000000','lt1','FFFFFFFF','dk2','FF1F2430','lt2','FFF7F8FB',
                   'accent1','FF3A3F9E','accent2','FF5C6473','accent3','FF1E9E5A',
                   'accent4','FFE08A1E','accent5','FFE0281E','accent6','FF7A3CE0',
                   'hlink','FF3A3F9E','folHlink','FF7A3CE0'];
    let clr = '';
    for (let i = 0; i < cores.length; i += 2) {
      const nome = cores[i], val = cores[i+1].slice(2);
      clr += nome === 'dk1' || nome === 'lt1'
        ? `<a:${nome}><a:sysClr val="${nome === 'dk1' ? 'windowText' : 'window'}" lastClr="${val}"/></a:${nome}>`
        : `<a:${nome}><a:srgbClr val="${val}"/></a:${nome}>`;
    }
    const fonte = tipo => `<a:${tipo}><a:latin typeface="Aptos"/><a:ea typeface=""/><a:cs typeface=""/></a:${tipo}>`;
    const preenche = `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>`;
    const linha = `<a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="__MARCA__">
<a:themeElements>
<a:clrScheme name="__MARCA__">${clr}</a:clrScheme>
<a:fontScheme name="__MARCA__">${fonte('majorFont')}${fonte('minorFont')}</a:fontScheme>
<a:fmtScheme name="__MARCA__">
<a:fillStyleLst>${preenche}${preenche}${preenche}</a:fillStyleLst>
<a:lnStyleLst>${linha}${linha}${linha}</a:lnStyleLst>
<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
<a:bgFillStyleLst>${preenche}${preenche}${preenche}</a:bgFillStyleLst>
</a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
  }

  $('pptx').onclick = async () => {
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    $('pptx').disabled = true; emUso.add('pptx');
    $('pdfStatus').textContent = t('pkgBuilding');
    trabalhando(true, 'saida');
    await new Promise(r => setTimeout(r, 40));
    try {
      await aplicarTarjas(kept);
      /* Antes de montar: `montarPptx` escreve `img0001.<ext>` de forma síncrona,
         e quem decide a extensão é `paraArquivo`. */
      await prepararArquivos(kept);
      baixarBlob(await zipar(montarPptx(),
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
        nomeArquivo() + '.pptx');
      documentoSaiu('pptx');
      $('pdfStatus').innerHTML = `<span class="ok">${t('pptxOk', kept.length)}</span>`;
    } catch (e) {
      $('pdfStatus').innerHTML = `<span class="err">${t('pkgErr', (e && e.message) || e)}</span>`;
    } finally { trabalhando(false, 'saida'); emUso.delete('pptx'); $('pptx').disabled = false; }
  };

  async function montarDocx(){
    const kept = frames.filter(f => f.keep);
    const dur = duracaoTotal();
    const linhasDoc = await linhasDoDoc();    // é daqui que saem os capítulos
    const { cues, plain } = parseTranscript($('tr').value);

    const ev = evDados();
    const tut = ehTutorial();

    const corpo = [];
    /* Marca do cliente no topo, como no PDF. A imagem entra como qualquer outra
       parte do pacote — o mesmo caminho dos frames.

       AQUI HAVIA UMA SEGUNDA VERDADE, e ela sobreviveu à rodada em que os
       outros cinco formatos foram unificados: a condição era
       `temTime() && (marcaCliente.img || marcaCliente.nome)`, escrita à mão, em
       vez de `marcaDoDoc()`. Duas consequências, as duas silenciosas: o Word
       era o único formato paginado que saía SEM a classificação e SEM o
       emissor, e a regra de quem tem direito à marca passava a viver em dois
       lugares — que é exatamente como ela começa a divergir.

       Quem achou foi `testes/matriz.mjs`, varrendo o próprio fonte: a lista dos
       renderizadores é derivada do arquivo, então um formato que não bebe da
       fonte única aparece sozinho, sem ninguém precisar lembrar dele. */
    const mdx = marcaDoDoc();
    const midiaMarca = [], relsMarca = [];
    /* A classificação vem ANTES de tudo, inclusive do cliente: é a primeira
       coisa que alguém precisa ler numa folha que vaza. */
    if (mdx.classificacao)
      corpo.push(par(mdx.classificacao.toUpperCase(),
                     { b: true, sz: 18, cor: 'B8501F', depois: 60 }));
    if (mdx.temCliente) {
      if (marcaCliente.img) {
        const altEmu = Math.round(0.42 * EMU_POL);
        const largEmu = Math.round(altEmu * (marcaCliente.img.w / marcaCliente.img.h));
        midiaMarca.push({ nome: 'word/media/cliente.png',
                          dados: () => bytesDaImagem(marcaCliente.img.url) });
        relsMarca.push('<Relationship Id="rIdCliente" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/cliente.png"/>');
        corpo.push('<w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr>' +
          parImagemBruta('rIdCliente', largEmu, altEmu, 9003, 'cliente') +
          (marcaCliente.nome
            ? `<w:r><w:rPr><w:b/><w:color w:val="3C3C3C"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>` +
              `<w:t xml:space="preserve">  ${xmlEsc(marcaCliente.nome)}</w:t></w:r>`
            : '') + '</w:p>');
      } else {
        corpo.push(par(marcaCliente.nome, { b: true, sz: 24, cor: '3C3C3C', depois: 60 }));
      }
      corpo.push('<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="6" w:space="6" w:color="E0E0E0"/></w:pBdr>' +
                 '<w:spacing w:before="0" w:after="160"/></w:pPr></w:p>');
    }
    corpo.push(par(tituloDoDoc(), { b: true, sz: 40, depois: subtituloDoDoc() ? 80 : 200 }));
    /* Sem arquivo — que é o caso de toda gravação ao vivo — não sai linha
       nenhuma. "sem nome" embaixo de um título é uma linha para dizer que não
       há o que dizer. */
    if (subtituloDoDoc())
      corpo.push(par(subtituloDoDoc(), { sz: 22, cor: '5A5A5A', depois: ev.algum ? 200 : 240 }));

    /* A identificação vem antes dos dados técnicos: quem abre a evidência quer
       saber de que teste ela é, não qual a resolução do vídeo. */
    if (ev.algum) {
      corpo.push(par(t('pEvid'), { b: true, sz: 24, antes: 60, depois: 60 }));
      ev.linhas.forEach(([k, v]) => corpo.push(par(k + ': ' + v, { sz: 21, depois: 40 })));
      corpo.push(par('', { sz: 10, depois: 120 }));
    }

    fichaDoDoc(kept, dur, cues, plain)
      .concat(linhaEmissor(mdx)).concat(linhaErros(mdx))
      .forEach(([k, v]) => corpo.push(par(k + ': ' + v, { sz: 20, depois: 40 })));

    corpo.push(par(t('pNote'), { sz: 17, cor: '8A8A8A', antes: 180, depois: ev.horaVisivel ? 40 : 240 }));
    if (ev.horaVisivel) corpo.push(par(t('pNoteRel'), { sz: 17, cor: '8A8A8A', depois: 240 }));

    /* Bloco de autoria, o equivalente da capa do PDF: marca grande, nome,
       endereço e a frase que explica o que este documento é. É aqui que a
       plataforma aparece de verdade — o rodapé de cada página fica discreto de
       propósito, porque propaganda em toda folha tira a seriedade de uma
       evidência de auditoria. Quem recebe o arquivo lê a abertura; o resto ele
       folheia. */
    const rprA = '<w:rPr><w:b/><w:color w:val="3A3F9E"/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr>';
    const rprB = '<w:rPr><w:b/><w:color w:val="1F2430"/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr>';
    corpo.push(
      '<w:p><w:pPr>' +
        '<w:pBdr><w:top w:val="single" w:sz="6" w:space="10" w:color="E0E0E0"/></w:pBdr>' +
        '<w:spacing w:before="400" w:after="0"/>' +
      '</w:pPr>' +
      parImagemBruta('rIdMarcaD', 365760, 365760, 9002, '__MARCA__') +
      `<w:r>${rprA}<w:t xml:space="preserve">  __MARCAA__</w:t></w:r>` +
      `<w:r>${rprB}<w:t>__MARCAB__</w:t></w:r>` +
      '</w:p>');
    corpo.push(par(SITE_DOM, { sz: 19, cor: '5C6473', depois: 60 }));
    corpo.push(par(t('ftCapa'), { sz: 17, cor: '8A8A8A', depois: 320 }));

    // índice: o mesmo mapa que abre o PDF
    if (kept.length > 2) {
      corpo.push(par(t('pIndex'), { b: true, sz: 26, antes: 240, depois: 40 }));
      corpo.push(par(t('pIndexSub'), { sz: 17, cor: '8A8A8A', depois: 120 }));
      /* Uma linha por PASSO — e só os passos anotados quando houver algum.
         A régua é `indiceDoDoc`, a mesma que o PDF usa. */
      indiceDoDoc(kept, cues, dur, 96).forEach(l => {
        if (l.cap)
          corpo.push(par(l.cap + (l.tarefa ? '   ·   ' + t('capTempo', l.tarefa) : ''),
                         { b: true, sz: 19, antes: 140, depois: 40 }));
        corpo.push(par(passoN(l.n) + '   ' + l.quando + '   ' + l.texto,
                       { sz: 18, depois: 20 }));
      });
    }

    const midias = [], rels = [];
    corpo.push(par(t('pFramesH'), { b: true, sz: 26, antes: 320, depois: 120 }));

    const RPd = reguaDePassos();
    const TXd = textosDoPasso(kept, cues, dur);   // B134
    kept.forEach((f, i) => {
      const rid = 'rIdImg' + (i + 1);
      const nome = 'frame' + String(i + 1).padStart(4, '0') + '.' + extDe(telaDe(f));
      midias.push({ nome: 'word/media/' + nome, dados: () => bytesDoArquivo(telaDe(f)) });
      rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${nome}"/>`);

      const { cx, cy } = medidaImagem(f.img);
      const hora = horaDe(f.t);
      const cap = linhasDoc[i];
      if (cap && cap.capAbre)
        corpo.push(par(cap.capitulo + (cap.tarefa ? '   ·   ' + t('capTempo', cap.tarefa) : ''),
                       { b: true, sz: 28, antes: 420, depois: 100 }));
      /* No passo a passo a anotação é o título do passo; na evidência ela é a
         expectativa e vem numa linha própria acima da imagem. Ver o comentário
         equivalente no PDF. */
    /* ---- O TÍTULO DO PASSO ENTRA NO CABEÇALHO, EM TODOS OS MODELOS ----
       Ele entrava só no passo a passo. Nos demais o cabeçalho saía como
       "Passo 1 de 4 · 00:05 · 15:33:55" — um número e dois relógios — e o
       nome do passo descia para um parágrafo solto abaixo. Quem lê um
       documento de evidência lê os cabeçalhos primeiro, para achar o passo
       que interessa; com só o número ali, era preciso ler o corpo inteiro
       para saber o que cada passo era.
       A anotação da tela que CONTINUA um passo fica onde estava: ela é
       legenda da imagem, não título de nada. */
      const abreD = RPd.ordem(f) === 0;
      corpo.push(par((tut
          ? passoN(RPd.num(f)) + (TXd[i].titulo ? '  —  ' + TXd[i].titulo : '')
          : t('pStep', passoN(RPd.num(f)), RPd.total) +
            (abreD && TXd[i].titulo ? '  —  ' + TXd[i].titulo : '') +
            (RPd.telas(f) > 1 ? '  ·  ' + (RPd.ordem(f)+1) + '/' + RPd.telas(f) : '') + '   ·   ' +
            (f.colado ? t('coladoTag') : fmt(f.t) + (hora ? '   ·   ' + hora : ''))) +
          seloDoTipo(f),
        { b: true, sz: 22, antes: 240, depois: 40 }));
      if (!tut && TXd[i].titulo && !abreD) corpo.push(par(TXd[i].titulo, { sz: 21, cor: '1F2430', depois: 60 }));
      corpo.push(parImagem(rid, cx, cy, i + 1));
      if (f.hash) corpo.push(par(t('pHash') + ': ' + f.hash, { sz: 13, cor: '9A9A9A', depois: 40 }));
      /* B134: abaixo da imagem, o detalhe do que foi feito. */
      if (TXd[i].detalhe) corpo.push(par(TXd[i].detalhe, { sz: 20, cor: '333333', depois: 80 }));
      else if (cues.length) corpo.push(par(t('pNoSpeech'), { sz: 20, cor: '9A9A9A', depois: 80 }));
      if (f.ocr) {
        corpo.push(par(t('pOcr'), { sz: 16, cor: '8A8A8A', depois: 20 }));
        corpo.push(par(f.ocr, { sz: 17, cor: '6A6A6A', ind: 220, depois: 80 }));
      }
    });

    if (cues.length || plain) {
      corpo.push(par(t('pFullTr'), { b: true, sz: 26, antes: 320, depois: 120 }));
      if (cues.length) cues.forEach(c => corpo.push(par(fmt(c.a) + '   ' + c.t, { sz: 19, depois: 40 })));
      else corpo.push(par(plain, { sz: 19 }));
    }

    /* Rodapé: parte separada do pacote, apontada pelo sectPr. A referência
       precisa vir ANTES de w:pgSz — CT_SectPr também é uma sequence. */
    /* 0,26 pol em vez de 0,15: a marca de 0,15 sumia no papel impresso — era
       menor que a altura da própria linha de texto ao lado dela. */
    const { cx: mcx, cy: mcy } = { cx: 237744, cy: 237744 };
    const rodape =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
      '<w:p><w:pPr>' +
        `<w:tabs><w:tab w:val="right" w:pos="${($('papel').value === 'letter' ? 12240 : 11906) - 2880}"/></w:tabs>` +
        '<w:spacing w:before="0" w:after="0"/>' +
        '<w:rPr><w:color w:val="5C6473"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>' +
      '</w:pPr>' +
      parImagemBruta('rIdMarca', mcx, mcy, 9001, '__MARCA__') +
      '<w:r><w:rPr><w:color w:val="5C6473"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>' +
        `<w:t xml:space="preserve">  ${xmlEsc(t('ftPromo'))}  ·  </w:t></w:r>` +
      '<w:r><w:rPr><w:b/><w:color w:val="3A3F9E"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>' +
        `<w:t>${xmlEsc(SITE_DOM)}</w:t></w:r>` +
      '<w:r><w:rPr><w:color w:val="5C6473"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:tab/></w:r>' +
      '<w:fldSimple w:instr=" PAGE ">' +
        '<w:r><w:rPr><w:color w:val="5C6473"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>' +
        '<w:t>1</w:t></w:r></w:fldSimple>' +
      '</w:p></w:ftr>';

    // A4 com margens de uma polegada (1440 twips)
    // 12240 x 15840 twips = Carta; 11906 x 16838 = A4
    const carta = $('papel').value === 'letter';
    const sect = '<w:sectPr><w:footerReference w:type="default" r:id="rIdFtr"/>' +
      (carta ? '<w:pgSz w:w="12240" w:h="15840"/>' : '<w:pgSz w:w="11906" w:h="16838"/>') +
      '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="566" w:gutter="0"/></w:sectPr>';

    const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
      '<w:body>' + corpo.join('') + sect + '</w:body></w:document>';

    const tipos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="jpg" ContentType="image/jpeg"/>' +
      '<Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
      '</Types>';

    const relsRaiz = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';

    const relsDoc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      rels.join('') + relsMarca.join('') +
      '<Relationship Id="rIdMarcaD" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/marca.png"/>' +
      '<Relationship Id="rIdFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
      '</Relationships>';

    const relsRodape = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rIdMarca" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/marca.png"/>' +
      '</Relationships>';

    return zipar([
      { nome: '[Content_Types].xml', dados: bytesDe(tipos) },
      { nome: '_rels/.rels', dados: bytesDe(relsRaiz) },
      { nome: 'word/document.xml', dados: bytesDe(doc) },
      { nome: 'word/_rels/document.xml.rels', dados: bytesDe(relsDoc) },
      { nome: 'word/footer1.xml', dados: bytesDe(rodape) },
      { nome: 'word/_rels/footer1.xml.rels', dados: bytesDe(relsRodape) },
      { nome: 'word/media/marca.png', dados: () => bytesDaImagem('data:image/png;base64,' + MARCA_PNG) },
      ...midiaMarca,
      ...midias
    ], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  $('docx').onclick = async () => {
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    $('docx').disabled = true; emUso.add('docx');
    $('pdfStatus').textContent = t('pkgBuilding');
    trabalhando(true, 'saida');
    await new Promise(r => setTimeout(r, 40));    // deixa a mensagem aparecer
    try {
      await aplicarTarjas(kept); await calcularHashes(kept);
      baixarBlob(await montarDocx(), nomeArquivo() + '.docx');
      documentoSaiu('docx');
      $('pdfStatus').innerHTML = `<span class="ok">${t('docxDone', kept.length)}</span>`;
    } catch (e) {
      $('pdfStatus').innerHTML = `<span class="err">${t('pkgErr', (e && e.message) || e)}</span>`;
    } finally { trabalhando(false, 'saida'); emUso.delete('docx'); $('docx').disabled = false; }
  };

  /* --------- Resumo para o Jira ---------

     O plano de teste de muita gente vive no Jira, e a evidência precisa chegar
     lá. A integração de verdade (anexar no chamado por OAuth) exige uma função
     do nosso lado; este botão resolve a maior parte da dor sem depender de
     ninguém: o texto sai na marcação de wiki que o Jira entende, com a tabela
     de passos e a hora de cada um, e a pessoa cola no comentário e arrasta o
     PDF ao lado.

     O nome do arquivo já carrega a chave do chamado quando ela está preenchida
     — `evidencia-UAT-4711-NAT-1234.pdf` se explica sozinho na lista de anexos
     do Jira, que é onde alguém vai procurá-lo daqui a três meses. */
  function resumoJira(){
    const kept = frames.filter(f => f.keep);
    const ev = evDados();
    const dur = duracaoTotal();
    const { cues } = parseTranscript($('tr').value);
    const L = [];
    L.push('h3. ' + (tituloDoDoc()));
    /* `linhas`, e não `linhasCompletas`: o caso de teste já é o título logo
       acima, e repeti-lo na primeira linha é ruído no que alguém lê primeiro. */
    if (ev.linhas.length) {
      L.push('');
      ev.linhas.forEach(([k, v]) => L.push('* *' + k + ':* ' + v));
    }
    L.push('');
    L.push('* *' + t('pDur') + ':* ' + fmt(dur));
    /* `wFrames` não existe em idioma nenhum — a verba morreu quando a ficha
       técnica virou uma só (ver `fichaDoDoc`), e este caminho ficou para trás.
       `t()` devolve `undefined` para verba que não existe, então o resumo que a
       pessoa cola no chamado saía com a palavra "undefined" dentro. Agora é a
       mesma verba e o mesmo número que o documento usa. */
    L.push('* *' + t('pQuadros', rotuloUnidade()) + ':* ' + totalDePassosDe(kept));
    L.push('');
    L.push('||' + t('csvPasso') + '||' + t('pWhen') + '||' +
           (ev.horaVisivel ? t('pRelogio') + '||' : '') + t('notaPh') + '||');
    const TXj = textosDoPasso(kept, cues, dur);   // B134
    kept.forEach((f, i) => {
      const nota = (TXj[i].titulo || '—')
        .replace(/[|\r\n]+/g, ' ').slice(0, 120);
      L.push('|' + (i + 1) + '|' + fmt(f.t) + '|' +
             (ev.horaVisivel ? (horaDe(f.t) || '—') + '|' : '') + nota + '|');
    });
    L.push('');
    L.push('_' + t('jiraRodape', nomeArquivo()) + '_');
    return L.join('\n');
  }

  /* ---- interface do vocabulário ---- */
  const VOC_CHAVE = '__MARCA__.vocabulario';
  /* A lista LEMBRADA entre visitas, quando a pessoa pede. Chave própria, e não
     a da aba: a da aba morre com a aba, e esta só existe se alguém marcou. */
  const VOC_LEMBRAR = '__MARCA__.vocabularioLembrado';
  let vocAntes = null;              // o texto anterior, para desfazer

  function vocTermos(){
    return ($('vocLista').value || '')
      .split(/[\n,;]+/).map(x => x.trim()).filter(x => x.length > 1).slice(0, 200);
  }
  function guardarVoc(){
    try {
      const v = ($('vocLista').value || '').trim();
      if (v) sessionStorage.setItem(VOC_CHAVE, v);
      else sessionStorage.removeItem(VOC_CHAVE);
    } catch (e) {}
    /* E, se a pessoa pediu, também lembrada neste navegador. */
    if ($('vocGuardar') && $('vocGuardar').checked) lembrarVoc(true);
  }
  try {
    const v = sessionStorage.getItem(VOC_CHAVE) || localStorage.getItem(VOC_LEMBRAR);
    if (v) $('vocLista').value = v;
  } catch (e) {}

  $('vocLista').addEventListener('input', guardarVoc);

  /* ---- lembrar entre visitas, se a pessoa pedir ----

     Até o Build 68 isto mandava a lista para a conta, num servidor. Com o
     produto grátis e sem servidor, ela fica NESTE NAVEGADOR. Continua sendo
     escolha explícita e desmarcada por padrão: a lista carrega termos do
     cliente, e numa máquina compartilhada lembrar isso é decisão de quem usa.
     Desmarcar APAGA — "pare de lembrar" e "esqueça" são a mesma frase. */
  function lembrarVoc(guardar){
    try {
      const texto = ($('vocLista').value || '').trim();
      if (guardar && texto) localStorage.setItem(VOC_LEMBRAR, texto);
      else localStorage.removeItem(VOC_LEMBRAR);
      $('vocGuardarMsg').textContent = guardar ? t('vocGuardarOn') : t('vocGuardarOff');
    } catch (e) {
      /* A lista não se perde por causa disto: ela continua na aba. */
      $('vocGuardarMsg').textContent = t('vocGuardarErro');
    }
  }
  if ($('vocGuardar')) {
    try { $('vocGuardar').checked = !!localStorage.getItem(VOC_LEMBRAR); } catch (e) {}
    $('vocGuardar').addEventListener('change', () => lembrarVoc($('vocGuardar').checked));
  }
  $('vocModo').onclick = () => $('vocBox').classList.toggle('hide');

  /* ---- tirar hesitações ----

     Uma lista curta e conservadora por idioma. Conservadora de propósito: "é"
     em português também é verbo, e apagar um verbo de uma evidência é pior do
     que deixar um "é…". Por isso só sai a hesitação ISOLADA entre pontuação ou
     seguida de reticências — o padrão em que o Whisper escreve titubeio. */
  const HESITA = {
    pt: ['é+','eh+','ééé+','hã+','ãh+','ahn+','hum+','uhm+','tipo assim','tipo,','né,','ahn'],
    en: ['um+','uh+','erm+','hmm+','you know,','like,','i mean,'],
    es: ['eh+','este,','o sea,','mmm+','pues,'],
    /* Alemão e francês entram aqui porque, sem eles, o `|| HESITA.pt` de baixo
       aplicava as regras do PORTUGUÊS a uma transcrição alemã: o titubeio de
       verdade (`äh`, `euh`) ficava na evidência, e o risco de apagar palavra
       boa era o de outra língua. Mesma régua de conservadorismo dos três de
       cima — só o que não é palavra em nenhum outro papel. `also`, `ja`, `bon`
       e `hein` ficam de FORA de propósito: são palavras legítimas, e apagar
       palavra de uma evidência é pior do que deixar um "äh…". */
    de: ['äh+','ähm+','ehm+','öh+','öhm+','hm+','mhm+'],
    fr: ['euh+','heu+','hum+','ben,','bah,']
  };
  {
    const semLista = LANGS.filter((L) => !HESITA[L]);
    if (semLista.length) console.warn('idioma sem lista de hesitação:', semLista.join(', '));
  }
  function tirarHesitacoes(texto, L){
    /* SEM CAIR NO PORTUGUÊS. Antes era `|| HESITA.pt`, e um idioma sem lista
       recebia as regras de outra língua — que é como este defeito nasceu.
       Lista vazia não tira nada, e não tirar nada é o comportamento honesto. */
    const lista = HESITA[L] || [];
    let n = 0;
    const linhas = texto.split(/\n/).map(linha => {
      /* Linha de tempo do VTT não é fala: mexer nela quebra a legenda. */
      if (/-->/.test(linha) || /^WEBVTT/.test(linha) || /^\d+$/.test(linha.trim())) return linha;
      let out = linha;
      lista.forEach(h => {
        const base = h.replace(/\+$/, '');
        const corpo = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (h.endsWith('+') ? '+' : '');
        /* Isolada: precedida de começo/pontuação/espaço, e levando embora as
           reticências que o Whisper cola no titubeio — senão sai "é..." e fica
           "...", que é o mesmo estorvo com menos letras. */
        const re = new RegExp('(^|[\\s,;:—-])' + corpo + '(?:\\s*(?:…|\\.{2,}))?(?=[\\s,.…]|$)', 'gi');
        out = out.replace(re, (m, pre) => { n++; return pre; });
      });
      /* A limpeza da pontuação que sobra. Tirar "hã" de "eu vou, hã, abrir"
         deixa "eu vou,, abrir" — e uma vírgula dupla numa evidência parece
         defeito da ferramenta, que é o oposto do que ela vende. */
      return out
        .replace(/\s{2,}/g, ' ')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/([,;:])\s*(?=[,;:])/g, '')      // vírgula dupla vira uma só
        .replace(/([:.])\s*[,;]+/g, '$1')          // "Microfone:, algo" volta a "Microfone: algo"
        .replace(/^\s*[,.;:]+\s*/, '')
        .replace(/,\s*\./g, '.')
        .trimEnd();
    });
    return { texto: linhas.join('\n'), trocas: n };
  }

  function pintarHesitar(){
    const el = $('hesitarNota'); if (!el) return;
    el.classList.toggle('hide', $('modelo').value !== 'usabilidade' || !$('hesitar').checked);
  }
  $('hesitar').onchange = () => { pintarHesitar(); pintarHesBtn(); };

  /* ---- tirar hesitações, sozinho ----
     O botão só aparece com a caixa marcada: marcar e não ter o que apertar é
     tão ruim quanto ter um botão que não faz nada até alguém marcar. */
  let hesAntes = null;
  function pintarHesBtn(){
    if ($('hesAplicar')) $('hesAplicar').classList.toggle('hide', !$('hesitar').checked);
    if (!$('hesitar').checked && $('hesDesfazer')) $('hesDesfazer').classList.add('hide');
  }
  pintarHesBtn();
  if ($('hesAplicar')) $('hesAplicar').onclick = () => {
    const antes = $('tr').value;
    if (!antes.trim()) { $('hesMsg').innerHTML = `<span class="err">${t('vocSemTexto')}</span>`; return; }
    const L = ($('lang').value || LANG || 'pt').slice(0, 2);
    const rh = tirarHesitacoes(antes, LETRAS[L] ? L : 'pt');
    if (!rh.trocas) { $('hesMsg').textContent = t('hesitarNada'); return; }
    hesAntes = antes;
    $('tr').value = rh.texto; refreshTr();
    $('hesDesfazer').classList.remove('hide');
    $('hesMsg').innerHTML = `<span class="ok">${t('hesitarFeito', rh.trocas)}</span>`;
  };
  if ($('hesDesfazer')) $('hesDesfazer').onclick = () => {
    if (hesAntes == null) return;
    $('tr').value = hesAntes; hesAntes = null; refreshTr();
    $('hesDesfazer').classList.add('hide');
    $('hesMsg').textContent = t('vocDesfeito');
  };

  $('vocAplicar').onclick = () => {
    const termos = vocTermos();
    if (!termos.length) { $('vocMsg').innerHTML = `<span class="err">${t('vocVazio')}</span>`; return; }
    const antes = $('tr').value;
    if (!antes.trim()) { $('vocMsg').innerHTML = `<span class="err">${t('vocSemTexto')}</span>`; return; }
    const L = ($('lang').value || LANG || 'pt').slice(0, 2);
    const r = aplicarVocabulario(antes, termos, LETRAS[L] ? L : 'pt');
    if (!r.trocas) {
      /* Termo nenhum bateu — mas a pessoa pode ter marcado só a limpeza de
         hesitação, e recusar tudo por causa do vocabulário seria engolir o
         pedido dela. */
      if ($('hesitar') && $('hesitar').checked) {
        const rh = tirarHesitacoes(antes, LETRAS[L] ? L : 'pt');
        if (rh.trocas) {
          vocAntes = antes; $('tr').value = rh.texto; refreshTr();
          $('vocDesfazer').classList.remove('hide');
          $('vocMsg').innerHTML = `<span class="ok">${t('hesitarFeito', rh.trocas)}</span>`;
          return;
        }
        $('vocMsg').textContent = t('hesitarNada'); return;
      }
      $('vocMsg').textContent = t('vocNada'); return;
    }
    vocAntes = antes;
    $('tr').value = r.texto;
    refreshTr();
    /* As anotações dos passos vêm da mesma fala e sofrem do mesmo erro — corrigir
       só a transcrição deixaria o documento contradizendo a si mesmo. */
    let extra = 0;
    frames.forEach(f => {
      if (!f.nota) return;
      const rn = aplicarVocabulario(f.nota, termos, LETRAS[L] ? L : 'pt');
      if (rn.trocas) { f.nota = rn.texto; extra += rn.trocas; }
    });
    if (extra) render();
    let hes = 0;
    if ($('hesitar') && $('hesitar').checked) {
      const rh = tirarHesitacoes($('tr').value, LETRAS[L] ? L : 'pt');
      if (rh.trocas) { $('tr').value = rh.texto; refreshTr(); hes = rh.trocas; }
    }
    $('vocMsg').innerHTML = `<span class="ok">${t('vocFeito', r.trocas + extra)}</span>` +
      (hes ? ' <span class="status">' + t('hesitarFeito', hes) + '</span>' : '');
    $('vocDesfazer').classList.remove('hide');
    documentoSaiu('vocabulario');
  };

  $('vocDesfazer').onclick = () => {
    if (vocAntes == null) return;
    $('tr').value = vocAntes;
    vocAntes = null;
    refreshTr();
    $('vocDesfazer').classList.add('hide');
    $('vocMsg').textContent = t('vocDesfeito');
  };

  $('jira').onclick = async () => {
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    const txt = resumoJira();
    try {
      await navigator.clipboard.writeText(txt);
      $('pdfStatus').innerHTML = `<span class="ok">${t('jiraCopiado')}</span>`;
    } catch (e) {
      /* Sem permissão de área de transferência: baixa como arquivo, que é pior
         mas não deixa ninguém sem o texto. */
      baixarBlob(new Blob([txt], { type:'text/plain;charset=utf-8' }), nomeArquivo() + '-jira.txt');
      $('pdfStatus').innerHTML = `<span class="ok">${t('jiraBaixado')}</span>`;
    }
    documentoSaiu('jira');
    /* Gerou documento sem passar pelo download: a bolinha 4 é acesa aqui,
       senão ela mente dizendo que nada foi gerado. */
    registrarSaida();
  };

  /* --------- Enviar para o Google Docs ---------
     O único caminho da ferramenta em que o documento sai do computador, e por
     isso o único com confirmação explícita. O que sai é o .docx montado aqui,
     enviado direto ao Google, que o converte em documento nativo do Drive.
     Nenhum servidor nosso entra no caminho — mas a partir daí o arquivo está
     no Google, e dizer isso em voz alta vale mais do que o botão.

     O .docx é o formato certo para a conversão: o conversor de HTML do Drive
     descarta imagem em base64, e o documento é feito de imagens. */
  async function enviarAoDocs(blob, nome){
    const lim = '----walkstamp' + Math.random().toString(36).slice(2);
    const corpo = new Blob([
      '--' + lim + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify({ name: nome, mimeType: 'application/vnd.google-apps.document' }),
      '\r\n--' + lim +
        '\r\nContent-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n',
      blob,
      '\r\n--' + lim + '--\r\n'
    ]);
    const r = await fetch('https://www.googleapis.com/upload/drive/v3/files' +
      '?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + driveToken,
                 'Content-Type': 'multipart/related; boundary=' + lim },
      body: corpo
    });
    /* Mesmo raciocínio do download: o token expira em cerca de uma hora e
       renovar exige pop-up, que só é permitido logo depois de um clique. */
    if (r.status === 401) { driveToken = null; throw new Error(t('driveExpired')); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  }

  $('gdocs').onclick = async () => {
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    if (!confirm(t('gdAviso'))) return;
    $('gdocs').disabled = true; emUso.add('gdocs');
    try {
      $('pdfStatus').textContent = t('gdAuth');
      await carregarScript('https://accounts.google.com/gsi/client');
      if (!driveToken) driveToken = await pedirToken(false);

      $('pdfStatus').textContent = t('gdMontando');
      await new Promise(r => setTimeout(r, 40));
      await aplicarTarjas(kept); await calcularHashes(kept);
      const blob = await montarDocx();

      $('pdfStatus').textContent = t('gdEnviando', tamanho(blob.size)) +
        (blob.size > 26214400 ? '  ' + t('gdGrande', tamanho(blob.size)) : '');
      const j = await enviarAoDocs(blob, nomeArquivo());
      documentoSaiu('gdocs');
    /* Gerou documento sem passar pelo download: a bolinha 4 é acesa aqui,
       senão ela mente dizendo que nada foi gerado. */
    registrarSaida();

      /* Sem window.open: depois de um upload longo o navegador já não conta
         mais como gesto do usuário e a janela seria bloqueada. O link fica
         ali, e quem clica abre. */
      const url = j.webViewLink || ('https://docs.google.com/document/d/' + j.id + '/edit');
      $('pdfStatus').innerHTML = `<span class="ok">${t('gdOk')}</span> ` +
        `<a href="${url}" target="_blank" rel="noopener" style="color:var(--accent)">${t('gdAbrir')}</a>`;
    } catch (e) {
      $('pdfStatus').innerHTML = `<span class="err">${t('gdErr')} ${(e && e.message) || e}</span>`;
    } finally { emUso.delete('gdocs'); $('gdocs').disabled = false; }
  };

  $('go').onclick = async () => {
    const kept = frames.filter(f => f.keep);
    if (semQuadros()) return;
    /* A régua de passos, uma vez por PDF. Ela é a mesma que o Word, o
       PowerPoint, o HTML e a planilha usam — é o que garante que a mesma
       imagem receba o mesmo número em todos os arquivos do pacote. */
    const RPp = reguaDePassos();
    const dur = duracaoTotal();
    const { cues, plain } = parseTranscript($('tr').value);
    const ev = evDados();
    let layout = $('layout').value;
    /* B142: o automático era a grade de 6 por página quando não havia fala — e
       "só as telas", sem fala, é o caso mais comum. A grade fica para quem a
       escolhe; o automático é duas por página. */
    if (layout === 'auto') layout = 'full';

    /* ---- O AGUARDE DO PDF ----

       Relato de campo: "falta um aguarde quando baixar um arquivo grande como
       por exemplo pdf".

       Está certo, e o buraco tem nome. Transcrição, varredura, OCR, gravação,
       reabertura e Drive chamam `trabalhando()`, e por causa disso mostram
       "Processando. Não feche esta aba", avisam no TÍTULO DA ABA quando
       terminam e acendem o botão de parar. O PDF não chamava: ele escrevia
       "Montando o PDF…" numa linha de status pequena e mais nada.

       Num documento de quarenta telas com imagem e hash por página isso são
       dezenas de segundos olhando para um botão desabilitado, sem saber se
       fechar a aba estraga alguma coisa — e estraga.

       `'saida'` é o nome do trabalho, e não `'pdf'`: quem também gera arquivo
       grande por aqui é o pacote e o SCORM, e um nome por formato multiplicaria
       o mesmo aviso em quatro. */
    $('go').disabled = true; emUso.add('go');
    trabalhando(true, 'saida');
    /* ---- O QUE A PESSOA VÊ ENQUANTO O PDF É MONTADO ----

       O relato, depois do aguarde acima: "quando baixa em PDF, não dá para
       entender que está montando". Medido, eram três buracos:

       1. O botão em que a pessoa CLICOU não mudava. Para a evidência, o
          clique é quase sempre no botão RECOMENDADO, que fica no topo e
          aperta o `#go` de verdade — e o `#go` mora na gaveta fechada. O
          recomendado continuava dizendo "Gerar PDF", aceso, como se nada
          tivesse acontecido.
       2. A frase era uma só, "Montando o PDF…", do primeiro ao último
          segundo. Numa evidência de quarenta telas isso é meio minuto da
          mesma frase — indistinguível de travado.
       3. E a montagem das páginas é SÍNCRONA: o jsPDF desenha tudo sem
          devolver a vez ao navegador. Nem a frase nem barra nenhuma eram
          repintadas até o fim. Qualquer aviso escrito ali dentro só
          apareceria depois de não ser mais verdade.

       Então: o botão clicado e o espelho dele dizem "Montando o PDF… 30%" e
       ficam listrados; a barra mostra o quadro em que está; e a montagem
       respira entre os quadros, para o navegador poder pintar isso. */
    const espelhosPdf = () => ['recPrim', 'recSeg'].map($)
      .filter(b => b && b.dataset.alvo === 'go');
    const avisoPdf = (msg, frac) => {
      $('pdfStatus').textContent = msg;
      const w = $('pdfBarWrap'), bi = $('pdfBar');
      if (w && bi) {
        w.classList.remove('hide');
        /* Sem fração quer dizer "não sei quanto falta" — a barra listrada, e
           não zero por cento, que se lê como travado. */
        w.classList.toggle('indef', frac == null);
        bi.style.width = frac == null ? '' : Math.round(frac * 100) + '%';
      }
      const rotulo = t('pdfBuilding') + (frac == null ? '' : ' ' + Math.round(frac * 100) + '%');
      for (const b of [$('go'), ...espelhosPdf()]) {
        b.textContent = rotulo; b.disabled = true;
        b.classList.add('montando'); b.setAttribute('aria-busy', 'true');
      }
      try { pintarFaixa(); } catch (e) {}
    };
    /* DEVOLVER A VEZ, E ESPERAR UM QUADRO DE TELA. Um `setTimeout` sozinho
       devolve a vez mas não garante a pintura; o `requestAnimationFrame`
       garante — e numa aba escondida ele nunca dispara, então ele corre
       contra um prazo curto, e numa aba escondida nem se espera: ninguém
       está olhando, e o relógio de uma aba em segundo plano cobraria um
       segundo por respiro. */
    const pintou = () => document.hidden ? Promise.resolve() : new Promise((r) => {
      let foi = false;
      const ir = () => { if (!foi) { foi = true; setTimeout(r, 0); } };
      requestAnimationFrame(ir); setTimeout(ir, 60);
    });
    /* A cada 150ms de trabalho, e não a cada quadro: um respiro custa um
       quadro de tela (~16ms), e a cada quadro de PDF isso dobraria o tempo de
       um documento de telas pequenas. */
    let respirouEm = performance.now();
    const respirarPdf = async (i) => {
      if (performance.now() - respirouEm < 150) return;
      avisoPdf(t('pdfQuadro', i + 1, kept.length), (i + 1) / kept.length);
      await pintou();
      respirouEm = performance.now();
    };
    try {
    avisoPdf(t('pdfPrepara'), null);
    await pintou();
    await aplicarTarjas(kept); await calcularHashes(kept);

    if (!(window.jspdf && window.jspdf.jsPDF)) { avisoPdf(t('pdfCarrega'), null); await pintou(); }
    const { jsPDF } = await garantirJsPDF();
    avisoPdf(t('pdfPrepara'), null);
    /* Carta para quem entrega a empresa americana. As medidas do PDF inteiro
       saem daqui, e não de constantes: o rodapé, a tabulação do número da
       página e a quebra dos blocos já eram calculados a partir de PW e PH. */
    const papel = $('papel').value === 'letter' ? 'letter' : 'a4';
    const doc = new jsPDF({ unit:'mm', format:papel, compress:true });
    const PW = papel === 'letter' ? 215.9 : 210;
    const PH = papel === 'letter' ? 279.4 : 297;
    const M = 15, CW = PW - M*2;
    const base = nomeArquivo();   // usado no nome do arquivo baixado
    const linhasPdf = await linhasDoDoc();    // é daqui que saem os capítulos
    /* BUILD 78 (A03): O PDF LEVE. Medido no diagnóstico de 02/12: 98% do peso
       são as imagens, guardadas sem perda; JPEG na resolução original PIOROU
       30%, e 1500 px a qualidade 0,80 tirou 19% sem perder a leitura de um
       centavo. A cópia leve é feita só aqui: os quadros do projeto, o .json e
       os hashes continuam sendo os originais. */
    const pdfLeve = !!($('pdfPeso') && $('pdfPeso').value === 'leve');
    if (pdfLeve) await aliviarParaPdf(linhasPdf);
    let page = 0;

    /* A marca desenhada com primitivas, e não como imagem: são quatro
       retângulos, saem vetoriais e não somam um byte ao arquivo. As medidas
       são o logotipo de 64 px reduzido para 4,2 mm. */
    const marca = (x, y, tam) => {
      const s = tam || 4.9, k = s / 64;
      doc.setFillColor(58, 63, 158);
      doc.roundedRect(x, y, s, s, 15*k, 15*k, 'F');
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x + 13*k, y + 12*k, 38*k, 21*k, 3*k, 3*k, 'F');
      doc.roundedRect(x + 13*k, y + 39*k, 38*k, 4.5*k, 2*k, 2*k, 'F');
      doc.setFillColor(180, 182, 218);            // a terceira barra é mais clara
      doc.roundedRect(x + 13*k, y + 47*k, 22*k, 4.5*k, 2*k, 2*k, 'F');
      /* O selo do relógio — o "stamp" do nome. Em 4,9 mm o ponteiro não se lê,
         então fica só o disco: dois círculos concêntricos, que é o que sobrevive
         nesse tamanho e ainda diz "carimbo". */
      doc.setFillColor(255, 255, 255);
      doc.circle(x + 48*k, y + 48*k, 9.5*k, 'F');
      doc.setFillColor(58, 63, 158);
      doc.circle(x + 48*k, y + 48*k, 7.6*k, 'F');
      /* A partir de uns 9 mm o ponteiro já se lê, e é ele que faz o disco virar
         relógio em vez de bolinha. Abaixo disso vira borrão e fica pior. */
      if (s >= 9) {
        doc.setDrawColor(255, 255, 255).setLineWidth(1.4*k).setLineCap('round');
        doc.line(x + 48*k, y + 48*k, x + 48*k, y + 43*k);
        doc.line(x + 48*k, y + 48*k, x + 52*k, y + 48*k);
        doc.setLineWidth(0.2);
      }
    };

    /* Uma linha só, e o mais legível que cabe. Duas linhas leem como aviso
       legal, que é justamente o que as pessoas aprendem a ignorar; uma linha
       lê como assinatura de autoria. As cores passam de 4,5:1 de contraste
       sobre branco — abaixo disso, quem imprime em modo econômico não lê. */
    /* A marca do rodapé cresceu de 4,9 para 6,4 mm e o texto de 8,4 para 9 pt.
       Continua discreta de propósito — numa evidência de auditoria, propaganda
       em toda página tira a seriedade do documento —, mas agora se lê sem
       aproximar o papel do rosto. A presença de verdade fica na primeira
       página, onde há espaço e onde a autoria pertence. */
    const FT_X = M + 8.6, FT_Y = PH - 8.4;
    const mpdf = marcaDoDoc();
    const foot = () => {
      page++;
      /* ---- A CLASSIFICAÇÃO EM TODA PÁGINA ----
         Uma tarja de "Confidencial" que só sai na capa não protege nada: a
         folha que circula é a solta, tirada do meio. Ela vai no ALTO, onde o
         olho de quem folheia passa primeiro, e em vermelho contido — não é
         alarme, é etiqueta. */
      if (mpdf.classificacao) {
        doc.setFont('helvetica','bold').setFontSize(7.6).setTextColor(184, 80, 31);
        doc.text(mpdf.classificacao.toUpperCase(), PW - M, 9, { align: 'right' });
        doc.setTextColor(30);
      }
      /* E o nome do cliente no rodapé, à esquerda da nossa marca: o documento
         é dele, e cada folha solta continua dizendo isso. */
      if (mpdf.temCliente && mpdf.nome) {
        doc.setFont('helvetica','normal').setFontSize(7.4).setTextColor(140);
        doc.text(mpdf.nome, PW - M, PH - 15.5, { align: 'right' });
        doc.setTextColor(30);
      }
      marca(M, PH - 12.9, 6.4);

      // o texto muda de tamanho conforme o idioma: em espanhol ele é bem mais
      // longo, e sem isso encostaria no número da página
      const promo = t('ftPromo') + '  ·  ';
      const limite = PW - M - FT_X - 9;
      let corpo = 9;
      doc.setFont('helvetica','normal').setFontSize(corpo);
      let larg = doc.getTextWidth(promo) + doc.getTextWidth(SITE_DOM) * 1.06;
      while (larg > limite && corpo > 6.6) {
        corpo -= 0.2;
        doc.setFontSize(corpo);
        larg = doc.getTextWidth(promo) + doc.getTextWidth(SITE_DOM) * 1.06;
      }

      doc.setTextColor(110);
      doc.text(promo, FT_X, FT_Y);
      const wp = doc.getTextWidth(promo);
      doc.setFont('helvetica','bold').setTextColor(58, 63, 158);
      doc.text(SITE_DOM, FT_X + wp, FT_Y);
      doc.setFont('helvetica','normal').setFontSize(9).setTextColor(110);
      doc.text(String(page), PW - M, FT_Y, { align:'right' });
      doc.setTextColor(30);
    };

    /* O título passa a ser o caso de teste quando ele existe: é assim que a
       evidência é procurada depois, e não por "Análise de vídeo". */
    /* A marca do cliente vem ANTES do título, no alto da primeira página — é o
       lugar onde um documento corporativo põe de quem ele é. Logotipo à
       esquerda, nome ao lado; qualquer um dos dois sozinho também funciona. */
    /* O alto do documento diz DE QUEM ele é, sempre. Quem tem marca de cliente
       configurada põe a dela; quem não tem, põe a nossa — no mesmo lugar, com a
       mesma geometria. Antes o alto ficava vazio no caso grátis e a plataforma
       só aparecia no rodapé de cada página e num bloco lá embaixo da capa, que
       é onde ninguém olha: quem recebe uma evidência lê o topo. */
    let topo = 32;
    /* Pela fonte única, como os outros formatos. Aqui havia um `temTime()`
       escrito à mão — a última consulta direta à licença, que saiu no 69. */
    if (marcaDoDoc().temCliente) {
      let x = M;
      if (marcaCliente.img) {
        const alt = 11, larg = alt * (marcaCliente.img.w / marcaCliente.img.h);
        try { doc.addImage(marcaCliente.img.url, 'PNG', M, 14, larg, alt); x = M + larg + 5; }
        catch (e) {}
      }
      if (marcaCliente.nome) {
        doc.setFont('helvetica','bold').setFontSize(12).setTextColor(60);
        doc.text(marcaCliente.nome, x, 21.5);
      }
      doc.setDrawColor(225).line(M, 28.5, PW - M, 28.5);
      topo = 41;
    } else {
      /* SEM MARCA DO CLIENTE, A NOSSA APARECE UMA VEZ SÓ NESTA PÁGINA.
         Antes eram três: este cabeçalho, o bloco de autoria lá embaixo e o
         rodapé — a mesma marca, três vezes, na primeira folha de um documento
         de evidência. Propaganda repetida numa capa tira a seriedade do que
         vem depois, e o que sobra de espaço vai para o que importa: o título e
         a identificação.

         Quando HÁ marca do cliente o cabeçalho é dele e o bloco de baixo é
         nosso — aí são coisas diferentes e as duas ficam. */
      topo = 22;
    }

    /* O instante de um passo, no PDF. Um lugar só, porque ele aparece em quatro
       — capa em grade, capa cheia, índice e lista de hashes — e uma tela
       anexada tem que dizer a mesma coisa nos quatro. */
    const quando = f => f.colado ? t('coladoTag') : fmt(f.t);

    const titulo = doc.splitTextToSize(tituloDoDoc(), CW);
    doc.setFont('helvetica','bold').setFontSize(20).setTextColor(30).text(titulo, M, topo);
    let y = topo + titulo.length * 8 + 2;
    if (subtituloDoDoc()) {
      doc.setFont('helvetica','normal').setFontSize(11).setTextColor(90);
      doc.text(doc.splitTextToSize(subtituloDoDoc(), CW), M, y);
      y += 10;
    } else { y += 4; }
    doc.setDrawColor(215).line(M, y, PW - M, y);
    y += 10;

    // identificação primeiro, dados técnicos depois: quem abre a evidência
    // quer saber de que teste ela é, não qual a resolução do vídeo
    /* O EMISSOR entra na ficha, e não num canto: "quem gerou isto, de qual
       conta" é a primeira pergunta de uma auditoria, e ela merece a mesma
       linha que a duração e a resolução. Desde o Build 69 ela sai para
       todos, sempre que o campo de quem emite estiver preenchido. */
    const info = ev.linhas
      .concat(linhaEmissor(mpdf)).concat(linhaErros(mpdf))
      .concat(fichaDoDoc(kept, dur, cues, plain));
    /* A10 — A CAPA QUEBRA A PÁGINA EM VEZ DE INVADIR O RODAPÉ. Uma pré-condição
       de 1890 caracteres (o campo aceita 2000) empurrava a ficha e o bloco de
       autoria até 295 mm numa folha de 297, por cima do rodapé. A ficha agora
       continua na folha seguinte, linha a linha, quando não cabe mais. */
    const LIMITE_CAPA = PH - 20;
    const novaFolhaCapa = () => { foot(); doc.addPage(); y = topo; };
    info.forEach(([k,v]) => {
      const val = doc.splitTextToSize(String(v), CW - 45);
      if (y + 8 > LIMITE_CAPA) novaFolhaCapa();
      doc.setTextColor(130).setFontSize(10).setFont('helvetica','normal').text(k, M, y);
      doc.setTextColor(30).setFont('helvetica','bold');
      val.forEach((linha, i) => {
        if (i && y + 5 > LIMITE_CAPA) { doc.setFont('helvetica','normal'); novaFolhaCapa();
                                        doc.setTextColor(30).setFont('helvetica','bold').setFontSize(10); }
        else if (i) y += 5;
        doc.text(linha, M + 45, y);
      });
      doc.setFont('helvetica','normal'); y += 8;
    });
    doc.setTextColor(150).setFontSize(8.5);
    const rodapeNota = doc.splitTextToSize(
      t('pNote') + (ev.horaVisivel ? ' ' + t('pNoteRel') : ''), CW);
    if (y + 8 + rodapeNota.length * 4.2 > LIMITE_CAPA) { novaFolhaCapa(); doc.setTextColor(150).setFontSize(8.5); }
    doc.text(rodapeNota, M, y + 8);
    doc.setTextColor(30);

    /* Bloco de autoria, só na primeira página. É onde a plataforma aparece de
       verdade: marca grande, nome, endereço e a frase que explica o que este
       documento é. Quem recebe a evidência lê a capa; as páginas seguintes ele
       folheia. */
    let cy = y + 8 + rodapeNota.length * 4.2 + 16;
    // o bloco de autoria tem ~32 mm: se não cabe, ele abre a folha seguinte
    if (cy + 32 > LIMITE_CAPA) { novaFolhaCapa(); cy = topo; }
    doc.setDrawColor(224).line(M, cy, PW - M, cy);
    marca(M, cy + 7, 13);
    doc.setFont('helvetica','bold').setFontSize(15).setTextColor(58, 63, 158);
    doc.text('__MARCAA__', M + 17, cy + 13.4);
    const wA = doc.getTextWidth('__MARCAA__');
    doc.setTextColor(30);
    doc.text('__MARCAB__', M + 17 + wA, cy + 13.4);
    doc.setFont('helvetica','normal').setFontSize(9.4).setTextColor(110);
    doc.text(SITE_DOM, M + 17, cy + 18.6);
    doc.setFontSize(8.6).setTextColor(140);
    doc.text(doc.splitTextToSize(t('ftCapa'), CW - 17), M + 17, cy + 24.6);
    doc.setTextColor(30);
    foot();

    // índice: mapa do vídeo antes das imagens, para o modelo se situar
    if (kept.length > 2 && !($('pdfIndice') && !$('pdfIndice').checked)) {
      doc.addPage();
      doc.setFont('helvetica','bold').setFontSize(13).setTextColor(25).text(t('pIndex'), M, M + 4);
      doc.setFont('helvetica','normal').setFontSize(8.5).setTextColor(150);
      doc.text(doc.splitTextToSize(t('pIndexSub'), CW), M, M + 11);
      let iy = M + 20;
      doc.setFontSize(9.5);
      /* A MESMA régua do Word. Aqui havia uma segunda conta da fala, escrita à
         mão com `cues.filter` — e ela ignorava a de-duplicação, então o índice
         do PDF dizia uma coisa e o do .docx do mesmo pacote dizia outra. */
      indiceDoDoc(kept, cues, dur, 88).forEach(l => {
        if (iy > PH - 20) { foot(); doc.addPage(); iy = M + 4; }
        if (l.cap) {
          iy += 3;
          doc.setFont('helvetica','bold').setTextColor(25)
             .text(doc.splitTextToSize(l.cap + (l.tarefa ? '   ·   ' + t('capTempo', l.tarefa) : ''), CW)[0], M, iy);
          doc.setFont('helvetica','normal');
          iy += 6;
        }
        doc.setTextColor(120).text(passoN(l.n), M, iy);
        doc.setTextColor(120).text(quando(l.quadro), M + 20, iy);
        doc.setTextColor(45).text(doc.splitTextToSize(l.texto, CW - 38)[0], M + 38, iy);
        iy += 5.6;
      });
      foot();
    }

    if (layout === 'full' || layout === 'uma') {
      const tut = ehTutorial();
      /* UMA POR PÁGINA: a imagem pode ocupar quase a folha inteira. Ela existe
         para a tela que precisa ser LIDA e não só reconhecida — um erro de
         sistema em letra miúda, uma tabela de valores. */
      const umaPorPagina = layout === 'uma';
      const LH = 4.6, MAXL = umaPorPagina ? 14 : 9, MAXIH = umaPorPagina ? 210 : 110;
      /* ---- A MEDIDA É DE CADA IMAGEM, e não do primeiro quadro ----

         O DEFEITO, relatado no uso: cortar UMA tela deformava todas as outras.
         A causa está uma linha acima do que parece — a proporção era lida de
         `kept[0]` e aplicada a todas as imagens do documento. Recortar o
         primeiro quadro mudava a proporção dele, e as outras doze passavam a
         ser desenhadas numa caixa com o formato do primeiro: esticadas.

         Ele é MAIS VELHO que o corte por quadro; o corte só o destapou. Ele já
         disparava com "colar uma tela": qualquer imagem anexada de fora com
         outra proporção — um print de celular, um recorte — deformava o
         documento inteiro, e ninguém tinha ligado uma coisa à outra.

         O Word já fazia certo (`medidaImagem` mede imagem por imagem). Era só o
         PDF que perguntava uma vez e respondia sempre a mesma coisa. */
      const medida = im => {
        const ar = (im && im.h && im.w) ? im.h / im.w : 9 / 16;
        const ih = Math.min(CW * ar, MAXIH);
        const iw = ih / ar;
        return { ih, iw, ix: M + (CW - iw) / 2 };
      };
      let yy = 0, open = false;
      const newPage = () => { if (open) foot(); doc.addPage(); yy = M; open = true; };
      newPage();
      const TXp = textosDoPasso(kept, cues, dur);   // B134
      for (let i = 0; i < kept.length; i++) {
        await respirarPdf(i);
        const f = kept[i];
        const nextT = i+1 < kept.length ? kept[i+1].t : dur + 0.001;
        let lines = [];
        /* B134: embaixo da imagem vai o DETALHE (o que foi feito), e não mais a
           fala crua; com ou sem transcrição. */
        if (TXp[i].detalhe) {
          doc.setFont('helvetica','normal').setFontSize(9.3);
          /* PELA MESMA PORTA DOS OUTROS FORMATOS. Aqui havia uma CÓPIA da conta
             antiga — a que reimprimia a frase do quadro anterior com "…" na
             frente. Ela sobreviveu ao conserto porque nunca chamou a função:
             era uma segunda lista à mão fazendo a mesma pergunta, e o PDF
             continuou repetindo a fala enquanto o HTML já não repetia.

             É o defeito que mais custou a este projeto, na sua forma clássica:
             duas verdades para a mesma coisa, e uma delas envelhece sozinha. */
          const said = TXp[i].detalhe;
          lines = said ? doc.splitTextToSize(said, CW) : [];
          if (lines.length > MAXL) lines = lines.slice(0, MAXL).concat('[...]');
        }
        /* Onde a anotação entra muda com o modelo. Na evidência ela é a
           expectativa e vem ACIMA da imagem, porque expectativa se lê antes do
           resultado. No passo a passo ela é o título do passo, e um título não
           mora embaixo do próprio conteúdo. */
        const hora = horaDe(f.t);
        const abreP = RPp.ordem(f) === 0;
        const titP = TXp[i].titulo;
        const cabTxt = (tut
          ? passoN(RPp.num(f)) + (titP ? '  —  ' + titP : '')
          : passoN(RPp.num(f)) + (abreP && titP ? '  —  ' + titP : '') +
            (RPp.telas(f) > 1 ? '  ·  ' + (RPp.ordem(f)+1) + '/' + RPp.telas(f) : '') +
            '   ·   ' + quando(f) + (hora && !f.colado ? '   ·   ' + hora : '')) +
          /* O selo do tipo, no cabeçalho e não num bloco novo: a altura de cada
             bloco desta página é somada à mão, e uma linha a mais aqui seria
             uma conta a mais para errar. No cabeçalho ele já é quebrado pelo
             `splitTextToSize` que existe. */
          seloDoTipo(f);
        doc.setFont('helvetica','bold').setFontSize(tut ? 11.5 : 11);
        const cabL = doc.splitTextToSize(cabTxt, CW - 24);   // 24 mm do "frame i de n"
        doc.setFont('helvetica','normal').setFontSize(9.6);
        const notaL = (!tut && titP && !abreP) ? doc.splitTextToSize(titP, CW) : [];
        const ocrH = f.ocr ? 9 + Math.min(6, doc.splitTextToSize(f.ocr, CW).length) * 3.9 : 0;
        /* A folga do fim encolhe quando há anotação. Sem isso o bloco passava de
           281 mm por menos de um milímetro e cada passo virava uma página
           inteira — um documento de 40 passos com 40 páginas quase vazias. */
        const gapFim = (notaL.length || cabL.length > 1) ? 6.5 : 9;
        const cabH = 6 + (cabL.length - 1) * 5;
        /* O capítulo entra na conta da altura ANTES da quebra de página. Somar
           depois colocaria o título de uma tarefa no rodapé de uma página e o
           primeiro passo dela na seguinte, que é o único jeito de um capítulo
           atrapalhar em vez de ajudar. */
        const linCap = linhasPdf[i];
        const capTxt = (linCap && linCap.capAbre)
          ? linCap.capitulo + (linCap.tarefa ? '   ·   ' + t('capTempo', linCap.tarefa) : '') : '';
        const capH = capTxt ? 12 : 0;
        const { ih, iw, ix } = medida(telaDe(f));
        const blockH = capH + cabH + notaL.length * 4.8 + (notaL.length ? 1.5 : 0) + ih +
                       (lines.length ? 6 + lines.length * LH : 0) + ocrH + gapFim;
        /* ---- A SOBRA VAI ENTRE OS BLOCOS, E NÃO NO PÉ DA PÁGINA ----

           Medido num documento real: dois passos por página e 27 mm de branco
           embaixo, repetidos por sessenta páginas. Um terceiro bloco não cabe —
           a conta é essa mesmo —, mas o branco todo junto no fim faz cada
           página parecer cortada, como se o gerador tivesse desistido no meio.

           Distribuir a sobra ENTRE os blocos não ganha espaço nenhum: ganha uma
           página que parece desenhada. O respiro é limitado a 14 mm para que
           uma página com um bloco só não vire um bloco boiando. */
        if (yy + blockH > PH - 16) newPage();
        else if (umaPorPagina && yy > M + 1) newPage();
        if (capTxt) {
          doc.setFont('helvetica','bold').setFontSize(13).setTextColor(58, 63, 158)
             .text(capTxt, M, yy + 4);
          doc.setDrawColor(220).line(M, yy + 6.6, PW - M, yy + 6.6);
          yy += capH;
        }
        doc.setFont('helvetica','bold').setFontSize(tut ? 11.5 : 11).setTextColor(25)
           .text(cabL, M, yy + 3, { lineHeightFactor: 1.28 });
        doc.setFont('helvetica','normal').setFontSize(8).setTextColor(150)
           /* "frame 1 de 119" era a única palavra inglesa de um documento que
              chama tudo de Passo. Agora ela usa o mesmo rótulo do corpo — e
              conta IMAGENS, que é o que este canto sempre disse: quantas telas
              existem, não quantos passos. */
           .text(t('pFrameOf', i+1, kept.length, t('pImagem')), PW - M, yy + 3, { align:'right' });
        yy += cabH;
        if (notaL.length) {
          doc.setFont('helvetica','normal').setFontSize(9.6).setTextColor(35);
          doc.text(notaL, M, yy + 3, { lineHeightFactor: 1.3 });
          yy += notaL.length * 4.8 + 1.5;
        }
        /* A imagem vem de `linhasPdf`, que é a MESMA lista que alimenta o
           HTML, o Markdown e a planilha. Ela já é o JPEG do arquivo, montado
           uma vez: pedir a imagem outra vez aqui seria transcodificar duas
           vezes o mesmo quadro e — pior — abrir a porta para o PDF e o HTML
           carregarem bytes diferentes com o mesmo SHA-256 impresso ao lado. */
        doc.addImage(linhasPdf[i].img, linhasPdf[i].imgFmt, ix, yy, iw, ih);
        yy += ih;
        if (lines.length) {
          yy += 6;
          doc.setFontSize(9.3).setTextColor(55);
          doc.text(lines, M, yy, { lineHeightFactor: 1.32 });
          yy += lines.length * LH;
        }
        if (f.ocr) {
          yy += 5;
          doc.setFont('helvetica','normal').setFontSize(7.6).setTextColor(140);
          doc.text(t('pOcr'), M, yy);
          yy += 4;
          doc.setFontSize(8.4).setTextColor(95);
          const oc = cortarLinhas(doc.splitTextToSize(f.ocr, CW), 6);
          doc.text(oc, M, yy, { lineHeightFactor: 1.3 });
          yy += oc.length * 3.9;
        }
        /* Quantos blocos ainda cabem depois deste? Se nenhum, a sobra desta
           página é distribuída aqui — e não deixada toda no pé. */
        const cabeMais = (yy + gapFim + blockH) <= PH - 16;
        yy += gapFim + (cabeMais ? 0 : Math.min(14, Math.max(0, (PH - 16 - yy - gapFim) / 2)));
        doc.setTextColor(30);
      }
      foot();
    } else {
      const cols = 2, gap = 8, cellW = (CW - gap) / cols;
      /* Mesma correção na grade: cada célula tem a proporção da SUA imagem. A
         fileira já crescia pela mais alta (`rowH`), então nada mais precisou
         mudar para telas de tamanhos diferentes conviverem na mesma página. */
      const medidaG = im => {
        const ar = (im && im.h && im.w) ? im.h / im.w : 9 / 16;
        const ih = Math.min(cellW * ar, 74);
        return { ihG: ih, iwG: ih / ar };
      };
      let col = 0, top = M + 6, rowH = 0;
      doc.addPage();
      doc.setFont('helvetica','bold').setFontSize(12).text(t('pFramesH'), M, M);
      /* UM `for`, e não `forEach`: um laço com `await` dentro de um
         `forEach` não espera nada — cada volta viraria uma promessa solta,
         e as páginas sairiam fora de ordem. */
      const TXg = textosDoPasso(kept, cues, dur);   // B134
      for (let i = 0; i < kept.length; i++) {
        await respirarPdf(i);
        const f = kept[i];
        // a célula cresce conforme o que existe: hora de relógio e anotação
        // não podem se sobrepor à imagem da linha de baixo
        doc.setFont('helvetica','normal').setFontSize(7.4);
        const hora = horaDe(f.t);
        /* CORTE COM MARCA, e não corte mudo.
           Três linhas é o que cabe no cartão da grade, e o teto é legítimo. O
           que não é legítimo é a anotação chegar cortada ao chamado sem
           nenhum sinal: quem lê o PDF vê uma frase que termina no meio e não
           tem como saber se foi a pessoa que parou de escrever ou se foi o
           layout. Com a anotação subindo para 600 caracteres, isso deixou de
           ser raro. O irmão desta função, o layout de página cheia, já faz o
           certo. */
        const notaG = TXg[i].titulo ? cortarLinhas(doc.splitTextToSize(TXg[i].titulo, cellW), 3) : [];
        const { ihG, iwG } = medidaG(telaDe(f));
        const blockH = ihG + 7 + (hora ? 3.6 : 0) + notaG.length * 3.4;
        if (col === 0 && top + blockH > PH - 18) { foot(); doc.addPage(); top = M; }
        const x = M + col * (cellW + gap) + (cellW - iwG) / 2;
        doc.addImage(linhasPdf[i].img, linhasPdf[i].imgFmt, x, top, iwG, ihG);
        let cy2 = top + ihG + 4.5;
        doc.setFont('helvetica','bold').setFontSize(8.5).setTextColor(60)
           .text(passoN(RPp.num(f)) + '  ·  ' + quando(f), x, cy2);
        if (hora) {
          cy2 += 3.6;
          doc.setFont('helvetica','normal').setFontSize(7).setTextColor(130).text(hora, x, cy2);
        }
        if (notaG.length) {
          cy2 += 3.4;
          doc.setFont('helvetica','normal').setFontSize(7.4).setTextColor(60);
          doc.text(notaG, x, cy2, { lineHeightFactor: 1.25 });
        }
        doc.setTextColor(30);
        rowH = Math.max(rowH, blockH); col++;
        if (col === cols) { col = 0; top += rowH + 4; rowH = 0; }
      }
      foot();
    }

    /* As impressões digitais vão num anexo, e não sob cada imagem: 64 caracteres
       hexadecimais embaixo de uma figura são ruído, e na grade de 6 por página
       simplesmente não cabem. Em anexo elas ficam conferíveis em lista, que é
       como alguém realmente verifica hash. */
    /* SEM IMPRESSÃO DIGITAL, DIGA ISSO. Antes a seção simplesmente não existia
       — e um anexo ausente é indistinguível de um anexo esquecido. Quem recebe
       a evidência não tem como saber se as imagens não foram conferidas ou se o
       gerador falhou; e é justamente essa pessoa que precisa saber. A frase é
       curta e vai no rodapé da capa, onde ela é lida junto do resto da ficha. */
    if (!kept.some(f => f.hash)) {
      doc.setTextColor(150).setFontSize(8.5);
      doc.text(doc.splitTextToSize(t('pSemHash'), CW), M, PH - 26);
      doc.setTextColor(30);
    }
    if (kept.some(f => f.hash)) {
      doc.addPage();
      doc.setFont('helvetica','bold').setFontSize(13).setTextColor(25).text(t('pHashH'), M, M + 4);
      doc.setFont('helvetica','normal').setFontSize(8.5).setTextColor(150);
      const sub = doc.splitTextToSize(t(pdfLeve ? 'pHashSubLeve' : 'pHashSub'), CW);
      doc.text(sub, M, M + 11);
      let hy = M + 13 + sub.length * 4;
      kept.forEach((f, i) => {
        if (!f.hash) return;
        if (hy > PH - 22) { foot(); doc.addPage(); hy = M + 4; }
        doc.setFont('helvetica','bold').setFontSize(8.6).setTextColor(60)
           .text(passoN(RPp.num(f)) + '  ·  ' + quando(f), M, hy);
        hy += 4.2;
        doc.setFont('courier','normal').setFontSize(7.6).setTextColor(95);
        doc.text(doc.splitTextToSize(f.hash, CW), M, hy);
        hy += 7.4;
      });
      doc.setTextColor(30);
      foot();
    }

    // A04: a transcrição integral no fim é escolha; a fala de cada passo continua junto da imagem
    if (plain && !($('pdfTrFim') && !$('pdfTrFim').checked)) {
      doc.addPage();
      doc.setFont('helvetica','bold').setFontSize(13).text(t('pFullTr'), M, M + 4);
      let ty = M + 14;
      doc.setFont('helvetica','normal').setFontSize(9.5);
      const items = cues.length
        ? cues.map(c => '[' + fmt(c.a) + ']  ' + c.t).flatMap(l => doc.splitTextToSize(l, CW))
        : doc.splitTextToSize(plain, CW);
      items.forEach(line => {
        if (ty > PH - 20) { foot(); doc.addPage(); ty = M + 4; }
        doc.text(line, M, ty); ty += 5;
      });
      foot();
    }

    /* O `save` também é síncrono, e num documento grande ele é o trecho mais
       longo de todos: é ali que o arquivo inteiro é escrito. A frase muda e a
       tela é pintada ANTES — senão o último aviso visível seria "quadro 40 de
       40", parado, durante os segundos em que nada parece acontecer. */
    avisoPdf(t('pdfSalva'), 1);
    await pintou();
    /* A09 — O PDF PASSA A SER ANOTADO COMO A ÚLTIMA SAÍDA. `doc.save` baixava
       sem passar pela porta que anota (`saidaCrua`), e o "Baixar de novo" da
       tela final entregava o arquivo ANTERIOR: quem gerava Markdown e depois o
       PDF recebia o .md de novo. `doc.save` é `output('blob')` + download; aqui
       são os mesmos dois passos, com a anotação no meio. */
    {
      const blobPdf = doc.output('blob');
      tamanhoPdf = blobPdf.size;
      saidaCrua = { blob: blobPdf, nome: base + '.pdf' };
      entregar(blobPdf, base + '.pdf');
    }
    /* `doc.save` é a porta do jsPDF, e não a nossa: sem estas linhas o PDF era
       a única saída do produto que não contava que tinha saído — e a única de
       onde não dava para fechar o caso do roteiro.

       As duas chamadas moram dentro do `baixarBlob()`, por onde passam DOCX,
       PPTX, ZIP, SCORM, HTML e Markdown. O PDF não passa por lá, e o preço
       disso foi silencioso e caro: quem chegava pelo link de um caso, extraía
       e clicava no botão RECOMENDADO — que para a evidência é justamente o
       PDF — não recebia o "marcar este caso como feito". A rodada paga não
       fechava pelo seu próprio caminho principal, e sem erro nenhum: o
       documento saía, e o botão simplesmente não aparecia. */
    registrarSaida();
    documentoSaiu('pdf');
    $('pdfStatus').innerHTML = `<span class="ok">${t('pdfDone')}</span>${t('pdfDone2', kept.length, page)}` +
      (tamanhoPdf ? esc(t('pdfTam', tamanhoLegivel(tamanhoPdf))) : '');
    } catch (e) {
      /* ---- SEM ESTE `catch`, A LINHA MENTE ATÉ O FIM ----
       *
       * O `finally` abaixo soltava o botão, mas ninguém dizia o que tinha
       * acontecido: a linha de status ficava parada em "Montando o PDF…" para
       * sempre e o erro virava uma rejeição não tratada, que só aparece no
       * console do navegador. Do lado de quem usa isso é exatamente o relato
       * que chegou do campo — "algumas vezes o PDF não foi gerado" —, sem
       * nenhuma pista do porquê e sem saber se a gravação se perdeu.
       *
       * O `finally` conserta o botão; ele não conserta a frase. São duas
       * coisas, e faltava a segunda. */
      $('pdfStatus').innerHTML = '<span class="err">' +
        esc(t('pdfFalhou', (e && e.message) || String(e))) + '</span>';
      throw e;
    } finally {
      /* E ELE SOLTA O BOTÃO ACONTEÇA O QUE ACONTECER. Este caminho não tinha
         `try/finally` nenhum: um erro no meio da montagem deixava o `#go`
         desabilitado para sempre, e a pessoa ficava sem poder nem tentar de
         novo — sem mensagem, porque a linha de status tinha ficado no
         "Montando o PDF…". As outras cinco saídas já fechavam assim. */
      if ($('pdfBarWrap')) $('pdfBarWrap').classList.add('hide');
      for (const b of [$('go'), ...espelhosPdf()]) {
        b.classList.remove('montando'); b.removeAttribute('aria-busy');
      }
      $('go').textContent = t('pdfBtn');
      trabalhando(false, 'saida');
      emUso.delete('go'); $('go').disabled = false;
      /* O espelho copia rótulo e estado do original: repintado depois que o
         original voltou a ser "Gerar PDF", ele volta junto. */
      try { pintarRecomendado(); } catch (e) {}
    }
  };
})();
