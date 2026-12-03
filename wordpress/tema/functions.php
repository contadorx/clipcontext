<?php
/**
 * O tema do Walkstamp (Build 74, DEC-25).
 *
 * O que ele faz, nesta ordem:
 *   1. ao ser ATIVADO, cria as páginas e os posts do `conteudo.json` (só o que
 *      ainda não existe: reativar não apaga nem sobrescreve o que você editou)
 *      e acerta as configurações: links permanentes, página inicial, comentários
 *      fechados, fuso de São Paulo;
 *   2. decide o idioma de cada página: inglês é o que mora embaixo da página
 *      `en` (endereço /en/...) e o post da categoria `en`; o resto é português;
 *   3. mantém os endereços de sempre: /ajuda, /en/help, /blog/slug,
 *      /en/blog/slug, /blog/tag/x, /blog/rss.xml;
 *   4. manda os endereços que saíram do ar (/precos, /conta, /es/..., /de/...,
 *      /fr/...) para a página certa, com 301;
 *   5. escreve o <head> (título, descrição, canônico, idiomas alternativos,
 *      imagem de compartilhamento) e tira o que o WordPress põe por conta
 *      própria e o site não usa (emoji, que buscaria um arquivo fora do site,
 *      geradores, oEmbed).
 *
 * O visual vem do /site.css e do /support.js da raiz, os mesmos da Vercel.
 */
if (!defined('ABSPATH')) exit;

define('WS_DIR', __DIR__);

function ws_dados() {
    static $d = null;
    if ($d === null) {
        $d = json_decode(file_get_contents(WS_DIR . '/conteudo.json'), true);
    }
    return $d;
}

function ws_txt($chave, $lang = null) {
    $lang = $lang ?: ws_lang();
    $t = ws_dados()['textos'];
    return isset($t[$lang][$chave]) ? $t[$lang][$chave] : (isset($t['pt'][$chave]) ? $t['pt'][$chave] : '');
}

/* ---- 1. A ATIVAÇÃO ----------------------------------------------------- */

function ws_achar($tipo, $chave, $lang) {
    $q = get_posts(array(
        'post_type' => $tipo, 'post_status' => 'any', 'numberposts' => 1, 'fields' => 'ids',
        'meta_query' => array(
            array('key' => '_ws_chave', 'value' => $chave),
            array('key' => '_ws_lang', 'value' => $lang),
        ),
    ));
    return $q ? (int) $q[0] : 0;
}

function ws_instalar() {
    $d = ws_dados();
    kses_remove_filters();   // as páginas têm HTML e scripts do site; quem ativa é o administrador

    foreach (array('pt' => 'Português', 'en' => 'English') as $slug => $nome) {
        if (!term_exists($slug, 'category')) wp_insert_term($nome, 'category', array('slug' => $slug));
    }
    $cat = array('pt' => get_term_by('slug', 'pt', 'category')->term_id,
                 'en' => get_term_by('slug', 'en', 'category')->term_id);

    // a home inglesa primeiro: as outras páginas em inglês moram embaixo dela
    $paginas = $d['paginas'];
    usort($paginas, function ($a, $b) { return ($a['pai'] === '' ? 0 : 1) - ($b['pai'] === '' ? 0 : 1); });
    $ids = array();
    foreach ($paginas as $p) {
        $id = ws_achar('page', $p['chave'], $p['lang']);
        if (!$id) {
            $pai = $p['pai'] === 'en' ? ws_achar('page', 'home', 'en') : 0;
            $id = wp_insert_post(wp_slash(array(
                'post_type' => 'page', 'post_status' => 'publish',
                'post_title' => preg_replace('/ — Walkstamp$/u', '', $p['titulo']),
                'post_name' => $p['slug'], 'post_parent' => $pai,
                'post_content' => $p['conteudo'], 'comment_status' => 'closed', 'ping_status' => 'closed',
            )), true);   // wp_slash: o wp_insert_post tira as barras, e o HTML do site tem scripts
            if (is_wp_error($id)) continue;
            update_post_meta($id, '_ws_chave', $p['chave']);
            update_post_meta($id, '_ws_lang', $p['lang']);
            update_post_meta($id, '_ws_titulo', wp_slash($p['titulo']));
            update_post_meta($id, '_ws_desc', wp_slash($p['desc']));
            update_post_meta($id, '_ws_ogdesc', wp_slash($p['ogdesc']));
            update_post_meta($id, '_ws_ogtipo', $p['ogtipo']);
            update_post_meta($id, '_ws_bruto', '1');
            ws_marcar_revisoes($id);
            if ($p['antes'] !== '') update_post_meta($id, '_ws_antes', wp_slash($p['antes']));
        }
        $ids[$p['chave'] . '|' . $p['lang']] = $id;
    }

    foreach ($d['posts'] as $p) {
        if (ws_achar('post', $p['chave'], $p['lang'])) continue;
        $gmt = gmdate('Y-m-d H:i:s', strtotime($p['publicado']));
        $id = wp_insert_post(wp_slash(array(
            'post_type' => 'post', 'post_status' => 'publish',
            'post_title' => $p['titulo'], 'post_name' => $p['slug'], 'post_excerpt' => $p['resumo'],
            'post_content' => $p['conteudo'], 'post_date_gmt' => $gmt,
            'post_date' => get_date_from_gmt($gmt),
            'post_category' => array($cat[$p['lang']]), 'tags_input' => $p['tags'],
            'comment_status' => 'closed', 'ping_status' => 'closed',
        )), true);
        if (is_wp_error($id)) continue;
        update_post_meta($id, '_ws_chave', $p['chave']);
        update_post_meta($id, '_ws_lang', $p['lang']);
        update_post_meta($id, '_ws_capa', $p['capa']);
        update_post_meta($id, '_ws_minutos', (int) $p['minutos']);
        update_post_meta($id, '_ws_atualizado', $p['atualizado']);
        ws_marcar_revisoes($id);
    }
    kses_init_filters();

    update_option('permalink_structure', '/blog/%postname%');
    update_option('tag_base', 'blog/tag');
    update_option('category_base', 'blog/idioma');
    update_option('show_on_front', 'page');
    if (!empty($ids['home|pt'])) update_option('page_on_front', $ids['home|pt']);
    update_option('page_for_posts', 0);
    update_option('blogname', 'Walkstamp');
    update_option('default_comment_status', 'closed');
    update_option('default_ping_status', 'closed');
    update_option('timezone_string', 'America/Sao_Paulo');
    update_option('posts_per_page', 50);
    update_option('blog_public', 1);
    update_option('ws_versao', $d['versao']);

    // o "Olá, mundo!" e a "Página de exemplo" da instalação vão para a lixeira
    foreach (array('ola-mundo', 'hello-world') as $s) {
        $p = get_page_by_path($s, OBJECT, 'post');
        if ($p && !get_post_meta($p->ID, '_ws_chave', true)) wp_trash_post($p->ID);
    }
    foreach (array('pagina-exemplo', 'sample-page') as $s) {
        $p = get_page_by_path($s, OBJECT, 'page');
        if ($p && !get_post_meta($p->ID, '_ws_chave', true)) wp_trash_post($p->ID);
    }
    ws_regras();
    flush_rewrite_rules();
}
add_action('after_switch_theme', 'ws_instalar');

