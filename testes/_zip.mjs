/* O LEITOR DE ZIP DAS RÉGUAS, num lugar só (Build 82).
 *
 * Cinco réguas tinham cada uma a sua cópia, e todas só entendiam o método 0
 * (armazenado). Desde o Build 82 os pacotes da ferramenta comprimem o que é
 * texto (método 8, DEFLATE), e uma régua que procura "UAT-4711" nos bytes
 * crus de um XML comprimido não acha nada — reprovando o produto pelo defeito
 * dela. Aqui as duas formas são lidas. */
import fs from 'fs';
import zlib from 'zlib';

export function lerZip(caminho) {
  const b = fs.readFileSync(caminho);
  const saida = {};
  let i = 0;
  while ((i = b.indexOf('PK\x03\x04', i)) !== -1) {
    const metodo = b.readUInt16LE(i + 8);
    const nl = b.readUInt16LE(i + 26), el = b.readUInt16LE(i + 28), n = b.readUInt32LE(i + 18);
    const nome = b.subarray(i + 30, i + 30 + nl).toString('utf8');
    const corpo = b.subarray(i + 30 + nl + el, i + 30 + nl + el + n);
    saida[nome] = metodo === 8 ? zlib.inflateRawSync(corpo) : corpo;
    i = i + 30 + nl + el + n;
  }
  return saida;
}
