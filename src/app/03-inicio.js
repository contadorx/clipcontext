(function(){
  const $ = id => document.getElementById(id);
  const video = $('v');
  let manual = [], fileName = '', fileSize = 0, currentFile = null, frames = [], stop = false;
  /* O teto da anotação, num lugar só. Ele morava em três: `maxlength="600"`
     na caixa da gravação, `maxlength="600"` na miniatura e `slice(0, 180)`
     na revisão — e o menor ganhava de quem chegasse por último. */
  const TETO_NOTA = 600;

  /* O espelho por onde a régua enxerga os quadros (`testes/pesagem.mjs`).
     É uma FUNÇÃO e não a referência: `frames` é reatribuído quando alguém
     recomeça, e uma referência guardada mediria a gravação anterior para
     sempre — um instrumento que mente é pior do que instrumento nenhum. */
  try { window.__quadros = () => frames; } catch (e) {}