/* ---- 1b. ATUALIZAR O QUE VEIO DO SITE, SEM TOCAR NO QUE VOCÊ EDITOU --------
 *
 * O tema novo traz o conteúdo corrigido (um texto do blog com itálico, uma
 * página legal revista). Reativar só criava o que faltava, então a correção
 * nunca chegava a um site já publicado. Agora, quando a versão do conteúdo
 * muda, cada página e post importado é reescrito, MAS SÓ SE NINGUÉM O EDITOU:
 * o WordPress guarda uma revisão a cada vez que alguém salva, e o tema anota
 * quantas havia quando ele mesmo escreveu. Revisão a mais é edição sua, e a
 * edição vence. */
function ws_intocado($id) {
    // sem revisões ligadas não há como saber o que foi editado: na dúvida, não reescreve
    if (!wp_revisions_enabled(get_post($id))) return false;
    $rev = count(wp_get_post_revisions($id, array('fields' => 'ids')));
    $base = get_post_meta($id, '_ws_revisoes', true);
    return $rev <= ($base === '' ? 1 : (int) $base);
}

function ws_marcar_revisoes($id) {
    update_post_meta($id, '_ws_revisoes', count(wp_get_post_revisions($id, array('fields' => 'ids'))));
}

function ws_sincronizar($forcar = array()) {
    $d = ws_dados();
    if (!$forcar && get_option('ws_versao') === $d['versao']) return;
    $forcarPag = in_array('paginas', (array) $forcar, true);
    $forcarPost = in_array('posts', (array) $forcar, true);
    $n = 0;
    kses_remove_filters();
    foreach ($d['paginas'] as $p) {
        $id = ws_achar('page', $p['chave'], $p['lang']);
        if (!$id || (!$forcarPag && !ws_intocado($id))) continue;
        $n++;
        wp_update_post(wp_slash(array('ID' => $id, 'post_content' => $p['conteudo'])));
        update_post_meta($id, '_ws_titulo', wp_slash($p['titulo']));
        update_post_meta($id, '_ws_desc', wp_slash($p['desc']));
        update_post_meta($id, '_ws_ogdesc', wp_slash($p['ogdesc']));
        if ($p['antes'] !== '') update_post_meta($id, '_ws_antes', wp_slash($p['antes']));
        ws_marcar_revisoes($id);
    }
    foreach ($d['posts'] as $p) {
        $id = ws_achar('post', $p['chave'], $p['lang']);
        if (!$id || (!$forcarPost && !ws_intocado($id))) continue;
        $n++;
        wp_update_post(wp_slash(array('ID' => $id, 'post_content' => $p['conteudo'],
                                      'post_title' => $p['titulo'], 'post_excerpt' => $p['resumo'])));
        update_post_meta($id, '_ws_minutos', (int) $p['minutos']);
        ws_marcar_revisoes($id);
    }
    kses_init_filters();
    ws_instalar();   // cria o que faltar e grava a versão nova
    return $n;
}
add_action('admin_init', function () { ws_sincronizar(); });

