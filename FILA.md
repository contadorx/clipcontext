# A fila — builds, decisões e sequência

**Aberta em:** 23/08/2026
**Substitui, como ordem de execução:** `ALTERACOES.md` (119 itens), o backlog
consolidado de 22/08 (108 itens) e a seção "ordem" do `SEQUENCIA-DE-BUILDS.md`.
Aqueles três continuam valendo como **catálogo** — é lá que mora a descrição de
cada item. Aqui mora a **ordem**, e só ela.

**Medida contra:** a árvore de 22/08 que está publicada na Vercel, e o banco de
produção `kjlnyyblhanficgpends`, consultado ao vivo em 23/08.

---

## As regras que produziram esta ordem

Você deu três, e elas mandam mais que a gravidade dos documentos:

1. **Impedimento primeiro.** O que impede *trabalhar* vem antes do que impede
   *vender*. Uma régua que não roda fora de uma máquina custa mais que uma
   frase errada, porque a frase errada é achável e a régua quebrada esconde as
   próximas.
2. **Depois o fácil.** Entre dois itens do mesmo peso, ganha o de menor esforço
   e menor risco de mexer. Uma tarde com dez itens fechados vale mais que uma
   semana com um.
3. **Pagamento no fim, ou sob demanda. Drive no fim.** Nenhum build de 1 a 9
   depende de tocar na Stripe ou no Google. Onde a Stripe aparece antes
   (Build 6), é **leitura** do que ela já manda — não é reconectar nada.

E uma quarta, que você acrescentou no meio do Build 1: **o escopo do build é
aceito antes de eu mexer.** Antes de cada build eu escrevo o que vai acontecer
nele — os itens, o que muda na tela, o que pode quebrar — e espero seu aceite,
do mesmo jeito que faço com as decisões. O caminho pode mudar, e mudar antes é
barato.

Isso não anula a regra do parágrafo anterior sobre as **decisões**: cada uma
tem um caminho padrão, para que uma decisão pendente não segure um build já
aceito. O que passa a exigir aceite é o **escopo**, não cada decisão.

## Como um build é liberado

A regressão inteira leva ~70 minutos. Pagá-la a cada build cobra uma hora e dez
por uma mudança de duas linhas — e o custo real não é o relógio: é que a espera
ensina a pular a régua.

| | quando | quanto |
|---|---|---:|
| `bash testes/liberar.sh` | **cada build** | ~1–3 min |
| `bash testes/rodar.sh` | **a cada cinco builds**, e antes de publicar | ~50–70 min |

**A cadência mudou em 27/08, por instrução do Leandro:** a pista específica em
todo build, a esteira inteira a cada cinco. O motivo é o custo medido — dos
Builds 23 ao 31, a esteira completa rodou onze vezes e reprovou seis, e todas as
seis foram apanhadas pelo diff (a pista específica cobre as réguas que o build
toca). O que a esteira inteira pega, e a específica não, é o efeito colateral em
régua que o mapa do diff não liga — foi o caso do `fluxo.mjs` no Build 27 e do
`miudos.mjs` no Build 29. Cinco builds é a distância que ele aceitou carregar
desse risco.

A pista de liberação roda em três partes: o chão (`build.py` e o TypeScript),
os doze contratos estáticos — sem navegador e sem servidor, catorze segundos —,
e **as réguas que cobrem os arquivos que este build tocou**, derivadas do `git
diff` por uma tabela escrita à mão. Ela sobe o Next só quando alguma régua do
diff precisa dele.

E ela diz, no rodapé, **quantas réguas ficaram de fora**. Um recorte silencioso
lê-se como "cobri tudo"; este diz o número.

---

## Onde estamos hoje — medido, não lembrado

| | |
|---|---|
| Repositório interno | estava em `7c90a97` (19/08); **sincronizado hoje** com a árvore de 22/08 |
| Migrações no banco | 44 aplicadas · repositório tinha as 44 · **duas novas aplicadas hoje** |
| `build.py` | roda, sai 0, gera `app.html` (1,3 MB) e o offline (1,66 MB) |
| `next build` | roda, sai 0 |
| Regressão | roda **nesta máquina agora** — ver "o que foi destravado" |

### O que foi destravado hoje, e que não estava na lista

A suíte não rodava fora da máquina de origem por **três motivos**, e nenhum
deles é código do produto:

- `testes/amostras.py` precisa de Pillow e de um `ffmpeg` com o demuxer
  `image2`. O `ffmpeg` que vem com o Playwright **não tem** `image2` — só
  `image2pipe` — e falha com "No such file or directory", que lê como arquivo
  faltando e não como demuxer faltando. Sete testes caíam com
  `ENOENT /tmp/amostra.webm` e o diagnóstico honesto era indistinguível de "o
  produto quebrou".
- `testes/_medir.mjs`, `_pdf.mjs` e `_pip.mjs` ainda carregam
  `RAIZ='/root/walkstamp'` escrito à mão. Os outros 140 já derivam de
  `_caminhos.mjs`; estes três ficaram para trás.
- Sem isso, `rodar.sh` termina imprimindo os que falharam e **sai zero**. Uma
  esteira que sempre acaba em verde ensina a não olhar.

Os dois primeiros estão resolvidos neste build. O terceiro também.

---

## DEC-16 — Apontar na tela durante a gravação *(decidida 06/09, entregue no Build 56)*

**O pedido, do campo e de muita gente:** "queria abrir determinada tela e já
fazer a marcação — setas, um retângulo — para não esquecer". Marcar depois já
existia, na lente. Marcar **agora** não, e o "depois" custa caro: quarenta telas
adiante ninguém lembra qual campo da tela 12 estava errado.

**O que foi medido antes de decidir:**

- a marcação já era **vetor**, e não pixel: `f.marcas` normalizado de 0 a 1,
  queimado só na exportação (`queimarTarjas`). Anotar ao vivo custa um `push`
  num array, e não um canvas de 1920 redesenhado no meio da captura;
- a prévia já era um SVG `viewBox="0 0 1000 1000"` com
  `preserveAspectRatio="none"` — desenha igual numa figura de 300px e numa de
  1920, então a janelinha pode ser pequena sem que a marca saia do lugar;
- a janelinha **já sabia crescer e voltar a encolher**: `trocarTamanhoPip()`
  fecha e reabre, e a gravação sobrevive porque não passa por ali.

**As três decisões que o build tomou:**

1. **A captura PARA enquanto se aponta.** O editor é uma janela por cima da tela
   compartilhada, e o padrão desta ferramenta é gravar o monitor inteiro: sem a
   pausa, os quadros seguintes sairiam com a nossa ferramenta desenhada em cima
   do sistema do cliente. A pausa é a que já existe — o relógio segue correndo,
   porque a hora de parede tem que continuar verdadeira. Quem já estava pausado
   continua pausado ao fechar.
2. **Só seta, retângulo e caneta.** Tarja e recorte MUDAM a figura, e mudar
   figura no meio de uma gravação numa janela pequena é o gesto que não se pode
   errar. Eles ficam na revisão, com a imagem grande e o engano reversível.
3. **A marcação vai para o espelho em disco.** A imagem já sobrevivia a uma
   queda do navegador; a seta feita ao vivo passou a sobreviver também. A imagem
   no espelho continua **limpa** — a marca vai como lista, porque um espelho já
   queimado é uma cópia que ninguém desfaz.

**E uma correção minha, do que eu tinha dito antes de medir:** eu disse que a
edição ao vivo entraria no catálogo pago "como as outras marcações". Está
errado, e o próprio código desmente: seta, retângulo e caneta são **grátis** na
lente desde sempre. O que é pago é *acabamento* — a tarja de classificação, o
campo de emissor, a contagem de erros na identificação. Marcar uma tela é
**prova**, e prova não se cobra. O recurso nasceu grátis.

---

## DEC-26 — O diagnóstico de uso: PDF, passos e janelinha *(decidida 02/12, Builds 76 a 79)*

**O pedido:** um diagnóstico do app com foco no uso real (gravar passos com a
janelinha e gerar o PDF), feito fora daqui sobre o `app.html` da versão
`2026.10.21-15`. Ele trouxe 26 itens (A01 a A26) com evidência por linha; cada
um foi conferido no código atual antes de entrar num build. O A20
(telemetria) já estava resolvido pelos Builds 69 e 75. Quem pediu acrescentou
uma reclamação real: **continuar uma gravação** depois de reabrir o projeto,
que não existe hoje (gravar de novo apaga os quadros, `trocarQuadros([])`).
Virou o **A27**.

| build | o quê |
|---|---|
| 76 | não perder trabalho e entregar a evidência certa: A26, A01, A02, A08, A09, A10, A23 |
| 77 | a janelinha com contexto: A05, A07, A16, A18 |
| 78 | o PDF com escolha de peso e extensão: A03, A04, parte do A15 |
| 79 | corrigir sem regravar: A13 e **A27 (continuar a gravação)**; A06 adiado |

Num ciclo próprio, depois: A11 e A12 (o contrato da verificação), A14
(recuperar depois de uma queda), A19, A21, A22 e A24.

**Sobre o PDF pesado:** na amostra do diagnóstico, 98% do peso são as imagens,
guardadas sem perda (PNG); a compressão do jsPDF já está ligada, e JPEG em
tudo **piorou** 30%. O caminho é o PDF leve opcional do Build 78 (−19% a −36%,
conferindo que centavos e códigos continuam legíveis).

### Bateria dos Builds 129–134 *(04/12)*

173 ok, 3 pulados, 12 vermelhos na primeira passada. Três eram de produto:
- **`gratis`:** escolhido o arquivo, o estado "sem material" só saía no relógio
  de 0,7 s, e nesse meio tempo o conferir e o baixar continuavam escondidos.
  Agora ele acompanha as travas (`passos()`) na mesma batida.
- **`egressao` e `pacote`:** o pedido do Pix (B131) ao próprio site não estava
  declarado. Entrou na linha da hospedagem da matriz de egressão (a página de
  privacidade diz isso nos cinco idiomas) e nas duas réguas.
- **`comentario`, `reabrir`, `trocar`:** o B134 punha maiúscula também na
  anotação digitada. Agora só o que vem da fala ganha maiúscula; o digitado fica
  como foi escrito.
O resto era régua cobrando o desenho anterior (`ux`: sobrou uma opção nos
ajustes; `pdfperfis`: a fala agora começa com maiúscula).

### Build 147 — revisão do site (pt e en) e do blog *(07/12)*
Pedido: "faz uma revisão no site, tem tabela errada, menção a 5 idiomas quando só tem pt e inglês".
- Revisadas as 30 páginas (15 pt + 15 en) e os 16 artigos contra o produto de hoje; ~130 trocas nos arquivos-fonte.
- **Idiomas:** a home dizia "5 idiomas" como fato do site; agora "Ferramenta em 5 idiomas" (o site é pt e en).
- **Fluxo antigo:** "escolha o cenário no passo 1", "passo 3 (Revisão)", "passos 3 e 4", "Contexto para IA é o padrão", "modelo de saída" → Tipo do documento, que começa em Genérico e troca no fim; etapas Entrada, Conferir e Baixar.
- **Janelinha:** Marcar, + Tela, Erro, Destacar, Pausar, Parar; sem a caixa de comentário antiga; aviso do Windows/Mac; "janelinha flutuante/mini window/control window" → janelinha/small window.
- **Tabelas:** formatos (PDF, Word, HTML, Markdown, PowerPoint, Jira, CSV, ZIP, JSON) no comparativo, no Steps Recorder e nos termos; SHA-256 em toda tela; limite de capturas 300 (ajustável até 2000); nomes dos tipos na tabela da Ajuda; layout 1, 2 ou 6 por página; modelo de voz ~206 MB; datas "Atualizado em 7 de dezembro de 2026".
- **Contradições:** biblioteca de PDF (nosso endereço; jsDelivr só de reserva), tela inteira x janela, versão offline enviada por e-mail (Termos e Privacidade alinhados), nomes de botões ("Ler o texto da tela", "apagar o modelo de voz baixado", "Ajuda e contato").
- **Blog:** o "link pronto para Zephyr, Jira e TestRail" (não existia) virou o que existe (resumo para o Jira; PDF anexado; link que abre a ferramenta com o caso); formatos; ambiente só no tipo Evidência (DEV, QAS, PRD, SBX); verificação pelo .zip ou .json; hash "quando a imagem entra no documento"; prazos do SolMan; "800" igual em pt e en; uma frase da janelinha onde o fluxo é descrito.
- Home: novidades atualizadas (regravar uma tela, Destacar, 1/2/6 por página).
- Na ferramenta: o aviso de tipo assumido dizia "trocar na etapa 1" → "a qualquer hora, também no Baixar".
- Não mexido, para o autor conferir: nota SAP 3585220 e fim do SolMan em 2027; situação do adiamento de IBS/CBS; números de Brynjolfsson e Hitt e a atribuição do relatório dos 95%.
- Réguas: paginas, cinco, legal, ajuda (passou a medir com o menu do "?" fechado), buscaajuda, vitrine, cenarios, comparar, chaves, folha, egressao, terceiros, matriz, apoiar, verificador, seo, dobrafig, idiomas, contradicao, promessa, b113, b114, b131, b122, b137, b138, b144, b145 — todas passam.

### Build 146 — o vídeo de primeiro uso na home *(06/12)*
- A home em português ganhou, logo depois da dobra, a seção **"Do clique ao PDF em 1 minuto"**: o vídeo do Build 145 (com a capa, webm/mp4 e a legenda), "Abrir a ferramenta" e "Treinar num sistema de mentira".
- O vídeo não é copiado para a raiz: a home aponta para `/app/demo/tutorial.pt.*`, que já sobe no pacote da ferramenta (2026.12.04-33). Nas outras línguas a seção não aparece (ainda não há vídeo nelas).
- Tema e raiz regerados (`walkstamp-tema.zip`, `walkstamp-raiz.zip`) — levam junto o texto do Pix na privacidade, que estava pendente.
- Réguas do site: paginas, cinco, dobrafig, buscaajuda, seo, folha, b113, b114, b131 — todas passam.

### Build 145 — o vídeo de primeiro uso *(04/12)*
- `public/demo/tutorial.pt.mp4` (68 s, 1,2 MB), `.webm`, capa `.jpg` e a legenda `.vtt`. A legenda vai gravada na imagem e também em texto, para publicar em outro lugar.
- Gravado com o app de verdade e o sistema de treino num palco de 1280×720 (`brand/gerar/tutorial.mjs` + `montar-tutorial.py`): marcar as opções, Gravar, a janela do Chrome, o percurso no Portal de Pedidos com Marcar, Destacar com o texto ampliado, Parar, conferir, telas por página e o PDF real.
- A ferramenta oferece o vídeo na dica "1 de 3" ("Ver o vídeo (1 min)") e no menu de ajuda, numa janela por cima. Só em português por enquanto: nas outras línguas e no offline o botão sai.
- Régua nova `b145.mjs` (197).

### Build 144 — o sistema de treino *(04/12)*
- `public/demo/treino.html`: um "Portal de Pedidos" de mentira, numa página só e sem nada de fora, com o roteiro no topo — 1 Abra o pedido 4500012345 · 2 Clique em Aprovar · 3 Veja a mensagem de sucesso — e o passo da vez em destaque. No fim diz como voltar ao Walkstamp e parar. Cinco idiomas (`?lang=`).
- A ferramenta aponta para ele na dica "1 de 3" ("Quer treinar antes? Abrir o sistema de treino") e no menu de ajuda, numa aba nova e no idioma da ferramenta. No arquivo offline o link sai (não há o treino ao lado).
- Vai no pacote da HostGator em `app/demo/treino.html`. O `build.py` passa a aceitar esse único HTML em `public/demo/` (não é rota do site).
- Régua nova `b144.mjs` (196).

### Build 143 — a ajuda do seletor de tela *(04/12)*
Pedido: "a primeira utilização é difícil". O ponto em que ela trava é a janela do Chrome "Escolha o que compartilhar".
- Enquanto essa janela está aberta, a página mostra embaixo (fora do meio, onde o Chrome a abre) um desenho dela com **1 Tela inteira** e **2 Compartilhar** marcados, e três linhas do que fazer. Não é um passo a mais: o Gravar continua abrindo o seletor no primeiro clique.
- Aparece até a primeira gravação dar certo; cancelar a faz voltar. A mensagem de cancelado agora diz como tentar de novo.
- Régua nova `b143.mjs` (195), com um seletor falso que fica aberto até a régua responder.

### Build 142 — telas por página, à vista *(04/12)*
Relato: "o PDF default é figuras pequenas? queria que isso ficasse visível — figura única, duas ou várias — com um select antes de baixar".
- Era: o leiaute "Automático" virava a grade de 6 por página quando não havia fala — justamente o genérico "só as telas". A escolha morava fechada em "Opções do PDF".
- Agora o Baixar tem **Telas: 1 por página — grande · 2 por página · 6 por página — miniaturas**, logo abaixo do Gerar PDF (o mesmo `#layout` das opções, espelhado). O genérico e o automático começam em **2 por página**; a Ata continua na grade, e o seletor mostra.
- b127 cobrava "Word" nos outros formatos e não devolvia código de saída (por isso a bateria não viu): corrigida.
- Régua nova `b142.mjs` (194).

### Bateria completa depois dos Builds 136–141 *(04/12)*
- 182 ok · 3 pulados (precisam do vídeo de uma hora) · 8 falharam — todos cobrando o desenho anterior ao Build 137 ("nenhum tipo vem escolhido", Word nos outros formatos, ajustes à vista). Atualizados: modelos, cenarios, paridade, cenario1, lente2, saidarec, b86, b130.
- Um deles era defeito de verdade: com o genérico já escolhido de saída, o tipo lembrado da visita anterior não voltava. Agora o lembrado ganha do genérico.

### Build 141 — o fonte da ferramenta em partes *(04/12)*
- `src/template.html` (27.640 linhas) virou 12 partes em `src/app/` — estilo, telas, textos dos cinco idiomas, entrada, gravação e janelinha, transcrição, conferir e revisão, documento e edição, saídas. O `build.py` (`ler_app()`) junta na ordem do nome, sem nada entre elas.
- Conferido byte a byte: o texto juntado é o arquivo antigo, e o `app.html` e o offline saem iguais aos de antes (tirando o número da versão).
- As réguas que liam o fonte leem por `testes/_fonte.mjs` (numeros, promessa, terceiros, matriz, chaves, tabelas); `liberar.sh` e `empacotar.sh` olham `src/app/`. O mapa das partes está em `src/app/LEIA-ME.md`.
- Réguas por comportamento: as novas (b137–b140) cobram estado (o tipo escolhido, a imagem trocada, o tempo na faixa) e não posição de pixel. As antigas passam a ser convertidas quando quebrarem, uma a uma — converter 190 de uma vez seria trocar o instrumento inteiro sem rede.

### Build 140 — a espera da transcrição com tempo *(04/12)*
- A previsão "faltam ~N" já existia, mas só entrava depois de o ritmo ser medido duas vezes; até lá a linha dizia só a porcentagem. Agora diz "calculando o tempo que falta…" desde o começo.
- Com telas na mesa, a faixa de baixo diz "Pode conferir as telas enquanto isso." — e o aviso sai quando a transcrição acaba.
- Régua nova `b140.mjs` (193), que faz um vídeo de dois minutos com o ffmpeg se faltar.

### Build 139 — regravar uma tela só *(04/12)*
- Cada cartão do conferir ganhou **Regravar esta tela** (ícone de gravação, ao lado do lápis). Ele abre a gravação como o "Continuar", sem transcrição; o primeiro **Marcar** na janelinha troca a imagem daquele passo — mesma posição, mesmo tempo no vídeo, mesmo título e mesmo texto — e a gravação para sozinha.
- O que a gravação guardou além disso sai; a escolha da transcrição volta ao que era. Parar sem marcar não muda nada, e o conferir avisa.
- Régua nova `b139.mjs` (192).

### Build 138 — a primeira gravação guiada *(04/12)*
- Só na primeira vez, três dicas curtas no momento de cada uma: **1 de 3** na entrada, acima dos cartões ("Clique em Gravar a tela, escolha a janela do sistema e faça o percurso falando o que faz"); **2** na janelinha (a dica do Build 121); **3 de 3** no conferir, logo abaixo da barra ("Passe os olhos nas telas, tire o que não serve e clique em Gerar PDF").
- Somem no "Entendi" ou no gesto que pedem (gravar/abrir um vídeo; baixar) e não voltam.
- A linha "Vai transcrever enquanto grava · Trocar" saiu do cartão de gravar: a caixa "Sem transcrição" diz o mesmo; a transcrição do Meet continua no "Mais opções".
- Régua nova `b138.mjs` (191). b122 atualizada (e passou a devolver código de saída).

### Build 137 — o caminho principal à vista *(04/12)*
Pedido: deixar à vista só gravar → marcar → conferir → baixar PDF (e Word), com "sem transcrição" e "só as marcadas" como opções fortes; o resto escondido; o tipo começando genérico.
- **Tipo:** nasce "Genérico (só as telas)" já escolhido, numa linha ("Tipo do documento: … · Trocar o tipo"); os outros tipos abrem no Trocar. Também dá para trocar no fim, no painel Baixar. O genérico numera "Passo".
- **Entrada:** "Sem transcrição — só as telas" e "Só as telas que eu marcar" à vista no cartão de gravar. Drive, projeto, transcrição do Meet e ajustes foram para "Mais opções" (fechado).
- **Conferir:** a barra ficou com Aplicar limpeza, Conferir os passos e "Mais ▾" (o antigo Organizar), que agora guarda também Descartar sem fala e Juntar mesmo app.
- **Baixar:** Gerar PDF com o Peso ao lado e Word logo abaixo. O prompt para IA aparece só no tipo IA ou pelo botão "Prompt para IA" nos outros formatos.
- Régua nova `b137.mjs` (190). Atualizadas: b115, b122, b123, b127, escolhas, perna, `_navegador.mjs`.

### Build 136 — caixa ampliada opaca *(04/12)*
- A caixa do texto ampliado (Build 135) era 96% opaca e ficava abaixo de partes da figura: o desenho da tela aparecia por trás do texto. Agora é opaca e fica por cima de tudo.
- Ampliada, a caixa de cima mostra "Título do passo" no lugar do exemplo longo.

### Build 135 — texto ampliado na janelinha *(04/12)*
Pedido: "no momento de marcar a figura na janelinha, criar um botão para expandir a caixa de texto sobre a figura para descrever a execução do passo".
- O editor do Destacar (janelinha) ganhou **⤢ Ampliar o texto**: abre o título e uma caixa grande "O que foi feito (abaixo da imagem)" por cima da figura, deixando o alto da imagem à vista, com o cursor já na caixa.
- O texto vai para o detalhe do quadro (o mesmo do Build 134, abaixo da imagem no documento) e é guardado a cada tecla no espelho do disco. Ctrl+Enter salva e volta a gravar.
- A escolha fica lembrada: a próxima tela já abre ampliada. "⤡ Reduzir o texto" volta ao normal.
- Régua nova `b135.mjs` (189). Passaram também edicaoaovivo, anotacao, b121, janelinha, b128, b134.

### Build 134 — título acima da imagem, detalhe abaixo *(04/12)*

Pedido: "no documento final, ter o texto falado acima, de passo, e abaixo o
detalhe do que foi realizado". Proposta aceita nos dois pontos.

- **Título (acima da imagem):** a primeira frase da anotação; sem anotação, a
  primeira frase da fala daquele passo, limpa das muletas e com maiúscula.
- **Detalhe (abaixo da imagem):** o que se escreve em "O que foi feito"; sem
  isso, o resto da anotação e o resto da fala. A fala crua não se repete
  embaixo da imagem; ela continua inteira no fim, na transcrição.
- Uma regra só (`textosDoPasso`) para PDF (as três páginas e o índice), Word,
  PowerPoint, HTML, Markdown, planilha, chamado e caso de teste (Ação = título,
  Resultado obtido = detalhe). Calculada na hora: nada fica velho.
- **No cartão:** o campo é o título; sem anotação, mostra em cinza o título que
  viria da fala. **Na revisão:** "Título do passo (acima da imagem)" (Enter
  leva ao detalhe) e "O que foi feito (abaixo da imagem)", já preenchido com o
  resto da fala e editável; Ctrl+Enter mantém e avança.
- O detalhe escrito vai no projeto (`.json`, campo `detalhe`), volta ao
  reabrir e vai também para o espelho da gravação.
- A nota escrita durante a gravação continua sendo a anotação; longa, ela se
  divide sozinha (primeira frase no título, o resto no detalhe).

Régua: `b134.mjs` (nova, porta 8732).

### Build 133 — sem o retângulo automático *(03/12)*

Relato: "tira aquele retângulo que ele marca previamente, ele erra muito;
melhor sem". O destaque automático do Build 102 (o retângulo em volta da região
que mudou, desenhado em cada tela marcada) saiu, junto com a opção "Destacar
sozinho o que mudou" dos ajustes da gravação. A tela marcada sai limpa; o
destaque é só o que a pessoa desenha (o Destacar da janelinha e a lente
continuam). Projetos antigos que já têm o retângulo continuam abrindo com ele, e
ele sai na lente como antes. A espera pela tela parar (a outra metade do 102)
continua. Régua: `b102.mjs` cobra a tela sem retângulo e a opção fora.

### Build 132 — a faixa de apoio proporcional *(03/12)*

Relato, com foto da home no ar: "ficou feio, desproporcional, quebrado". A
causa: o visual do Build 131 foi para o `style.css` do tema, que as páginas do
site **não carregam** (elas usam só o `/site.css` da raiz). O QR saiu do tamanho
natural e o botão com a cara padrão do navegador.

Agora a faixa da home e a do fim do artigo são a mesma: o coração; o texto com
**Apoiar com Pix** e **Pix copia e cola** lado a lado, da mesma altura; e o QR
de 104 px numa moldura branca à direita, com "Aponte a câmera do app do
banco". No celular, o QR (84 px) fica ao lado do texto e os botões embaixo.
Todo o visual mora no `site.css`; o `style.css` do tema voltou a ser só o
cabeçalho. Tema 1.10. A régua `b131.mjs` passou a medir a proporção (QR até
110 px, botões lado a lado, faixa baixa, nada passando da largura no celular).

### Build 131 — o Pix à mão, sem navegar *(03/12)*

Pedido: "coloca o QR code do Pix na home e em outras áreas, como artigos e no
app, para ter a doação diretamente sem precisar navegar na página".

- **Home:** a faixa "Apoie o projeto" ganha o QR e o botão **Pix copia e
  cola** (o tema troca o marcador `data-ws-pixmini` pelo bloco; sem chave, ele
  some e a faixa fica como era).
- **Artigos:** a faixa do fim já tinha o QR (B114); ganhou o **Pix copia e
  cola** — no celular, ler o QR com o próprio aparelho não dá.
- **App:** o Pix mora no WordPress. O tema oferece o código em
  `/?rest_route=/walkstamp/v1/pix` (público: é o mesmo dado da página Apoiar),
  e o app, no mesmo domínio, busca e desenha o QR com a biblioteca do próprio
  site. Aparece no **"Documento pronto"** e no **"?" → Apoiar com Pix**. Aberto
  fora do site (o arquivo offline) ou sem chave configurada, nada aparece.
- O `pix.js` passou a cuidar de todos os blocos da página, e não só do primeiro.
- Tema 1.9.

