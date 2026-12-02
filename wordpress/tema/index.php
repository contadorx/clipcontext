<?php
/**
 * O único modelo do tema: a moldura do site (cabeçalho e rodapé de
 * `conteudo.json`) e, no meio, a página, o post, a lista do blog, a etiqueta
 * ou o 404 — com a mesma marcação que o Next escrevia, para o /site.css valer
 * igual.
 */
if (!defined('ABSPATH')) exit;
$L = ws_lang();
?><!DOCTYPE html>
<html lang="<?php echo $L === 'en' ? 'en' : 'pt-BR'; ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
</head>
<body>
<?php
if (function_exists('wp_body_open')) wp_body_open();

if (is_singular()) {
    $antes = get_post_meta(get_queried_object_id(), '_ws_antes', true);
    if ($antes) echo $antes;
}
ws_cabecalho();

if (is_singular('page')) {
    // ---- a página -------------------------------------------------------
    while (have_posts()) {
        the_post();
        if (get_post_meta(get_the_ID(), '_ws_bruto', true)) {
            // as páginas vindas do site são HTML pronto: sem os filtros do editor
            echo "\n" . ws_pix_bloco(get_post_field('post_content', get_the_ID())) . "\n";   // B91: o Pix da página Apoiar
        } else {
            echo '<main id="conteudo" tabindex="-1"><section style="padding-top:40px"><div class="wrap">';
            echo '<h1>' . esc_html(get_the_title()) . '</h1>';
            the_content();
            echo '</div></section></main>';
        }
    }

} elseif (is_singular('post')) {
    // ---- o post ---------------------------------------------------------
    while (have_posts()) {
        the_post();
        $p = get_post();
        $url = get_permalink($p);
        $capa = ws_capa($p);
        $tags = get_the_tags($p->ID) ?: array();
        $par = ws_par($p);
        echo '<main id="conteudo" tabindex="-1"><section style="padding-top:40px">';
        $ld = array(
            '@context' => 'https://schema.org', '@type' => 'Article',
            'headline' => get_the_title(), 'description' => $p->post_excerpt, 'inLanguage' => $L,
            'datePublished' => get_post_time('c', true, $p), 'dateModified' => get_post_modified_time('c', true, $p),
            'mainEntityOfPage' => array('@type' => 'WebPage', '@id' => $url),
            'publisher' => array('@type' => 'Organization', 'name' => 'Walkstamp', 'url' => home_url('/'),
                                 'logo' => array('@type' => 'ImageObject', 'url' => home_url('/logo.svg'))),
        );
        if ($capa) $ld['image'] = array(strpos($capa, 'http') === 0 ? $capa : home_url($capa));
        echo '<script type="application/ld+json">' . wp_json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . '</script>';
        echo '<div class="wrap" style="max-width:760px">';
        echo '<p class="small"><a href="' . esc_url(ws_blog_url($L)) . '">← ' . esc_html(ws_txt('todas')) . '</a></p>';
        echo '<article class="post"><h1>' . esc_html(get_the_title()) . '</h1>';
        echo '<p class="small muted">' . ws_data($p) . ' · ' . ws_minutos($p) . ' ' . esc_html(ws_txt('leitura')) . '</p>';
        if ($tags) {
            echo '<p class="small muted postTags">';
            foreach ($tags as $t) {
                echo '<a href="' . esc_url(get_term_link($t)) . '" class="tagChip">' . esc_html($t->name) . '</a>';
            }
            echo '</p>';
        }
        if ($p->post_excerpt) echo '<p class="lead">' . esc_html($p->post_excerpt) . '</p>';
        if ($capa) echo '<img class="postCapa" src="' . esc_url($capa) . '" alt="">';
        echo '<div class="postCorpo">';
        if (get_post_meta($p->ID, '_ws_chave', true)) {
            echo get_post_field('post_content', $p->ID);   // os posts vindos do site já são HTML pronto
        } else {
            the_content();
        }
        echo '</div></article>';
        echo strtr(ws_txt('partilhar'), array(
            '%URLENC%' => rawurlencode($url), '%URL%' => esc_url($url),
            '%TITULOENC%' => rawurlencode(get_the_title()),
        ));
        if ($par) {
            echo '<p class="small muted" style="margin-top:20px"><a href="' . esc_url($par) .
                 '" style="margin-right:14px">' . ($L === 'en' ? 'PT' : 'EN') . '</a></p>';
        }
        echo '</div></section></main>';
    }

} elseif (get_query_var('ws_blog')) {
    // ---- a lista do blog ------------------------------------------------
    echo '<main id="conteudo" tabindex="-1"><section style="padding-top:40px"><div class="wrap">';
    echo '<h1>Blog</h1><p class="lead">' . ws_txt('blogLead') . '</p>';
    echo '<p class="small"><a href="' . esc_url(home_url($L === 'en' ? '/en/blog/rss.xml' : '/blog/rss.xml')) .
         '">' . esc_html(ws_txt('rss')) . '</a></p>';
    echo '<ul class="postList">';
    while (have_posts()) {
        the_post();
        $p = get_post();
        $capa = ws_capa($p);
        echo '<li><a href="' . esc_url(get_permalink($p)) . '"' . ($capa ? ' class="comCapa"' : '') . '>';
        if ($capa) echo '<img src="' . esc_url($capa) . '" alt="" loading="lazy">';
        echo '<div><h2>' . esc_html(get_the_title()) . '</h2><p>' . esc_html($p->post_excerpt) . '</p></div></a>';
        echo '<p class="small muted">' . ws_data($p) . '</p></li>';
    }
    echo '</ul></div></section></main>';

} elseif (is_tag()) {
    // ---- a etiqueta -----------------------------------------------------
    $t = get_queried_object();
    global $wp_query;
    echo '<main id="conteudo" tabindex="-1"><section style="padding-top:40px"><div class="wrap">';
    echo '<p class="small"><a href="' . esc_url(ws_blog_url($L)) . '">← ' . esc_html(ws_txt('todas')) . '</a></p>';
    echo '<h1>' . esc_html(sprintf(ws_txt('tagTitulo'), $t->name)) . '</h1>';
    echo '<p class="lead">' . esc_html(sprintf(ws_txt('tagLead'), (int) $wp_query->found_posts)) . '</p>';
    echo '<ul class="postList">';
    while (have_posts()) {
        the_post();
        $p = get_post();
        echo '<li><a href="' . esc_url(get_permalink($p)) . '"><b>' . esc_html(get_the_title()) . '</b></a>';
        echo '<p class="small muted">' . ws_data($p) . '</p><p>' . esc_html($p->post_excerpt) . '</p></li>';
    }
    echo '</ul></div></section></main>';

} else {
    // ---- 404 ------------------------------------------------------------
    status_header(404);
    $home = home_url($L === 'en' ? '/en' : '/');
    echo '<main id="conteudo" tabindex="-1"><section style="padding-top:40px"><div class="wrap">';
    if ($L === 'en') {
        echo '<h1>Page not found</h1><p class="lead">This address does not exist (any more).</p>';
        echo '<p><a class="btn" href="' . esc_url($home) . '">Go to the home page</a></p>';
    } else {
        echo '<h1>Página não encontrada</h1><p class="lead">Este endereço não existe (ou não existe mais).</p>';
        echo '<p><a class="btn" href="' . esc_url($home) . '">Ir para a página inicial</a></p>';
    }
    echo '</div></section></main>';
}

ws_rodape();
wp_footer();
?>
</body>
</html>