/* ---- FORÇAR A ATUALIZAÇÃO (Ferramentas → Walkstamp) ----
 * A sincronização automática só reescreve o que ninguém editou, e para saber
 * disso ela depende do histórico de revisões. Com as revisões desligadas na
 * hospedagem, ou com uma página editada sem querer, a página fica velha. Aqui
 * quem administra manda reescrever as páginas (e, se quiser, os posts) que
 * vieram do tema. Artigos escritos no próprio WordPress não são tocados. */
add_action('admin_menu', function () {
    add_management_page('Walkstamp', 'Walkstamp', 'manage_options', 'ws-atualizar', 'ws_tela_atualizar');
});
function ws_tela_atualizar() {
    if (!current_user_can('manage_options')) return;
    $msg = '';
    if (isset($_POST['ws_forcar']) && check_admin_referer('ws_forcar')) {
        $o = array();
        if (!empty($_POST['ws_pag'])) $o[] = 'paginas';
        if (!empty($_POST['ws_post'])) $o[] = 'posts';
        if ($o) { $n = ws_sincronizar($o); $msg = sprintf('%d itens reescritos a partir do tema.', (int) $n); }
    }
    $d = ws_dados();
    echo '<div class="wrap"><h1>Walkstamp</h1>';
    if ($msg) echo '<div class="notice notice-success"><p>' . esc_html($msg) . '</p></div>';
    echo '<p>Conteúdo do tema: <b>' . esc_html($d['versao']) . '</b> · instalado: <b>' . esc_html((string) get_option('ws_versao')) . '</b> · revisões ' .
         (wp_revisions_enabled(get_post(get_option('page_on_front'))) ? 'ligadas' : '<b>desligadas</b> (por isso a atualização automática não reescreve nada)') . '.</p>';
    echo '<form method="post">';
    wp_nonce_field('ws_forcar');
    echo '<p><label><input type="checkbox" name="ws_pag" value="1" checked> Reescrever as páginas do site (home, ajuda, casos, apoiar…)</label><br>';
    echo '<label><input type="checkbox" name="ws_post" value="1"> Reescrever também os artigos que vieram do site (os que você escreveu no WordPress não são tocados)</label></p>';
    echo '<p><b>Atenção:</b> uma edição feita no painel nessas páginas é substituída pelo conteúdo do tema.</p>';
    echo '<p><button class="button button-primary" name="ws_forcar" value="1">Atualizar agora</button></p></form></div>';
}

/* ---- 2. O IDIOMA ------------------------------------------------------- */

function ws_lang_do_post($post) {
    if (!$post) return 'pt';
    $l = get_post_meta($post->ID, '_ws_lang', true);
    if ($l === 'pt' || $l === 'en') return $l;
    if ($post->post_type === 'post') return has_category('en', $post) ? 'en' : 'pt';
    $anc = get_post_ancestors($post);
    $topo = get_post($anc ? end($anc) : $post->ID);
    return ($topo && $topo->post_name === 'en') ? 'en' : 'pt';
}

function ws_lang() {
    $q = get_query_var('ws_lang');
    if ($q === 'pt' || $q === 'en') return $q;
    if (is_singular()) return ws_lang_do_post(get_queried_object());
    if (is_404() && strpos($_SERVER['REQUEST_URI'] ?? '', '/en/') === 0) return 'en';
    return 'pt';
}

/* ---- 3. OS ENDEREÇOS --------------------------------------------------- */

add_filter('query_vars', function ($v) { $v[] = 'ws_lang'; $v[] = 'ws_blog'; return $v; });

function ws_regras() {
    add_rewrite_rule('^blog/?$', 'index.php?ws_blog=1&ws_lang=pt', 'top');
    add_rewrite_rule('^blog/page/([0-9]+)/?$', 'index.php?ws_blog=1&ws_lang=pt&paged=$matches[1]', 'top');
    add_rewrite_rule('^en/blog/?$', 'index.php?ws_blog=1&ws_lang=en', 'top');
    add_rewrite_rule('^en/blog/page/([0-9]+)/?$', 'index.php?ws_blog=1&ws_lang=en&paged=$matches[1]', 'top');
    add_rewrite_rule('^blog/rss\.xml$', 'index.php?feed=rss2&ws_lang=pt', 'top');
    add_rewrite_rule('^en/blog/rss\.xml$', 'index.php?feed=rss2&ws_lang=en', 'top');
    add_rewrite_rule('^blog/tag/([^/]+)/?$', 'index.php?tag=$matches[1]&ws_lang=pt', 'top');
    add_rewrite_rule('^en/blog/tag/([^/]+)/?$', 'index.php?tag=$matches[1]&ws_lang=en', 'top');
    add_rewrite_rule('^en/blog/([^/]+)/?$', 'index.php?name=$matches[1]', 'top');
}
add_action('init', 'ws_regras');