**Atenção:** tudo isso só aparece com a chave Pix preenchida em Aparência →
Personalizar → Pix.

Réguas: `b131.mjs` (nova, porta 8730) e `testes/_wpfunc.php` (o functions.php
do tema sem WordPress: o bloco da home e o endereço do app).

### Build 130 — a janelinha fora das telas, no Mac *(03/12)*

Pergunta: "dá para habilitar a opção no app?". Não: página nenhuma liga opção
do Chrome nem abre endereço `chrome://` (nem como link). O que a ferramenta
faz:

- **No Mac**, no cartão de gravar, uma linha recolhida: "No Mac: para a
  janelinha não aparecer nas telas, ligue uma opção do Chrome (uma vez só) ▸".
  Aberta, mostra o endereço com **Copiar o endereço** e os passos (colar →
  Enabled → Relaunch), e **"Já liguei — não mostrar mais"**.
- **No Windows** não aparece nada: lá o Chrome já tira a janelinha sozinho. No
  Linux também não, porque o recurso não existe lá.
- Em **Ajustes da gravação**, em qualquer sistema: se outra aba compartilhar a
  mesma tela ao mesmo tempo (apresentando no Meet), o Chrome volta a mostrar a
  janelinha.

Régua: `b130.mjs` (nova, porta 8729).

Ajuste do mesmo dia: pedido o link direto para a opção. Testado no Chrome 158:
um link `chrome://` numa página não abre (nem na mesma aba, nem em aba nova,
nem por código) — trava do próprio Chrome. O passo 1 passou a dizer as teclas:
"Clique em Copiar o endereço e aperte Cmd+L, Cmd+V e Enter".

### Build 129 — só as telas que eu marcar *(03/12)*

Pedido: "dar opção somente de telas marcadas no início, e na revisão, que fica
escondido; eu, por exemplo, somente uso tela marcada".

- No cartão de gravar, **"Só as telas que eu marcar"**, lembrado neste
  navegador. Gravando com ela, a captura automática continua guardando as
  telas (nada se perde), mas **fora do documento**, com o motivo "não
  marcada"; a grade abre no filtro "No documento".
- No conferir, **"Manter só as marcadas (N)"** saiu do menu e foi para a barra,
  à vista sempre que separa alguma coisa (há marcadas e não marcadas).

Régua: `b129.mjs` (nova, porta 8728).

**A janelinha nas telas capturadas — resolvido pelo próprio Chrome.** O
Chromium tem o recurso `ExcludePipFromScreenCapture` ("Exclude
Picture-in-Picture windows from screen capture"): quando a página que abriu a
janelinha (Document PiP) é a que captura a tela, a janelinha sai da captura.
Ligado por padrão no Windows; no Mac, em `chrome://flags/#exclude-pip-from-screen-capture`;
não existe no Linux. Ele se desliga sozinho quando OUTRA aba captura a mesma
tela ao mesmo tempo (apresentar no Meet enquanto grava). Confirmado pelo uso no
Chrome 158. Nada de tarja nem recorte na ferramenta.

### Bateria final dos Builds 122–128 *(03/12)*

176 ok, 3 pulados (falta a gravação longa e o `PLANO-TIME.md`), 5 vermelhos na
primeira passada, todos de régua que cobrava o desenho anterior (`ux`,
`organiza`, `saidarec`, `pdfperfis`, `b117`); corrigidos e conferidos um a um.
De produto, a bateria achou um defeito: com telas na mesa, a entrada recolhida
escondia o aviso da gravação que ficou para trás (`espelho`). Corrigido.

### Build 128 — o texto parado na janelinha *(03/12)*

Relato: "a janelinha fica com o texto se mexendo, coloca um formato fixo,
talvez duas linhas". O texto do meio (o passo do roteiro, a contagem, o
retorno do último gesto) ocupa uma caixa de **duas linhas fixas**, que estica
entre o relógio e os botões e termina em reticências; o relógio tem largura de
algarismos fixa. Trocar o texto ou a hora não move nenhum botão. Régua:
`b128.mjs` (porta 8726); `roteirojanela` compara o meio da caixa com o relógio.

### Build 127 — o baixar com mais opções à mão *(03/12)*

Pedido a partir da mock antiga: "Gerar PDF" com o **Peso** ao lado; "Opções do
PDF ▸" (índice, transcrição no fim, layout, papel, classificação — o título diz
o que está valendo) e "Outros formatos ▸" (Word, .zip, SCORM, texto para IA e
o resto). Os dois lembram se ficaram abertos. Régua: `b127.mjs` (porta 8727);
`saidarec`, `pdfperfis` e `ux` cobram o desenho novo.

### Build 126 — a revisão com o lado cheio e a barra fixa *(03/12)*

A anotação virou caixa de várias linhas (Enter quebra a linha, Ctrl+Enter
mantém e avança); ao lado da imagem, hora, tempo no vídeo e fala; a barra das
ações fica presa no rodapé da janela durante a revisão, com "Tela N de M · K
conferidas". Régua: `b126.mjs` (porta 8725).

### Build 125 — o painel de baixar e a ajuda como na mock *(03/12)*

Três painéis no lado: "Antes de gerar", "Baixar" e o prompt. A ajuda virou um
"?" só, que abre "Base de conhecimento" e "Falar com a gente"; quem fecha o
recado volta para o "?".

### Build 124 — os cartões agrupados por passo *(03/12)*

Passo com mais de uma tela ganha um título ("Passo 3 · 2 telas"); passo de uma
tela leva o nome no próprio cartão. As ações viram ícones no canto da imagem
(editar, juntar ao passo anterior, mover, descartar), que aparecem com o mouse
ou o foco e ficam sempre à vista em tela de toque. No celular, duas colunas.
Régua: `b124.mjs` (porta 8724); `cartao.mjs` cobra a regra nova.

### Build 123 — o conferir como na mock *(03/12)*

A etapa 1 concluída vira uma linha (tipo, arquivo, telas, fala) com "Continuar
a gravação", "Transcrever a fala" e "Trocar vídeo"; o cartão da fala só aparece
pedido. O conferir tem um título, os números e **uma** barra: Aplicar limpeza
(N), Conferir, Descartar sem fala, Juntar mesmo app e **Organizar ▾**, que abre
Reduzir, Acrescentar e Documento logo abaixo, sem cobrir a grade. Fala e
identificação ficam recolhidas abaixo da grade. Régua: `b123.mjs` (porta 8723).

O ambiente de teste (`_navegador.mjs`) passou a abrir o que a mock recolhe, e
as réguas aceitam o resumo da etapa 1 como o fim de uma gravação.

### Build 122 — a entrada como na mock *(03/12)*

Relato: "novamente o app não está organizado como a mock". Desta vez a mock
manda, inclusive onde eu tinha mantido decisões antigas.

- O assistente (Entrada › Conferir › Baixar) é uma faixa branca no alto da
  página, de ponta a ponta, com a próxima ação à direita.
- O conteúdo tem a largura da mock (1240 px), alinhado com o topo.
- O tipo de documento é uma fileira só, sem rótulo.
- **Gravar a tela agora:** o botão e duas linhas com a ação à direita —
  "Vai transcrever… Trocar" e "Já tem o roteiro?… Colar os passos".
- **Usar um arquivo:** o arraste (com ícone) e a linha "Sem vídeo à mão? Use o
  de exemplo… Usar".
- **Também:** Abrir do Google Drive · Abrir projeto Walkstamp · Usar
  transcrição do Meet, Zoom ou Teams · Ajustes da gravação. Cada link aciona o
  controle de verdade. A escolha da transcrição só aparece pelo "Trocar" ou pelo
  link do Meet; os ajustes (gravação, idioma e modelo da fala) só pelo link.
- Sem material, o cartão "A fala e as telas" e o "Recomeçar" não aparecem (a
  página já nasce nesse estado, sem piscar).

Réguas: `b122.mjs` (nova, porta 8722). `dobra`, `entrada`, `escolhas`,
`juntos`, `tapado`, `travado`, `ux`, `smoke` e `b115` abrem a escolha da
transcrição e os ajustes antes de mexer neles, como a pessoa faria pelo link.

### Bateria final dos Builds 118–121 *(03/12)*

175 ok, 3 pulados (falta a gravação longa e o `PLANO-TIME.md`), nenhum vermelho.
Pacote da ferramenta: versão 2026.12.03-51. Tema e raiz não mudaram desde o
Build 114.

### Build 121 — a janelinha aprovada *(03/12)*

