<?php
/* O functions.php do tema sem WordPress (Build 131).
 *
 * Define o mínimo que o arquivo chama ao ser incluído (ganchos, opções, URLs)
 * e mede duas coisas do Pix: o bloco da home e o endereço que o app consulta.
 *
 *   php testes/_wpfunc.php [com|sem] [pt|en]
 *
 * Imprime um JSON: { mini: <html da faixa>, rest: <resposta do endereço> }.
 * O que ele NÃO prova: o WordPress de verdade montando a rota (isso é no ar).
 */
define('ABSPATH', __DIR__);
$COM = ($argv[1] ?? 'com') === 'com';
$LANG = $argv[2] ?? 'pt';
$ROTAS = array();
function add_action($h, $f = null, $p = 10, $n = 1) { global $GANCHOS; $GANCHOS[$h][] = $f; }
function add_filter($h, $f = null, $p = 10, $n = 1) {}
function remove_action() {}
function register_rest_route($ns, $r, $a) { global $ROTAS; $ROTAS[$ns . $r] = $a; }
function get_option($k, $d = '') { global $COM; $o = array('ws_pix_chave' => 'teste@exemplo.com', 'ws_pix_nome' => 'Walkstamp', 'ws_pix_cidade' => 'São Paulo'); return $COM && isset($o[$k]) ? $o[$k] : $d; }
function remove_accents($s) { return iconv('UTF-8', 'ASCII//TRANSLIT', $s); }
function esc_attr($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function esc_html($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function get_template_directory_uri() { return 'https://walkstamp.com/wp-content/themes/walkstamp'; }
function home_url($p = '/') { return 'https://walkstamp.com' . $p; }
class WS_Tema { function get($k) { return '1.9'; } }
function wp_get_theme() { return new WS_Tema(); }
class WP_REST_Response { public $data; public $status; function __construct($d, $s = 200) { $this->data = $d; $this->status = $s; } }
function get_query_var($k) { global $LANG; return $k === 'ws_lang' ? $LANG : ''; }
function is_singular($t = null) { return false; }
function is_404() { return false; }
function is_admin() { return false; }
$_SERVER['REQUEST_URI'] = $LANG === 'en' ? '/en/' : '/';
include __DIR__ . '/../wordpress/tema/functions.php';
foreach ($GANCHOS['rest_api_init'] ?? array() as $f) if (is_callable($f)) $f();
/* B132: a faixa da home como sai do site (src/site/home.html) */
$faixaHome = preg_match('#<div class="apoioFaixa apoioHome">.*?\n    </div>#s', file_get_contents(__DIR__ . '/../src/site/home.html'), $mm) ? $mm[0] : '';
$mini = ws_pixmini_bloco($faixaHome);
$cb = $ROTAS['walkstamp/v1/pix']['callback'] ?? null;
$r = $cb ? $cb() : null;
if ($r instanceof WP_REST_Response) $r = array('status' => $r->status, 'data' => $r->data);
echo json_encode(array('mini' => $mini, 'rest' => $r, 'publico' => ($ROTAS['walkstamp/v1/pix']['permission_callback'] ?? '') === '__return_true'), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