// o post em inglês mora em /en/blog/slug
add_filter('post_link', function ($url, $post) {
    if ($post->post_type === 'post' && ws_lang_do_post($post) === 'en') {
        return home_url('/en/blog/' . $post->post_name);
    }
    return $url;
}, 10, 2);

// a etiqueta segue o idioma da página em que aparece
add_filter('term_link', function ($url, $term, $tax) {
    if ($tax === 'post_tag' && !is_admin() && did_action('wp') && ws_lang() === 'en') {
        return home_url('/en/blog/tag/' . $term->slug);
    }
    return $url;
}, 10, 3);

// o blog, as etiquetas e o RSS mostram só os posts do idioma
add_action('pre_get_posts', function ($q) {
    if (is_admin() || !$q->is_main_query()) return;
    $l = $q->get('ws_lang');
    /* Inglês é o post da categoria `en`; português é TODO o resto. Antes o
       português era "categoria pt", e um artigo escrito direto no WordPress
       nasce em "Sem categoria": ele existia no painel e não aparecia no blog. */
    if (($q->get('ws_blog') || $q->is_tag() || $q->is_feed()) && ($l === 'pt' || $l === 'en' || ($q->is_feed() && !$l))) {
        $q->set('post_type', 'post');
        $en = get_term_by('slug', 'en', 'category');
        if ($l === 'en') {
            $q->set('category_name', 'en');
        } elseif ($en) {
            $q->set('category__not_in', array((int) $en->term_id));
        }
    }
});

// o canônico do WordPress não pode "corrigir" o /en/blog/slug de volta
add_filter('redirect_canonical', function ($novo, $pedido) {
    if (get_query_var('ws_blog') || get_query_var('ws_lang')) return false;
    return $novo;
}, 10, 2);

function ws_par($post) {
    $chave = get_post_meta($post->ID, '_ws_chave', true);
    if (!$chave) return '';
    $outro = ws_lang_do_post($post) === 'en' ? 'pt' : 'en';
    $id = ws_achar($post->post_type, $chave, $outro);
    return $id && get_post_status($id) === 'publish' ? get_permalink($id) : '';
}

/* ---- 4. OS ENDEREÇOS QUE SAÍRAM DO AR --------------------------------- */

add_action('template_redirect', function () {
    $caminho = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
    $caminho = rtrim($caminho, '/');
    if ($caminho === '') return;
    $d = ws_dados();
    if (isset($d['redirecionar'][$caminho])) {
        wp_redirect(home_url($d['redirecionar'][$caminho]), 301);
        exit;
    }
    if (!is_404()) return;
    foreach ($d['prefixos'] as $par) {
        if (strpos($caminho . '/', $par[0]) === 0) {
            wp_redirect(home_url($par[1]), 301);
            exit;
        }
    }
}, 1);

// o que o site não tem: arquivo por data, por autor, por categoria e a busca
add_action('template_redirect', function () {
    if (is_author() || is_date() || is_category() || is_search()) {
        wp_redirect(home_url(ws_lang() === 'en' ? '/en/blog' : '/blog'), 301);
        exit;
    }
}, 5);

/* ---- 5. O <head> E O QUE SAI DELE -------------------------------------- */

remove_action('wp_head', 'print_emoji_detection_script', 7);
remove_action('wp_print_styles', 'print_emoji_styles');
remove_action('admin_print_scripts', 'print_emoji_detection_script');
remove_action('admin_print_styles', 'print_emoji_styles');
add_filter('emoji_svg_url', '__return_false');
remove_action('wp_head', 'wp_generator');
remove_action('wp_head', 'rsd_link');
remove_action('wp_head', 'wlwmanifest_link');
remove_action('wp_head', 'wp_shortlink_wp_head');
remove_action('wp_head', 'rest_output_link_wp_head');
remove_action('wp_head', 'wp_oembed_add_discovery_links');
remove_action('wp_head', 'feed_links', 2);
remove_action('wp_head', 'feed_links_extra', 3);
remove_action('wp_head', 'rel_canonical');
remove_action('wp_head', '_wp_render_title_tag', 1);
add_filter('xmlrpc_enabled', '__return_false');

// o nome de login do administrador não aparece no mapa do site nem na API pública
add_filter('wp_sitemaps_add_provider', function ($p, $nome) { return $nome === 'users' ? false : $p; }, 10, 2);
add_filter('wp_sitemaps_taxonomies', function ($t) { unset($t['category']); return $t; });
add_filter('rest_endpoints', function ($e) {
    if (!is_user_logged_in()) {
        unset($e['/wp/v2/users'], $e['/wp/v2/users/(?P<id>[\d]+)']);
    }
    return $e;
});
add_filter('comments_open', '__return_false');
add_filter('pings_open', '__return_false');

add_action('wp_enqueue_scripts', function () {
    // os estilos de bloco só servem a post escrito no editor; as páginas são HTML do site
    if (!is_singular('post')) {
        wp_dequeue_style('wp-block-library');
        wp_dequeue_style('global-styles');
    }
    wp_dequeue_style('classic-theme-styles');
}, 100);

