# Prompt: layout, sequência da página e facilidade de uso do Walkstamp

**Como usar:** abra uma conversa nova com a IA e anexe o `index.html` de
`walkstamp-app.zip`, que é o mesmo `public/app.html`. Se puder, anexe também 3
a 6 prints da tela, nesta ordem:
1. a tela inicial;
2. a janelinha gravando;
3. a tela depois de parar;
4. a prévia com os passos;
5. a parte de baixar o PDF.

Cole o texto abaixo e, se quiser, acrescente no fim "Quem mais usa é: …".

---

Você é especialista em UX e design de interface de ferramentas de produtividade.
Anexei o HTML completo do **Walkstamp**, uma ferramenta gratuita que roda
inteira no navegador. Ela grava a tela e transforma a gravação em um documento
passo a passo (PDF), em evidência de teste e em outros formatos. Nada sai do
computador da pessoa.

**Como ela é usada de verdade:**
- O uso principal é gravar passos com a **janelinha**, uma janela flutuante
  pequena (Picture-in-Picture) que fica por cima do sistema que está sendo
  documentado.
- Nela a pessoa vê o tempo, pausar e parar em cima; marcar e "tela erro"
  embaixo; a contagem de passos mais abaixo.
- Depois de parar, ela revisa os passos e baixa o **PDF**.
- A página principal está organizada em 3 etapas (`nav#etapas`):
  1. vídeo/gravação (`#cardVideo`);
  2. prévia (`#prevCard`);
  3. baixar (`#cardBaixar`).
- Os ajustes ficam em blocos recolhíveis (`details`): `#recAjustes`,
  `#sb1`…`#sb4`, `#trBox`, `#evBox`, `#promptBox`.

**Quem usa:** pessoas que não são técnicas e documentam um processo para outra
pessoa (analistas, suporte, QA, treinamento). Muitas abrem a ferramenta uma
vez por semana e não lembram onde estava cada coisa.

## O que eu quero que você analise

Leia o HTML (estrutura, textos visíveis, CSS e o JS que mostra e esconde
partes) e responda **sobre o que está no código**, não sobre uma ferramenta
genérica. Quando citar algo, dê o `id`, a classe ou o texto visível.

1. **A sequência da página.** Percorra o caminho principal: abrir → gravar com
   a janelinha → parar → revisar → baixar o PDF. Para cada momento, diga:
   - O que a pessoa vê primeiro, e se é o que ela precisa naquela hora.
   - O que aparece antes da hora e distrai (opções avançadas, modelos que ela
     não usa, textos longos).
   - O que ela precisa e está escondido, recolhido ou longe (rolagem, outro
     bloco).
   - Quantos cliques e rolagens leva da tela inicial até o PDF baixado. Proponha
     um caminho com menos.
2. **O layout.**
   - Hierarquia visual: o botão principal de cada etapa se destaca?
   - Agrupamento: o que está junto e não deveria, e o que está separado e
     deveria estar junto.
   - Densidade e espaços em branco.
   - Comportamento em notebook de 1366×768 e em tela de 1920×1080.
   - A janelinha: tamanho, ordem dos controles, alvo de clique, legibilidade.
3. **Facilidade de uso.**
   - Rótulos e textos: troque os ambíguos por palavras do usuário, sem jargão.
   - Estados: a pessoa sempre sabe se está gravando, pausado, processando ou
     pronto?
   - Erros e recuperação: desfazer, continuar a gravação, sair sem salvar.
   - Primeira vez × pessoa que volta: o que ajuda uma e atrapalha a outra.
   - Acessibilidade básica: teclado, foco visível, contraste, tamanho de fonte.
4. **O que você observou além disso.** Qualquer outro ponto de layout ou de uso
   que valha a pena, mesmo fora das perguntas acima.

## Formato da resposta

1. **Resumo em 5 linhas:** os 3 maiores atritos do caminho principal.
2. **O caminho de hoje × o caminho proposto:** em lista numerada, com a
   contagem de cliques e rolagens de cada um.
3. **Tabela de melhorias**, com as colunas:
   - `#`
   - Onde (id ou texto)
   - Problema observado
   - Proposta concreta (o que muda na tela)
   - Impacto: Alto, Médio ou Baixo
   - Esforço: Pequeno, Médio ou Grande
   - Categoria: Sequência, Layout, Texto, Estado, Janelinha ou Acessibilidade

   Ordene a tabela por impacto e, dentro do mesmo impacto, pelo menor esforço.
4. **Esboço do layout proposto** para a tela principal e para a janelinha, em
   texto ou ASCII. Mostre a ordem dos blocos de cima para baixo.
5. **O que NÃO mudar:** o que já funciona bem e deve ser preservado.

## Regras

- Não proponha backend, conta, login nem envio de dados para servidor: tudo
  continua local e gratuito.
- Não proponha trocar de framework. É um HTML único, com JS puro.
- Cada proposta precisa caber neste HTML e ser verificável na tela.
- Se não tiver certeza de como algo aparece (porque depende do JS em tempo de
  execução), diga isso, em vez de supor.
