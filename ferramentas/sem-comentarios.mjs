/* TIRA OS COMENTÁRIOS DO ARQUIVO PUBLICADO DA FERRAMENTA (Build 82, A24).
 *
 *   node ferramentas/sem-comentarios.mjs entrada.html saida.html
 *
 * Um terço do `app.html` são comentários de desenvolvimento — o porquê de cada
 * decisão, que é o que mantém este projeto de pé. Eles continuam no
 * `src/template.html`; saem só da cópia que vai para a HostGator, que é o que
 * o navegador de quem usa baixa.
 *
 * NÃO É BUSCA DE TEXTO. Um `//` dentro de uma URL ou de uma expressão regular,
 * um `/*` dentro de uma string, quebrariam a ferramenta em silêncio. Quem
 * decide o que é comentário é o analisador do TypeScript, que já está no
 * projeto e lê JavaScript: ele monta a árvore do código e diz onde está cada
 * comentário. O CSS e o HTML são mais simples (não têm expressão regular) e vão
 * por expressão, com a mesma regra: na dúvida, o comentário fica.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
/* O `acorn` que o Next.js já traz dentro dele: nenhuma dependência nova. */
const acorn = createRequire(import.meta.url)('next/dist/compiled/acorn');

const [entrada, saida] = process.argv.slice(2);
const html = fs.readFileSync(entrada, 'utf8');

function semComentariosJs(codigo) {
  const faixas = [];
  try {
    acorn.parse(codigo, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true,
                          allowAwaitOutsideFunction: true, onComment: (bloco, txt, ini, fim) => faixas.push([ini, fim]) });
  } catch (e) {
    try {
      faixas.length = 0;
      acorn.parse(codigo, { ecmaVersion: 'latest', sourceType: 'module',
                            onComment: (bloco, txt, ini, fim) => faixas.push([ini, fim]) });
    } catch (e2) { return null; }          // não entendeu: não mexe
  }
  let out = '', ultimo = 0;
  for (const [ini, fim] of faixas) {
    out += codigo.slice(ultimo, ini);
    // um comentário de bloco no meio da linha vira espaço: `a/*x*/b` não pode virar `ab`
    if (codigo[ini + 1] === '*') out += ' ';
    ultimo = fim;
  }
  out += codigo.slice(ultimo);
  return out.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
}

const semComentariosCss = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n{3,}/g, '\n\n');

let out = '', pos = 0, js = 0, jsFalhou = 0;
const re = /<(script|style)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
let m;
while ((m = re.exec(html))) {
  out += html.slice(pos, m.index).replace(/<!--(?!\[)[\s\S]*?-->/g, '');
  const [tudo, tag, attrs = '', corpo] = m;
  let novo = corpo;
  if (tag.toLowerCase() === 'style') novo = semComentariosCss(corpo);
  else if (!/type="(?!text\/javascript|module)/i.test(attrs) && !/\bsrc=/i.test(attrs)) {
    js++;
    const r = semComentariosJs(corpo);
    if (r === null) jsFalhou++; else novo = r;
  }
  out += `<${tag}${attrs}>${novo}</${tag}>`;
  pos = m.index + tudo.length;
}
out += html.slice(pos).replace(/<!--(?!\[)[\s\S]*?-->/g, '');
fs.writeFileSync(saida, out);
console.log(`sem comentários: ${(html.length / 1024).toFixed(0)} KB → ${(out.length / 1024).toFixed(0)} KB` +
            ` (${js} scripts${jsFalhou ? `, ${jsFalhou} deixados como estavam` : ''})`);
if (jsFalhou) process.exitCode = 2;