add_action('send_headers', function () {
    if (is_admin()) return;
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('X-Frame-Options: SAMEORIGIN');   // SAMEORIGIN, e não DENY: o personalizador do WordPress usa iframe
    header('Strict-Transport-Security: max-age=63072000; includeSubDomains; preload');
    header('Permissions-Policy: geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()');
});

function ws_e($s) { return esc_attr($s); }

function ws_cabeca() {
    $L = ws_lang();
    $titulo = ''; $desc = ''; $ogdesc = ''; $tipo = 'website'; $canon = ''; $alt = array();
    if (is_singular()) {
        $p = get_queried_object();
        $canon = get_permalink($p);
        $par = ws_par($p);
        $alt[$L] = $canon;
        if ($par) $alt[$L === 'en' ? 'pt' : 'en'] = $par;
        if ($p->post_type === 'page') {
            $titulo = get_post_meta($p->ID, '_ws_titulo', true) ?: (get_the_title($p) . ' — Walkstamp');
            $desc = get_post_meta($p->ID, '_ws_desc', true) ?: wp_trim_words(wp_strip_all_tags($p->post_content), 30);
            $ogdesc = get_post_meta($p->ID, '_ws_ogdesc', true) ?: $desc;
            $tipo = get_post_meta($p->ID, '_ws_ogtipo', true) ?: 'article';
            if (is_front_page() || get_post_meta($p->ID, '_ws_chave', true) === 'home') {
                $canon = $L === 'en' ? home_url('/en') : home_url('/');
                $alt = array('pt' => home_url('/'), 'en' => home_url('/en'));
            }
        } else {
            $titulo = get_the_title($p) . ' — Walkstamp';
            $desc = $ogdesc = $p->post_excerpt ?: wp_trim_words(wp_strip_all_tags($p->post_content), 30);
            $tipo = 'article';
        }
    } elseif (get_query_var('ws_blog')) {
        $titulo = ws_txt('blogTitulo'); $desc = $ogdesc = ws_txt('blogDesc');
        $canon = home_url($L === 'en' ? '/en/blog' : '/blog');
        $alt = array('pt' => home_url('/blog'), 'en' => home_url('/en/blog'));
    } elseif (is_tag()) {
        $t = get_queried_object();
        $titulo = sprintf(ws_txt('tagTitulo'), $t->name) . ' — Walkstamp';
        $desc = $ogdesc = ws_txt('blogDesc');
        $canon = get_term_link($t);
    } else {
        $titulo = '404 — Walkstamp';
    }
    echo '<title>' . esc_html($titulo) . "</title>\n";
    if ($desc) echo '<meta name="description" content="' . ws_e($desc) . "\">\n";
    if ($canon) echo '<link rel="canonical" href="' . esc_url($canon) . "\">\n";
    foreach ($alt as $l => $u) {
        echo '<link rel="alternate" hreflang="' . ($l === 'pt' ? 'pt-BR' : 'en') . '" href="' . esc_url($u) . "\">\n";
    }
    if (isset($alt['en'])) echo '<link rel="alternate" hreflang="x-default" href="' . esc_url($alt['en']) . "\">\n";
    if (get_query_var('ws_blog') || is_singular('post') || is_tag()) {
        echo '<link rel="alternate" type="application/rss+xml" href="' .
             esc_url(home_url($L === 'en' ? '/en/blog/rss.xml' : '/blog/rss.xml')) . "\">\n";
    }
    if ($canon) {
        $img = home_url('/og/og.' . $L . '.png');
        if (is_singular('post')) {
            $capa = get_post_meta(get_queried_object_id(), '_ws_capa', true);
            if ($capa) $img = home_url($capa);
            elseif (has_post_thumbnail()) $img = get_the_post_thumbnail_url(null, 'large');
        }
        echo '<meta property="og:title" content="' . ws_e(preg_replace('/ — Walkstamp$/u', '', $titulo)) . "\">\n";
        echo '<meta property="og:description" content="' . ws_e($ogdesc) . "\">\n";
        echo '<meta property="og:url" content="' . esc_url($canon) . "\">\n";
        echo '<meta property="og:site_name" content="Walkstamp">' . "\n";
        echo '<meta property="og:locale" content="' . $L . "\">\n";
        echo '<meta property="og:type" content="' . ws_e($tipo) . "\">\n";
        echo '<meta property="og:image" content="' . esc_url($img) . "\">\n";
        echo '<meta name="twitter:card" content="summary_large_image">' . "\n";
    }
    echo '<link rel="icon" href="/favicon.ico?v=3" sizes="any">' . "\n";
    echo '<link rel="icon" href="/favicon.svg" type="image/svg+xml">' . "\n";
    echo '<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3">' . "\n";
    // a versão no endereço: um envio novo do site.css não fica preso em cache
    $at = isset(ws_dados()['ativos']['css']) ? ws_dados()['ativos']['css'] : '';
    echo '<link rel="stylesheet" href="/site.css' . ($at ? '?v=' . esc_attr($at) : '') . '">' . "\n";
}
add_action('wp_head', 'ws_cabeca', 1);

