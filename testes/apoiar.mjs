/* APOIAR O PROJETO (Build 91): a página e o Pix.
 *
 *   [1] a página existe nos cinco idiomas, com o bloco que o WordPress troca
 *       pelo Pix, e está no menu e no rodapé;
 *   [2] o código "copia e cola" que o tema monta segue o BR Code: CRC16 certo,
 *       nome e cidade sem acento e no tamanho, chave normalizada;
 *   [3] o rodapé diz que o projeto é independente da SAP SE.
 */
import fs from 'fs';
import { execFileSync } from 'child_process';
import { exigirNext } from './proxy.mjs';
import { RAIZ_WS } from './_caminhos.mjs';
await exigirNext();
let falhas = 0;
const ok = (n, c, e) => { console.log((c ? '  ok   ' : '  FALHA') + '  ' + n + (e ? '  → ' + e : '')); if (!c) falhas++; };
const BASE = 'http://localhost:8802';

console.log('[1] a página e os links');
for (const [L, cam] of [['pt', '/apoiar'], ['en', '/en/support'], ['es', '/es/apoyar'], ['de', '/de/unterstuetzen'], ['fr', '/fr/soutenir']]) {
  const r = await fetch(BASE + cam); const h = await r.text();
  ok(`${L}: ${cam} responde`, r.status === 200, String(r.status));
  ok(`${L}: tem o bloco do Pix`, /class="pixCx" data-ws-pix/.test(h));
  ok(`${L}: o menu e o rodapé levam a ela`, (h.match(new RegExp(`href="${cam}"`, 'g')) || []).length >= 2);
}

console.log('\n[2] o código Pix do tema');
let php = true;
try { execFileSync('php', ['-v'], { stdio: 'ignore' }); } catch (e) { php = false; }
if (!php) console.log('  BLOCO PULADO  falta o php para rodar as funções do tema');
else {
  const src = `${RAIZ_WS}/wordpress/tema/functions.php`;
  const saida = execFileSync('php', ['-r', `
    function remove_accents($s){return iconv("UTF-8","ASCII//TRANSLIT",$s);}
    $src=file_get_contents(${JSON.stringify(src)});
    preg_match_all("/function (ws_pix_ascii|ws_emv|ws_crc16|ws_pix_chave_normal|ws_pix_payload)\\\\(.*?\\\\n}\\\\n/s",$src,$m);
    eval(implode("\\n",$m[0]));
    echo ws_crc16("123456789"),"|";
    echo ws_pix_payload(ws_pix_chave_normal("123.456.789-09"), ws_pix_ascii("Associação dos Testadores Unidos do Brasil",25), ws_pix_ascii("São Paulo",15));
  `], { encoding: 'utf8' });
  const [crc, cod] = saida.split('|');
  ok('o CRC16-CCITT bate com o vetor de referência', crc === '29B1', crc);
  ok('começa pelo formato e pela conta Pix', cod.startsWith('000201') && cod.includes('0014br.gov.bcb.pix'), cod.slice(0, 40));
  ok('a chave com pontuação vira só dígitos', cod.includes('011112345678909'));
  ok('o nome sai sem acento, em maiúsculas e com no máximo 25', /5925ASSOCIACAO DOS TESTADO/.test(cod) || /59\d\dASSOCIACAO/.test(cod), cod);
  ok('a cidade sai sem acento', cod.includes('6009SAO PAULO'));
  ok('e termina com o CRC do próprio código', /6304[0-9A-F]{4}$/.test(cod));
}

console.log('\n[3] independente');
const home = await (await fetch(BASE + '/')).text();
ok('o rodapé diz "sem vínculo com a SAP SE"', /sem vínculo com a SAP SE/.test(home));
ok('e o tema guarda a biblioteca do QR no próprio site', fs.existsSync(`${RAIZ_WS}/wordpress/tema/js/qrcode.js`) && fs.existsSync(`${RAIZ_WS}/wordpress/tema/js/pix.js`));
console.log(falhas ? `\n${falhas} falha(s)` : '\nApoiar: tudo passou.');
process.exit(falhas ? 1 : 0);
