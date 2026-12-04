# O fonte da ferramenta, em partes (Build 141)

Até o Build 140 a ferramenta inteira era um arquivo só, `src/template.html`,
com 27 mil linhas. Agora são as partes abaixo. O `build.py` (`ler_app()`) e as
réguas (`testes/_fonte.mjs`) juntam as partes **na ordem do nome, sem nada
entre elas**: o texto juntado é exatamente o arquivo antigo — conferido byte a
byte no Build 141.

Por isso um corte pode cair no meio do `<script>` ou do `<style>`: o que vale é
o texto inteiro. Só os arquivos com nome `NN-…` entram; este LEIA-ME não.

| Parte | O que tem |
|---|---|
| `00-cabeca.html` | o `<head>` até a abertura do `<style>` |
| `01-estilo.css` | todo o CSS da página (variáveis de cor, entrada, conferir, baixar, revisão) |
| `02-telas.html` | o corpo: as três etapas, os cartões e os painéis |
| `03-inicio.js` | a abertura do script e o estado básico (`frames`, `$`) |
| `04-textos.js` | os textos nos cinco idiomas (`I18N`); chave nova entra antes de `seloDentro:` |
| `05-fluxo.js` | a entrada, as etapas, o vídeo, a saída recomendada, o Drive, a transcrição em arquivo |
| `06-gravacao-e-janelinha.js` | a gravação da tela, a janelinha (picture-in-picture) e o editor do Destacar |
| `07-transcricao.js` | a transcrição no aparelho (modelo, ritmo, previsão) |
| `08-telas-e-revisao.js` | a extração das telas, o espelho no disco, a grade do conferir e a revisão |
| `09-documento-e-edicao.js` | o tipo de documento, o roteiro, tarjar, destacar, recortar, OCR, reabrir |
| `10-saidas.js` | PDF, Word, PowerPoint, zip, HTML/Markdown/CSV, SCORM, Jira |
| `11-fim.html` | o fecho do script e do corpo |

Para criar uma parte nova, corte num limite de seção (`/* ================= …`)
e dê um número que a ponha no lugar certo da ordem.