/* ---- A MOLDURA ---------------------------------------------------------- */

function ws_troca() {
    $L = ws_lang();
    $pt = home_url('/'); $en = home_url('/en');
    if (is_singular()) {
        $p = get_queried_object();
        $par = ws_par($p);
        if (get_post_meta($p->ID, '_ws_chave', true) !== 'home') {
            if ($L === 'pt') { $pt = get_permalink($p); if ($par) $en = $par; }
            else { $en = get_permalink($p); if ($par) $pt = $par; }
        }
    } elseif (get_query_var('ws_blog') || is_tag()) {
        $pt = home_url('/blog'); $en = home_url('/en/blog');
    }
    $forte = 'color:var(--ink);font-weight:600';
    return '<span style="display:inline-flex;gap:9px;border-left:1px solid var(--line);padding-left:12px">' .
        '<a href="' . esc_url($pt) . '"' . ($L === 'pt' ? ' style="' . $forte . '"' : '') . '>PT</a>' .
        '<a href="' . esc_url($en) . '"' . ($L === 'en' ? ' style="' . $forte . '"' : '') . '>EN</a></span>';
}

function ws_cabecalho() {
    $L = ws_lang();
    $m = ws_dados()['moldura'][$L];
    echo str_replace('<!--WS_TROCA-->', ws_troca(), $m['cabecalho']);
}

function ws_rodape() {
    echo ws_dados()['moldura'][ws_lang()]['rodape'];
}

/* ---- O BLOG ------------------------------------------------------------- */

function ws_data($post) {
    $t = strtotime($post->post_date_gmt . ' UTC');
    $mes = array(
        'pt' => array('janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto',
                      'setembro', 'outubro', 'novembro', 'dezembro'),
        'en' => array('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
                      'September', 'October', 'November', 'December'),
    );
    $L = ws_lang_do_post($post);
    $m = $mes[$L][(int) gmdate('n', $t) - 1];
    $txt = $L === 'en' ? $m . ' ' . gmdate('j', $t) . ', ' . gmdate('Y', $t)
                       : gmdate('j', $t) . ' de ' . $m . ' de ' . gmdate('Y', $t);
    return '<time datetime="' . esc_attr(gmdate('c', $t)) . '">' . esc_html($txt) . '</time>';
}

function ws_capa($post) {
    $c = get_post_meta($post->ID, '_ws_capa', true);
    if ($c) return $c;
    return has_post_thumbnail($post) ? get_the_post_thumbnail_url($post, 'large') : '';
}

function ws_minutos($post) {
    $m = (int) get_post_meta($post->ID, '_ws_minutos', true);
    if ($m) return $m;
    $palavras = preg_split('/\s+/u', trim(wp_strip_all_tags($post->post_content)), -1, PREG_SPLIT_NO_EMPTY);
    return max(1, (int) round(count($palavras) / 200));
}

function ws_blog_url($L) { return home_url($L === 'en' ? '/en/blog' : '/blog'); }

/* ---- APOIAR O PROJETO: O PIX (Build 91) ----
 *
 * A chave mora nas configurações do tema (Aparência → Personalizar → Apoio
 * (Pix)), e não no código nem no conteudo.json: quem publica preenche, e trocar
 * de chave não pede tema novo. Com a chave vazia, a página "Apoiar" mostra a
 * frase que veio do site e nada mais.
 *
 * O código "copia e cola" é o BR Code estático do Banco Central (EMV): conta
 * Pix no campo 26, moeda 986, país BR, nome (até 25) e cidade (até 15) sem
 * acento, identificador "***" e o CRC16-CCITT no fim. O QR é desenhado no
 * navegador de quem visita, a partir desse mesmo texto (js/pix.js). */
add_action('customize_register', function ($wpc) {
    $wpc->add_section('ws_pix', array(
        'title' => 'Apoio (Pix)', 'priority' => 160,
        'description' => 'A chave aparece na página "Apoiar o projeto", com o Pix copia e cola e o QR Code. Deixe em branco para não mostrar.',
    ));
    $campos = array(
        'ws_pix_chave'  => array('Chave Pix (e-mail, telefone com +55, CPF/CNPJ ou chave aleatória)', 77),
        'ws_pix_nome'   => array('Nome de quem recebe (até 25 letras)', 25),
        'ws_pix_cidade' => array('Cidade de quem recebe (até 15 letras)', 15),
    );
    foreach ($campos as $id => $c) {
        $max = $c[1];
        $wpc->add_setting($id, array(
            'type' => 'option', 'capability' => 'manage_options', 'default' => '',
            'sanitize_callback' => function ($v) use ($max) { return mb_substr(trim(sanitize_text_field($v)), 0, $max); },
        ));
        $wpc->add_control($id, array('label' => $c[0], 'section' => 'ws_pix', 'type' => 'text'));
    }
});