Do `mock-janelinha.html`, aprovado em 03/12, com o Destacar na mínima:
- **Duas fileiras em vez de três.** Em cima ficam o ponto, o relógio e onde
  a pessoa está: o passo do roteiro, a contagem ou o retorno do último gesto
  ("✓ passo 4 marcado"). À direita, pausar, microfone, parar e tamanho, como
  desenhos pequenos. Embaixo ficam os gestos, com **Marcar** no azul do app
  (#0a6ed1). A casca é a escura do Fiori (#1d2d3e). Sem o zoom de 1,2, a
  janela padrão mede 344×100 em português e 407×100 em alemão (antes, 372×129).
- **Parar pede confirmação no próprio botão.** Ele virou um desenho
  vermelho; o primeiro clique, ou a tecla S, vira "Parar?" em vermelho cheio
  por 3 s, e só o segundo para. Na contagem antes de gravar, um clique
  cancela, como sempre.
- **Dica na primeira gravação:** uma linha embaixo explica o botão sob o
  mouse ou com o foco, usando o nome longo dele. Some com "Entendi", fica
  guardada neste navegador e não volta. A medida do produto só reserva a
  altura dela enquanto ela não foi dispensada.
- **Mínima:** o ponto, **Marcar com a palavra**, Destacar, Pausar, Parar e o
  tamanho; de 244 a 273 px de largura, conforme o idioma. O Pausar ficou,
  embora a mock o tirasse: ele foi pedido no Build 87 ("sem ele a mínima não
  pausava").
- **Dois defeitos meus pegos pela régua e consertados:** pausado e microfone
  fechado tinham perdido o vermelho, e o número da contagem antes de gravar
  tinha ficado pequeno.
- **Reservas:** a janela passou a 460×150 e a mínima a 280×52, para cobrir o
  alemão.

Réguas: `b121.mjs` (nova, porta 8721). Três réguas foram atualizadas para o
desenho aprovado:
- `janelinha.mjs`: duas fileiras, parar como desenho com confirmação, as
  cores do Fiori e a mínima com a palavra;
- `roteirojanela.mjs`: o passo na fileira de cima;
- `edicaoaovivo.mjs`: o S pede confirmação.

Fica registrado o conflito com um pedido antigo: o passo do roteiro tinha ido
para a fileira de baixo, com a largura inteira, a pedido ("poderia ter o passo
na parte de baixo que sobra"). A mock aprovada o pôs em cima; ele corta com
reticências antes, e o texto inteiro continua no nome do botão.

### Build 120 — a entrada limpa e as ajudas no canto *(03/12)*

- **Entrada:** o "1 Entrada" sai de vista, porque o assistente no alto já
  diz; o título continua para o leitor de tela e recebe o foco do assistente.
  Saem também a frase azul do tipo, a etiqueta "COMECE POR AQUI" e o parágrafo
  longo do arquivo. A linha "Vai transcrever enquanto grava · trocar" vira uma
  faixa com a ação à direita. O "Abrir projeto" fica numa linha discreta, e
  "A fala e as telas" perde o peso de cartão (borda tracejada, sem sombra).
- **Ajudas:** as duas abas verticais da direita ("Como funciona" e "Falar com
  a gente") viram **dois botões redondos no canto de baixo**, em qualquer
  largura. Esse já era o formato delas em tela estreita. A mock pedia um "?"
  só, mas o código registra por que são duas: "como isso funciona?" tem
  resposta escrita, e "isso está errado" precisa de gente.

Régua: `b120.mjs` (nova, porta 8720).

### Build 119 — o painel de baixar plano, com o prompt *(03/12)*

- O **prompt para a IA** passou para dentro do painel do baixar, logo depois
  dele. No telefone, ou sem o painel ao lado, ele continua logo abaixo do
  baixar. A ordem no código continua antes do "Começar outro documento".
- **Sem caixa dentro de caixa:**
  - "Antes de gerar" vira uma lista com um ícone "!" (ou "✓" quando está tudo
    certo) e "Ver" como link;
  - o recomendado vira uma seção com o título em letra normal e o PDF em
    destaque;
  - "Ver todos os formatos" vira um link.
- **O fim da etapa:** "Pronto — ir para o prompt" continua, agora como link
  discreto. A régua `lente2.mjs` lembrou que ele é o fim combinado da etapa 3.

Régua: `b119.mjs` (nova, porta 8719).

### Build 118 — o conferir e as miniaturas como na mock *(03/12)*

Relato: "o aplicativo não ficou igual à mock". Comparei tela a tela e dividi
o que faltava em quatro builds (118 a 121).

Neste, o conferir:
- **Miniaturas** viram cartões de 210 px ou mais, com borda leve e a imagem
  em 16:10. Na legenda, o passo vem como título curto e a hora em letra de
  texto, não mais em letra de máquina. O selo de estado fica à esquerda, e a
  anotação fica sublinhada.
- **Ações:** "‹ Editar ›" continua **sempre à vista** dentro do cartão. A mock
  as punha só ao passar o mouse, mas a régua `cartao.mjs` guarda uma decisão
  anterior: um Editar escondido é um Editar que ninguém descobre. A decisão
  venceu a mock.
- **Sem caixa dentro de caixa:** o resumo e o organizar viram faixas do mesmo
  cartão, sem borda própria. Saem as letrinhas a/b/c, o título "Seu material
  está pronto", a contagem repetida, os números 1/2 nos botões e o placar
  (mantidos, descartados, PDF), que repetia os números do alto. Tudo
  continua no DOM, para as réguas que leem o texto.

Régua: `b118.mjs` (nova, porta 8718).

### Bateria final dos Builds 115–117 *(03/12)*

167 ok, 3 pulados (falta a gravação longa) e 4 vermelhos.
- **Um era defeito meu, e foi consertado.** Os números do conferir e o resumo
  da entrada eram reescritos a cada 0,7 s mesmo sem mudar nada. A captura de
  tela da `preview.mjs` nunca achava o elemento estável, e um leitor de tela
  também sofreria com isso. Agora só reescrevem quando o conteúdo muda.
- **Três eram réguas** (`scorm`, `offlineb`, `recursos`) que conferiam
  botões do baixar e do conferir antes de haver vídeo. Desde o Build 115 esses
  cartões não aparecem nesse momento, então as réguas passaram a abrir a
  amostra antes. A `preview.mjs` mostra o cartão à força, porque pinta um
  material de mentira.

Rodadas de novo, as quatro passaram. Pacote: app 2026.12.03-35.

### Build 117 — a revisão com a imagem grande *(03/12)*

Do `mock-app-fiori.html`:
- **Largura:** revisando, o conferir ocupa a largura toda, e o painel do
  baixar sai de cena até a revisão acabar. A imagem fica grande (até 62% da
  altura da tela), com a anotação e "Editar a imagem" ao lado.
- **Fita:** embaixo da imagem, uma miniatura por tela, com a atual marcada e
  as conferidas com ✓. Um clique leva à tela. Os botões só são refeitos quando
  a lista muda.
- **Barra no rodapé:** as ações saíram da coluna de botões iguais e foram
  para uma barra que gruda no rodapé da tela. "Parar a revisão" fica à
  esquerda; à direita, "Descartar tela" em vermelho, "Substituir imagem",
  **"← Anterior"** (novo) e "Manter e próxima" como principal. Na ordem do
  teclado, o principal continua sendo o primeiro, e o foco começa nele.
- **Atalhos**, visíveis nos botões:
  - → e Enter mantêm e avançam;
  - ← volta;
  - D descarta;
  - Esc para a revisão;
  - digitando na anotação, as teclas são texto, e com a lente aberta os
    atalhos não valem.

Réguas: `b117.mjs` (nova, porta 8717). `b88.mjs` [4] passou a medir o cartão
do conferir, e não a página, porque com telas a página já tem 1240 px; o que
a revisão ganha agora é a largura do painel ao lado.

O "?" no lugar das duas abas laterais ("Como funciona" e "Falar com a gente")
ficou para depois: elas são do site inteiro, não só do app.

### Build 116 — conferir com o baixar ao lado *(03/12)*

Do `mock-app-fiori.html`:
- **Painel de baixar:** com telas, em tela larga (≥ 1200 px), a página vira
  duas colunas. O conferir fica à esquerda, e o **baixar** fica num painel de
  340 px à direita, fixo, que continua na tela enquanto a grade rola. "Antes de
  gerar", o recomendado e "Gerar PDF" ficam sempre à vista. O painel é o
  próprio `#cardBaixar`, só embrulhado em `#ladoBaixar`, e nenhum id mudou.
  Abaixo de 1200 px, ou sem telas, volta a uma coluna.
- **Números no alto do conferir:** telas, no documento, sugeridas para sair,
  fora e conferidas. Eles substituem a linha de contagem, que continua no DOM.
- **Filtros acima da grade:** Todas, No documento, Sugeridas e Fora, com a
  contagem. O filtro usa o mesmo selo de estado da miniatura (CSS `:has`), e
  volta para "Todas" quando o grupo filtrado esvazia, por exemplo depois de
  aplicar a limpeza.
- **Organizar:** continua aberto junto do conferir, como pedido no Build 111. O
  texto longo saiu e os grupos ficaram mais compactos. O "Organizar ▾" da mock
  ficou de fora de propósito: esconderia de novo o que o Build 111 pôs à vista.

Régua: `b116.mjs` (nova, porta 8716). A pista do app e as réguas do conferir
e do baixar passaram sem mudança.

### Build 115 — a entrada numa tela *(03/12)*

Do `mock-app-fiori.html`, aprovado em 03/12:
- **Tipo de documento:** vira uma fileira de botões (`#tipoChips`, com papel
  de grupo de rádio e setas do teclado). O `select` continua por baixo, fora de
  vista e do teclado, guardando o valor; os dois dizem sempre a mesma coisa,
  nos dois sentidos.
- **Gravar e usar um arquivo:** ficam **lado a lado** em tela larga, com
  gravar maior e à esquerda; no telefone, um abaixo do outro.
- **Transcrição:** vira uma fileira de opções, com a nota só da marcada. Os
  rádios continuam os mesmos, e as 35 réguas que os marcam não mudaram.
- **Sem material:** os cartões de Conferir, Baixar e Prompt **não aparecem
  vazios**; o assistente no alto já mostra as três etapas. "A fala e as telas"
  continua, porque o modelo de voz escolhido ali vale para a gravação.
- **Com telas na mesa** (e sem gravação correndo), a etapa 1 **recolhe num
  resumo**: tipo, arquivo, duração, telas e fala. Somem o arquivo, o vídeo, as
  opções de transcrição e o abrir projeto. O tipo, "Continuar a gravação" e o
  roteiro ficam à mão. "Mostrar a entrada" abre tudo, e fica aberto até a
  pessoa recolher.

Réguas: `b115.mjs` (nova, porta 8715). Três réguas antigas cobravam o desenho
anterior e foram atualizadas para o aprovado:
- `dobra.mjs`: sem material, o passo 2 não aparece vazio, e a numeração fica no
  assistente;
- `b86.mjs` [6]: lado a lado;
- `ux.mjs`: a transcrição numa fileira, com a nota só da marcada.

### Bateria final dos Builds 112–114 *(03/12)*

168 ok, 3 pulados (falta a gravação longa), nenhum vermelho. Pacotes: tema
**1.8** e raiz (com a `site.css` nova). A ferramenta não mudou desde a
2026.12.03-26.

### Build 114 — o artigo como artigo *(03/12)*

O relato: "a parte inicial fica esquisita, e no menu lateral não cabe a
chamada de doação". No tema do WordPress:
- **O começo** deixa de ser uma ficha de atributos com botões. Vira o
  cabeçalho de um texto: trilha (com o primeiro tema), título, resumo, quem
  escreve ("Comunidade Walkstamp"), data, leitura e temas. Abaixo, "Também em"
  (quando há a outra língua) e "Compartilhar", que leva aos botões do fim. A
  **capa fica ao lado do título**; no telefone, acima dele. O resumo não se
  repete mais no corpo, e a barra horizontal de seções saiu.
- **A lateral** fica estreita (270 px) e fixa durante a rolagem:
  - "Nesta página", o índice das seções, com a seção que está na tela marcada
    pelo `js/artigo.js` novo;
  - o convite para a ferramenta;
  - os relacionados com miniatura;
  - só um link "♥ Apoiar o projeto".
- **A doação** sai da lateral e vira uma faixa inteira no fim do texto,
  "Este guia foi útil?", depois do compartilhar. Quando a chave Pix está
  configurada no tema, a faixa traz o **QR do Pix**, desenhado pelo mesmo
  `pix.js` da página de apoio. Sem a chave, aparece um coração. O botão leva à
  página de apoio.
- **Estilo:**
  - Os temas (`.tagChip`) ganharam estilo; eles nunca tiveram nenhum.
  - O `nav a{white-space:nowrap}` do menu fazia o índice estourar a largura no
    telefone; o índice agora quebra a linha.
  - As regras da ficha antiga (`.oph`, `.attrs`, `.anchor`) saíram da folha.
- Tema **1.8**.

Régua: `b114.mjs` (nova, porta 8714), com o arnês `_wptema.php`, que agora
carrega também o `style.css` do tema e simula a chave Pix com `WS_PIX=1`.
Ela cobre o cabeçalho, a capa ao lado e acima, a lateral, a faixa com e sem
Pix, o índice que acompanha a leitura, o telefone e o inglês.

### Build 113 — a lista do blog com a capa *(03/12)*

No tema do WordPress, a lista de guias deixou de ser uma tabela. Continua
sendo uma lista, com busca, tema, filtros rápidos e contagem, mas cada linha
leva a **capa do post** (168 px no computador, 96 px no telefone), o título,
o resumo em duas linhas, as tags, a data e o tempo de leitura.
- O **mais recente abre em destaque**: capa grande à esquerda, "Mais recente",
  título maior, resumo mais longo, data e leitura.
- Depois de um filtro, o `js/blog.js` passa o destaque para o primeiro guia
  que sobra.
- As regras da tabela antiga (`.tbl`) saíram da folha, apontadas pelo
  `folha.mjs`.

**Régua nova com o HTML de verdade:** `testes/_wptema.php` é um arnês que
define as funções do WordPress que o `index.php` chama, com os posts do
`conteudo.json` que o `gerar.py` monta, e inclui o modelo. A régua `b113.mjs`
(porta 8713) mede o que o tema escreve DE VERDADE: capa em cada linha, um
destaque só e no mais recente, filtro, contagem, vazio e telefone. O arnês não
prova as consultas do banco nem os plugins; isso continua sendo a conferência
no ar.

### Build 112 — a home mais Fiori, sem perder o visual *(03/12)*

Do mock `mock-home-blog-fiori.html`, aprovado em 03/12:
- **Dobra:** a ilustração volta à direita e desenha o produto: um app Fiori
  ("Gerenciar pedidos de compra"), a janelinha por cima, o passo 3 destacado
  e a página do PDF saindo de lado, com hora, ambiente e o hash conferido.
  - Os textos da ilustração vêm do idioma da página, e o `aria-label` também.
  - No telefone, ela fica depois dos botões.
- **Fatos:** três fatos verdadeiros ficam no lugar da faixa: grátis, no
  navegador, 5 idiomas. A manchete não quebra mais palavra no meio.
- **Atalhos:** viram blocos de launchpad.
  - Cada bloco tem um ícone desenhado (SVG, sem símbolo de fonte), e cada grupo
    tem um subtítulo.
  - "Abrir a ferramenta" ocupa dois espaços e leva "Grátis" no rodapé.
  - No computador, cada grupo cabe numa linha.
- **Últimos guias:** viram cartões com a capa do post, ao lado das novidades,
  que agora citam os Builds 108–111. O cartão é o mesmo no Next (`lib/site.ts`)
  e no tema (`ws_ultimos_bloco`, que agora troca o
  `<div class="guiaCards" data-ws-ultimos>`).
- **Apoio:** uma faixa larga antes do rodapé, com o botão para a página de
  apoio.

Réguas: `dobrafig.mjs` foi reescrita para a ilustração nova (cinco idiomas,
à direita no computador, depois dos botões no telefone, sem rolagem para o
lado). A pista do site passou inteira, e o `folha.mjs` apontou a regra órfã
`.stripLado`, que saiu.

### Bateria final do Build 111 *(03/12)*

166 ok, 3 pulados (falta a gravação longa), nenhum vermelho. Pacote: app
2026.12.03-26.

### Build 111 — organizar os quadros junto do conferir *(03/12)*

O pedido: "coloque organizar os quadros junto com as opções de conferir os
16 passos, assim podem ser reduzidos os passos". O bloco de reduzir e
acrescentar saiu do recolhido no fim da página e foi para logo abaixo do
resumo, aberto, antes da grade. Ele traz "Descartar repetidos", "Manter
todos", "Juntar telas do mesmo app", "Cortar a borda vazia", "Ler o texto",
"Usar a fala" e "Comandos ditos". O título é "Organizar os quadros: reduzir
os passos antes de conferir".
- Fica **fora** do cartão do resumo de propósito: o resumo some quando todas
  as telas estão fora, e "Manter todos" é justamente a volta disso.
- O bloco recolhido depois da grade virou só **"Configurar o documento"**
  (nome da unidade e modelos).
- A chave `orgTit`, sem uso, saiu.

Réguas atualizadas: `organiza.mjs` e `b85.mjs`.

### Bateria final dos Builds 108–110 *(03/12)*

166 ok, 3 pulados (falta a gravação longa), **nenhum vermelho**: o conserto
do Destacar resolveu a falha de `edicaoaovivo` sob carga. Pacote: app
2026.12.03-23.

### Build 110 (conserto) — o Destacar que às vezes não abria o editor *(03/12)*

Achado pela bateria: com a máquina carregada, `edicaoaovivo` ficava vermelha
sempre no mesmo ponto. **Era defeito do produto, introduzido no Build 102.**
O Destacar contava as telas, esperava a tela parar (até 1,5 s) e conferia se
tinha entrado exatamente uma. Se a captura automática guardasse outra tela
durante a espera, a conta não batia e o editor não abria. Isso acontece com
frequência logo depois de "Salvar e voltar", porque a gravação retoma
capturando. Para quem usa: apertar Destacar e nada acontecer.

Agora `marcarAgora` devolve o quadro que ele mesmo capturou, e o editor abre
sobre esse quadro. A régua também passou a esperar o editor aparecer, e não um
tempo fixo: em [3c], ela espera o pedido de abertura do editor. Passou 3 vezes
seguidas, sozinha.

### Build 110 — os comandos ditos na gravação *(03/12)*

A ideia original era agir na hora em que a pessoa fala. Não dá, porque a
transcrição ao vivo chega em janelas de 20 s e a tela já seria outra. Então
o comando é lido **depois**, na transcrição. O botão **"Aplicar comandos
ditos"** (em Organizar → Acrescentar) aplica cada comando à tela capturada
naquele instante, a última com tempo até o comando, mesmo que ela tenha sido
descartada.
- **"Marcar." / "Novo passo."** traz a tela de volta e abre um passo com ela.
- **"Erro." / "Deu erro."** marca a tela como erro. O resto da mesma fala vira
  a descrição, passada pela limpeza do Build 107.
- Só vale a frase que é **só** o comando: "o erro aparece aqui" é fala e não
  muda nada.
- Funciona nos cinco idiomas. A transcrição continua como foi dita.

Régua: `b110.mjs` (nova, porta 8712).

### Bateria final dos Builds 108–109 *(03/12)*

163 ok, 3 pulados (falta a gravação longa), 2 vermelhos, os dois de régua:
- `inventario.mjs` viu a régua do 110, criada no meio da bateria e ainda não
  registrada.
- `edicaoaovivo.mjs` [3c] tinha a mesma espera fixa que o [3e] tinha antes.
  Agora toda reabertura do editor na régua espera ele aparecer.

### Build 109 — o recorte da borda vazia e o aviso de tema escuro *(03/12)*

Em "Organizar o conjunto", **"Cortar a borda vazia de todas as telas"** acha,
em cada tela, onde o conteúdo começa e termina: linhas e colunas que não são
da cor lisa do canto. O botão junta as áreas de todas as telas e corta só o
que é borda em todas, então nada que apareça em alguma tela sai. Usa o
recorte geral que já existia, e "Desfazer o corte" volta tudo.
- Com tarjas nas telas, o botão não corta, porque o corte desfaz as tarjas,
  e explica isso.
- Sem borda comum, diz que não há o que cortar.

Junto da leitura do texto aparece o aviso **"As telas estão em tema
escuro"**, porque o OCR erra mais em letra clara sobre fundo escuro. O brilho
vem da assinatura 32×18 que cada tela já tem, sem custo extra. Régua:
`b109.mjs` (nova, porta 8711), com telas desenhadas no teste.

### Build 108 — o caso de teste a partir da gravação *(03/12)*

Novo formato em "Dados": **"Caso de teste (.csv)"**, com uma linha por
**passo** (não por tela), nas colunas que Cloud ALM, Jira/Xray e planilhas de
QA importam: passo, ação, resultado esperado, resultado obtido, status,
telas e hora.

- **Ação:** o título do passo.
- **Resultado esperado:** vem do roteiro. Uma linha do roteiro agora aceita o
  esperado depois de uma tabulação (colado do Excel), de " => " ou de " | ".
  Uma planilha de casos aberta como roteiro traz a 2ª coluna como esperado. O
  título do passo continua sendo só a ação.
- **Resultado obtido:** as anotações das outras telas do passo, com a do erro
  primeiro.
- **Status:**
  - Falhou: só onde a pessoa marcou erro;
  - A conferir: sugestão de erro ainda não confirmada;
  - Passou: o resto.

O arquivo sai como `<nome>.caso.csv`, com a mesma guarda de fórmula da
planilha. O roteiro guardado na sessão passou a ser o texto colado inteiro,
com o esperado. Régua: `b108.mjs` (nova, porta 8710).

### Bateria final dos Builds 106–107 *(03/12)*

162 ok, 3 pulados (falta a gravação longa), 1 vermelho, de régua:
`edicaoaovivo.mjs` [3e] reabria o editor com espera fixa de 1,5 s, e desde o
Build 102 o Destacar espera a tela parar (até 1,5 s) antes de abrir. A régua
passou a esperar o editor aparecer. Pacote: app 2026.12.03-16.

### Build 107 — a fala limpa na anotação *(03/12)*

"Usar a fala como anotação" agora passa a fala por `limparFala` antes de
escrever a anotação. Saem os sons de hesitação ("ééé", "ahn", "uh", "ähm",
"euh") e as muletas entre vírgulas ("então,", "tipo,", ", né", "o sea,",
"genre,"). A palavra repetida colada também sai: "o o botão" vira "o botão".
A anotação ganha maiúscula no começo e ponto no fim. A regra é conservadora
de propósito: "é" sozinho é verbo e "tipo" é substantivo, então só saem
quando a vírgula ou a repetição mostram que eram hesitação. Números repetidos
("10 10") ficam, porque podem ser dado. A **transcrição** continua como foi
dita, porque ela é o registro, e só a anotação é limpa. Régua: `b107.mjs`
(nova, porta 8709), com a tabela de casos nos cinco idiomas.

A "limpeza mais esperta" da chuva de ideias (ideia 7) não entrou porque já
existe: as repetidas ignoram mudanças de 1–2 células (o relógio, o cursor), e
as faixas ignoradas cobrem a barra que pisca.

### Build 106 — roteiro × gravação e telas do mesmo app *(03/12)*

Com um roteiro colado, o "Antes de gerar" agora diz quais passos do roteiro
ficaram **sem tela gravada** (com o primeiro como exemplo) e quantos passos
gravados **não estão no roteiro**. A comparação é pelo título, ignorando
maiúsculas e espaços, porque é o roteiro que dá o título ao passo. Sem
roteiro, nenhum desses avisos aparece.

Em "Organizar o conjunto", um botão novo, **"Juntar telas seguidas do mesmo
app num passo"**, usa o nome do app lido na barra do Fiori (Build 105). Telas
seguidas com o mesmo nome viram um passo só. A tela que tem anotação escrita
pela pessoa continua começando um passo, e o título automático repetido sai
da tela que foi juntada. Antes de o texto das telas ser lido, o botão explica
que falta essa leitura. Régua: `b106.mjs` (nova, porta 8708).

### Bateria final dos Builds 102–105 *(03/12)*

159 ok, 3 pulados (falta a gravação longa), 2 vermelhos, os dois de régua:

- `cinco.mjs` ainda procurava o tour na home (saiu no Build 98): agora cobra
  que o vídeo e o pôster de cada idioma continuam publicados.
- `b102.mjs`: a animação simulada alternava DUAS cores, e com a máquina
  carregada duas amostras podiam cair na mesma — a espera achava que a tela
  tinha parado. A régua passou a animar sem período, e o produto passou a
  exigir SEMPRE duas amostras quietas seguidas (antes bastava uma quando a
  primeira comparação já vinha quieta): o mesmo acaso podia acontecer com uma
  animação de verdade. Custo: cerca de 300 ms a mais em cada "Marcar" com a
  tela parada.
- `pipestado.mjs` espera a confirmação da janelinha expirar contando a espera
  da tela (até 1,5 s) mais a confirmação (2,2 s).

### Build 105 — o título do passo pela barra do Fiori *(03/12)*

No Fiori não há código de transação: o nome do app fica na barra superior,
sempre no mesmo lugar e com letra grande. Depois que "Ler o texto das telas"
roda, cada passo SEM anotação ganha esse nome como título sugerido —
"Gerenciar pedidos de compra" —, editável no campo da miniatura. A marca (à
esquerda) e o canto do usuário (à direita) ficam de fora, e o que a pessoa já
escreveu nunca é tocado. Régua: `b105.mjs` (nova, porta 8707), com as palavras
do reconhecimento simuladas.

### Build 104 — o erro do Fiori e a tarja do usuário *(03/12)*

O Fiori não tem barra de status: o erro aparece num diálogo no centro (o
fundo escurece) ou em vermelho (borda de campo, ícone, texto).

- **"Parece erro".** A cada tela guardada (gravando ou extraindo de vídeo), a
  ferramenta mede quanto vermelho de erro ela tem e se apareceu um diálogo
  (bordas escurecidas em relação à tela anterior, com a caixa clara no centro).
  Diálogo com vermelho, ou vermelho que aumentou em relação à tela anterior,
  viram a sugestão "Parece erro · marcar?" na miniatura e no "Antes de gerar".
  Um botão vermelho que já estava lá (ex.: "Rejeitar") não dispara de novo nas
  telas seguintes. Só sugere: marcada como erro, a sugestão some.
- **"Tarjar o canto do usuário (Fiori) em todas as telas"**, no bloco de
  ferramentas: o avatar e o nome de quem está logado ficam no canto superior
  direito da barra do Fiori.
- **Régua:** `b104.mjs` (nova, porta 8706), com diálogo, campo vermelho e botão
  vermelho persistente simulados.

### Build 103 — a revisão antes de gerar *(03/12)*

Uma caixa "Antes de gerar" no bloco de gerar, acima do PDF recomendado, lista
o que costuma voltar da revisão de quem recebe o documento, com a contagem e
um "Ver" que leva aonde se resolve:

- passos sem anotação (passo a passo, evidência, usabilidade) → a revisão;
- erros marcados sem descrição → a revisão;
- dados sensíveis sem tarja → o aviso de dados sensíveis;
- telas que a limpeza ainda sugere tirar → o passo 1 do resumo;
- identificação da evidência vazia (caso, sistema e quem executou em branco)
  → o bloco de identificação.

Sem nada pendente, a caixa fica verde: "Tudo certo para gerar o documento."
Ela só avisa; o botão de gerar continua liberado. Régua: `b103.mjs` (nova,
porta 8705).

### Build 102 — esperar a tela parar e destacar o que mudou *(03/12)*

Primeiro pacote de inteligência, pensado para o Fiori (o pessoal usa o Fiori,
e não o GUI).

- **Esperar a tela parar.** A captura automática já esperava a tela assentar;
  as capturas feitas à mão ("Marcar", "+ Tela", "Erro") guardavam no instante
  do clique — no Fiori, o meio do carregamento. Agora elas comparam duas
  amostras com 150 ms de intervalo: tela quieta, captura na hora; tela
  mexendo, espera duas amostras quietas seguidas, com teto de 1,5 s. O
  "Destacar" aguarda a captura antes de abrir o editor.
- **Destacar o que mudou.** Na tela marcada à mão, a região que mudou desde o
  passo anterior (a última tela marcada, ou a primeira da gravação) vira um
  retângulo marcado como automático. Mudança minúscula (cursor, relógio) e
  troca de tela inteira não ganham destaque. Dá para desligar em Ajustes da
  gravação, e o destaque automático não conta como trabalho a perder.
- **Régua:** `b102.mjs` (nova, porta 8704), com uma tela simulada: região
  pintada, animação de "carregando" e a opção desligada.

### Build 101 — o site como o mock *(03/12)*

Relato: com o Build 98 no ar, *"o site também"* não parecia o mock.

- **O menu colado na marca**, à esquerda; "Abrir a ferramenta" e os idiomas à
  direita, como numa shell bar.
- **A dobra:** texto à esquerda e, à direita, a faixa "Sem servidor, sem
  conta" — a ilustração saiu da home (continua em `src/figuras.json`).
- **Os cinco cenários viraram atalhos** em "Aprender" (entraram teste de
  usabilidade e contexto para IA); a seção separada dos casos saiu.
- **O rodapé em linhas**, sem os títulos de coluna, com a linha de
  independência embaixo.
- **Réguas:** `dobrafig` refeita para a dobra nova; `cenarios` cobra os cinco
  nos atalhos; `medicao`, `figuras` e `vitrine` sem o que saiu da home
  (a figura do fluxo e a tira de formatos; as provas dos formatos continuam
  cobradas). Tema 1.7.

### Build 100 — a ferramenta no visual Fiori *(02/12)*

Relato: *"a ferramenta não parece o mock"*, respondido como "os dois": a
disposição do mock da ferramenta com o visual do mock do site. Um bloco de
CSS no fim do estilo da ferramenta, sem mexer na estrutura nem nos ids:

- As etapas viraram um assistente: círculos numerados ligados por uma linha
  (verde quando a etapa está feita), num cartão branco com a próxima ação.
- Os títulos dos cartões são títulos de painel (16 px, negrito), e não mais
  etiquetas cinzas em caixa alta.
- O tipo de documento é uma linha, e não uma caixa cinza.
- O cartão de gravar é branco, com uma faixa azul no topo (o realce de item
  selecionado); o destaque é o botão. O roteiro é uma linha de painel.
- Letra de 14 px, cantos de 12 nos cartões e de 8 nos botões.

### Build 99 — a limpeza antes da revisão *(02/12)*

Pedido: *"coloque a limpeza das telas antes da revisão, pois já reviso com as
limpezas"*. No resumo, a limpeza virou o passo 1 (número, botão e o que vai
sair) e a revisão tela por tela o passo 2. Com sugestões, "Aplicar limpeza
recomendada" é o destaque; depois de limpar (ou sem sugestões), o passo 1 some
e "Revisar" volta a ser o destaque. O desfazer continua logo abaixo da
limpeza. Régua: `b85` [2].

### Build 98 — mais perto do mock *(02/12)*

Relato: *"a mock estava diferente, mais próxima de Fiori"*. Comparados os
prints do site no ar com o `mock-site-comunidade.html`:

- **A barra superior compacta:** 52 px, marca menor (19 px, símbolo de 28),
  itens de menu como abas com fundo azul-claro no hover, idiomas juntos. A
  ferramenta acompanha (a régua `marca` cobra as medidas iguais).
- **A densidade:** corpo de 15 px, títulos menores, atalhos mais baixos.
- **A dobra como cartão branco**, com a faixa verde "Sem servidor, sem conta."
  no lugar da frase solta.
- **Depois dos atalhos, os dois cartões do mock:** "Novidades da ferramenta" e
  "Últimos guias". No WordPress, a lista é trocada pelos três artigos mais
  recentes de lá, no idioma da página (`data-ws-ultimos`).
- **Saíram da home:** formatos, como funciona, privacidade, perguntas e o tour.
  O tour volta quando for regravado: o vídeo atual mostra a ferramenta antiga.
  Os casos de uso ficaram.
- Sem as divisórias entre as seções. Tema 1.6.
- **Réguas:** `dobrafig` e `tourvid` (o tour fora da home até a regravação; os
  arquivos continuam publicados), `folha` (sobras de CSS).

### Build 97 — a lista de guias no ar *(02/12)*

Pelos prints do site publicado: o tema novo entrou (home com atalhos, artigo
como página de detalhe, ferramenta com as cores novas), mas a lista de guias
saiu com a barra de filtros e as etiquetas lado a lado, as etiquetas em
caixas altas e a tabela estreita. A causa: o nome `.lista` já era de outro
formulário do site, com `display:flex`. A lista virou `.guiasLista`. O link de
RSS ganhou a cor do site. Tema 1.5.

### Build 96 — o site publicado ficava velho e quebrado *(02/12)*

Relato: *"subi e não deu certo"* — o site ficou com a cara antiga e sem estilo.

- **A causa provável: o `site.css` sem versão no endereço.** O tema pedia
  `/site.css` puro; o navegador e o cache da hospedagem serviam o arquivo
  antigo, e o HTML novo saía sobre o CSS velho. Agora o tema pede
  `/site.css?v=<sha256>` e `/support.js?v=<sha256>`, calculados pelo
  `gerar.py`: cada envio novo é um endereço novo.
- **Ferramentas → Walkstamp**, no painel: mostra a versão do conteúdo do tema e
  a instalada, diz se as revisões estão ligadas e tem o botão "Atualizar
  agora", que reescreve as páginas que vieram do tema (e, se marcado, os
  artigos que vieram do site). A sincronização automática só reescreve o que
  ninguém editou e depende das revisões; com elas desligadas na hospedagem, a
  home não mudava nunca. Artigos escritos no WordPress não são tocados. Tema 1.4.

### Build 95 — a ferramenta com as cores do site *(02/12)*

- A página da ferramenta usa a mesma paleta do site da comunidade (fundo
  #f5f6f7, azul #0a6ed1, tinta #1d2d3e, e o par escuro). A janelinha fica como
  está: ela é escura de propósito e tem a régua própria das cores dos botões.
- A etiqueta "Comece por aqui" ficou com o azul escurecido (a régua de
  contraste mediu 3,9:1 com o azul novo; agora passa de 4,5:1).

### Builds 93 e 94 — guias e artigos: a lista com filtros e o artigo como página de detalhe *(02/12)*

No WordPress, a lista do blog e o post são montados pelo tema (PHP), e é lá
que estes dois builds moram.

- **A lista (93).** "Guias e artigos (N)": todos os posts numa tabela
  (título e resumo, temas, leitura, data), com busca, seletor de tema e
  filtros rápidos. Os temas são as etiquetas do WordPress, então um artigo
  novo escrito no painel entra nos filtros pela etiqueta que você der. A
  filtragem roda no navegador (`js/blog.js`, servido do próprio site); os
  filtros rápidos são links de verdade para a página da etiqueta. No celular,
  a tabela vira uma lista.
- **O artigo (94).** Cabeçalho com trilha (Início › Guias e artigos),
  título, temas, leitura, data e o link para a outra língua; botões "Abrir a
  ferramenta" e "Todos os guias". Uma barra de seções sai dos subtítulos (h2)
  do texto: cada um ganha um id, inclusive os repetidos. Ao lado, "Use
  agora" (a ferramenta), "Relacionados" (mesma etiqueta, mesmo idioma) e
  "Apoiar o projeto".
- Tema 1.3. O WordPress não roda nesta máquina: o PHP foi validado com `php -l`
  e as funções novas foram testadas à parte (os ids das seções, o filtro no
  navegador).

### Build 92 — a home como launchpad *(02/12)*

- **A dobra fala com a comunidade:** "Grave os passos da tela. Entregue a
  evidência em PDF.", para quem testa, documenta e treina em projetos SAP. Os
  botões são "Abrir a ferramenta" e "Ver guias por cenário".
- **Os atalhos, em três grupos, logo abaixo da dobra:** Ferramenta (abrir,
  evidência de teste, instrução de trabalho, conferir evidência, link para o
  sistema de teste), Aprender (guias e artigos, ajuda, substituto do Steps
  Recorder, ata) e Comunidade (apoiar, segurança, comparativo, privacidade).
  Cada bloco leva a uma página que existe; nenhum número inventado.
- **Saíram as seções de venda:** "a segunda-feira de quem executa", "por que a
  gravação crua não resolve", "uma gravação, duas coisas", "o que ele faz
  diferente" e a chamada final. Ficaram formatos, casos, como funciona,
  privacidade e perguntas frequentes.
- **O tour desceu** para depois dos atalhos. **Pendente:** o vídeo ainda
  mostra a ferramenta antiga ("My account", o subtítulo de antes) e precisa
  ser regravado.
- **A barra da ferramenta também ficou branca**, igual à do site.
- **Réguas:** `medicao` com a manchete nova; `marca` cobra o fundo igual.

### Build 91 — o site da comunidade: moldura, cores e o Apoiar *(02/12)*

Pedido: *"deixar o site com cara de Fiori elements e de SAP; sem venda, um
site da comunidade"*, e *"preciso de um Donate"* — só Pix, com a chave
colocada no WordPress. Mock em `mock-site-comunidade.html`.

- **Cores.** A paleta das aplicações enterprise que esse público usa todo dia:
  fundo #f5f6f7, superfícies brancas, azul de ação #0a6ed1, tinta #1d2d3e.
  Só a paleta e o desenho: nenhum logotipo, nenhuma fonte proprietária.
- **A barra superior** ficou lisa e branca, com "comunidade" ao lado da marca.
  O menu virou "Guias e artigos · Ajuda · Apoiar · Abrir a ferramenta" nas
  três telas (site, blog, ferramenta). "Como funciona" e "Comparativo" eram
  do site de venda; o comparativo continua no rodapé.
- **O rodapé** ganhou "Apoiar o projeto" e a linha "Projeto independente da
  comunidade, sem vínculo com a SAP SE. SAP, S/4HANA e Fiori são marcas da
  SAP SE."
- **A página "Apoiar o projeto"** (`/apoiar`, `/en/support` e os outros três
  idiomas): o que o apoio paga, o que ele NÃO muda (não existe versão paga) e
  outras formas de ajudar.
- **O Pix no WordPress.** Aparência → Personalizar → Apoio (Pix): chave, nome
  e cidade. O tema troca o bloco da página pela chave, pelo "copia e cola"
  (BR Code estático do Banco Central, com CRC16) e pelo QR Code, desenhado no
  navegador de quem visita pela biblioteca qrcode-generator (MIT), servida do
  próprio site por causa do CSP. Com a chave vazia, a página mostra a frase
  "a chave ainda não foi cadastrada". Tema 1.2.
- **Réguas:** `apoiar.mjs` (nova); `cabecalho` e `paginas` com o menu novo.

### Build 90 — o layout do mock *(02/12)*

Relato: *"o resultado não ficou semelhante ao mock"*. Estava certo: os Builds
84–88 mudaram comportamento e textos, mas a disposição das telas continuou a
antiga. Comparados os prints reais com o `mock-layout-84-88.html`:

- **Abrir.** A primeira frase virou manchete ("Grave os passos da tela e baixe
  um PDF.", 24 px); o resto ficou como apoio. Gravar ocupa a largura inteira e
  vem primeiro; "Usar um arquivo" virou uma linha compacta abaixo. O roteiro
  mora dentro do cartão de gravar. Em 1366×768 o botão Gravar aparece sem
  rolar (antes ficava no rodapé da tela).
- **Depois de parar.** O resumo ganhou "X de N telas conferidas" com a barra
  de progresso, e os três botões do mock na mesma linha: revisar, "Ir para
  baixar", "Gravar mais passos". O bloco "3 · Conferir tela por tela", que
  repetia o botão de revisar logo acima da grade, saiu: é um botão só.
- **A barra de etapas.** Conferir termina quando alguém confere (a revisão até
  o fim ou o "Conferi"), e a etapa 2 fica ✓, como no mock. A limpeza deixou de
  acender "!" e de virar "próxima ação: remover 1 tela repetida": ela é
  sugestão, no resumo.
- **Plural:** "Tira 1 tela da conferência (1 repetida)".
- **Réguas:** `b86` [6] cobra o layout; `etapas`, `organiza`, `b85` e
  `resumo` acompanham o desenho novo.

### Build 89 — o que está marcado na limpeza *(02/12)*

Relato: *"na limpeza das telas não ficou claro o que estava marcado"*.

- **Toda miniatura tem uma etiqueta de estado**, no canto de cima à direita:
  "✓ no documento" (verde), "Sugestão: tirar (repetida / sem fala)" (amarela,
  com borda tracejada) e "Fora (repetida)" ou "Fora do documento" (vermelha,
  com borda tracejada).
- **A sugestão aparece ANTES do clique** em "Aplicar limpeza recomendada":
  são as mesmas telas que o botão tiraria, com o motivo de cada uma.
- **Na tela descartada só a imagem apaga** (cinza, 35%). Antes o cartão
  inteiro ia a 32%, inclusive a etiqueta "descartado", que era o que se
  precisava ler.
- **O motivo fica guardado** quando a tela sai pela limpeza, pelo "Descartar
  repetidos" ou pelo "sem fala"; trazer a tela de volta apaga o motivo.
- **Régua:** `b85.mjs` [7].

### Build 88 — o acabamento *(02/12)*

- **(14) Os textos que mandavam a uma "etapa 2/3" que não era a dela** (as
  telas aparecem, a transcrição pronta entra, o limite de quadros, a saída sem
  quadros) agora dizem o lugar pelo nome: "Revisar a fala", "nos ajustes",
  "etapa 1". E a queda do modelo de voz não promete mais "transcrever depois":
  o áudio da captura não é guardado, e a frase diz isso e oferece trazer a
  transcrição da reunião.
- **(18) O resultado do PDF, o reabrir e a posição da revisão são anunciados**
  ao leitor de tela (`aria-live="polite"`). O relógio, não.
- **(19) Os blocos recolhíveis mostram a seta** (▸/▾) no fim do título. O
  `<details>` nativo já diz aberto/fechado ao leitor de tela.
- **(24) Em tela de 1400 px ou mais, a revisão aberta alarga a página para
  1240 px**, e volta a 1000 ao fechar.
- **(28) ficou como está:** o topo da ferramenta tem três links, os mesmos do
  site, de propósito (Build 69).
- **Réguas:** `b88.mjs` (nova, porta 8703); `travado`, `dobra` e `reuniao`
  acompanham os textos novos.

### Build 87 — a janelinha *(02/12)*

- **(22) A ordem do Tab é a ordem da tela.** O corpo da janelinha estava numa
  ordem e o CSS reordenava com `order`; o teclado andava marcar → erro →
  pausar. Agora o corpo segue as fileiras (relógio, pausar, microfone, parar,
  tamanho; os gestos de captura; o passo), e só a mínima, uma linha de
  desenhos, tem `order` próprio.
- **(11) A mínima ganhou o pausar**, só desenho, ao lado do parar (216 px,
  dentro dos 240 do mínimo do Chrome). Pausada, o ponto fica amarelo e parado,
  e a barra do navegador diz "Walkstamp — pausado" (o título da janela, nas
  duas formas).
- **(25) Com roteiro, a pausa e os avisos continuam escritos.** A contagem
  cede lugar ao passo; o estado, não.
- **(23) O erro deixou de ser o vermelho cheio do parar:** contorno e texto
  vermelhos. Os botões da janela já tinham 38 px com o zoom do Build 80.
- **Conserto do Build 84:** o rótulo alemão "Hervorheben" alargava a janela
  para 468 px (teto 460). Virou "Betonen" (441 px).
- **Régua:** `janelinha.mjs` cobra a ordem do Tab, o pausar na mínima, o
  ponto amarelo, a pausa escrita com roteiro e o erro sem o fundo cheio.

### Build 86 — a abertura e a saída *(02/12)*

- **(10) A abertura fala do uso principal:** "Grave os passos da tela e baixe
  um PDF com cada um — ou transforme um vídeo pronto em documento." Antes ela
  prometia um PDF "pronto para entregar a uma IA".
- **(17) "Cenário de uso" virou "Tipo de documento"**, nos cinco idiomas.
- **(26) O tipo escolhido fica lembrado neste navegador** (só a escolha, na
  chave `ws_cenario`). Na primeira visita a caixa continua pedindo, e Gravar
  sem escolher continua assumindo "Outro", como foi pedido em 2026. Decidi não
  pré-escolher "Passo a passo" por isso.
- **(13) Com telas na mesa, "Continuar a gravação" é o botão principal**, e o
  de gravar do zero fica secundário e diz "Começar outro documento". Não
  acrescentei uma confirmação para telas sem anotação: o `confirm` do
  navegador quebraria quem grava duas vezes seguidas, e os dois botões agora
  dizem o que fazem.
- **(12) O "Documento pronto" mora no cartão de baixar**, antes do convite para
  divulgar: o que saiu, "Baixar de novo" e "Guardar projeto" vêm primeiro.
- **(15) ficou como estava:** as opções do PDF já vão junto do PDF recomendado
  desde o Build 78, e o "Ver todos os formatos" é o caminho dos outros.
- **Régua:** `b86.mjs` (nova, porta 8702).

### Build 85 — a revisão *(02/12)*

- **(8) As imagens antes das ferramentas.** Depois de parar, o subpasso 1
  mostrava o nome da unidade, os modelos, os padrões e as ações em lote antes
  das telas. Tudo isso desceu para depois da grade, num bloco recolhido
  ("Organizar o conjunto e configurar o documento"), com o mesmo conteúdo.
- **(5) Conferir é o destaque do resumo; a limpeza é sugestão.** "Sem fala" não
  quer dizer inútil: num passo a passo sem narração toda tela é muda.
- **(7) Numa gravação nova, a revisão diz "Manter e próxima", "Substituir
  imagem", "Descartar tela"** (e "… e concluir" na última). "Continua assim /
  Mudou / Não existe mais" fica para o projeto reaberto, que é quando se está
  atualizando um procedimento antigo.
- **(21) "Passo 1 · tela 2 de 3".** A revisão contava telas e chamava cada uma
  de passo.
- **(9) Concluir a revisão leva ao bloco de gerar**, aberto e com o foco no
  botão recomendado.
- **(20) A miniatura diz a ação: "Descartar — Passo 1 · 00:01"**, com o
  `aria-pressed` dizendo se vale, e a dica no mouse. Clicar na imagem continua
  alternando (é o gesto que 30 pontos das réguas e quem já usa conhecem); abrir
  a imagem é o "Editar", ao lado.
- **Réguas:** `b85.mjs` (nova, porta 8701, com o Playwright direto para ver o
  bloco recolhido); `organiza` com a ordem nova; `fluxo` com a bolinha 1 que
  só acende ao conferir; `marcados` e `resumo` abrem o bloco; `_navegador`
  abre `details.org` como abre os subpassos.

### Build 84 — os consertos rápidos do layout *(02/12)*

Da análise de layout e uso de 02/12 (mock em `mock-layout-84-88.html`). Os
números entre parênteses são os itens dela.

- **(1) A anotação da lente aceita texto.** A guarda do teclado olhava só o
  INPUT: no campo da anotação, digitar "passo" virava o passo no "p", e as
  setas pulavam de tela em vez de mover o cursor.
- **(3) "Revisar tela por tela" abre no quadro**, com o foco no botão
  principal. Antes rolava até o topo do cartão, e o quadro ficava depois das
  ferramentas.
- **(2) "Parar a revisão" diz "interrompida: 1 de 4 telas conferidas"**, e não
  mais "Revisão concluída".
- **(16) Capturada não é conferida.** O subpasso 1 dizia "N quadros mantidos" e
  ficava verde só por haver quadro. Agora diz "N telas capturadas", e fica
  verde ("N telas conferidas") quando a revisão chega ao fim ou quando a
  pessoa aperta "Conferi".
- **(4) No Passo a passo, o "Pronto" do subpasso 1 vira "Conferi — ir para
  baixar"** e leva ao gerar. Na evidência e na sessão de usabilidade a
  identificação faz parte do documento, e o caminho pela fala continua.
- **(6) "Apontar" virou "Destacar"**, com a dica "Novo passo com destaque:
  captura esta tela e pausa a gravação…". O botão sempre criou um passo novo,
  e o nome não dizia isso.
- **(27) "Documento baixado" virou "Documento gerado: o download foi
  iniciado."** O navegador não confirma que o arquivo foi salvo.
- **Réguas:** `b84.mjs` (nova, porta 8700) cobre os seis primeiros; `ux`,
  `conclusao`, `etapas` e `edicaoaovivo` acompanham os textos novos.

### Build 83 — terminar o produto *(02/12)*

Pedido: *"já publiquei, estou esperando os ajustes do produto, me dá as
decisões; no WordPress o artigo está lá porém não é apresentado"*. As
decisões foram tomadas aqui, e estão abaixo.

- **O artigo que não aparecia.** O blog em português mostrava só a categoria
  `pt`, e um artigo escrito direto no WordPress nasce em "Sem categoria": ele
  existia no painel e ficava fora da lista. Agora português é tudo o que não
  é `en`. (O site no ar não abre desta sessão; a causa foi achada no código.)
- **Itálico com asterisco no blog.** O conversor só aceitava `_assim_`, e os
  textos usam `*assim*`: os asteriscos apareciam no artigo publicado. Agora
  viram itálico (`lib/blog.ts`).
- **O tema atualiza o site já publicado, sem tocar no que foi editado.** Antes,
  reenviar o tema só criava o que faltava; a correção nunca chegava. Agora,
  quando a versão do conteúdo muda, cada página e post importado é reescrito
  SÓ se ninguém o editou (o tema anota quantas revisões havia quando ele mesmo
  escreveu; revisão a mais é edição, e a edição vence). Com as revisões do
  WordPress desligadas, não reescreve nada. Tema 1.1.
- **Decisão: A11/A12, a verificação — o caminho 1, deixar claro.** O texto da
  página de hashes do PDF dizia "a imagem como ela está neste documento" e
  mandava soltar "a imagem" no verificador; o PDF guarda pixels, não o
  arquivo, e o hash não bateria. Agora diz que o hash é da imagem ORIGINAL (a
  do `.zip` e do `.json`) e que a conferência se faz com eles, nos cinco
  idiomas. A "impressão do documento" do A12 já não existia (saiu no Build 71).
  O arquivo de conferência do documento inteiro fica para quando uma
  auditoria pedir.
- **Decisão: A21, o SCORM.** Ao abrir, "em andamento"; "concluído" só quando o
  fim do guia aparece na tela. Sem `IntersectionObserver`, como antes.
- **Decisão: A19 (sessões longas) e A17 (tamanho real da janelinha no
  Windows)** ficam como medição, não como build: precisam de uma gravação
  longa de verdade e de um navegador com interface, que esta máquina não tem.
- **Achado na bateria final: o /verificar não lia os .zip novos.** Desde o
  Build 82 o pacote sai comprimido (DEFLATE), e a página pública do
  verificador só sabia ler entradas sem compressão: dizia "este pacote não tem
  impressões digitais" para um pacote íntegro. Agora ela descomprime, nos
  cinco idiomas, e os pacotes antigos continuam valendo. A régua
  `verificador.mjs` pegou; foi o único vermelho dos 155.
- **Réguas:** `scorm.mjs` cobra o "em andamento" ao abrir e o "concluído" no
  fim; `pdfperfis.mjs` acompanha o texto novo dos hashes.

### Build 82 — a ferramenta mais leve *(02/12)*

- **A24, o publicado sem comentários:** o pacote da HostGator sai sem os
  comentários de desenvolvimento, de 1.494 KB para 922 KB (−38%). Eles
  continuam no `src/template.html`. Quem decide o que é comentário é um
  analisador de JavaScript de verdade, o `acorn` que já vem dentro do Next
  (`ferramentas/sem-comentarios.mjs`); instalar um pacote novo foi recusado
  pelo modo automático, e o do Next resolveu sem dependência nova. Sem Node,
  o pacote sai com comentários, e o build avisa. Prova: 17 réguas de
  comportamento rodaram contra a versão sem comentários; as duas que falharam
  falharam também com os comentários (era a compressão, abaixo).
- **A22, ZIP comprimido:** Word, PowerPoint, SCORM e o `.zip` comprimem o que
  é texto (DEFLATE, pelo `CompressionStream` do navegador); imagem e vídeo
  ficam como estão. Sem o compressor, sai como antes. O LibreOffice abriu e
  converteu um `.pptx` e um `.docx` comprimidos; o Microsoft Office lê o
  mesmo formato, mas não foi testado aqui.
- **Um defeito que a compressão criaria, pego antes de sair:** reabrir um
  `.zip` usava um leitor que só aceitava arquivo sem compressão, e perdia o
  índice com as anotações em silêncio. O leitor da ferramenta agora
  descomprime, e os pacotes antigos abrem igual (`reabrir.mjs`).
- **As réguas:** cinco tinham cada uma a sua cópia de leitor de ZIP, todas sem
  compressão; viraram um leitor comum (`testes/_zip.mjs`). O `pacote.mjs`
  confere que o publicado é bem menor que a fonte e sem comentário longo.

### Build 81 — não perder a gravação se o navegador cair (A14) *(02/12)*

**O A14 já existia, quase todo.** O diagnóstico de 02/12 leu uma versão em
que o espelho era opcional e numa pasta escolhida; hoje ele é automático: em
toda gravação, cada tela e cada nota vão para o armazenamento privado do
navegador (OPFS), o passo 1 oferece "trazer de volta" e "jogar fora", e a
cópia some quando um documento sai ou depois de sete dias. A política de
privacidade já descrevia isso.

- **O buraco que havia: a continuação (Build 79) só espelhava os passos
  novos.** Se a aba caísse depois de "Continuar a gravação", a recuperação
  trazia a continuação sem o começo. Agora o espelho da continuação leva o
  documento inteiro. Na régua: com o Build 80, 5 imagens no disco para 7
  quadros; com o 81, uma imagem por quadro.
- **Uma correção minha, no meio do build:** anunciei que o PDF não apagava o
  espelho, contrariando a política. Estava errado: o PDF passa por
  `registrarSaida`, que apaga. A régua nova confere a promessa, e ela passa
  nos dois builds. A chamada repetida que eu tinha posto saiu.
- **Régua:** `espelho.mjs` ganhou o bloco [B81] (continuação inteira no disco;
  o PDF apaga o espelho). Verificação rápida: `espelho`, `continuar`,
  `desfazer`, `gravando`, `pipestado`, `conclusao`, `ultimasaida`.

### Build 80 — desfazer, a janelinha maior e réguas confiáveis *(02/12)*

- **A06, desfazer durante a gravação:** botão "↶" na janelinha e tecla D (na
  janelinha e na aba). Descarta a captura manual mais recente desta gravação
  (passo, "+ Tela" ou erro); não apaga, então clipe, espelho em disco e
  índice continuam coerentes, e o quadro volta com um clique na revisão. O
  título do roteiro que ela tinha levado volta para a fila. A janelinha diz o
  que desfez: "↶ passo 2 desfeito". Régua `desfazer.mjs`.
- **A janelinha 20% maior**, a pedido ("ficou pequena"; a medição mostrou que
  nenhum build a tinha diminuído, e ela era pequena na tela de quem usa). A
  fita ganhou `zoom: 1.2` (o modo mínimo continua mínimo), a medição passou a
  multiplicar margens e espaços pelo zoom, e a altura pedida ganhou 10 px de
  folga, para a linha dos passos não sair cortada onde a barra de título come
  altura. Fica em 364×129 em pt (era 273×100). A reserva usada quando a
  medição falha subiu para 460×140; a régua achou que ela não cobria mais o
  alemão.
- **`janelinha.mjs` sem depender da fonte:** saíram as larguras exatas por
  idioma (medidas com DejaVu), entraram tetos (≤ 460×150, ≥ 250 de largura) e
  "nada fica para fora". Crescer além do teto continua aparecendo.
- **`pdfaguarde.mjs` sem depender do relógio:** um `MutationObserver` anota
  cada mudança de status e da barra na hora, e o intervalo de 15 ms fica de
  reforço. Passou também com outras réguas rodando junto.
- **Verificação rápida:** `desfazer` (155), `janelinha`, `pdfaguarde`,
  `pipestado`, `continuar`, `roteirojanela`, `gravando`, `edicaoaovivo`,
  `marcar`, `a11y`, `foco`, `chaves`, `semundefined`.

### A verificação completa dos Builds 76 a 79 *(02/12)*

`bash testes/rodar.sh`: **148 ok · 3 pulados · 3 falharam**, de 154.

- **Pulados:** `varredura`, `audio`, `espera`. Falta a amostra longa
  (`/tmp/longo.webm`) nesta máquina. Pulado não é passado.
- **`saidarec` e o item [8] da `janelinha`:** cobravam o comportamento antigo,
  mudado de propósito (o Passo a passo recomenda o PDF; o nome novo do botão
  "+ Tela"). Atualizados para a decisão nova, e passam.
- **`janelinha`, larguras:** a fonte desta máquina (Inter no lugar da DejaVu
  em que as larguras foram medidas). Nada fica para fora da janela.
- **`pdfaguarde`:** amostra a barra a cada 15 ms e falha com a máquina
  carregada. Isolada, passou duas vezes; a mesma falha aparece no `app.html`
  de antes do Build 76. É instabilidade da régua, não do produto. Fica
  anotada para virar uma régua que não dependa do relógio.

### Build 79 — corrigir sem regravar *(02/12)*

- **A27, continuar a gravação** (a reclamação de uso): com um documento
  aberto, gravado agora ou reaberto do `.json`, aparece "Continuar a
  gravação" ao lado de "Gravar a tela". Ele não pergunta se pode apagar, mantém
  os quadros, e os novos entram depois do último instante: na hora de parede
  certa, quando o documento tem hora de início, ou um segundo depois do fim,
  quando não tem. A fala antiga fica, e a nova vem depois dela.
- **A13, reabrir sem perder:** o `.json` passou a guardar `marcado` e
  `assinatura` (a miniatura que a limpeza de repetidos compara), escritos só
  quando existem. Reaberto, o documento volta com a duração e a resolução que
  o arquivo guarda (antes: "último instante + 1" e "—"), com as marcações e as
  assinaturas. Documentos antigos abrem como antes.
- **A06 (desfazer o último passo DURANTE a gravação) ficou para o ciclo
  seguinte.** Ele mexe no ponteiro do roteiro, nos clipes e no espelho em
  disco de uma vez; depois de parar, descartar uma tela marcada por engano já
  é um clique na miniatura.
- **Verificação rápida:** régua nova `continuar.mjs` (154), e `reabrir`,
  `juntar`, `juntos`, `espelho`, `gravando`, `pipestado`, `hashimportado`,
  `projetosujo`, `resumo` e `organiza` passaram.

### Build 78 — o PDF com escolha de peso e de extensão *(02/12)*

- **A03, o PDF leve:** "Tamanho do PDF: Completo (imagens originais) / Leve
  (imagens reduzidas, para e-mail)". O leve faz uma cópia de cada imagem só
  para o PDF, com até 1500 px e JPEG 0,80, e fica com a original se a cópia
  sair maior. Os quadros do projeto, o `.json` e os hashes continuam sendo os
  originais, e a página de hashes do leve diz isso. A escolha é lembrada.
  Na régua: 248 KB no completo, 107 KB no leve, mesmas páginas.
- **A04:** índice e transcrição integral no fim viraram caixas, ligadas por
  padrão. Sem as duas, a amostra foi de 5 para 3 páginas, e a fala de cada
  passo continua junto da imagem.
- **A15, em parte:** no cenário "Passo a passo" a saída recomendada passou a
  ser o PDF (era Word), e as escolhas de peso e extensão aparecem junto do
  botão recomendado quando ele é o PDF (o mesmo elemento, movido; não uma
  cópia). O motivo escrito ao lado deixou de prometer "ninguém edita depois".
- **O tamanho do arquivo** aparece na mensagem de PDF gerado.
- **Verificação rápida:** régua nova `pdfperfis.mjs` (153), e `pesagem`,
  `pdfev`, `pdflib`, `saidas`, `conclusao`, `escolhas`, `evidencia`, `grade`
  passaram. A `pdfaguarde` falhou uma vez e passou duas em seguida; a mesma
  falha aparece no `app.html` de antes do Build 76. Ela amostra a barra a cada
  15 ms e fica instável com a máquina carregada: está anotada para a
  verificação completa do fim.

### Build 77 — a janelinha com contexto *(02/12)*

- **A05:** a janelinha conta **passos**, pela mesma `listaDePassos` dos
  formatos de saída, e só fala em telas quando há mais telas que passos
  ("3 passos · 4 telas"). Saíram o "N quadros" (e o "1 quadros") e o
  "N marcadas". A confirmação de Marcar diz o número: "✓ passo 2 marcado".
- **A07:** num navegador sem a janelinha, o cartão de gravar avisa ANTES de
  gravar que Marcar e Parar ficam na aba, e o que fazer.
- **A16:** as dicas dos botões dizem o que cada um faz: "Marcar um passo
  novo", "Mais uma tela no mesmo passo (não abre passo novo)", "Apontar nesta
  tela: seta, caixa ou caneta". As palavras curtas da fita não mudaram, para
  a largura da janela não mudar.
- **A18:** o botão de trocar o tamanho, na janela completa, passou de 26×22
  para 28×26 px; o `irPara` leva o foco ao título do cartão junto com a
  rolagem (sem tirar o cursor de quem está escrevendo), como o `levarAEtapa`.
- **Verificação rápida** (a completa fica para o fim do 79): régua nova
  `pipestado.mjs`, e `gravando`, `roteirojanela`, `etapas`, `a11y`, `foco`,
  `nomes-a11y`, `chaves`, `semundefined`, `appidioma`, `marcar` e
  `marcos-a11y` passaram. Réguas: 152.

### Build 76 — não perder trabalho, e a evidência certa *(02/12)*

- **A26:** o hash que vem no `.json` é conferido contra a imagem ao reabrir; se
  não bater, vale o medido, e a reabertura diz quantos não batiam. Antes, 64
  zeros no arquivo saíam impressos no PDF. Régua `hashimportado.mjs`.
- **A01:** "projeto guardado" passou a ser "o que está na tela é o que foi para
  o `.json`" (uma assinatura do projeto), e não um sinal que nunca voltava.
  Editar uma nota, a fala ou a identificação depois de salvar volta a pedir
  confirmação ao fechar. Régua `projetosujo.mjs`.
- **A02:** a limpeza em lote ("Descartar repetidos", "sem fala") não tira
  quadro marcado, anotado, tarjado, desenhado ou de defeito; e o número no
  botão acompanha a nota na hora. Régua `dedupevidencia.mjs`.
- **A08:** `controle('gravando')` sem dados (o modelo de voz chegando com a
  janelinha aberta) lançava erro e parava o `bombearAsr()`. Guardado nos dois
  pontos que liam `dados`. Coberto por inspeção; o caminho exige o modelo de
  voz real.
- **A09:** o PDF passa pela porta que anota a última saída: "Baixar de novo"
  entrega o PDF que acabou de sair. Régua `ultimasaida.mjs`.
- **A10:** a capa quebra a página quando a identificação é longa; o bloco de
  autoria não invade mais o rodapé. A régua `capalonga.mjs` reprova o
  `app.html` anterior (autoria a 824 pt numa folha de 842) e aprova o novo.
- **A23:** o idioma de revisão do PowerPoint segue o da saída. No `pptx.mjs`.
- **Réguas:** 151.

---

## DEC-25 — Do Vercel para o WordPress na HostGator *(decidida 01/12, Builds 72 a 75)*

**O pedido:** *"preciso realmente levar para o wordpress e manter a ferramenta
gratuita para a comunidade"*. Decidido com quem pediu:

- **o site e o blog vão para um WordPress** na HostGator, com um **tema gerado
  aqui** que mantém o visual de hoje;
- **só português e inglês** (o alemão, o espanhol e o francês saem do site);
- **a ferramenta continua grátis, um arquivo só**, numa pasta `app/` ao lado do
  WordPress, enviada pelo **gerenciador de arquivos** do cPanel;
- a Vercel sai quando o DNS virar.

**A sequência:**

| build | o quê |
|---|---|
| 72 | limpeza do Supabase (feito — abaixo) |
| 73 | a ferramenta independente: pacote `app/` com `.htaccess` próprio (cabeçalhos de segurança e de isolamento da transcrição), links para as páginas do WordPress, service worker só em `/app/` |
| 74 | o tema WordPress e o arquivo de importação (páginas e os 8 posts em pt e en, figuras, PDFs do DPA, mesmos endereços) e a lista de redirecionamentos |
| 75 | textos legais em pt e en para a hospedagem nova (HostGator no lugar da Vercel, sem a contagem de visitas), revisão jurídica e o roteiro da virada |

### Builds 74 e 75 — o site no WordPress, pronto para a virada *(01/12)*

Pedido: *"me entrega tudo pronto para colocar no hostgator, eu vou colocar na
madrugada no domínio correto"*. Os dois builds saíram juntos.

**O plano mudou num ponto, para menos:** sem o plugin Polylang. O próprio
tema cuida dos dois idiomas. Inglês é o que mora embaixo da página `en` (a home
inglesa, em `/en`) e o post da categoria `en`. Os endereços continuam os de
hoje: `/ajuda`, `/en/help`, `/blog/slug`, `/en/blog/slug`, `/blog/tag/x`,
`/blog/rss.xml`.

- **`wordpress/gerar.py`** lê as páginas que o Next monta (as mesmas do ar),
  tira o que é do Next e da Vercel, e escreve o `conteudo.json` do tema:
  cabeçalho e rodapé de cada idioma, as 28 páginas, os 16 posts, as palavras
  do blog e 115 endereços antigos. Ele para se achar um link para `/es`, `/de`
  ou `/fr`, um arquivo pedido que não está na raiz, ou dois posts com o mesmo
  slug.
- **O tema (`wordpress/tema/`):** um `index.php` e um `functions.php`. Ao ser
  ativado, cria páginas e posts (só o que falta; reativar não sobrescreve
  edição) e acerta links permanentes, página inicial, comentários e fuso.
  Escreve o `<head>` (título, descrição, canônico, hreflang pt/en, imagem de
  compartilhamento), tira emoji, oEmbed, gerador e XML-RPC, e esconde o nome de
  login do mapa do site e da API pública.
- **A home** em português mandava quem lê espanhol, alemão ou francês para
  `/es`, `/de` ou `/fr`; no WordPress manda direto para `/en`.
- **`walkstamp-raiz.zip`:** logo, ícones, imagens de compartilhamento (pt e
  en), figuras do blog, vídeos de exemplo, o DPA em pt e en, `site.css`,
  `support.js`, o `sw.js` que desliga o service worker antigo e um
  `robots.txt` apontando para o `wp-sitemap.xml`.
- **O roteiro da madrugada** está no `PUBLICAR-HOSTGATOR.md`.

**O que não foi provado:** o tema não rodou num WordPress de verdade. Montar
um WordPress local nesta máquina foi recusado pelo modo automático, e eu não
contornei. O PHP passou no `php -l`, e a lógica foi revisada contra o
comportamento do WordPress (o `wp_insert_post` tira barras; o canônico do
WordPress e os endereços `/en/blog/...`; o mapa do site expondo o usuário). O
primeiro teste real é o da madrugada, com a Vercel de rede de segurança até o
DNS virar.

### Build 73 — a ferramenta independente *(01/12)*

- **O `build.py` gera `dist/hostgator/`**, fora do git: a pasta `app/`, o zip
  dela para o gerenciador de arquivos, um `sw.js` para a raiz e a
  `CONFERENCIA.txt`. O passo a passo está no `HOSTGATOR.md`.
- **O pacote sai do mesmo `web` que vira o `public/app.html`.** Muda só o
  endereço das coisas: jsPDF, ícones, manifesto, service worker e vídeos de
  exemplo passam a vir de `/app/`; a contagem de visitas da Vercel sai; os
  links para o site usam pt e en (es, de e fr levam ao inglês). Cada troca é
  conferida pelo build: se o template mudar e uma delas não for achada, o
  build para.
- **Os cabeçalhos de segurança moram em `src/cabecalhos.json`.** O
  `next.config.mjs` e o `.htaccess` leem o mesmo arquivo: uma regra só, em dois
  servidores.
- **O service worker antigo.** Quem usou a ferramenta na Vercel tem um service
  worker registrado para o domínio inteiro. O `raiz/sw.js` faz ele se desligar
  sozinho quando o WordPress estiver no ar.
- **O convite para compartilhar** montava a home do idioma à mão (`'/' +
  LANG`); agora lê a mesma tabela do rodapé, e no pacote não aponta para um
  `/de` que não existe.
- **Régua nova, `pacote.mjs` (146):** serve o pacote com os cabeçalhos lidos
  do `.htaccess` e abre a ferramenta num navegador. Confere o isolamento (o que
  liga os núcleos da transcrição), que nada do domínio é pedido fora de
  `/app/`, o escopo do service worker, os links em alemão e a conferência.
  **Não prova que a HostGator aplica o `.htaccess`:** isso é o
  `testes/conferir-no-ar.mjs`, que roda contra o site no ar.
- **A `janelinha.mjs` do Build 72 não é defeito.** Esta máquina entrega a
  fonte **Inter** para `system-ui`, e as larguras escritas na régua foram
  medidas com **DejaVu Sans** (o `preparar.sh` avisa). A medida do produto
  acompanha a fonte, e a mesma régua confirma que nada fica para fora da
  janela em nenhum idioma.
- **A esteira:** 128 de 146 réguas rodaram, `pacote.mjs` e `csp.mjs`
  inclusive. Três pularam por falta da amostra longa (`audio`, `espera`,
  `varredura`). A única falha é a `janelinha.mjs`, com os mesmos números do
  Build 72 (a fonte da máquina).

### Build 72 — a limpeza *(01/12)*

O projeto `kjlnyyblhanficgpends` foi apagado por quem pediu, **sem cópia**; a
única conta que existia era a do próprio dono. Conferido pelo conector: o
projeto não aparece mais na organização.

- **Saíram:** a pasta `supabase/` (migrações, funções, testes de SQL e o
  `conferir.sh`), o `conteudo/blog/baixar-figuras.py` (as figuras já estão em
  `public/img/blog/`), a ligação `supabase/migrations/ => conferir-migracoes` e
  o passo correspondente do `liberar.sh`, e a sobra `stripe:conferir` do
  `package.json`, que apontava para um arquivo apagado no Build 71.
- **Textos legais, nos cinco idiomas:** a política dizia que os dados das
  contas "ficam no banco até a exclusão" e que se fazia uma cópia de segurança
  antes. Agora diz que **foram eliminados com a exclusão do banco** e que não
  foi guardada cópia; saíram as duas linhas de tabela e as três frases "até
  serem eliminados". O item 10 do DPA passou para o passado.
- **O link "Me avise qual formato falhou"** escrevia para privacidade@; agora
  escreve para **suporte@**, como o resto da ferramenta, e a política diz isso.
- **A caixa do relatório técnico continua marcada.** Eu a tinha apontado como
  desencontro, mas a política e a ajuda dizem que ela "vem marcada", e a
  pessoa vê o e-mail inteiro antes de mandar. Mudar seria tornar os textos
  falsos.

**A esteira:** 129 de 145 réguas rodaram. Quatro pularam por falta de amostra
longa (`audio`, `espera`, `faixa`, `varredura`), que não são deste diff.
**Uma falhou, e não é deste build: `janelinha.mjs`.** O texto da janela
flutuante sai 20 a 30 px mais largo que a medida que a ferramenta faz
(pt 294 contra 273). O `app.html` do commit anterior (`0c659d9`) falha
**igual, com os mesmos números**, neste contêiner novo; no Build 71 passou.
A diferença é a máquina (as fontes instaladas). Pode ser defeito de verdade
para quem tem fontes parecidas: **fica para o Build 73**, que mexe na
ferramenta.

---

## DEC-24 — O site sem cobrança e sem conta *(decidida 04/11, Build 71)*

**O pedido:** o terceiro dos quatro builds que tiram o Supabase. Ele foi
descrito antes e aprovado com quem pediu (*"Pode seguir"*), com duas escolhas:

- o **roteiro de casos** sai junto com a conta, porque depende de servidor;
- quem chegar na página de preços vai para a **home** do idioma.

**O que saiu:**

- **A área do cliente inteira (`/conta`):**
  - painel, faturas, time, chamados, "Seus dados" e modelos;
  - o roteiro de casos, com o importador de planilha;
  - o back-office.
- **As rotas `/api`:** chamado, convite, csp, faxina, menu e o webhook da
  Stripe. O cron da faxina saiu do `vercel.json`.
- **O código de servidor:**
  - o `middleware.ts`;
  - `lib/stripe`, `lib/email` (o Brevo), `lib/carta`, `lib/daCasa`,
    `lib/planilha` e `lib/reexecucao`;
  - as pastas `lib/conta/` e `lib/supabase/`;
  - as dependências `stripe` e `@supabase/*`.
  - O site depende agora só de Next e React.
- **A página de preços** nos cinco idiomas, e com ela no `build.py`: os
  cartões, a comparação curta, os preços em três moedas, a figura da "rodada",
  a leitura do `lib/stripe.ts` e o `AUDITORIA-PENDENTE.md`.
- **O texto de planos e de conta em todo o site**, nos cinco idiomas: home,
  moldura, casos de uso, ajuda, segurança, link, comparativo e Steps
  Recorder. O dicionário foi de 176 para 141 chaves.
- **Na ferramenta,** a "volta do roteiro" (marcar o caso como feito na
  conta).
- **Do `<body>` do site,** o endereço e a chave do Supabase.

**O que ficou no lugar:**

- **308** de `/precos` (e `preise`, `tarifs` e os outros), de `/time` e de
  tudo abaixo de `/conta`, nos cinco idiomas, **para a home do idioma**. O
  `cinco.mjs` [6] cobra dez desses endereços.
- **A aba "Dar retorno" do site manda o recado por e-mail,** como a
  ferramenta. Saíram o número de chamado, a consulta e o "tempo médio de
  resposta".
- **A página `/link`** perdeu o campo da chave do plano e ganhou o nome do
  cliente (`?marca=`), que a ferramenta lê.
- **A matriz de egressão:** a linha "medição" descrevia quinze marcos com
  plano e conta. Era falsa desde o Build 69, que tirou os eventos; agora
  descreve a contagem de visitas da Vercel (agregada, sem cookie). **Esse
  erro passou pelo Build 69** e só apareceu agora, ao revisar o texto do
  site inteiro.

**Os 887 avisos de CSP**, lidos antes de a rota sair (02/09 a 04/11):

| avisos | o que eram | o que se fez |
|---|---|---|
| 838 | script inline (detecção de idioma da home, trecho do Vercel Analytics) | é o que precisa de hash antes de a política travar; continua na lista do `csp.mjs` |
| 28 | pesos do modelo redirecionados pelo Hugging Face para `*.hf.co` | **entrou no `connect-src`**. Em Report-Only nada quebrou; travando, a transcrição não baixaria o modelo |
| 20 | capas do blog vindas do Supabase | o Build 70 as trouxe para o site |
| 1 | barra de prévia da Vercel | não é do produto |

A política continua em Report-Only, sem endereço de relatório (a rota saiu).

**Mais três coisas que o build achou e consertou:**

- **147 regras mortas no `site.css`** (12 KB de 60): cartões e calculadora
  de preço, painel da conta e back-office. O `folha.mjs` reprovou, porque
  nenhuma página as escreve mais. Saíram com os comentários que só as
  descreviam; as réguas de leiaute (estreito, dobra, a11y, cabeçalho,
  páginas) passaram de novo.
- **A linha do Google Drive na matriz** só falava em "enviar para o Google
  Docs", e a ferramenta também tem "Abrir do Google Drive". Entrou nos cinco
  idiomas, como os textos legais já descreviam.
- **Os PDFs do DPA** foram gerados de novo a partir do texto novo (versão
  2026-11-04).

**Réguas:**

- **25 saíram, por falta de assunto:**
  - conta e cobrança: `roteiro`, `portal`, `negocio`, `isca`, `compra`,
    `cancelar`, `stripehook`, `venda`, `planos`, `precos`, `entrada2`,
    `meusdados`, `chamadoconta`, `voltadocaso`;
  - servidor e banco: `faxina`, `prazos`, `email`, `chamadorota`,
    `csprelato`, `middleware`, `edge`, `modelopessoal`, `funil`, `bomba`;
  - promessas: `auditoria`.
- **Cerca de 15 foram ajustadas:**
  - sem página de preços: `cinco`, `figuras`, `vitrine`, `tourvid`,
    `paginas`, `estreito`, `linkpage`, `proxy`;
  - sem a conta: `cabecalho`, `paridade`, `marcos-a11y`, `convite`;
  - a ficha por e-mail: `ficha`;
  - a política nova: `csp`, `medicao`;
  - o que deixou de ser proibido: `chaves` ("não há conta" voltou a ser
    verdade) e `promessa`.
- **Total: 145.**

**O que é seu, nos painéis** (o `CONFIGURAR-TUDO.md` tem o passo a passo):

- **Na Stripe:** desligar o webhook, cancelar a assinatura em aberto, se
  houver, e arquivar os produtos.
- **Na Vercel:** apagar as variáveis antigas depois do deploy.
- **No Brevo:** pode ser cancelado.

**Revisão jurídica:** os termos, a política de privacidade e o DPA foram
reescritos nos cinco idiomas. O que pede a sua decisão está em
`REVISAR-JURIDICO.md`. **Não publicar antes dessa revisão.**

**O que fica para o Build 72:**

- a cópia dos dados;
- a pausa e, com confirmação, a exclusão do projeto do Supabase;
- a pasta `supabase/` (migrações e funções) sai junto.

As figuras do blog, que tinham de estar no projeto antes, chegaram em 06/11
(DEC-23).

---

## DEC-23 — O blog virou arquivo no projeto *(decidida 04/11, Build 70)*

**O pedido:** *"tenho hostgator, dá para usar o banco deles para o blog?"*.
Decidido com quem pediu: **arquivos no projeto**. Banco nenhum, nem o nosso
nem o da HostGator. É o segundo dos quatro builds que tiram o Supabase.

**O que mudou:**

- **Os 8 posts saíram do banco para `conteudo/blog/<chave>/`.** Cada um tem
  um `post.json` e o corpo `pt.md` e `en.md`. Saíram 16 versões ao todo.
- **Copiados sem retranscrever.**
  - O banco devolveu tudo numa consulta só, em base64, com MD5 e tamanho
    calculados lá dentro. A cópia bateu nos dois.
  - Os 16 corpos foram comparados com o banco e são iguais, com duas exceções
    ditas: a quebra de linha (`\r\n` → `\n`) e os dois endereços de figura
    dentro do corpo.
  - O `paraHtml` normaliza a quebra antes de tudo, e o `blog.mjs` cobra que
    os dois desenhem o mesmo HTML.
- **O build junta tudo em `src/blog.json`,** e o site importa esse arquivo.
  Nenhuma consulta por visita: o `seo.mjs` conta **zero** pedidos ao banco em
  seis páginas do blog.
- **As regras do banco continuam valendo**, provadas no `lib/blog.ts` de
  verdade sobre dados de ensaio:
  - só sai post publicado e com data passada (um post agendado entra sozinho
    na hora);
  - só sai idioma com título;
  - a lista vai do mais novo para o mais velho;
  - publicar exige português e inglês, regra que agora o build aplica.
- **O editor saiu** (`/conta/negocio/blog`, sete ações, o módulo do balde).
  Publicar virou commit. O passo a passo está no `BLOG.md`.
- **As figuras passam a ser do próprio site** (`/img/blog/...`). Cada uma tem
  no `post.json` o MD5 que tinha no balde, e o build para se faltar alguma ou
  se o MD5 não bater.
- **Efeito colateral bom:** a CSP do site é `img-src 'self'`, em modo
  report-only. Toda capa vinda do Supabase gerava um relato. Com as figuras no
  próprio site, esses relatos acabam, e é provável que boa parte dos 133
  guardados seja isso. Conferir quando forem lidos, no Build 71.

**Réguas:**

- `blog.mjs` foi reescrito: arquivos, regras, escape, site no ar, editor fora.
- `seo.mjs` passou a usar um post de ensaio por `WALKSTAMP_BLOG_TESTE`, que a
  Vercel ignora.
- `figura.mjs` saiu: comparava o teto do upload de figura, que não existe
  mais.
- Total: 170.

**O que ficou para o Build 71:**

- o `<body data-supa-url>` do site, que serve o `support.js`;
- o teto de 9 MB das Server Actions, que serve o importador de planilha da
  conta.

**As 9 figuras chegaram em 06/11.** O host do Supabase estava bloqueado pela
rede desta sessão. Foi criado um ambiente próprio do `clipcontext` que libera
só esse host, e uma sessão curta nele rodou o `conteudo/blog/baixar-figuras.py`
(commit `9c12970`). Aqui, as 9 foram conferidas de novo contra o tamanho e o
MD5 de cada `post.json`. O `python3 build.py` voltou a passar sem desvio
nenhum.

---

## DEC-22 — A ferramenta inteira grátis, e sem servidor *(decidida 04/11, entregue no Build 69)*

**O pedido:** *"vamos deixar o walkstamp inteiramente free… não quero ganhar
dinheiro com ele"*, e logo depois *"quero reduzir custo de supabase"*. Decidido
com quem pediu: **tirar o Supabase inteiro**; os clientes 16 e 17 do banco são
teste; o blog vira arquivo no projeto; o chamado vira e-mail para
**suporte@walkstamp.com**. A sequência aprovada tem quatro builds, e este é o
primeiro — **só a ferramenta**:

| Build | O quê |
|---|---|
| **69** | a ferramenta grátis e sem servidor *(este)* |
| 70 | o blog como arquivos no projeto; o editor do blog sai |
| 71 | o site sem cobrança e sem conta: preços, `/conta`, Stripe, Brevo, rotas `/api/*`, termos/privacidade/DPA nos cinco idiomas |
| 72 | cópia dos dados, pausa do projeto e, com confirmação, exclusão |

**O que mudou na ferramenta:**

- **Tudo destravado.** Marca do cliente, classificação, campo de emissor e o
  resumo de erros estão à vista para todos. A licença saiu inteira: chave
  pública, ativação, link de ativação, renovação e a caixa da licença.
- **Sem conta.** A barra da conta, a sessão, o "Minha conta" e o "Preços" do
  cabeçalho, e a ponte de venda no fim da revisão saíram.
- **O que a conta lembrava, o navegador lembra.** Modelos (cenário, rótulo,
  ambiente, sistema, layout, papel), a marca do cliente e quem emite ficam
  neste navegador. O vocabulário só fica se a pessoa marcar a caixa, e
  desmarcar apaga.
- **O padrão do time virou arquivo.** Quem configura exporta um
  `padroes-walkstamp.json` (modelos, marca, emissor, classificação — só
  configuração, nada de gravação ou de texto) e o time importa. Valor
  desconhecido num modelo importado é ignorado, e não vira campo em branco.
- **Recado e indicação por e-mail.** Os dois abrem o programa de e-mail da
  pessoa (`mailto:`), já endereçado.
- **Sem evento de uso.** O `medir()` que gravava no banco saiu. Sobra a
  medição anônima de páginas do próprio Vercel.

**Os custos, ditos:**

- **Máquina sem programa de e-mail** (só webmail) não abre nada ao apertar
  Enviar. A tela diz o endereço para escrever direto, e o link de
  compartilhar continua copiável.
- **O corpo do e-mail leva 900 caracteres.** Acima de uns 2.000 no endereço,
  alguns programas de e-mail desistem; com 1.600 de corpo o endereço saía com
  2.553. O relatório inteiro vai para a área de transferência, com uma frase
  dizendo isso.
- **Sem número de chamado e sem lista de chamados.** A resposta volta pelo
  e-mail de quem escreveu.
- **Trocar de máquina, ou limpar os dados do site, perde** modelos, marca e
  vocabulário lembrado. O arquivo de padrões é o caminho para levar para outra
  máquina.

**Achado da régua, no meio do build:** com a rede ruim, o gesto do clique já
expirou quando o relatório fica pronto, e a cópia para a área de transferência
**ficava pendente para sempre**. O e-mail nunca abria. A cópia ganhou prazo de
1,5 s, e o `diagchamado.mjs` [2] é quem reprova se o prazo sumir.

**Mais dois achados, da esteira do 69:**

- **Os campos da marca e de quem emite não tinham nome acessível**, só o
  texto de exemplo, que some ao digitar e que leitor de tela não trata como
  nome. Enquanto a caixa era do plano pago ninguém via. O `foco.mjs` pegou
  quando ela ficou à vista de todos. Agora o título é o `<label>` do campo da
  marca (medido: mesma fonte, cor e tamanho do texto de antes), e o de quem
  emite leva o nome "Emitido por".
- **O `cenario1.mjs` [4] nunca tinha olhado a reabertura de documento.** Ele
  procurava `$('modelo').value = d.cenario` no arquivo inteiro, e quem
  respondia era a aplicação de modelo da conta. Com a conta fora, reprovou.
  Agora lê só o `reabrirJson`: ali o cenário vem do arquivo, e a trava do
  cenário não aparece.

**Réguas:**

- **Seis saíram, por não terem mais o que medir:** `barraapp`, `licenca`,
  `licauto`, `liclink`, `renovar`, `sessao`, mais o `_licenca.mjs`.
- **Uma entrou:** `gratis.mjs`. Ela cobra:
  - nada trancado;
  - nenhum pedido a servidor nosso, do abrir ao documento pronto;
  - nenhum código de licença, conta ou evento nos dois arquivos;
  - marca e vocabulário lembrados do jeito certo.
- **Reescritas para o mundo sem servidor:** `formato`, `emissor`,
  `diagchamado`, `ux` [5], `compartilhar`, `medicao`, `convite`, `matriz`,
  `erro`, `funil`, `edge`.
- **Ajustadas:** `cabecalho` (a ferramenta tem o menu do site sem o Preços, e
  não tem botão de ação), `paridade` [3] e `isca` [6].
- **Total: 171.**
- **`auditoria.mjs`: o teto de promessas sem prova subiu de 0 para 1.**
  - O cartão do plano Time ainda promete "assentos, convite, bloqueio e prazo
    de revogação", e a régua que provava saiu com a licença.
  - A frase sai com a página de preços no Build 71, e o teto tem de voltar a 0
    lá — a própria régua reprova se não voltar.

**O que este build NÃO fez, de propósito (é do 71):**

- O site ainda tem preços, `/conta`, Stripe e as rotas.
- A CSP do site (`next.config.mjs`) ainda permite `*.supabase.co`, e ela sai
  junto com a última rota que usa o banco.
- Os 133 relatos de CSP guardados no banco vão ser lidos antes de a rota sair.

**⚠ Não publicar o 69 sozinho.** Entre o 69 e o 71 o site ainda vende planos,
com a Stripe ativa, de uma ferramenta que já é grátis. Publicar 69, 70 e 71
juntos. Se o 69 tiver de ir antes, desligar o checkout primeiro.

---

## DEC-21 — De três janelas para duas *(decidida e entregue no Build 68)*

**O pedido:** *"são três telas, vamos racionalizar — na telinha pequena coloque
o botão parar, e faça uma junção entre a tela grande e a tira, no menor formato
possível"*. Decidido com quem pediu, no desenho:

- **A janela** (a junção): a fita mais **pausar e microfone, só desenho**, em
  **três fileiras estreitas** — relógio, pausar, microfone, Parar e o tamanho;
  Marcar, + Tela, Erro, Apontar; e o **passo do roteiro com a fileira de baixo
  inteira** (sem roteiro, a contagem de quadros). Medida: **294×100** em
  português, **360×100** em alemão (102 com roteiro). Medidor de som e caixa de
  anotação ficaram de fora (o Apontar já tem campo de texto; o campo do cartão
  continua valendo).
- **A ordem das fileiras mudou uma vez, no mesmo build.** A primeira versão
  tinha relógio e passo em cima e os comandos embaixo, com um vão do tamanho de
  três botões entre o Parar e o tamanho. Olhando a foto: *"poderia ter o passo
  na parte de baixo que sobra"*. Escolhido entre duas formas: o passo só no vão
  (~90–125 px de texto) ou **trocar as fileiras** (o passo com a largura
  inteira, ~280 px). Ficou a troca — o vão some dos dois lados.
- **A mínima:** ponto, Marcar, Apontar, **Parar** (vermelho, no fim, longe do
  Marcar) e o tamanho. Mede 178×44; o Chrome a entrega com o mínimo dele.

A completa e a fita de uma linha deixaram de existir. Quem tinha guardado
qualquer uma das duas abre na janela. O botão de tamanho alterna entre as duas.

**Desvio do combinado, dito:** na pergunta eu estimei **82 px** de altura para
o formato escolhido; o desenho escolhido tem três fileiras e mede **100**.

---

## ACHADO FECHADO — a janelinha nunca encolheu na tela de ninguém *(21/10, Build 68)*

**O Chromium do contêiner passou a ter o `documentPictureInPicture`** (141), e
com a janela de verdade deu para medir o que a régua falsa escondia:

| | Chrome 141 |
|---|---|
| `resizeTo` sem clique dentro da janelinha | **recusado sempre** |
| `resizeTo` logo depois de um clique dentro dela | aceito |
| abrir janela nova a partir de um clique nela | funciona |
| `resizeTo` na janela recém-aberta | **recusado** |
| menor tamanho de conteúdo | **240×52** |

Consequências:

1. **O "encolher até o conteúdo" da fita e da mínima nunca funcionou** — era
   feito no primeiro segundo de gravação, sem clique. A régua falsa obedecia.
   **Conserto:** o produto monta a janela escondida na aba (mesmo CSS, mesmo
   corpo, mesmos rótulos), mede, e **pede já do tamanho certo** na abertura,
   que é o pedido que o Chrome aceita. O encolher saiu.
2. **O `resizeTo` do editor depois de aberto também é recusado.** O tamanho do
   editor é o pedido da abertura e o teto do navegador. A chamada ficou (ela
   agenda a medida do que veio, que vai para o diagnóstico) e o comentário que
   dizia "e ele funciona" foi corrigido no lugar.
3. **A régua falsa ficou fiel:** em `edicaoaovivo.mjs` o `resizeTo` agora é
   recusado sem ativação, como no Chrome. Uma afirmação que cobrava o produto
   "mandar o tamanho depois de aberta" foi trocada pela verdade.
4. **O teto do editor** não deu para medir firme aqui: o Chromium sem tela não
   emula o tamanho do monitor de verdade. Quem responde é o diagnóstico num
   Chrome real (`janela PiP : editor pediu …, veio …`).

**De passagem:** os botões da janelinha nasciam vazios até o primeiro segundo
de gravação (o Erro era uma pílula vermelha sem palavra durante o preparando).
Agora os nomes são pintados na abertura.

**Réguas:** `janelinha.mjs` reescrita para as duas janelas (a completa saiu, e
uma régua que mede um desenho que ninguém vê é verde sobre nada);
`roteirojanela.mjs` passa a ler a altura do pedido real ao Chrome e cobra o
rótulo curto na tela com a frase inteira na dica; `edicaoaovivo.mjs [9a]`
cobra a mínima com Parar, o pedido do tamanho medido e a volta de dois tamanhos.

---

## ACHADO FECHADO — "não dá para entender que está montando o PDF" *(21/10, Build 67)*

**O relato:** *"quando baixa em PDF ele não fica com um comportamento que dê para
entender que está montando o PDF"*. O aguarde de antes (o `trabalhando()` com o
"não feche esta aba") existia — e não bastava. **Medido, eram três buracos:**

1. **O botão clicado não mudava.** Para a evidência o clique é quase sempre no
   **recomendado**, no topo do cartão, que aperta o `#go` de verdade — e o `#go`
   mora na gaveta fechada. O recomendado continuava dizendo *"Gerar PDF"*, aceso.
2. **Uma frase só**, *"Montando o PDF…"*, do primeiro ao último segundo. Numa
   evidência de quarenta telas, meio minuto da mesma frase lê como travado.
3. **A montagem é síncrona.** O jsPDF desenha tudo sem devolver a vez ao
   navegador: nem frase nem barra eram repintadas até o fim.

**O conserto:** o botão clicado e o espelho dele dizem *"Montando o PDF… 30%"*,
ficam **listrados** (aceso, e não apagado como desligado) e com `aria-busy`; uma
barra de verdade aparece com *"Montando o PDF — quadro 12 de 40"*, e a faixa do
rodapé repete a mesma frase para quem rolou a página; a montagem **respira** a
cada 150ms de trabalho (um quadro de tela, ~16ms — e numa aba escondida não
espera nada). O `save`, que é o trecho mais longo num PDF grande, avisa
**antes**: *"Salvando o arquivo PDF — pode levar alguns segundos…"*. No erro, o
botão volta a se chamar *"Gerar PDF"* e a barra some.

**De passagem:** o laço da **grade** era um `forEach`, e `await` dentro de
`forEach` não espera nada. Virou `for`.

**Régua nova, `pdfaguarde.mjs`:** grava, multiplica para **40 quadros** (com três
a montagem cabe num respiro só e não haveria "meio" para provar), aperta o
**recomendado** e amostra de dentro da página a cada 15ms. A amostragem é a prova
do respiro: um intervalo que não dispara durante a montagem é uma tela que não é
pintada. Ela cobra a porcentagem andando, a contagem só para a frente, o salvar
avisando antes, a volta ao normal, as páginas que a frase diz batendo com o
`pdfinfo`, e **40 figuras de 40** no `pdfimages`, na página cheia e na grade. O
caminho de erro ganhou três linhas em `pdflib.mjs`.

---

## DEC-20 — A janela mínima: marcar, apontar e o ponto *(decidida e entregue no Build 67)*

**O pedido:** *"tem como criar uma opção de janela muito minúscula com somente
o botão marcar?"*. Combinado com quem pediu: **Marcar + Apontar**, o botão de
tamanho e um **ponto vermelho piscando** como sinal de gravação. Sem o parar.

**O que ela é:** um terceiro tamanho na volta do botão de tamanho —
completa → fita → **mínima** → completa. Ela **não é um quarto desenho**: é a
fita com mais coisa escondida por uma classe (`body.micro`), e por isso todo o
resto (rótulos, atalhos, encolher até o conteúdo, a troca pelo editor) é o
mesmo código. Pedida em **200×44** e encolhida até o conteúdo: **140px, igual
nos cinco idiomas**, porque ali os botões são só desenho (obturador e seta de
cursor) — o nome inteiro fica no `title` e no `aria-label`.

**Os custos, ditos:**

- **Sem o parar na tela**, por escolha de quem pediu. A tecla **S** continua
  encerrando com a janelinha em foco (o atalho aperta o botão escondido), e a
  régua cobra isso. O mesmo vale para o erro (**E**) e a tela adicional (**T**).
- **O Chrome tem um mínimo próprio** para janela de picture-in-picture, que
  daqui não se mede. Se a mínima vier maior que 140, ela continua funcionando
  — e o que foi pedido e o que veio passa a sair no **diagnóstico**, numa linha
  nova (`janelinha : micro pediu 140x44, veio …`).
- **Antes de gravar** (preparando, baixando, o erro que impediu de começar) os
  dois botões saem e a frase volta; o ponto fica **cinza e parado** até a
  gravação começar de verdade. Na contagem sobra só o número.

**O que a régua ao vivo pegou, e a do desenho não:** a medida da fita acontecia
um instante **antes** de a janela ganhar a classe `gravando` — e na mínima é
essa classe que traz os botões para a tela. Medida antes, a mínima media só o
ponto e o botão de tamanho, dava menos que o piso, e ficava nos 200 pedidos. A
régua estática montava a classe na mão e passava. Agora a medida vem depois.

**E uma correção de desenho que veio junto:** o ícone do botão de tamanho na
fita era "crescer", porque com dois tamanhos da fita só se ia para cima. Com
três, da fita se vai para a mínima — o ícone agora diz para onde o botão leva.

**Réguas:** `janelinha.mjs [1m]` (o desenho parado: quem fica, quem sai,
largura nos cinco idiomas, antes de gravar, contagem, ícone do tamanho) e
`edicaoaovivo.mjs [9a]` (em uso: abre mínima, encolhe, M marca, apontar sai e
volta mínima, a volta inteira do tamanho, S encerra).

**Ambiente:** depois de um reinício, o contêiner passou a entregar **Inter**
para `system-ui`, e a fita mediu 26 a 37px a menos em todos os idiomas — cinco
falhas que o Build 66 também dava, sem defeito nenhum. As larguras escritas são
de **DejaVu Sans**; o `preparar.sh` agora avisa quando a fonte é outra.

---

## ACHADO FECHADO — a causa de "salvar não funciona" e "apontar não abre" era uma só *(05/10)*

**O relato chegou três vezes**, com três frases: *"o apontar não está abrindo a
tela"* (18/09), *"o botão de salvar e voltar a gravar não está funcionando"*
(16/09) e de novo *"botão salvar e voltar a gravar não funciona"* (05/10). Os
Builds 62, 63 e 64 consertaram coisas reais em volta — a saída ligada por
último, a barra estreita, a janela recusada — e o defeito ficou.

**A causa:** os dois `pagehide` da janelinha (o da fita e o do editor) faziam
`pipWin = null` **sem perguntar de quem era o evento**. Trocar fita por editor
é: fechar a atual, pedir a nova, guardar a nova em `pipWin`. No Chrome de
verdade o `pagehide` da janela fechada chega **numa tarefa seguinte** — depois
da troca — e zerava a referência da janela **nova**. Daí em diante, tudo que
pergunta por `pipWin` desiste em silêncio:

- o **salvar** chama `reabrirPip`, que vê `!pipWin` e não fecha nada — e a
  gravação volta a correr **com o editor na frente do cliente**;
- o **apontar** vê `!pipWin` e não abre;
- a **caixa de anotação** do editor não é achada, e o botão dela não acende;
- o **relógio** da fita para, porque `controle` sai na primeira linha.

Uma causa, quatro sintomas, nenhum erro no console. O conserto é uma pergunta:
*este evento é da janela que está valendo agora?*

**POR QUE TRÊS BUILDS NÃO VIRAM — e esta é a parte que precisa ficar.** O
remendo da régua disparava o `pagehide` **dentro do `close()`**, na mesma
linha. Com isso o zero acontecia **antes** da troca e não fazia mal nenhum. O
remendo era mais **síncrono** que o navegador, e um remendo mais síncrono que
o real esconde exatamente as corridas que só existem por causa da assincronia.
É a terceira lição da mesma família nesta feature:

1. Build 61 — o remendo **obedecia** ao tamanho pedido; o Chrome não.
2. Build 64 — o remendo **nunca recusava** a janela; o Chrome recusa.
3. Build 66 — o remendo **disparava eventos na hora**; o Chrome dispara depois.

Agora o `pagehide` do remendo chega 80ms depois do `close()`, a janela velha sai
do seletor na hora mas continua na tela até lá, e pedir uma janela nova com
outra aberta fecha a outra do mesmo jeito — antes ela era apagada sem `pagehide`
nenhum. **Medido nos dois sentidos:** o código anterior, contra o remendo fiel,
reprova (*"nada anotado"*, e trava no botão de salvar anotação que nunca
acende); o código consertado passa inteiro.

---

## ACHADO FECHADO — o PDF dependia do jsdelivr, e falhava mudo *(21/09)*

**De um QA usando a ferramenta de verdade:** *"algumas vezes o PDF não foi
gerado, e embora existam instruções para conversão, acabei utilizando apenas o
HTML gerado"*. Ele tratou como incômodo. **Eram dois defeitos.**

**1. O endereço.** A versão hospedada carregava o jsPDF do jsdelivr, num
`<script>` **sem queda nenhuma**, e o gerador fazia `window.jspdf` direto. Um
proxy corporativo que bloqueie o CDN — rotina no ambiente de quem testa
software — derrubava o PDF **e só o PDF**, porque o HTML não usa biblioteca.
Daí o sintoma ser "às vezes". **Não era às vezes: era determinístico por
ambiente.** O conserto já estava no repositório: `vendor/jspdf.umd.min.js` é o
mesmo arquivo que o pacote offline embute.

**2. O silêncio.** O gerador tinha `try/finally` **sem `catch`**: a linha de
status ficava parada em *"Montando o PDF…"* para sempre e o erro virava
rejeição não tratada. A pessoa não sabia se tinha perdido a gravação. O
`finally` consertava o botão; ele não consertava a frase.

**E a esteira cobrou o preço da primeira tentativa:** trocar o CDN pelo nosso
endereço **mantendo a tag fixa** fez **24 réguas** acusarem
`Unexpected token '<'` — os servidorezinhos delas respondem a página HTML para
qualquer endereço, e o navegador tentava executar HTML como script. Consertar 24
réguas seria tratar o sintoma. **A tag fixa era a causa**, e tirá-la é melhor
produto por dois motivos que não têm nada a ver com teste: 365KB deixam de ser
cobrados de todo mundo que abre a ferramenta por um formato que boa parte nunca
exporta, e um endereço que não responde deixa de virar erro de página em toda
visita. Agora a biblioteca só é buscada quando alguém aperta **Gerar PDF** — de
casa primeiro, CDN como queda.

**E isso melhorou a promessa de rede.** A matriz de egressão declarava o jsPDF
como `quando: "sozinho"`, gesto *"Abrir a página"* — verdade até aqui. Agora
abrir a ferramenta **não contata terceiro nenhum**: `egressao.mjs` mede
*2 pedidos em 9s parado: localhost*. A linha virou `quando: "gesto"` nas cinco
línguas.

**E uma régua que mentia:** `cabec.mjs` é a única que serve o service worker de
verdade — e requisição feita de dentro de um service worker **não passa pelo
`pg.route()`** do Playwright. O servidor dela devolvia HTML para o endereço da
biblioteca. Quem mentia era o teste, não o produto: em produção o arquivo
existe. Passou a existir lá também.

---

## O QUE O RELATO PEDIU E JÁ EXISTIA *(21/09)*

Dos quatro pontos do mesmo QA, **dois já estão construídos** e ele não achou —
o que é falha de descoberta, não de capacidade, e o conserto é outro:

- **"mostrar só os prints marcados"**: existe *"Manter só as marcadas (N)"*,
  mas como **ação destrutiva opt-in**. Ele pede **ordem de exibição**. A dele é
  melhor: a tela abre pedindo uma decisão em vez de reconhecer o trabalho que a
  pessoa já fez ao vivo.
- **"agrupar prints de um passo"**: existe inteiro — *"Tela adicional a este
  passo"* na gravação, *"Abre um passo / Junta ao anterior"* na revisão, e o
  documento já diz "Tela 2 do Passo 3".

E **um que não existe em lugar nenhum**: o índice clicável. Pior do que ele
disse — o *"Índice do vídeo"* só é gerado no **PDF e no DOCX**; no **HTML, que
é o que ele acabou usando, não há índice algum**.

---

## ACHADO FECHADO — o editor não abria, e sumia a fita junto *(18/09)*

**O relato:** *"o apontar não está abrindo a tela"*.

**O buraco, medido no caminho:** abrir o editor **fecha a fita primeiro** e só
então pede a janela nova. Recusado o pedido, `abrirControle` fazia
`catch { pipWin = null; return; }` — em silêncio. Resultado: fita sumida, editor
não aberto, gravação pausada, e nada na tela dizendo por quê. A pessoa fica sem
janelinha nenhuma no meio de uma gravação, olhando para a tela do cliente.

**E havia motivo para o navegador recusar, criado por mim:** desde o Build 58 o
editor pede **94% da tela** — num monitor de 1920 isso é perto de 1548×1015 —, e
o Chrome tem teto próprio para janela de picture-in-picture. Aparar é o
comportamento educado; recusar é o que não se controla, e eu tratava só o
educado.

**Agora são tentativas**, da melhor para a que certamente cabe: tamanho cheio →
1000×700 → sem `preferInitialWindowPlacement` → 640×480. E o sistema **aprende**:
o tamanho que funcionou é o que fica guardado, então a partir da segunda vez ele
começa pelo que aquele Chrome aceita.

**A metade que mais importa:** se nem o menor passar, **a fita volta e a gravação
volta a correr sozinha**. Pior que não abrir o editor é ficar sem o que já
funcionava. O motivo de cada recusa vai para o diagnóstico, com os números.

**E o remendo da régua ganhou um navegador que RECUSA** (`__pipTeto`). Sem isso
esse caminho nunca era exercitado — um remendo que obedece a tudo descreve um
navegador que não existe, que é a mesma lição do Build 61. A régua prova a
escada de tentativas e prova que, no caso cru, a gravação retoma e a aba oferece
trazer a janelinha de volta.

**Um defeito da própria régua, achado no caminho:** o bloco [3d] deixava um
tamanho guardado que fazia o primeiro pedido do [3g] nascer pequeno — passava no
teto de primeira e a afirmação media outra coisa. Estado vazando entre blocos é
um verde que não quer dizer nada.

---

## DEC-17 — Copiar a tela para a área de transferência *(decidida e entregue no Build 63)*

**O pedido, do uso:** apontar o defeito e colar a figura num chamado ou num chat
**na hora**, sem esperar o documento. O documento continua sendo a prova; isto é
o recado que se manda enquanto ela fica pronta.

**Decidido:** copia para a área de transferência (e não "captura outra tela"), e
entra **nos dois lugares** — o editor ao vivo e a lente da revisão — com **uma
função só**, `copiarTela`. Grátis, pelo critério de sempre: é prova, não
acabamento.

**Três coisas que a função precisou resolver, e nenhuma é óbvia:**

1. **Copia a figura COM as marcas**, não a limpa — copiar a tela sem as setas é
   copiar exatamente o que não interessa. Ao vivo as marcas são vetor, então
   queima **este** quadro, agora: o custo de um canvas de 1920 num gesto
   explícito, e não a cada seta. E não se perde — o quadro fica queimado,
   adiantando o que o "parar" faria.
2. **PNG, e não o formato do quadro.** Os quadros nascem WebP (ver `FORMATO`), e
   a área de transferência do Chrome só aceita `image/png` para imagem. Um WebP
   ali é recusado sem explicação.
3. **A promessa vai DENTRO do `ClipboardItem`.** Queimar e reencodar levam mais
   tempo que a ativação do clique, e um `await` antes da escrita perderia o
   gesto. `ClipboardItem` aceita uma promessa de blob exatamente para isto.

**A régua afirma sobre os BYTES, e não sobre o tipo declarado:** confere a
assinatura `89 50 4E 47`. Dizer `image/png` e mandar um WebP é o erro que essa
linha existe para pegar. E confere que copiar **queimou** a figura — que é a
diferença entre copiar a tela apontada e copiar a tela vazia.

**Desvio do que foi descrito antes de construir:** eu disse que a recusa do
navegador apareceria na testeira. Foi para a **linha de recado da barra**, ao
lado do botão — é onde a pessoa está olhando quando aperta, e a testeira ficou
com um dono só (erro fatal e tamanho), que é a regra do Build 62.

**E o mesmo defeito mordeu esta feature pela TERCEIRA vez:** na lente eu
escrevia a confirmação e o `pintarLente()` seguinte a apagava. Dois escritores
no mesmo espaço, o último vence. Das três, esta foi a única que a régua pegou
sozinha antes de chegar ao uso.

---

## ACHADO FECHADO — o salvar do editor nascia visível e morto *(16/09)*

**O relato:** *"o botão de salvar e voltar a gravar não está funcionando"* —
com o botão **à vista**, o que foi a informação que resolveu. Ela eliminou o
defeito que eu tinha acabado de medir (abaixo de ~700px de janela o salvar saía
da vista, dentro de um `overflow-x:auto`; real, consertado, mas não era o dele)
e sobrou o clique chegando e a função morrendo no caminho.

**Três coisas, e a terceira é a causa:**

1. **O caminho engolia tudo.** `pipWin.close()` e `abrirControle()` vivem dentro
   de `try{}catch{}` vazios. Um erro ali não estoura — vira silêncio, que na
   tela é indistinguível de um clique que não chegou.
2. **Dois donos para o mesmo espaço.** A mensagem de erro que eu acabara de
   criar aparecia e era apagada 250ms depois pela medida do tamanho, que
   escrevia no mesmo `#edTam` e chegava por último. Um erro que pisca e some é
   pior que erro nenhum. Agora `pintarTesteira()` é o único dono, e o erro vence
   a medida.
3. **A saída dependia do resto da montagem dar certo.** O `onclick` do salvar e
   o Esc eram as **últimas** linhas de `montarEdicao`. Qualquer linha antes
   deles estourando — uma cor, o desfazer, a caixa de texto — e o botão nasce
   visível e morto, junto com o Esc, deixando a pessoa presa com a gravação
   pausada e o X do navegador como única porta.

**A regra que fica escrita no código: o caminho de VOLTA nunca depende do resto
ter dado certo.** Ele é ligado na primeira linha depois de o corpo existir.

**E a régua sabota de propósito:** um `getElementById` que devolve nulo para um
id no meio da montagem — a forma mais fiel de reproduzir o sintoma sem pôr
gancho de teste dentro do produto. Ela cobra que a testeira acuse **com o nome
do erro**, e que o salvar **ainda leve de volta**.

**A outra metade, a da barra estreita,** foi medida em cinco larguras (1203,
900, 700, 620 e o piso de 520, lido do próprio produto) e conferida revertendo o
desenho antigo: reprova em 620 e 520, passa nas largas. As ferramentas passaram
a morar num contêiner que rola; o salvar fica fora dele.

---

## MANUTENÇÃO — `@huggingface/transformers` 4.3.2 olhada e não adotada *(04/11)*

A 4.3.2 saiu no npm em **27/10/2026** e virou `latest`; `versoes.mjs` reprovou
na esteira do Build 69 pedindo a decisão. A nota traz cinco linhas:

- suporte a LFM3 e LFM3-VL (modelos que este produto não carrega);
- um conserto de **teste** — tempo-limite do CI do Whisper, e não do Whisper;
- `getSupportedDevices()` exposto em `env.backends.onnx`;
- semente aleatória negativa;
- um download de dados externos que travava o `from_pretrained`.

Nada sobre WebGPU, onnxruntime ou `MatMulNBits`. **Decisão: fica a fila**
(3.8.1 → 4.2.0 → 3.8.0), `conferido_ate` em 4.3.2. O teste que vale continua o
mesmo: a 4.3.x num Windows/Chrome de verdade.

---

## MANUTENÇÃO — `@huggingface/transformers` 4.3.1 olhada e não adotada *(21/10)*

A 4.3.1 saiu no npm em **06/10/2026**; `versoes.mjs` reprovou na esteira do
Build 67 pedindo a decisão. A nota de lançamento tem **uma linha só**: suporte
ao EmbeddingGemma 2, um modelo de embeddings que este produto não carrega. Nada
sobre Whisper, WebGPU, onnxruntime ou `MatMulNBits`. **Decisão: fica a fila**
(3.8.1 → 4.2.0 → 3.8.0), `conferido_ate` em 4.3.1. O teste que vale continua o
mesmo: a 4.3.x num Windows/Chrome de verdade.

---

## MANUTENÇÃO — `@huggingface/transformers` 4.3.0 olhada e não adotada *(16/09)*

A 4.3.0 saiu em **16/09/2026** e virou `latest`; `versoes.mjs` reprovou pedindo
a decisão, que é o trabalho dela. **Decisão: fica a fila atual** (3.8.1 → 4.2.0
→ 3.8.0), com `conferido_ate` em 4.3.0.

O motivo não mudou: o que pôs a 4.x atrás foi uma medição numa máquina
Windows/Chrome real (`MatMulNBits Missing required scale`), e adotar uma 4.x no
dia em que ela sai, sem refazer aquela medição na mesma máquina, seria trocar o
que funciona por idade. Quando houver um Windows/Chrome de verdade à mão, é a
4.3.0 que vale testar primeiro.

---

## LIMITE DECLARADO — a esteira é cega para a janelinha de verdade *(06/09)*

> **Atualizado em 21/10 (Build 68):** deixou de valer como estava escrito. O
> Chromium 141 do contêiner TEM o `documentPictureInPicture`, e a régua do
> roteiro já abria a janela de verdade. O limite que sobra é o tamanho: sem
> tela de verdade, o Chromium reporta o conteúdo da janelinha como 1280×720 e
> não emula o monitor — então o desenho continua sendo medido num documento do
> tamanho pedido, e o comportamento (recusas, cliques) na janela de verdade.


Três consertos do tamanho do editor (Builds 58, 59 e 60) **passaram por esteira
verde e não mudaram nada na tela de quem usa**. Não foi descuido de nenhum
deles: é um limite da esteira, e ele precisa ficar escrito.

**O `documentPictureInPicture` não existe no navegador de teste.** Conferido
nesta rodada nas três formas — padrão, com
`--enable-features=DocumentPictureInPictureAPI`, e com `--headless=new` mais a
feature: `'documentPictureInPicture' in window` dá **false** nas três. O que a
régua usa é um remendo que devolve a janela de um `iframe`, e **um remendo
obedece a tudo o que se pede**. Ele nunca vai reproduzir um navegador que
descarta o tamanho pedido.

**O que a régua PODE afirmar é o que o produto PEDE** — e é isso que ela afirma
agora: que a opção `preferInitialWindowPlacement` vai junto, que o `resizeTo`
sai depois de aberta, com que números. Se o navegador de verdade obedece, só a
tela real responde.

**Por isso o conserto desta rodada não é outro palpite: é fechar o buraco pelo
lado de quem usa.** A janela de edição passa a dizer, na própria testeira,
quando o navegador não deu o tamanho pedido — com os dois números e com o que
resolve (*"arraste o canto uma vez e este tamanho fica"*). Só aparece nesse
caso. E o remendo ganhou um `__pipEncolhe`, que o faz devolver menos do que foi
pedido: sem ele, um remendo obediente nunca provaria o caso em que o produto
precisa avisar — e a primeira versão do bloco deu verde sobre nada até eu fazer
o `resizeTo` desobedecer junto.

---

## ACHADO FECHADO — o Chrome descartava o tamanho pedido, e a medida estava fora de alcance *(06/09)*

**Duas voltas com o mesmo relato** — *"ficou do mesmo tamanho a janelinha"* —,
e nas duas o pedido estava correto no artefato. A causa não era a nossa conta.

**`preferInitialWindowPlacement` era a chave que faltava.** O Chrome guarda a
posição e o tamanho da janela de picture-in-picture **por site** e, na abertura
seguinte, **restaura** o que a pessoa deixou, descartando `width` e `height` sem
avisar. Daqui isso é indistinguível de um teto: a janela volta igual, sem erro
nenhum, e pedir maior não muda nada — foi por isso que subir de 72% para 94% (o
Build 58) e depois mandar um `resizeTo` (o 59) não mudaram uma vírgula na tela
de quem usa. Com a opção, a abertura usa o tamanho pedido em vez do lembrado.
Um navegador que não a conheça ignora a propriedade a mais.

**E a segunda metade do relato era minha:** *"não achei o erro"*. Eu tinha posto
a medida em `motivosFrame`, que só é gravado quando a gravação **para**. Uma
medida que só existe depois do fato não serve para conferir o fato. Agora ela
sai no **diagnóstico**, que abre a qualquer hora, dizendo as duas coisas:
`janela PiP : editor pediu 1203x821, veio … tela=…`. Sem editor aberto ela diz
isso também — um relatório com uma linha em branco no lugar de um número é o
mesmo que não ter a linha.

**A lição, e ela é sobre a régua:** as três tentativas passaram por uma esteira
verde. Nenhuma régua reprovou porque nenhuma podia — o `documentPictureInPicture`
não existe no navegador de teste, e o remendo que o substitui obedece a tudo o
que se pede. O que o remendo pode afirmar é **o que foi pedido**, e é isso que
ele afirma agora: que a opção vai junto. O resto — se o navegador de verdade
obedece — só a tela real responde, e por isso o número foi para o diagnóstico.

---

## ACHADO FECHADO — pedir o tamanho na abertura não bastava *(06/09)*

**O relato:** *"ficou do mesmo tamanho a janelinha"*, depois do Build 58 ter
subido o pedido de 72% para 94% da tela.

**Medido no artefato: o pedido estava certo.** `TAM_PIP_ED` calculava 94%,
`requestWindow` recebia o número novo, e a janela voltava igual. Quem não
obedeceu foi o navegador — o Chrome guarda o tamanho da janela de
picture-in-picture **por site** e reabre no que a pessoa deixou, ignorando o que
se pediu. Do lado de cá isso é **indistinguível de um teto**: a janela volta do
mesmo jeito e sem erro nenhum.

**O outro lado da mesma janela funciona.** `resizeTo` é o que o `encolherFita`
já usa para apertar a fita até o conteúdo medido; aqui ele serve para o
contrário. Agora o produto manda o tamanho **depois** de aberta — e fica sendo a
nossa preferência que manda, e não a do navegador. Isso é de propósito: a nossa
é guardada do mesmo jeito, no tamanho em que a pessoa fechou; a diferença é que
a nossa está escrita.

**E o que voltou fica anotado no diagnóstico** (`pediu 1203x821, veio …`). Sem
número, *"abriu pequeno"* é uma conversa sem medida — que foi exatamente como
este defeito chegou, duas vezes.

Uma armadilha no caminho, e quem a pegou foi o bloco de erro de página da régua,
não a leitura: `const tam` vivia dentro do `try` da abertura, e o `resizeTo` do
lado de fora recebia `tam is not defined`.

---

## DEC-16 (continuação) — o editor abre grande, e lembra o tamanho *(Build 58)*

**O relato:** *"minha ação foi abrir ela inteira e me perdi"*. Ele nascia com 72%
da tela.

**O argumento dos 72% já tinha caído antes disso, e eu não percebi.** Ele era:
*"a janela precisa ficar por cima de algo — se cobrir tudo, a pessoa perde a
referência do que estava documentando"*. Isso valia enquanto o editor disputava
tela com a captura. Desde que a captura **para** enquanto se aponta, não há nada
acontecendo atrás para manter à vista — e num ERP em tela cheia, numa janela de
72%, o campo que se quer circular tem quatro pixels.

Agora abre com **94%** da tela disponível, e **o tamanho que a pessoa der fica**:
`documentPictureInPicture` não redimensiona depois de aberto, mas o `innerWidth`
ao fechar diz no que ela virou. Com piso (520×380) e teto (a tela atual) — sem
piso, um arrasto sem querer deixa o editor inútil para sempre e sem pista do
porquê; sem teto, um tamanho guardado num monitor de 4K abre fora da tela no
notebook.

**E a política de privacidade passou a declarar as preferências de tela.** Ela
enumera o que fica no navegador, item por item, e o tamanho da lente e o modo da
janelinha já estavam guardados sem constar ali — o editor seria o terceiro. Um
parágrafo nas cinco línguas fechou a lacuna, que era anterior a este build.

---

## ACHADO FECHADO — a evidência saía com o nosso editor por cima do cliente *(06/09)*

**Chegou por uma tela real**, no primeiro uso do Build 56: o passo seguinte saiu
com a janela de edição do Walkstamp desenhada por cima do sistema que estava
sendo documentado. Numa evidência de auditoria, isso não prova nada.

**A pausa funcionava. A ORDEM é que estava errada.** `fecharEdicaoAoVivo`
despausava e só depois fechava a janela — e `alternarPausa` faz uma captura
**forçada** no instante em que despausa (ela existe desde sempre, e por um bom
motivo: "depois de uma espera a tela mudou, e é esse estado que a pessoa
esperava documentar"). Essa foto saía com o editor na frente de tudo.

E **fechar não é sumir da tela**: entre o `close()` e o compositor do sistema
apagar a janela do monitor há alguns quadros, e a captura lê do monitor. Por
isso a correção é a ordem **mais** uma espera de 320ms — a janela sai, depois a
captura volta.

**Por que a régua do Build 56 não pegou:** ela contava quadros. Via "voltou a
guardar tela" e dava verde. O que ela não perguntava era **o que estava na
frente** quando o quadro entrou. Agora ela amostra as duas coisas juntas a cada
8ms e reprova qualquer quadro que tenha entrado com o editor vivo — e foi
conferida revertendo a ordem de propósito: reprova, dizendo *1 de 2 quadros*.

---

## ACHADO FECHADO — o botão de salvar do editor esticava por cima da barra *(06/09)*

Relatado como *"o botão de salvar e voltar ficou quebrado"*, com a tela junto.
O botão padrão da folha de estilo da janelinha é `width:100%` — ela foi escrita
para a janela **completa**, que empilha —, e o `edSalvar` nasceu herdando isso:
esticava por cima da barra inteira e saía pela direita.

É o **mesmo tropeço** que o `#anotar` deu na fita duas semanas atrás, e a lição
não tinha virado régua: nenhuma media larguras dentro do editor. Agora mede, e a
afirmação é sobre a **barra**, não sobre o salvar — um botão novo amanhã cai na
mesma linha sem ninguém lembrar de acrescentá-lo.

---

## DEC-16 (continuação) — escrever, e não só apontar *(entregue no Build 57)*

O pedido original dizia *"colocando marcações setas **e escrevendo** para não se
esquecerem"*, e o Build 56 entregou só a metade que desenha: a seta diz ONDE, e
não diz por quê. O editor ganhou o campo de texto.

**Os ids são os mesmos da fita de propósito.** `anotCampos()` procura o campo
por `getElementById('nota')` na janela do picture-in-picture — com os mesmos ids,
a caixa nova já é encontrada por pintar, guardar e espelhar sem uma linha a mais.
O texto mora no QUADRO; os campos são janelas para ele.

E **a marcação passou a queimar ao PARAR a gravação**. Durante, não queima de
propósito (é redesenhar 1920px enquanto a máquina captura). Mas a miniatura da
grade mostra `telaDe(f)` — sem queimar, quem apontou dez telas ao vivo voltava
para quarenta miniaturas idênticas. O recurso existe para não esquecer, e a
grade esquecia.

---

## ACHADO FECHADO — trocar o tamanho da janelinha estourava durante a gravação *(06/09)*

Desenterrado pela régua nova do Build 56, e **antigo**. `reabrirPip()` — o
caminho do botão de tamanho da janelinha, e do atalho `J` — chamava `agora()`,
que é um apelido criado **dentro** da função que grava e que daqui nunca
existiu. Quem apertasse o botão de tamanho no meio de uma gravação recebia um
`agora is not defined`, e a janelinha voltava dizendo *"preparando"* com o
relógio parado em 0:00.

O erro morria em silêncio porque acontecia **depois** de a janela já estar
montada: tudo parecia funcionar, só o estado não chegava. Nenhuma régua cobria o
gesto — `janelinha.mjs` mede o desenho da janelinha, não o que acontece quando
se troca de tamanho com a gravação correndo.

Consertado (`liveAgora()`, a mesma função no escopo de fora) e coberto pelo
bloco [9] de `testes/edicaoaovivo.mjs`, que agora exige o relógio **andando**
depois da troca — um `count()` de botão não teria pego isto.

---

## ACHADO FECHADO — a régua forjava numa lista que ainda crescia *(28/08)*

Encontrado pela esteira COMPLETA no Build 44 e **reproduzido duas vezes**,
sempre sob contenção, nunca sozinho. O sintoma parecia defeito de produto:

```
ok     há repetidas para a limpeza tirar  → Tira 2 telas (2 repetidas)
FALHA  e ela tirou mesmo                  → 3 depois, 3 antes
```

Uma linha prometendo tirar duas e um botão tirando zero.

**Era a premissa da régua.** O `resumo.mjs` esperava "pelo menos 3 quadros" e
mais **900 ms fixos**, e então o `forjarRepetidos()` escrevia assinaturas iguais
para fabricar repetidas — numa lista que **ainda estava crescendo**. Com a
máquina livre a extração já tinha acabado; com as três pistas do `rodar.sh`
disputando CPU, um quarto quadro chegava DEPOIS da forja, e o conjunto que o
`#dedup` olhava não era o conjunto forjado.

Uma espera por relógio é uma aposta na velocidade da máquina. Passou a esperar a
lista **parar de crescer** — quatro leituras iguais, 120 ms entre elas —, e se o
tempo acabar ela **diz que a premissa caiu** em vez de seguir medindo o acaso. É
o mesmo conserto que o `etapas.mjs` recebeu pelo mesmo motivo, e é por isso que
nenhum dos dois reproduzia sozinho.

---

## ACHADO — o corredor específico não alcança 62 das 171 réguas *(28/08)*

Medido no Build 48, e ninguém tinha olhado: das 171 réguas, **62 não aparecem
em linha nenhuma do mapa do `liberar.sh` nem na lista de contratos.** Não
importa o que o build toque — elas só rodam no `rodar.sh` completo.

Não é defeito do mapa: ele é escrito à mão de propósito, e boa parte das réguas
de produto entra pela linha do `src/template.html`. É um **limite**, e o que
faltava era ele estar escrito. "Esteira específica verde" quer dizer *verde no
que o mapa alcança* — e sem este número ninguém sabia quanto era.

Duas dessas 62 saíram neste build, e foram as que doeram:

- **`portal.mjs`** — a régua da área do cliente (assentos, convite, faturas,
  modelos) — não estava no mapa. Mexer no `app/conta/acoes.ts` saía verde sem
  ela rodar. Ligada ao `^app/conta/`.
- **as cartas** — `lib/carta.ts`, `lib/email.ts` e os dois módulos de e-mail
  agora chamam `email.mjs`, `convite.mjs` e `portal.mjs`.

O `inventario.mjs` ganhou o bloco [6] com o **teto de 62, que só desce**: uma
régua nova que ninguém ligar ao mapa reprova no dia em que nasce, em vez de
virar mais um nome nesta lista. Baixar o teto é o trabalho de quem for
mapeando o resto.

---

## ACHADO FECHADO — o conferidor de migrações aprovava por vazio *(28/08)*

`sh supabase/conferir.sh` dizia **"46 conferem, 0 faltam, 0 diferem"** e saía
verde — com **54 migrações no disco**. As oito de fora não estavam erradas:
estavam **invisíveis**, livres para mudar sem nada reclamar. Um portão que
aprova por vazio é pior que portão nenhum, porque ninguém desconfia do verde.

As oito entraram no `MANIFESTO.md5` (as sete antigas estão aplicadas no banco —
conferido na lista de migrações do Supabase) e o `conferir.sh` passou a comparar
**nos dois sentidos**: agora um arquivo no disco fora do manifesto reprova.
Provado por falha: tirando uma linha do manifesto, ele sai com 1.

---

## ACHADO FECHADO — a régua falava com um servidor que não era o dela *(28/08)*

Uma esteira interrompida deixou um `next start` velho segurando a **8807**. O
`roteiro.mjs` subiu o dele, o segundo morreu com `EADDRINUSE` **em silêncio**, e
o teste seguiu falando com o servidor ANTIGO — de outro build. Reprovou por um
defeito que não existia no código, e eu passei uma hora caçando um erro que não
tinha cometido.

**Reprovar errado é ruim; aprovar errado é pior.** Um servidor velho que
casualmente passe em tudo dá verde sobre código que ninguém rodou.

Medido: dos **16** arquivos de régua que sobem o Next, **dois** (`roteiro.mjs` e
`venda.mjs`) não liberavam a porta antes, e **nenhum** dos dezesseis percebia o
`EADDRINUSE`.

E a primeira tentativa de conserto **não bastou, e isso está medido**: ler o log
do `next` atrás de "EADDRINUSE" parece suficiente e não é — quem responde o
primeiro `fetch` é o servidor velho, na hora, e o laço de espera sai satisfeito
antes de o novo sequer ter reclamado. Com a leitura do log ligada, o teste
passou inteiro contra o servidor errado.

O que funciona é não perguntar a ninguém: **tentar ocupar a porta.** Se der, ela
estava livre. Está em `testes/_porta.mjs`, com o ramo de desistência provado por
falha (kill desligado + porta ocupada → `FALHA` e saída 1).

**O que sobra:** os outros catorze liberam a porta com `fuser -k`, o que fecha o
caso comum, mas nenhum PROVA que ela ficou livre. Adotar o `garantirPortaLivre`
neles é uma linha em cada um, e é trabalho de um build futuro.

---

## ACHADO FECHADO — o assento não limitava nada *(29/08)*

Abrir o cadastro de domínio obrigou a olhar o que ele destrava, e ali estava um
buraco que ninguém tinha medido: **a entrada por domínio não olhava assentos.**
O `plano_de` concedia o plano do cliente a QUALQUER e-mail daquele domínio, sem
contar quantos já estavam dentro. Quem comprasse 3 assentos podia dar o plano a
500 pessoas — e o número que o cartão Team vende era decoração.

Enquanto o cadastro passava por nós, era um risco que a gente via chegar.
Self-service, viraria o desenho do produto. Por isso as duas coisas andaram
juntas no Build 51: entregar a primeira sem a segunda seria transformar um
descuido em funcionalidade.

Atinge só a PRIMEIRA entrada de cada pessoa por domínio. Quem já tem assento
nominal sai pelo ramo `conta` e nem chega lá — inclusive quem entrou por domínio
antes, porque a `registrar_emissao` grava o `cliente_id` na primeira emissão.
Ninguém que já está dentro perde a renovação.

---

## ACHADO FECHADO — a régua exigia que o produto ficasse inacabado *(29/08)*

A `promessa.mjs` afirmava **"o catálogo usa mais de um estado"**. Fazia sentido
enquanto havia item com selo, e virou uma exigência de que houvesse um: quando o
`dominioAutomatico` saiu do `beta` e o catálogo ficou inteiro em produção, a
régua **reprovou o produto por estar pronto**.

Ela guardava algo real — se nenhum item usa selo, a maquinaria do selo vira
código morto e ninguém percebe quando quebra. Então a pergunta mudou: as três
palavras (`beta`, `construcao`, `descoberta`) têm que existir nos cinco idiomas,
**usadas ou não**. No dia em que um item voltar a precisar de selo — e vai —, a
palavra já está lá, e não sai em português numa página alemã.

---

## ACHADO FECHADO — 33 portas eram disputadas por mais de uma régua *(29/08)*

O `rodar.sh` roda várias ao mesmo tempo com `xargs -P`, que é uma **fila**:
qualquer duas podem cair juntas. Medido: **33 portas eram usadas por mais de uma
régua** — três arquivos na 8918, três na 8921, três na 8931, três na 8934, três
na 8937, três na 8951, três na 8953.

Duas réguas na mesma porta não dão erro barulhento. A segunda encontra a porta
ocupada e, daí em diante, ou fala com o servidor da PRIMEIRA — de outro teste,
com outro conteúdo — ou derruba o dela no meio. **Verde falso nos dois casos.**
O cabeçalho do próprio `rodar.sh` já carregava a cicatriz de uma execução medida
contra uma build velha.

41 arquivos renumerados, zero colisões, e o `inventario.mjs` ganhou o bloco [7]
que recalcula isso a cada rodada. A única exceção é declarada: a **8802**, que é
o Next que o `rodar.sh` sobe uma vez para todas as réguas de site.

**E as dezesseis que sobem o próprio Next** passaram a chamar
`garantirPortaLivre` — matar quem estava lá não é o mesmo que a porta ter ficado
livre. O bloco [8] cobra a CHAMADA, e não o `import`: a edição em massa que
acrescentou a garantia **pulou duas** (`email.mjs` e `faxina.mjs`, que sobem o
Next com outra forma), e elas ficaram com cara de prontas e sem a trava. Contar
o `import` seria repetir o erro.

**Sobra pequeno e vale dizer:** o `ficha.mjs` guardava a porta escrita à mão em
nove lugares, e num deles **codificada** — `localhost%3A8961`, dentro de um
regex, onde a troca não alcançou porque o `%3A` cola no número. A régua falhou
alto, que foi sorte: a afirmação casava `walkstamp` OU a porta, e podia ter
continuado verde pelo outro lado. Agora a porta tem nome e todo endereço sai
dele.

---

## ITEM VENCIDO — o `encolherFita()` com roteiro não era defeito *(29/08)*

Ele esteve na minha lista de pendências como *"a janelinha fica em 480 em toda
língua quando há roteiro"*. Medido: **é a decisão, e ela já estava escrita no
código** — o que faltava era ela ter virado número.

Com roteiro o passo ganha a linha inteira, e essa linha é **uma só**, cortada
com reticências. Cada pixel de largura é literalmente mais texto do passo antes
do "…". Encolher a fita para os 397px que os botões pedem em português cortaria
justamente o que a segunda linha existe para mostrar.

**Quanto custa, medido:** 480px mostram **49 caracteres** do passo; 397px
mostram **39**. Dez caracteres.

A `janelinha.mjs` passou a travar as duas metades do argumento — que a linha é
única e com reticências, e quanto texto os 480 compram. Se alguém quiser
"otimizar" a largura, o número diz o preço. E se ele virar zero, a decisão pode
ser revista com dado em vez de opinião.

---

# Parte 1 — As decisões

Uma por vez. Cada uma tem os caminhos, o que se ganha e o que se perde em cada
um, a minha indicação e — o que importa mais — **o que eu faço se você não
responder**.

---

### DEC-1 — Qual é a promessa oficial de residência de dados — **DECIDIDA 27/08: A no hospedado, B no offline**

> **O que foi decidido.** No produto hospedado vale o caminho A: *"nada do seu
> conteúdo sai sem um gesto seu"*, com a matriz de exceções nomeada no mesmo
> bloco. No artefato offline vale o caminho B, literal — e hoje ele **não
> cumpre**: referencia `cdn.jsdelivr.net` em onze lugares. Ou as bibliotecas
> entram no arquivo, ou as funções que dependem delas degradam sem rede e a
> página de download diz isso.
>
> **Por que A e não B no hospedado, nas palavras de quem decidiu:** *"na conta
> paga vou querer injetar informações para as features"*. Ou seja, a matriz de
> exceções não é só a lista de hoje — ela precisa nascer com espaço para o
> conteúdo que a conta paga vai mandar de propósito. O que **não** entra na
> matriz, e continua absoluto nas duas pontas: **vídeo e áudio não saem**.
>
> Vira trabalho: (a) escrever a frase uma vez só e fazer copy, termos e
> privacidade citarem ela; (b) uma régua que prove a matriz contra o que o
> produto realmente chama; (c) o item do offline cumprir B.


Tudo depende desta. Copy, teste, integração e termos se contradizem hoje porque
ninguém escreveu a frase verdadeira uma vez só.

**Caminho A — "nada do seu conteúdo sai sem um gesto seu", com a matriz de
exceções nomeada no mesmo bloco.**
As exceções seriam: Google Docs, anexo `.json` do roteiro, convite, conta,
cobrança, suporte, telemetria, download do modelo de voz, jsPDF e OCR.

- **Pró:** é verdade hoje, ou fica verdade só com correção de texto. Preserva
  todas as funções que já existem e já vendem. Numa avaliação de fornecedor,
  uma exceção nomeada vale mais que um absoluto que o F12 do navegador desmente
  em dez segundos.
- **Contra:** a frase fica mais longa. Perde-se o slogan curto. Exige disclosure
  progressivo para não virar parágrafo jurídico no meio da home.

**Caminho B — "zero egressão literal": nem dependência, nem telemetria, nem
destino voluntário.**

- **Pró:** slogan imbatível. Resposta única e curta no questionário de
  fornecedor.
- **Contra:** exige embutir Transformers, ONNX Runtime, Tesseract e jsPDF no
  artefato — de 1,7 MB para centenas de MB —, matar Google Docs e o anexo do
  roteiro, e **ainda assim** o modelo de voz precisa descer uma vez. É um
  produto diferente, não uma correção do atual.

> **DEC-1 FECHADA NO BUILD 37.** As duas metades entregues.
>
> **A do hospedado (caminho A), Build 37.** A frase existe uma vez por idioma —
> *"Nada do seu conteúdo sai sem um gesto seu"* — e a matriz de exceções é
> MONTADA do `src/egressao.json`, no mesmo bloco da frase. Antes disso a promessa
> estava em nove chaves do dicionário e numa dúzia de páginas, cada uma com a sua
> redação, e a tabela de conexões da página de segurança era escrita à mão em
> cinco idiomas, sem nada que a ligasse ao código.
> A régua `egressao.mjs` confere a matriz contra o produto: nada escondido (todo
> endereço do app tem linha), nada morto (toda linha existe no app), o que sai
> sozinho é exatamente o declarado — medido com o app servido e parado nove
> segundos —, e o que exige gesto não sai sem gesto. Provada por reprovação: um
> `fetch` para um destino não declarado a derruba.
>
> > **CUMPRIDO NO BUILD 36, a metade do offline.** O artefato de arquivo único
> deixou de ter endereço de rede dentro: nem jsDelivr, nem Hugging Face, nem
> Google, nem LinkedIn — medido, zero ocorrências, e o `build.py` PARA se um
> voltar. As duas escolhas que precisavam de rede (transcrever enquanto grava,
> ler o texto da imagem) sumiram da tela quando o protocolo é `file:`, com o
> aviso explicando nos cinco idiomas; as duas que funcionam sem rede ficaram.
> É o que a página de segurança já vendia desde antes.
>
> **Falta a metade do hospedado:** a frase única do caminho A, escrita uma vez
> só, com a matriz de exceções nomeada no mesmo bloco, e a régua que a prova
> contra o que o produto realmente chama.

> **Minha indicação: A para o produto hospedado; B só para o artefato offline.**
> O offline já é vendido como B — e hoje **não é**: medido, ele chama
> `cdn.jsdelivr.net` 1,7 s depois de abrir, sem gesto nenhum. Lá a escolha não é
> entre A e B; é entre cumprir B e parar de dizer B.
>
> **Se você não responder:** sigo A. É a única que não me obriga a remover
> função que já está vendida.

---

### DEC-2 — A calculadora de ROI da página de preços — **DECIDIDA 27/08: caminho A, 45 minutos**

> **O que foi decidido:** *"A estou usando no real, 45 minutos"*. A premissa
> deixou de ser chute: o campo "minutos de trabalho manual por caso" começa em
> **45**, que é o tempo medido em uso real para montar uma evidência à mão, e a
> página **diz de onde vem o número** nos cinco idiomas. Nasceu em 12 — um chute
> com cara de medição na frente de quem vai comprar.
>
> A régua `precos.mjs` ganhou o bloco `[8b]`: fixa o 45 e a frase de proveniência
> nos cinco idiomas. Provada por reprovação — com 44 em pt, ela reprova.
>
> Continua verdade o que a página já dizia: os quatro números são do usuário,
> não saem do navegador, e a conta não se compara com o nosso preço de propósito.


Ela é o argumento de tempo inteiro, em forma de widget — 30 das 75 ocorrências
de "tempo" na página.

**Caminho A — trocar a pergunta.** De "quantos minutos por caso" para "quanto
custa uma evidência recusada": quantos casos voltam por prova insuficiente ×
horas para refazer.
**Caminho B — manter, e só matar a comparação com o preço.**
**Caminho C — remover.**

- **Pró A:** o instrumento passa a medir o que o produto entrega — prova aceita
  —, e não minutos. **Contra A:** 1 dia, e o número fica menos imediato.
- **Pró B:** 2 h. **Contra B:** continua ensinando o leitor a avaliar o produto
  por minutos. Hoje, quem digita "2 minutos por caso" recebe da própria régua a
  informação de que o Personal não se paga.
- **Pró C:** risco zero. **Contra C:** a página fica sem instrumento nenhum.

> **Minha indicação: A.** É o item que decide o posicionamento inteiro, e B é
> paliativo que deixa o defeito de pé.
>
> **Se você não responder:** faço **B** no Build 8 — porque é reversível e
> impede o pior caso (a régua argumentando contra a compra) — e deixo A escrito
> e pronto para você aprovar.

---

### DEC-19 — O que a conta paga guarda no servidor — **DECIDIDA 27/08: caminho A, e entregue no Build 34**

> **Erro meu no número.** Apresentei esta decisão ao Leandro chamando-a de
> "DEC-3". A DEC-3 desta fila é o h1 da home, e continua aberta. A decisão que
> ele tomou é esta, e ela nasce aqui com número próprio para o registro parar de
> apontar para a coisa errada.
>
> **O que foi decidido:** *"Vamos de a"* — o servidor guarda o que a feature
> precisa, e a conta mostra o quê. É a consequência direta da DEC-1 em A, pela
> razão que ele deu lá: *"na conta paga vou querer injetar informações para as
> features"*.
>
> **Entregue no Build 34**, com o botão de apagar junto — que era a condição da
> minha indicação: uma tela que só lista é a promessa de antes com mais palavras.
>   - `walkstamp.prazos()` — os prazos de retenção passaram a existir uma vez só;
>     o expurgo lê de lá e a tela mostra de lá.
>   - `walkstamp.meus_dados(email)` — contagem, não conteúdo, do que existe.
>   - `walkstamp.apagar_meus_dados(email, confirmacao)` — apaga, exigindo que a
>     pessoa digite o próprio e-mail.
>   - `/conta/<idioma>/dados` nos cinco idiomas, com as DUAS tabelas: o que sai e
>     o que fica, com o motivo do que fica ao lado.
>   - `meusdados.mjs`, provada por reprovação no ponto que importa: com o e-mail
>     vindo do formulário em vez da sessão, ela reprova.
>
> **Fica devendo:** a política de privacidade ainda não menciona esta tela nem o
> direito de apagar, e ainda fala da lista de aviso em pt e es. É o próximo item.

---

### DEC-3 — O h1 da home

Hoje ele fala com quem executa, no imperativo. "Auditoria" aparece 2× na home e
nenhuma vez perto de um botão.

**Caminho A — trocar o h1** para falar com quem cobra a evidência.
**Caminho B — manter o h1 e trocar só o subtítulo.**

- **Pró A:** alinha a porta de entrada ao comprador. **Contra A:** é a mudança
  mais cara e mais arriscada da lista inteira. E o dado de sete dias diz que 91%
  do uso real é pt e que **71 documentos saíram** — com o h1 atual. Trocar sem
  placar é apostar.
- **Pró B:** metade do ganho por um oitavo do risco. **Contra B:** o h1 continua
  mirando o executor.

> **Minha indicação: B agora, A depois do Build 5.** O Build 5 é o que instala a
> ponte de intenção do clique de compra — é ele que dá o placar para comparar.
>
> **Se você não responder:** faço B. Não mexo no h1 sem você.

---

### DEC-4 — A degustação de 14 dias

Existe no banco, funciona, e **"14 dias" tem zero ocorrências** em `/`,
`/precos`, `/evidencia-de-teste`, `/seguranca` e `/comparativo`. A única menção
pública está em `/time`, que é órfã.

**Caminho A — anunciar** nos cartões e no FAQ de compra.
**Caminho B — manter só depois do login.**

- **Pró A:** é a melhor oferta do produto, sem cartão de crédito, e derruba a
  objeção de preço antes que ela vire objeção. **Contra A:** mais cadastro de
  baixa intenção e mais suporte.
- **Pró B:** funil mais limpo. **Contra B:** a objeção de preço não tem resposta
  na página onde ela nasce.

> **RESPONDIDA em 23/08 — caminho A.** "Anuncia os 14 dias."
> Feito no Build 3, nos cinco idiomas: no subtítulo dos dois cartões pagos
> ("Personal · 14 dias grátis antes, sem cartão") e como **primeira** pergunta
> do FAQ de compra. A régua nova tira o número do banco, e não de uma constante
> escrita no teste.

---

### DEC-5 — O vocabulário guardado entre visitas

Está no catálogo como pronta, e não existe: `vocLista` mora em `sessionStorage`
e morre com a aba. É o terceiro caso de promessa sem porta.

**Caminho A — implementar** (coluna `vocabulario jsonb` em `walkstamp.config` +
o campo no perfil, ~4 h).
**Caminho B — manter o selo "em construção".**
**Caminho C — tirar do catálogo.**

- **Pró A:** fecha o caso, e é a funcionalidade que os usuários de rodada longa
  mais pedem. **Contra A:** guardar vocabulário manda **termos do cliente**
  (nome de sistema, de produto, de projeto) ao servidor. Isso encosta na DEC-1.
- **Pró B:** honesto e grátis. **Contra B:** uma linha do catálogo continua
  vendendo o que não existe, porque a gêmea sem `id` escapa do `planos.mjs`.
- **Pró C:** limpa. **Contra C:** perde uma funcionalidade que dá para entregar
  em meio dia.

> **Minha indicação: A, com o guardar sendo opt-in explícito**, com o aviso no
> mesmo tom dos quatro parágrafos do aviso do Google Docs. Se a DEC-1 for pelo
> caminho B, então C — não há meio-termo.
>
> **Se você não responder:** faço a metade honesta agora (o `estado:
> "construcao"` na linha órfã, 5 minutos, entra no Build 1) e deixo A para o
> Build 6.

---

### DEC-6 — O convite de assento por e-mail

O assento é criado e **nenhum e-mail sai**. Alguém tem que avisar por fora.

**Caminho A — mandar e-mail de verdade** (~3 h; `lib/email.ts` já existe e já
serve dois outros caminhos).
**Caminho B — trocar a oferta por "gerar link/chave de convite".**

- **Pró A:** é exatamente o que está vendido no cartão Team. **Contra A:**
  entregabilidade, e abuso — que agora tem trava: a `walkstamp_convite_pode`
  passou a existir no banco hoje (5/hora por origem, 2/dia por destino).
- **Pró B:** 1 h, e funciona em rede fechada. **Contra B:** o administrador
  passa a ter trabalho manual que o cartão diz que ele não terá.

> **Minha indicação: A.** A infraestrutura existe, a trava existe, e o texto do
> convite é meia hora.
>
> **Se você não responder:** faço A no Build 6.

---

### DEC-7 — A página `/time`

Órfã: nenhuma página do site leva a ela. Está indexável. Publica dois números
que o código não pratica (diz 90 dias; o código emite 45).

**Caminho A — linkar de `/precos`.**
**Caminho B — redirecionar `/time` → `/precos`.**
**Caminho C — tirar do sitemap e deixar viva.**

- **Pró A:** aproveita o conteúdo. **Contra A:** passa a haver **duas** páginas
  vendendo Team — que é a definição do defeito que mais custou a este projeto.
- **Pró B:** uma lista só. **Contra B:** perde-se o texto da degustação, que
  precisa ser transportado antes (é a DEC-4).
- **Pró C:** zero trabalho. **Contra C:** a melhor oferta do produto continua
  numa página que ninguém acha.

> **Minha indicação: B**, executado *depois* da DEC-4 ter levado a degustação
> para `/precos`.
>
> **Se você não responder:** no Build 1 eu corrijo os números errados de `/time`
> (isso é frase falsa no ar, e sai independente da decisão) e deixo a rota como
> está até o Build 5.

---

### DEC-8 — O que o pacote offline é

**Caminho A — embutir tudo** (Transformers, ONNX, Tesseract, jsPDF) e cumprir
"nada nele fala com servidor nenhum".
**Caminho B — declarar** que o offline não tem transcrição, OCR nem Drive, e
fazer a trava de rede valer em **todas** as ações, não só na carga.

- **Pró A:** cumpre a frase publicada. **Contra A:** centenas de MB, e o modelo
  de voz continua precisando descer uma vez — ou seja, A **não fecha** a
  promessa, só a encarece.
- **Pró B:** vira verdade em ~1 dia. **Contra B:** enfraquece a oferta offline
  no papel. E os `steps.*` já dizem certo — é o `/precos` que promete demais.

> **Minha indicação: B, com folga.** A é um produto diferente.
>
> **Se você não responder:** no Build 1 eu já subo a régua da trava (900 ms →
> 3 s) e acrescento `jsdelivr` e `huggingface` à lista de proibidos do build —
> o que faz o build **reprovar** enquanto a promessa for falsa. A decisão de
> mudar o texto ou embutir a biblioteca continua sua.

---

### DEC-9 — Fatura e nota fiscal

`/precos` diz "faturas para baixar, e a nota fiscal quando sai". Nenhuma das
duas tem gravador: a `hosted_invoice_url` chega da Stripe e é descartada, e
`nf_url` só foi escrito por uma migração de cenário de teste.

**Caminho A — implementar o gravador da fatura** (coluna `url text` +
duas linhas no insert, ~3 h) e **tirar a frase da NFS-e**, trocando por
"a nota fiscal é emitida por fora e aparece aqui quando sai".
**Caminho B — tirar as duas frases** e mandar para o portal da Stripe.

- **Pró A:** atinge todo assinante, no pior momento — quando o financeiro pede a
  fatura. E o valor **já chega**: é coluna e duas linhas, não integração.
  **Contra A:** encosta na Stripe. (Só na leitura do webhook que já roda — não
  é reconectar nada, e não precisa da chave que você quer deixar para o fim.)
- **Pró B:** 10 minutos. **Contra B:** o cliente sai da conta para achar a
  fatura, em outra rota, com outro login.

> **Minha indicação: A para a fatura, B para a NFS-e.** Prometer emissão
> automática de NFS-e é falso; prometer que ela aparece quando sai é verdade.
>
> **Se você não responder:** faço a metade de texto agora (Build 1, é frase
> falsa) e a metade de código no Build 6.

---

### DEC-10 — Prova social

Zero depoimentos, zero nomes de cliente, zero logos, zero números de uso, zero
estudos de caso — no site inteiro.

**Caminho A — buscar dois ou três depoimentos.**
**Caminho B — tornar a verificabilidade a prova.** A frase já existe em
`seguranca.pt:150`; falta promovê-la.

- **Pró A:** é o que funciona. **Contra A:** depende de cliente que autorize o
  nome, e não há prazo para isso.
- **Pró B:** é honesto, é hoje, e é coerente com o resto do posicionamento.
  **Contra B:** não substitui prova social de verdade para um comprador que
  compara fornecedores.

> **Minha indicação: B agora, A quando existir cliente que autorize.**
> Depoimento inventado está fora de discussão.
>
> **Se você não responder:** faço B no Build 8.

---

### DEC-11 — Reembolso e garantia — **DECIDIDA 27/08: caminho B, sem reembolso**

> **O que foi decidido:** *"o reembolso na B não existe"*. A cláusula 14 dos
> termos, nos cinco idiomas, passou a dizer: cobrança anual pela Stripe, preço
> o da página no momento da contratação, renovação automática, **14 dias com
> tudo sem cartão** antes de qualquer cobrança, cancelamento na própria conta,
> acesso até o fim do período pago e **sem devolução proporcional** — ressalvado
> o que a legislação consumerista garante a pessoa física, inclusive o art. 49
> do CDC, porque a cláusula 15 elege a lei brasileira. A régua `legal.mjs`
> exige as quatro frases nos cinco idiomas e proíbe as duas antigas.


Zero ocorrências no site. O que existe responde ao *cancelamento*, não ao
*arrependimento*.

**Caminho A — 30 dias sem pergunta.**
**Caminho B — declarar que não há reembolso**, e que o cancelamento vale até o
fim do período pago.

- **Pró A:** derruba a última objeção. **Contra A:** custo real, e num produto
  anual o arrependimento chega meses depois.
- **Pró B:** honesto e barato. **Contra B:** perde-se um argumento de fechamento.

> **Minha indicação: B.** Anual **mais** degustação de 14 dias já cobre o
> arrependimento — o que falta é dizer isso numa linha.
>
> **Se você não responder:** faço B no Build 8.

---

### DEC-12 — Content-Security-Policy

Zero ocorrências de `Content-Security-Policy` no repositório.

**Caminho A — CSP em Report-Only por uma semana, ler os relatórios, então travar.**
**Caminho B — só os cabeçalhos baratos agora** (X-Frame-Options, HSTS,
Permissions-Policy) e adiar a CSP.

- **Pró A:** transforma "nada sai daqui" numa regra que o navegador executa —
  numa avaliação de fornecedor, "o que impede?" passa a ter resposta que não é
  "nós". **Contra A:** 2 dias, e uma CSP apertada demais desliga a transcrição,
  que é o produto.
- **Pró B:** 1 h, risco zero. **Contra B:** não responde à pergunta do
  questionário.

> **Minha indicação: B no Build 1, A no Build 9.** Nesta ordem, e não em outra.
>
> **Se você não responder:** faço B. Não ligo CSP sem você.

---

### DEC-13 — Entrar na conta

Só link mágico, sem alternativa. A compra atravessa um aplicativo externo no
meio do funil, e clientes de e-mail corporativo que **pré-visualizam** gastam o
token antes de a pessoa clicar.

**Caminho A — código de 6 dígitos** como alternativa (o Supabase já oferece OTP
numérico).
**Caminho B — manter só o link.**

- **Pró A:** tira um clique e uma troca de aplicativo do meio do funil, e
  resolve a falha do pré-visualizador — que é falha de **compra**, não de
  conveniência. **Contra A:** 2 dias, e mexe no caminho mais sensível do produto.
- **Pró B:** zero risco hoje. **Contra B:** o defeito do token gasto continua, e
  ele é silencioso.

> **Minha indicação: A, no Build 5.**
>
> **Se você não responder:** não faço. É o único item desta lista onde o padrão
> é "não mexer" — é o caminho por onde todo mundo entra.

---

### DEC-16 — A lista de aviso do plano pago ainda existe? — **RESOLVIDA 27/08**

> Não existe. O campo saiu do produto, e nada mais escreve na tabela
> `walkstamp.interesse` — medido: nenhuma rota da aplicação a chama. Sobraram 3
> endereços do tempo em que ela existiu, cobertos pelo prazo de
> {{prazoLista}} = 24 meses.
>
> **O que faltava era a política dizer isso**, e ela dizia o contrário: chamava
> o campo de "o único dado pessoal que existe aqui" — falso duas vezes, porque o
> campo já não existia e porque a conta paga já gravava roteiro, caso e anexo.
> Corrigido no Build 35, nos cinco idiomas, com `legal.mjs` proibindo a frase
> antiga e exigindo a nova.

---

### DEC-16 (registro original) — A lista de aviso do plano pago ainda existe?

*Nasceu durante o Build 1: eu fui aplicar a migração do idioma e descobri que o
formulário não existe em página nenhuma.*

O estado medido hoje, e ele é estranho nos três lados:

- **O formulário não existe.** `#listaForm` está em `src/site/support.js` e em
  **nenhum corpo de página**. São ~75 linhas de JavaScript morto servidas em
  toda página do site.
- **A régua ainda o exige.** `medicao.mjs [M4]` afirma "o formulário existe" e
  reprova — é uma das falhas da regressão hoje.
- **O painel ainda o mostra.** `interesse` continua sendo uma das cinco abas do
  back-office, e a tabela tem 3 linhas. É um funil que ninguém pode mais
  alimentar.

E o motivo de ele ter sumido é defensável: a lista era "avise-me quando o plano
pago sair", **e ele saiu**. A pergunta agora é outra.

**Caminho A — recolocar o formulário**, com a pergunta atualizada: não mais
"avise quando sair", e sim "quero falar sobre o Team" ou "me avise sobre a
versão offline".

- **Pró:** a `/precos` volta a ter uma porta para quem não está pronto para
  comprar hoje — e hoje ela não tem nenhuma, além do checkout. A aba do painel
  volta a fazer sentido. E o banco já está pronto: a migração de hoje fez
  `interesse` aceitar os cinco idiomas.
- **Contra:** é uma caixa de e-mail a mais para alguém responder, e sem
  responsável ela vira o pior tipo de formulário — o que recebe e não devolve.

**Caminho B — apagar o resto**: as ~75 linhas mortas do `support.js`, a aba
`interesse` do painel, e reescrever o `[M4]` do `medicao.mjs` no inverso — como
o `paginas.mjs` já faz com o Pix, cobrando que nenhuma página volte a pedir.

- **Pró:** honesto, e o script cai de 25 KB em toda página do site. Uma régua
  que cobra a ausência é melhor que uma régua apagada.
- **Contra:** perde-se a única captura de lead que não é o checkout.

> **RESPONDIDA em 23/08 — caminho B.** "Tira a captura, deixa somente o plano."
> Feito no Build 3: as 76 linhas mortas saíram do `support.js` (25,1 → 22,5 KB
> em toda página), e `medicao.mjs [M4]` virou do avesso — passou a cobrar que o
> formulário **não volte**.
>
> **O painel continua de pé**, com as três linhas que já entraram: tirar a
> captura não é apagar quem se cadastrou. Se quiser a aba fora também, é uma
> linha — mas não farei sem você pedir.

---

### DEC-18 — Na tabela de preços, o que o Free não tem sai em VERMELHO

*Nasceu durante o Build 4-A, dentro de uma regra morta que eu ia apagar.*

A comparação curta da `/precos` marca com **✕ vermelho** (`var(--err)`, 17px,
negrito) cada linha que um plano não tem. São **seis células** na tabela de
hoje, e elas descrevem o **nosso próprio** plano Free e o Personal — não um
concorrente.

**Não fui eu que achei isso: foi o autor da folha.** A regra que eu apaguei
neste build, `table.cmpPlanos`, existia justamente para consertar isso, e trazia
o argumento escrito:

> *"o travessão do 'não tem' em cinza em vez de vermelho. Vermelho ali leria
> como defeito, e o que a célula diz é 'isto é do plano de cima'."*

A regra nunca pegou: ela foi escrita com o nome `cmpPlanos` e o `build.py` emite
a tabela como `cmpCurta`. Ficou meses ali, certa e desligada — a mesma fóssil do
`passosRodada`. Apaguei o código morto e trouxe o argumento para cá, que é onde
decisão mora.

**Isto não é conserto, é decisão comercial, e por isso eu não a tomei.** A
`/steps` também usa ✕ vermelho, e lá está certo: ela compara com o **Steps
Recorder**, um concorrente. Na `/precos` o mesmo símbolo aponta para dentro de
casa.

**Caminho A — cinza, sem símbolo, como o autor queria.**

- **Pró:** a tabela passa a dizer "isto é do plano de cima", que é o que ela é.
  Vermelho numa linha de preço convida a pessoa a ler o Free como uma versão
  quebrada, e o Free é a porta de entrada inteira deste produto.
- **Contra:** o contraste cai, e quem lê rápido pode não notar a diferença entre
  os planos — que é exatamente o que a tabela veio mostrar. Vender exige que a
  falta seja visível.

**Caminho B — cinza, mas mantendo o símbolo `✕`.** Meio-termo: a falta continua
legível de longe, sem a cor de erro.

- **Pró:** mantém a varredura visual e tira a leitura de defeito.
- **Contra:** um ✕ cinza ainda é um ✕; parte da objeção do autor era o símbolo.

**Caminho C — deixar vermelho.**

- **Pró:** zero trabalho, e o contraste máximo entre planos.
- **Contra:** o único argumento escrito no repositório sobre esta decisão diz
  que está errado, e ninguém o contestou — ele só nunca chegou à tela.

> **RESPONDIDA em 24/08 — caminho B.** O ✕ ficou, a cor saiu: as seis células
> passaram de `var(--err)` para `var(--muted)`. A `/steps` continua vermelha, e
> lá está certo — ela compara com um concorrente. Feito no Build 6.

---

### DEC-17 — O vocabulário do domínio — **RESPONDIDA e feita em 24/08**

*Caminho A: os cinco idiomas, com a lacuna escrita.* Relatório em `BUILD-7.md`.

**A decisão estava incompleta, e a medição corrigiu:** não eram dois idiomas
faltando, eram **três**. O inglês também não lia número a partir de cem — nove
chaves da tabela guardavam espaço dentro, num mapa consultado com uma palavra
só, e nenhuma delas podia casar. Um idioma que a página vende.

Cada língua ganhou como ela DIZ um número, e a tabela passou a ser gerada de 0 a
999. **8.329 formas provadas**, nos cinco idiomas, rodando o código do produto e
não uma cópia dele. As letras entraram junto — número resolvido sem letra não
acha `ME21N`.

> **A lacuna, que você aceitou deixar escrita:** para `de` e `fr` não houve teste
> com voz real. As grafias são as corretas; o que falta é saber como o Whisper
> as escreve errado, que é para isso que existe o `APELIDOS`. Quando alguém falar
> num microfone nesses idiomas, a lista cresce. Está dito no código, na régua e
> no relatório.

---

### DEC-14 — A Stripe (por sua instrução: último, ou sob demanda)

Nada de 1 a 9 exige tocar na conexão. O que fica represado, e que você deve
saber:

- **`npm run stripe:conferir` nunca rodou.** Sem confirmação de que o preço do
  Team é `per unit`. Se estiver em `tiered` ou `volume`, **comprar 12 assentos
  cobra por 1**. É o item de maior valor represado — e são 15 minutos com uma
  chave de teste.
- Cancelamento, acesso até o fim do período, renovação e ajuste proporcional de
  assentos: sem prova em sandbox.

> **RESPONDIDA em 23/08 — fica para o fim.** "Stripe no fim."
> Não entra em build nenhum até você pedir. O que continua represado, e continua
> sendo o que eu antecipararia se você mudasse de ideia: **se o preço do Team
> estiver em `tiered` ou `volume`, comprar 12 assentos cobra por 1.**

---

### DEC-15 — O Google Drive (por sua instrução: último)

Reconexão fica para o fim. Enquanto isso, o Drive continua listado como origem
de vídeo e **não** funciona no pacote offline — o que a DEC-8 já cobre no texto.

> **Se você não responder:** nada. Não entra em build nenhum.

---

# Parte 2 — A fila de builds

Cada build sai com **zip completo, régua verde e um ganho perceptível**. Nenhum
depende do seguinte para ser entregue.

| # | Build | Dias | O que muda para quem usa |
|---|---|---:|---|
| **1** | O chão | **1,5** | nenhuma frase falsa no ar, o convite volta a funcionar, e a régua roda em qualquer máquina |
| **2** | Não perder trabalho | **feito** | ninguém mais perde meia hora de anotação por um clique |
| **3** | A esteira honesta | **feito** | vermelho volta a querer dizer vermelho — e verde, verde |
| 4 | Listas paralelas | 2,5–3 | o que o catálogo diz e o que a tela mostra param de divergir |
| 5 | O caminho até a compra | 3–4 | quem clica "assinar" chega ao checkout com o plano escolhido |
| 6 | O que já está vendido | 4–5 | fatura, convite, licença que renova e vocabulário guardado |
| 7 | Termos e jurídico | 2–3 | o dossiê de fornecedor deixa de travar |
| 8 | Copy e posicionamento | 3–4 | a página fala com quem assina |
| 9 | Segurança de servidor | 3–4 | zip bomb, consulta de chamado, CSP |
| 10 | UX — as três etapas | 8–12 | o redesenho, com acessibilidade validada |
| 11 | Motor e medição | 6–9 | menos download, menos árvore de fallback, e números medidos |
| 12 | Dívida | 16–24 | as próximas mudanças ficam baratas |
| — | **Stripe** | 0,5 | **sob demanda** (DEC-14) |
| — | **Drive** | ? | **por último** (DEC-15) |

**Se for para parar em algum lugar, pare depois do Build 5.** São ~13 dias, e no
fim disso não há frase falsa no ar, ninguém perde trabalho, a régua é confiável,
o catálogo é único e a compra tem caminho. Tudo o que vem depois é melhoria, não
conserto.

---

## Build 1 — O chão *(este build)*

**Por que primeiro:** é 100% impedimento ou 100% barato. Nenhum item aqui custa
mais de 2 h, nenhum depende de decisão sua, e três deles destravam todo o resto.

**Banco de produção** — aplicado hoje, direto no Supabase:

| | |
|---|---|
| `interesse_aceita_os_cinco_idiomas` | a lista de aviso recusava alemão e francês dizendo "esse endereço não parece um e-mail" |
| `convite_envio_sai_do_markdown_e_vira_migracao` | a função que o `/api/convite` chama **não existia no banco** — o convite falhava fechado desde sempre |

**Impedimento de esteira:**

- `_medir.mjs`, `_pdf.mjs` e `_pip.mjs` deixam de carregar `/root/walkstamp`
- `amostras.py` passa a funcionar com `ffmpeg` sem o demuxer `image2`
- `rodar.sh` sai **diferente de zero** quando algo falha, e passa a chamar
  `terceiros.mjs` e `precos.mjs`, que existiam e não eram chamados

**Vazamento e segurança, os baratos:**

- `sw.js` para de guardar `/conta` e `/api/` no `CacheStorage` — hoje o e-mail
  do cliente e a linha da fatura sobrevivem ao logout numa máquina compartilhada
- `/api/convite` para de aceitar **qualquer** `*.vercel.app` como origem
- o `middleware` passa a casar `/conta` nos cinco idiomas, não só em português
- `build.py` confere a trava do offline **antes** de escrever o arquivo, e não
  depois de já ter sobrescrito a versão boa
- cabeçalhos de resposta baratos (DEC-12 caminho B)

**Frases falsas no ar** (todas nos cinco idiomas):

- "mínimo de cinco" → "a partir de 3 pessoas" — e o `min={5}` do checkout vira
  `min={3}`, que é o que o servidor já aceita
- `/time`: "vale 90 dias" → 45 dias
- ajuda: "de 77 MB a cerca de 400 MB" → "de 77 MB (processador) a 1,6 GB (com placa)"
- `/seguranca`: "a biblioteca de PDF é servida do nosso próprio domínio" — ela
  vem do jsDelivr; é o **offline** que a embute
- comparativo: "Gratuito" → "Gratuito; planos pagos a partir de R$ 149/ano"

**A régua:**

- o `undefined` que o resumo do Jira cola no chamado, e uma régua nova que
  proíbe `undefined`, `null` e `[object Object]` em todo texto que o produto
  entrega
- `medicao.mjs`: 900 ms → 3 s, e `jsdelivr`/`huggingface` na trava do offline
- `seo.mjs`: "ZERO consultas ao banco" aceitava até duas
- `estado: "construcao"` na linha órfã do vocabulário

**A pista de liberação** (`testes/liberar.sh`) — pedida no meio desta rodada, e
entregue nela. 1 min 8 s no lugar de 70.

**Fica de fora deste build, de propósito:** tudo que precisa de decisão sua,
tudo que mexe em hierarquia de página, e tudo que toca Stripe ou Drive.

**O que este build fez nascer:** a **DEC-16**. Fui aplicar a migração do idioma
da lista de aviso e descobri que o formulário não existe em página nenhuma — e
que a régua ainda o exigia, o painel ainda mostra a aba, e ~75 linhas de
JavaScript morto viajam em toda página. As duas saídas são legítimas e a
escolha é comercial, então eu não escolhi: o bloco da régua passou a **pular,
alto, com o nome da decisão**, em vez de reprovar por algo que ninguém decidiu.

---

## Build 2 — Não perder trabalho *(3–4 d)*

Quem perde 40 minutos de anotação não reclama: some. É a categoria mais cara em
confiança, e nenhum item dela depende de decisão.

- Extrair frames de novo apaga todas as anotações, sem confirmar e sem desfazer
- Reabrir o próprio `.zip` escreve a **hora do relógio** na anotação de todo
  quadro sem anotação — e a anotação é o título do passo no documento
- O aviso de saída só existe enquanto algo está *rodando*, nunca quando há
  trabalho *feito*
- O capítulo/tarefa não é gravado no `.json` e não volta
- Anotação de 600 caracteres é cortada para 180 só por ser tocada na revisão
- Trocar o idioma da interface reescreve, em silêncio, o idioma da transcrição
- Trocar de cenário apaga campos preenchidos
- `.json` de versão desconhecida abre calado; quadro sem imagem some com a
  contagem mentindo
- Anotação com quebra de linha quebra o índice do zip
- CSV sai sem guarda de fórmula

---

## Build 3 — A esteira honesta *(2–3 d)*

Feito o Build 1, a esteira roda e sai vermelha quando é para sair. Este build
faz o vermelho ser **verdadeiro**.

- As cinco réguas que a rodada de preços deixou para trás: `cenarios`,
  `timepag`, `medicao`, `tourvid`, `semmarca`
- Três testes de licença **pulam por arquivo ausente e imprimem "ok"** — passam
  a ter o terceiro estado (ok / FALHOU / PULADO) com contagem no rodapé
- O seletor `#licTag` morreu no produto e ainda é alvo de quatro testes
- `compartilhar.mjs` fica verde com o nome do documento dentro do e-mail
- Quatro testes só reprovam por *crash*, nunca por resultado errado
- A pista rápida é intermitente: espera por relógio vira espera por condição
- Testes que cobrem três idiomas num site que fala cinco
- Contagens escritas à mão onde o número tem fonte
- `LEIA-ME.md` conta 135 arquivos; há 147 no disco e 136 no `rodar.sh`

---

## Build 4 — Listas paralelas — **feito**

O defeito que mais custou a este projeto. Relatório em `BUILD-4.md`.

- ✅ A tira de formatos: era escrita à mão em seis cópias com 13 selos ao lado
  de um catálogo de 15. Agora `lib/site.ts` a gera de `src/features.json` — 15
  selos nos cinco idiomas, 4 na frente e 11 na gaveta na home
- ✅ Mapa de locale de data com 3 idiomas numa ferramenta de 5
- ✅ `TEAM_MINIMO`: o `build.py` repetia o `3` embaixo de um comentário dizendo
  que ele mora em `lib/stripe.ts`. Passa a **ler** de lá, e para o build se
  não achar
- ✅ `NUM` derivado de `PRECO` — a segunda tabela de preço saiu
- ✅ Quatro tabelas `LOCALE` idênticas; a quinta variante ganhou nome
  (`LOCALE_STRIPE`) e o motivo escrito de continuar diferente
- ✅ `CAMINHO` sai do `rotas.json`
- ✅ `hreflang` fóssil de três idiomas: o `<head>` inteiro de `home.html` e
  `doc.html` era fóssil — nunca foi servido. Apagado
- ✅ `AUDITORIA-PENDENTE.md` passa a ser **gerado**, e os 21 comentários que o
  duplicavam saíram
- ✅ **Três achados novos, da régua nova** (`tabelas.mjs`, que varre o produto
  atrás de tabela de idioma incompleta): `OCR_LANG` lia a tela do cliente alemão
  com o modelo **inglês**; `HESITA` limpava transcrição alemã com as regras do
  **português**; e o vocabulário do domínio não fala de/fr — este virou a
  **DEC-17**
- ✅ **CSS** — virou o **Build 4-A**, sozinho, como você decidiu. Fora da
  numeração de propósito: ele nasceu de dentro do Build 4, e numerá-lo como 5
  empurraria os outros dez e quebraria as referências das decisões. Os dois
  números do item estavam errados: eram **quatro** classes usadas sem regra
  (não cinco) e **seis** regras mortas (não cinco). Relatório em `BUILD-4A.md`
- ⤳ **Vocabulário de cenários** (`tutorial`/`instrucao`, `usabilidade`/`ux`):
  mexe em dado guardado, foi para o Build 12

---

## ~~Aberto pelo Build 5~~ — pago em 24/08

O fluxo de entrada perdeu a régua quando a `/time` foi aposentada: seis
afirmações sobre e-mail, link mágico e chave ficaram sem cobertura.

**`testes/entrada2.mjs` devolveu as seis**, contra o servidor de verdade — com
um Supabase falso do lado do servidor, que era o que faltava. E o mecanismo já
existia: `WALKSTAMP_SUPA_TESTE` aponta o cliente de sessão para um endereço
local, e o `portal.mjs` já usava isso. A dívida era de trabalho, não de desenho.

De quebra, ela cobra a intenção de compra atravessando o meio do caminho — o
`compra.mjs` media as pontas.

---

## Princípio — acabamento novo vai para recurso pago

*Dado por você em 23/08, respondendo ao Build 4-A.*

**"Acabamento tem que ficar em feature paga somente."** Vale para o **produto**:
polimento novo dentro da ferramenta entra em recurso do Personal ou do Team, e
não em recurso gratuito. O que já existe no Free continua funcionando; o que não
cresce é o acabamento dele.

**Não vale para o site.** Página de venda bem-acabada é o que vende o plano
pago — deixar as páginas de caso de uso feias para "não dar acabamento de graça"
cobraria o preço do lado errado, e dez páginas do mesmo site com dois
acabamentos diferentes leem-se como descuido, não como estratégia. Foi essa a
leitura que você confirmou quando eu perguntei.

Aplico dos próximos builds em diante, e é isto que eu vou consultar quando um
item da fila propuser polimento em recurso gratuito.

---

## Build 5 — O caminho até a compra — **feito**

Relatório em `BUILD-5.md`. Quatro dos sete itens da fila estavam errados; os
números certos estão lá.

- ✅ **A intenção de compra sobrevive ao caminho.** Ela morria em três pontos —
  o cartão a levava num atributo de análise, o link do e-mail carregava só o
  idioma, e a conta não a lia. As três pontes existem, e a chegada diz o que a
  pessoa veio fazer
- ✅ **`planoCodigo`**: a vitrine chama de `team`, a Stripe de `time`, e a
  tradução virou um campo conferido contra `lib/stripe.ts` no build
- ✅ **Quatro voltas apontavam para produção**, inclusive o link do e-mail: numa
  prévia, quem testava a compra testava a de outro site
- ✅ **A base de conhecimento** nasce aberta — eram 93% do texto fora do Ctrl+F
- ✅ **`/precos` ↔ `/seguranca` ↔ `/verificar`**: os becos ganharam saída
- ✅ **`/time` aposentada** *(DEC-7, caminho B)*. A mecânica da licença foi para
  a `/seguranca`; os cinco endereços velhos devolvem 308 para a de preços
- ⤳ **DEC-13** (código de 6 dígitos): fora deste build, por decisão sua
- ⚠️ **O fluxo de entrada perdeu a régua** — item aberto acima

---

## Build 6 — O que já está vendido — **feito**

Relatório em `BUILD-6.md`. Dois dos seis itens já estavam feitos ou meio feitos.

- ✅ **O modelo "só para mim" é de quem salvou.** Eram duas metades: um membro
  não conseguia salvar o próprio, e o que fosse salvo aparecia para os colegas.
  A função que alimenta a ferramenta trazia um comentário descrevendo o filtro
  que não existia
- ✅ **A chave avisa antes de vencer**, com o link da conta, e se renova sozinha
  quando há sessão. O limite está escrito no relatório e no `lib/stripe.ts` —
  renovar sem sessão exigiria credencial de longa duração ou cron
- ✅ **O endereço da fatura da Stripe** deixou de ser descartado: a função
  recebia `p_url` e nunca o usava. Coluna própria, separada da nota fiscal
- ✅ **DEC-18**: o ✕ do que o Free não tem deixou de ser vermelho
- ✅ Já estavam feitos: o convite por e-mail *(DEC-6)* e a metade "dizer" do
  bloqueio de assento
- ⤳ **O vocabulário guardado** *(DEC-5 / DEC-17)*: build próprio
- ⤳ **Bloqueio imediato de assento**: hoje vale na próxima emissão, e isso está
  dito na tela. Torná-lo imediato custa a operação offline — decisão sua

---

## Build 7 — Termos e jurídico *(2–3 d)*

O item que trava a aprovação no dossiê de fornecedor.

- Os Termos dizem que **não há nada à venda** e que o único dado pessoal é o
  e-mail da lista de aviso — e um teste **exige** essa frase
- As cinco políticas de privacidade no mesmo papel controlador/operador
- Segurança da informação, incidentes e pedidos de autoridade nas quatro
  traduções
- O DPA linkado das cinco páginas de segurança e das cinco de privacidade — os
  PDFs em de/en/es/fr **já estão no disco**
- O DPA afirma que sua lista é a mesma da política, e a diferença é deliberada
- Reembolso declarado *(DEC-11)*

---

## Build 8 — Copy e posicionamento *(3–4 d)*

- A calculadora de ROI *(DEC-2)*
- O subtítulo da home *(DEC-3 caminho B)*
- "Três coisas que economizam a tarde" em 25 arquivos, e em dois deles o corpo
  não fala de tempo
- Firefox e Safari gravam a tela **sem** o áudio do sistema, e a home dá a razão
  errada — é a única limitação que produz artefato silenciosamente errado
- OCR e tarja automática exigem CDN público e um clique; `casoEv` promete automático
- "Não usamos cookies" — a própria política declara um cookie de sessão quatro
  seções depois
- Prova social *(DEC-10)*
- "o que a auditoria pede" numa célula marcada como "sim"
- A ajuda diz que o roteiro é "numa conta de time" — é do Personal
- YouTube por link, teto de 300 quadros, offline sem transcrição, ISO/SOC-2
- Sem ISO 27001 e sem SOC 2: dito de forma impecável, e no lugar errado

---

## Build 9 — Segurança de servidor *(3–4 d)*

**MEDIDO EM 29/08 E 02/09 — cinco dos sete estavam vencidos ou foram fechados.**

- ~~**Zip bomb** no leitor de `.xlsx`~~ — **vencido.** Tem teto desde então:
  `maxOutputLength` por entrada, 24 MB por entrada, 64 MB no total e 512
  entradas.
- ~~Consulta de chamado sem login, número de 4 dígitos, sem limite~~ —
  **meio vencido, e o resto fechado no Build 54.** Hoje exige número **e**
  e-mail. O que sobrava era pior do que a fila dizia: o limitador estava keyed
  na **vítima**, então quem soubesse o seu endereço te trancava fora do seu
  próprio chamado. Agora ele **só gasta quando erra**.
- ~~O limite de abertura de chamado é global~~ — **fechado no Build 54.** O
  limite saiu do banco (que não sabe quem chamou) e foi para `/api/chamado`,
  que tem IP. O navegador perdeu a porta.
- ~~`CRON_SECRET` reaproveitado como sal do convite~~ — **vencido**, o
  `CONVITE_SAL` ganhou sal próprio em 24/08.
- ~~O `app/api/faxina/route.ts` nunca foi auditado~~ — **auditado em 02/09, e
  está saudável.** Exige `CRON_SECRET`, recusa com 503 quando ele falta, tem
  modo seco. E, mais importante que a tranca: ela **está rodando** — 16
  execuções reais no banco, a última hoje às 04:17 UTC, com a fila do balde
  vazia. Os prazos que a política promete estão sendo cumpridos.

**O QUE CONTINUA ABERTO, e é o que sobrou deste bloco:**

- **CSP travando** *(DEC-12 caminho A, segunda metade)*. Ela está em
  `Report-Only` desde 24/08, com a régua `csp.mjs` medindo violações. Travar tem
  um risco medido e escrito no `next.config.mjs`: **o caminho da transcrição não
  é mensurável daqui** — o modelo vem de CDN, e a CDN não é alcançável da
  máquina onde a régua roda. Travar sem medir esse caminho é arriscar desligar
  a transcrição, que é o produto.
- O link do roteiro leva caso, sistema e chamado na query string — e agora
  também a pré-condição e o resultado esperado *(Build 50)*. Endereço vai para
  histórico, referrer e log de servidor.

---

## Build 10 — UX, as três etapas *(8–12 d)*

O reflow: `Entrada → Conferir → Baixar`. Vem depois de tudo que entrega valor
sem mexer na página, porque é aqui que **69 réguas de visibilidade** cobram.

Inclui, do que já estava listado: rolagem horizontal em 18 combinações de
página/idioma a 380 px (o culpado é sempre `table.legal`), `<main>` e link de
pular conteúdo em 85 páginas, estado honesto de recurso por navegador antes de
ativar webcam/clipe/WebGPU/OCR, busca na Ajuda, e a acessibilidade da
**ferramenta**, que nunca foi medida.

---

## Build 11 — Motor e medição *(6–9 d)*

- `performance.mark()` em cada fronteira, com amostras versionadas de 1, 10 e
  40 min, cold e warm cache, CPU 1/4 threads e GPU
- Classificar o erro do `buildPipe()` e saltar direto para o fallback pertinente
  — hoje algumas falhas custam 73–200 MB extras
- Fixar todas as versões, com manifesto testado de biblioteca ↔ runtime ↔ modelo
- Avisar antes de um fallback caro
- A pergunta aberta: inglês abre 48 vezes e converte zero. Funil quebrado ou
  robôs? Meia hora de consulta responde — **e agora responde de verdade**, porque
  o `check` de idioma parou de descartar `de` e `fr`

---

## Build 12 — A dívida *(16–24 d)*

Nada aqui o usuário vê. Tudo aqui decide o custo dos próximos anos: máquina de
estados do motor ASR, modularização da fonte, memória do `decodeTo16k()`,
qualidade da compactação de silêncio, e o campo `porta` no catálogo com a régua
que o cobra — a única mudança da lista inteira que **impede** um quarto caso de
promessa sem porta em vez de consertar o terceiro.

---

# Parte 3 — O que não entra em build nenhum

- **Stripe** — sob demanda *(DEC-14)*. O `stripe:conferir` é a única coisa que
  eu recomendo antecipar, e são 15 minutos.
- **Google Drive** — por último *(DEC-15)*.
- **Leitor de tela de verdade** (NVDA, VoiceOver) — depende de máquina física.
- ~~**Três Edge Functions que o produto chama e não existem no repositório**~~
  — **resolvido no Build 46**. As quatro estão em `supabase/functions/`, com
  `MANIFESTO.sha256` e a régua `testes/edge.mjs`. **O que sobrou do
  impedimento:** nenhuma régua compara o disco com o ar, de propósito (régua que
  só roda com rede é régua que não roda), então a comparação continua sendo um
  passo manual documentado no `LEIA-ME.md` daquele diretório — que é onde mora a
  divergência declarada do `walkstamp-stripe`, cujo passo 1 é seu, no painel da
  Stripe *(DEC-14)*.

---

# Nota sobre as listas de origem

A tabela "primeira semana" do `ALTERACOES.md` cita IDs que não batem com os
blocos do próprio arquivo (chama de `F1, F2` o que é `F5` e `F11`; de `A2` o que
é `A4`; de `G2` o que é `G4`). O conteúdo das linhas está certo — os rótulos,
não. Segui o **conteúdo**. Ao consultar aquele arquivo, use as seções, não a
tabela final.
