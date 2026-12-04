/* O FONTE DA FERRAMENTA, JUNTADO (Build 141).
 *
 * Desde o Build 141 o fonte não é mais um arquivo só (`src/template.html`,
 * 27 mil linhas): são as partes de `src/app/`, juntadas na ordem do nome e sem
 * nada entre elas — a mesma regra do `ler_app()` do build.py. As réguas que
 * leem o fonte leem o texto inteiro por aqui, e não uma parte: o que elas
 * procuram pode mudar de parte sem a régua precisar saber.
 */
import fs from 'fs';
import path from 'path';
import { RAIZ_WS } from './_caminhos.mjs';

export function fonteDoApp(raiz = RAIZ_WS){
  const dir = path.join(raiz, 'src', 'app');
  const partes = fs.readdirSync(dir).filter((n) => /^\d\d-/.test(n)).sort();
  if (!partes.length) throw new Error('src/app/ sem partes');
  return partes.map((n) => fs.readFileSync(path.join(dir, n), 'utf8')).join('');
}