function ws_pix_ascii($s, $max) {
    $s = preg_replace('/[^A-Za-z0-9 .\-]/', '', remove_accents((string) $s));
    return rtrim(strtoupper(substr(trim(preg_replace('/\s+/', ' ', $s)), 0, $max)));
}
function ws_emv($id, $v) { return $id . str_pad((string) strlen($v), 2, '0', STR_PAD_LEFT) . $v; }
function ws_crc16($s) {
    $crc = 0xFFFF;
    for ($i = 0, $n = strlen($s); $i < $n; $i++) {
        $crc ^= ord($s[$i]) << 8;
        for ($b = 0; $b < 8; $b++) {
            $crc = ($crc & 0x8000) ? (($crc << 1) ^ 0x1021) : ($crc << 1);
            $crc &= 0xFFFF;
        }
    }
    return strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
}
function ws_pix_chave_normal($k) {
    $k = trim((string) $k);
    if (preg_match('/^[\d.\-\/ ]+$/', $k)) return preg_replace('/\D/', '', $k);   // CPF ou CNPJ com pontuação
    if (strpos($k, '@') !== false) return strtolower($k);
    return preg_replace('/\s+/', '', $k);
}
function ws_pix_payload($chave, $nome, $cidade) {
    $conta = ws_emv('00', 'br.gov.bcb.pix') . ws_emv('01', $chave);
    $p = ws_emv('00', '01') . ws_emv('26', $conta) . ws_emv('52', '0000') . ws_emv('53', '986')
       . ws_emv('58', 'BR') . ws_emv('59', $nome) . ws_emv('60', $cidade) . ws_emv('62', ws_emv('05', '***')) . '6304';
    return $p . ws_crc16($p);
}
function ws_pix_dados() {
    $chave = ws_pix_chave_normal(get_option('ws_pix_chave', ''));
    if ($chave === '') return null;
    $nome = ws_pix_ascii(get_option('ws_pix_nome', ''), 25) ?: 'WALKSTAMP';
    $cidade = ws_pix_ascii(get_option('ws_pix_cidade', ''), 15) ?: 'SAO PAULO';
    return array('chave' => $chave, 'nome' => $nome, 'cidade' => $cidade, 'codigo' => ws_pix_payload($chave, $nome, $cidade));
}
/* Troca o bloco `<div class="pixCx" data-ws-pix>…</div>` da página pelo Pix. */
function ws_pix_bloco($html) {
    if (strpos($html, 'data-ws-pix') === false) return $html;
    $d = ws_pix_dados();
    if (!$d) return $html;
    $en = ws_lang() === 'en';
    $r = $en ? array('Pix key', 'Recipient', 'Pix copy and paste code', 'Copy the code', 'Copied.', 'Pix QR code')
             : array('Chave Pix', 'Recebedor', 'Pix copia e cola', 'Copiar o código', 'Copiado.', 'QR Code do Pix');
    $bloco = '<div class="pixCx" data-pix="' . esc_attr($d['codigo']) . '"><div>'
        . '<dl><dt>' . $r[0] . '</dt><dd>' . esc_html($d['chave']) . '</dd>'
        . '<dt>' . $r[1] . '</dt><dd>' . esc_html($d['nome']) . '</dd></dl>'
        . '<label class="status" for="pixCola">' . $r[2] . '</label>'
        . '<textarea id="pixCola" class="pixCola" rows="3" readonly>' . esc_textarea($d['codigo']) . '</textarea>'
        . '<button type="button" class="pixCopiar" data-ok="' . esc_attr($r[4]) . '">' . $r[3] . '</button> '
        . '<span class="pixMsg status" role="status"></span></div>'
        . '<div class="pixQr" role="img" aria-label="' . esc_attr($r[5]) . '"></div></div>';
    return preg_replace('#<div class="pixCx" data-ws-pix>.*?</div>#s', $bloco, $html, 1);
}
add_action('wp_enqueue_scripts', function () {
    if (!is_singular('page')) return;
    $c = (string) get_post_field('post_content', get_queried_object_id());
    if (strpos($c, 'data-ws-pix') === false || !ws_pix_dados()) return;
    $v = wp_get_theme()->get('Version');
    wp_enqueue_script('ws-qrcode', get_template_directory_uri() . '/js/qrcode.js', array(), $v, true);
    wp_enqueue_script('ws-pix', get_template_directory_uri() . '/js/pix.js', array('ws-qrcode'), $v, true);
});

/* B114: no artigo, o QR do Pix da faixa do fim e o índice da lateral. */
add_action('wp_enqueue_scripts', function () {
    if (!is_singular('post')) return;
    $v = wp_get_theme()->get('Version');
    wp_enqueue_script('ws-artigo', get_template_directory_uri() . '/js/artigo.js', array(), $v, true);
    if (!ws_pix_dados()) return;
    wp_enqueue_script('ws-qrcode', get_template_directory_uri() . '/js/qrcode.js', array(), $v, true);
    wp_enqueue_script('ws-pix', get_template_directory_uri() . '/js/pix.js', array('ws-qrcode'), $v, true);
});

/* A lista de guias e artigos filtra no navegador (Build 93). */
add_action('wp_enqueue_scripts', function () {
    if (!get_query_var('ws_blog')) return;
    wp_enqueue_script('ws-blog', get_template_directory_uri() . '/js/blog.js', array(), wp_get_theme()->get('Version'), true);
});

