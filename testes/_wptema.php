<?php
/* O TEMA SEM WORDPRESS (Build 113).
 *
 * Esta máquina não roda um WordPress (PHP + banco), e as páginas do blog só
 * existem no tema. Para medir o HTML que o `index.php` escreve DE VERDADE, este
 * arnês define as poucas funções do WordPress que o modelo chama, com os posts
 * do `conteudo.json` que o `gerar.py` monta, e inclui o modelo.
 *
 *   php testes/_wptema.php <conteudo.json> lista [pt|en]
 *   php testes/_wptema.php <conteudo.json> post <chave> [pt|en]
 *
 * O que ele NÃO prova: as consultas do WordPress (WP_Query, etiquetas no banco),
 * os ganchos de outros plugins e o .htaccess. Isso continua sendo a conferência
 * no ar, depois de subir.
 */
define('ABSPATH', __DIR__);
$ARQ = $argv[1]; $MODO = $argv[2];
$CHAVE = $MODO === 'post' ? $argv[3] : '';
$LANG = $MODO === 'post' ? ($argv[4] ?? 'pt') : ($argv[3] ?? 'pt');
$DADOS = json_decode(file_get_contents($ARQ), true);

class P { public $ID; public $post_excerpt; public $post_content; public $d; }
$POSTS = array();
foreach ($DADOS['posts'] as $i => $d) {
    if ($d['lang'] !== $LANG) continue;
    $p = new P(); $p->ID = $i + 1; $p->post_excerpt = $d['resumo']; $p->post_content = $d['conteudo']; $p->d = $d;
    if (is_array($d['tags'])) $p->d['tagsL'] = $d['tags'];
    else { preg_match_all("/'([^']+)'/", (string) $d['tags'], $m); $p->d['tagsL'] = $m[1]; }
    $POSTS[] = $p;
}
usort($POSTS, function ($a, $b) { return strcmp($b->d['publicado'], $a->d['publicado']); });
$FILA = $MODO === 'post' ? array_values(array_filter($POSTS, function ($p) use ($CHAVE) { return $p->d['chave'] === $CHAVE; })) : $POSTS;
$ATUAL = null;

function ws_lang() { global $LANG; return $LANG; }
function wp_head() { echo '<link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="/tema/style.css">'; }
function wp_footer() {
    global $MODO;
    if ($MODO === 'lista') echo '<script src="/js/blog.js"></script>';
    else { echo '<script src="/js/artigo.js"></script>'; if (ws_pix_dados()) echo '<script src="/js/qrcode.js"></script><script src="/js/pix.js"></script>'; }
}
/* O Pix só existe com a chave configurada; WS_PIX=1 simula a chave. */
function ws_pix_dados() { return getenv('WS_PIX') ? array('chave' => 'teste@exemplo.com', 'nome' => 'WALKSTAMP', 'cidade' => 'SAO PAULO', 'codigo' => '00020126360014BR.GOV.BCB.PIX0114teste@exemplo.com5204000053039865802BR5909WALKSTAMP6009SAO PAULO62070503***6304ABCD') : null; }
function ws_cabecalho() { echo '<header><div class="wrap"><a class="brand" href="/">Walkstamp</a></div></header>'; }
function ws_rodape() { echo '<footer><div class="wrap">rodapé</div></footer>'; }
function is_singular($t = null) { global $MODO; return $MODO === 'post' && ($t === null || $t === 'post'); }
function get_query_var($k) { global $MODO; return $k === 'ws_blog' && $MODO === 'lista'; }
function is_tag() { return false; }
function have_posts() { global $FILA; return count($FILA) > 0; }
function the_post() { global $FILA, $ATUAL; $ATUAL = array_shift($FILA); }
function get_post() { global $ATUAL; return $ATUAL; }
function get_queried_object_id() { global $ATUAL, $FILA; return $ATUAL ? $ATUAL->ID : ($FILA ? $FILA[0]->ID : 0); }
function get_the_title($p = null) { global $ATUAL; $p = $p ?: $ATUAL; return $p->d['titulo']; }
function get_permalink($p) { return '/blog/' . $p->d['slug']; }
function get_the_tags($id) {
    global $POSTS; foreach ($POSTS as $p) if ($p->ID === $id) {
        return array_map(function ($n) { $t = new stdClass(); $t->name = $n; $t->term_id = crc32($n); return $t; }, $p->d['tagsL']);
    } return array();
}
function get_term_link($t) { return '/tag/' . rawurlencode($t->name); }
function get_posts($a) {
    global $POSTS; $fora = $a['post__not_in'] ?? array();
    return array_slice(array_values(array_filter($POSTS, function ($p) use ($fora) { return !in_array($p->ID, $fora, true); })), 0, $a['numberposts'] ?? 5);
}
function get_post_meta($id, $k, $um = false) {
    global $POSTS; foreach ($POSTS as $p) if ($p->ID === $id) {
        if ($k === '_ws_capa') return $p->d['capa'] ?? '';
        if ($k === '_ws_chave') return $p->d['chave'];
        if ($k === '_ws_minutos') return $p->d['minutos'] ?? '';
    } return '';
}
function get_post_field($f, $id) { global $POSTS; foreach ($POSTS as $p) if ($p->ID === $id) return $p->post_content; return ''; }
function get_post_time($f, $g, $p) { return $p->d['publicado']; }
function get_post_modified_time($f, $g, $p) { return $p->d['atualizado']; }
function get_the_content() { global $ATUAL; return $ATUAL->post_content; }
function apply_filters($n, $v) { return $v; }
function wp_json_encode($v, $o = 0) { return json_encode($v, $o); }
function wp_strip_all_tags($s) { return strip_tags($s); }
function sanitize_title($s) { $s = strtolower(iconv('UTF-8', 'ASCII//TRANSLIT', $s)); return trim(preg_replace('/[^a-z0-9]+/', '-', $s), '-'); }
function esc_html($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function esc_attr($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function esc_url($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function home_url($p = '/') { return $p; }
function status_header($c) {}
function ws_txt($k) { global $DADOS, $LANG; return $DADOS['textos'][$LANG][$k] ?? ($DADOS['textos']['pt'][$k] ?? ''); }
function ws_blog_url($L) { return $L === 'en' ? '/en/blog' : '/blog'; }
function ws_capa($p) { return $p->d['capa'] ?? ''; }
function ws_minutos($p) { return (int) ($p->d['minutos'] ?? 1) ?: 1; }
function ws_data($p) { $t = strtotime($p->d['publicado']); return '<time datetime="' . gmdate('c', $t) . '">' . gmdate('d/m/Y', $t) . '</time>'; }
function ws_par($p) { return ''; }
function ws_lang_do_post($p) { return $p->d['lang']; }
function ws_blocos($h) { return $h; }

include __DIR__ . '/../wordpress/tema/index.php';
