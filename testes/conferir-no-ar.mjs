/* CONFERIR A FERRAMENTA NO AR — depois de cada envio para a HostGator.
 *
 *   node testes/conferir-no-ar.mjs https://walkstamp.com
 *
 * Baixa cada arquivo de /app/ e compara o SHA-256 com o que o build escreveu
 * em `dist/hostgator/CONFERENCIA.txt`. Serve para duas coisas:
 *
 *   - saber que o envio pelo gerenciador de arquivos ficou completo (um zip
 *     extraído pela metade é um defeito que só aparece no PDF de alguém);
 *   - saber que ninguém mexeu nela. O WordPress mora na mesma hospedagem, e um
 *     WordPress invadido pode reescrever qualquer arquivo dali. A ferramenta é
 *     o produto, e o produto promete que o vídeo não sai do computador: um
 *     `index.html` alterado é a promessa quebrada sem ninguém ver.
 *
 * E confere os cabeçalhos que só o Apache da HostGator pode provar: se o
 * `.htaccess` foi aplicado, a página chega isolada (COOP e COEP) e a
 * transcrição usa mais de um núcleo.
 *
 * Não é régua da esteira: depende de rede e do site no ar. Sai 1 se algo não
 * bater, e diz o quê.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

import { RAIZ_WS } from './_caminhos.mjs';

const SITE = (process.argv[2] || 'https://walkstamp.com').replace(/\/+$/, '');
const CONF = path.join(RAIZ_WS, 'dist', 'hostgator', 'CONFERENCIA.txt');
if (!fs.existsSync(CONF)) {
  console.error('falta dist/hostgator/CONFERENCIA.txt — rode python3 build.py antes');
  process.exit(2);
}
const linhas = [...fs.readFileSync(CONF, 'utf8').matchAll(/^([0-9a-f]{64})  (.+)$/gm)];
const cab = JSON.parse(fs.readFileSync(path.join(RAIZ_WS, 'src', 'cabecalhos.json'), 'utf8'));

let falhas = 0;
const ok = (n, c, e) => {
  console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : ''));
  if (!c) falhas++;
};

console.log(`[1] os cabeçalhos de ${SITE}/app/`);
const r = await fetch(`${SITE}/app/`, { redirect: 'follow' });
ok('a página responde', r.status === 200, r.status);
for (const c of cab.cabecalhos) {
  const v = r.headers.get(c.key.toLowerCase());
  ok(`${c.key}`, v !== null, v === null ? 'ausente — o .htaccess não foi aplicado?' : v.slice(0, 50));
}

console.log(`\n[2] os ${linhas.length} arquivos batem com o build`);
const diferem = [];
for (const [, hash, rel] of linhas) {
  if (rel === '.htaccess') continue;              // o Apache não serve o .htaccess, e está certo
  const url = `${SITE}/app/${rel.split('/').map(encodeURIComponent).join('/')}`;
  try {
    const q = await fetch(url, { cache: 'no-store' });
    if (q.status !== 200) { diferem.push(`${rel} (HTTP ${q.status})`); continue; }
    const h = crypto.createHash('sha256').update(Buffer.from(await q.arrayBuffer())).digest('hex');
    if (h !== hash) diferem.push(`${rel} (conteúdo diferente)`);
  } catch (e) { diferem.push(`${rel} (${e.message})`); }
}
ok('todos iguais ao que o build gerou', diferem.length === 0, diferem.join(', '));

const ht = await fetch(`${SITE}/app/.htaccess`);
ok('o .htaccess não é servido para fora', ht.status === 403 || ht.status === 404, ht.status);

console.log(falhas ? `\n${falhas} problema(s)` : '\nno ar e igual ao build');
process.exit(falhas ? 1 : 0);