/* ---- OS ÚLTIMOS GUIAS NA HOME (Build 98) ----
 * A home vem do site com os três guias mais recentes do dia do build. Aqui a
 * lista é trocada pelos três mais recentes do WordPress, no idioma da página:
 * um artigo escrito no painel aparece na home sem tema novo. */
function ws_ultimos_bloco($html) {
    if (strpos($html, 'data-ws-ultimos') === false) return $html;
    $L = ws_lang();
    $q = get_posts(array('numberposts' => 12, 'post_status' => 'publish'));
    $q = array_slice(array_values(array_filter($q, function ($p) use ($L) { return ws_lang_do_post($p) === $L; })), 0, 3);
    if (!$q) return $html;
    $li = '';
    foreach ($q as $p) {
        /* B112: o mesmo cartão do site, com a capa do post. */
        $capa = ws_capa($p);
        $li .= '<a class="guiaCard" href="' . esc_url(get_permalink($p)) . '"><span class="guiaCapa">' .
               ($capa ? '<img src="' . esc_url($capa) . '" alt="" loading="lazy">' : '') . '</span><span class="guiaTx"><b>' .
               esc_html(get_the_title($p)) . '</b><em>' . ws_minutos($p) . ' min</em></span></a>';
    }
    return preg_replace('#(<div class="guiaCards" data-ws-ultimos>).*?(</div>)#s', '$1' . str_replace('$', '\$', $li) . '$2', $html, 1);
}
/* Os blocos que o tema completa nas páginas vindas do site. */
/* ---- B131/B132: O PIX À MÃO, SEM NAVEGAR ATÉ "APOIAR" ----
 * A faixa de apoio da home (`<div class="apoioFaixa apoioHome">`) traz dois
 * marcadores: `data-ws-pixmini` (vira o QR com a legenda) e `data-ws-pixcopia`
 * (vira o botão "Pix copia e cola", ao lado de "Apoiar com Pix"). A própria
 * faixa ganha o `data-pix`, e o js/pix.js cuida do resto. Sem chave
 * configurada, os marcadores somem e a faixa fica como era. O visual mora no
 * /site.css da raiz — o style.css do tema não é carregado nas páginas. */
function ws_pixmini_bloco($html) {
    if (strpos($html, 'data-ws-pixmini') === false && strpos($html, 'data-ws-pixcopia') === false) return $html;
    $d = ws_pix_dados();
    $en = ws_lang() === 'en';
    $qr = $copia = '';
    if ($d) {
        $html = str_replace('<div class="apoioFaixa apoioHome">', '<div class="apoioFaixa apoioHome" data-pix="' . esc_attr($d['codigo']) . '">', $html);
        $qr = '<div class="pixMini"><div class="pixQr" role="img" aria-label="' . esc_attr($en ? 'Pix QR code' : 'QR Code do Pix') . '"></div>'
            . '<span class="pixLeg">' . esc_html($en ? 'Point your bank app camera' : 'Aponte a câmera do app do banco') . '</span></div>';
        $copia = '<button type="button" class="pixCopiar" data-ok="' . esc_attr($en ? 'Copied — paste it in your bank app.' : 'Copiado — cole no app do banco.') . '">'
            . esc_html($en ? 'Pix copy and paste' : 'Pix copia e cola') . '</button><span class="pixMsg" role="status"></span>';
    }
    $html = str_replace('<div class="pixMini" data-ws-pixmini></div>', $qr, $html);
    return str_replace('<span class="pixCopiaSlot" data-ws-pixcopia></span>', $copia, $html);
}
/* O app (em /app/, o mesmo domínio) busca o Pix aqui. É o mesmo dado que a
 * página Apoiar já mostra a qualquer visitante: nada de privado sai daqui. */
add_action('rest_api_init', function () {
    register_rest_route('walkstamp/v1', '/pix', array(
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => function () {
            $d = ws_pix_dados();
            if (!$d) return new WP_REST_Response(array('ok' => false), 404);
            return array('ok' => true, 'codigo' => $d['codigo'], 'chave' => $d['chave'], 'nome' => $d['nome'],
                         'qrjs' => get_template_directory_uri() . '/js/qrcode.js?ver=' . rawurlencode(wp_get_theme()->get('Version')),
                         'apoiar' => home_url(ws_lang() === 'en' ? '/en/support' : '/apoiar'));
        },
    ));
});
/* E o QR na home, quando há chave. */
add_action('wp_enqueue_scripts', function () {
    if (!is_front_page() || !ws_pix_dados()) return;
    $v = wp_get_theme()->get('Version');
    wp_enqueue_script('ws-qrcode', get_template_directory_uri() . '/js/qrcode.js', array(), $v, true);
    wp_enqueue_script('ws-pix', get_template_directory_uri() . '/js/pix.js', array('ws-qrcode'), $v, true);
});
function ws_blocos($html) { return ws_ultimos_bloco(ws_pixmini_bloco(ws_pix_bloco($html))); }
