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
            echo "\n" . ws_blocos(get_post_field('post_content', get_the_ID())) . "\n";   // B91: o Pix da página Apoiar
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
        // ---- B94: o artigo como página de detalhe --------------------------
        // Cabeçalho com trilha, título, atributos e ações; barra de seções
        // gerada dos subtítulos (h2) do próprio texto; coluna lateral com a
        // ferramenta, os relacionados e o apoio.
        $en = ($L === 'en');
        $r = $en ? array('Home', 'Guides and articles', 'Topics', 'Reading', 'Published', 'Open the tool', 'All guides', 'Use it now',
                         'Record the steps and get the PDF ready to attach. No account, nothing leaves your computer.', 'Related', 'Support the project',
                         'Free and community-made. A Pix transfer of any amount keeps it running.', 'Sections', 'min')
                 : array('Início', 'Guias e artigos', 'Temas', 'Leitura', 'Publicado', 'Abrir a ferramenta', 'Todos os guias', 'Use agora',
                         'Grave os passos e receba o PDF pronto para anexar. Sem conta, nada sai do seu computador.', 'Relacionados', 'Apoiar o projeto',
                         'Gratuito e feito pela comunidade. Um Pix de qualquer valor mantém a ferramenta no ar.', 'Seções', 'min');
        if (get_post_meta($p->ID, '_ws_chave', true)) {
            $corpo = get_post_field('post_content', $p->ID);   // os posts vindos do site já são HTML pronto
        } else {
            $corpo = apply_filters('the_content', get_the_content());
        }
        // as seções: cada <h2> ganha um id (se não tiver) e vira um item da barra
        $secoes = array(); $usados = array();
        $corpo = preg_replace_callback('#<h2([^>]*)>(.*?)</h2>#si', function ($m) use (&$secoes, &$usados) {
            $txt = trim(wp_strip_all_tags($m[2]));
            if (preg_match('/\sid="([^"]+)"/', $m[1], $idm)) { $id = $idm[1]; $attrs = $m[1]; }
            else {
                $id = sanitize_title($txt) ?: 'secao'; $b = $id; $n = 2;
                while (isset($usados[$id])) $id = $b . '-' . $n++;
                $attrs = $m[1] . ' id="' . esc_attr($id) . '"';
            }
            $usados[$id] = true;
            if ($txt !== '') $secoes[] = array($id, $txt);
            return '<h2' . $attrs . '>' . $m[2] . '</h2>';
        }, $corpo);
        $app = home_url('/app/' . ($en ? '?lang=en' : ''));
        // ---- B114: o artigo como artigo (mock Fiori aprovado em 03/12) ----
        // O começo deixa de ser uma ficha de atributos com botões: é o
        // cabeçalho de um texto — trilha, título, resumo, quem escreve, data,
        // leitura e temas —, com a capa AO LADO. A lateral fica estreita e fixa:
        // índice, um convite curto e os relacionados com miniatura. A doação sai
        // da lateral (onde não cabia) e vira uma faixa inteira no fim do texto,
        // com o QR do Pix quando a chave está configurada.
        $q2 = $en ? array('On this page', 'Was this guide useful?', 'Walkstamp is free and made by the community. A contribution of any amount keeps the tool and the guides online.',
                          'Support the project', 'Share', 'Walkstamp community', 'min read', 'Also in Portuguese', 'Record the evidence with the time',
                          'Each step comes out with the exact time and the image hash.')
                    : array('Nesta página', 'Este guia foi útil?', 'O Walkstamp é gratuito e feito pela comunidade. Um Pix de qualquer valor mantém a ferramenta e os guias no ar.',
                          'Apoiar com Pix', 'Compartilhar', 'Comunidade Walkstamp', 'min de leitura', 'Also in English', 'Grave a evidência com hora',
                          'Cada passo sai com a hora exata e o hash da imagem.');
        $ap = home_url($en ? '/en/support' : '/apoiar');
        echo '<div class="wrap artigo">';
        echo '<div class="aCab"><p class="crumb"><a href="' . esc_url(home_url($en ? '/en' : '/')) . '">' . esc_html($r[0]) . '</a> › <a href="' .
             esc_url(ws_blog_url($L)) . '">' . esc_html($r[1]) . '</a>' . ($tags ? ' › <a href="' . esc_url(get_term_link($tags[0])) . '">' . esc_html($tags[0]->name) . '</a>' : '') . '</p>';
        echo '<div class="aCabG' . ($capa ? '' : ' semCapa') . '"><div class="aCabTx"><h1>' . esc_html(get_the_title()) . '</h1>';
        if ($p->post_excerpt) echo '<p class="lead">' . esc_html($p->post_excerpt) . '</p>';
        echo '<div class="aByline"><span class="aQuem"><span class="aAv" aria-hidden="true">W</span><span>' . esc_html($q2[5]) .
             '<small>' . ws_data($p) . ' · ' . ws_minutos($p) . ' ' . esc_html($q2[6]) . '</small></span></span>';
        if ($tags) {
            echo '<span class="aTags" aria-label="' . esc_attr($r[2]) . '">';
            foreach ($tags as $t) echo '<a href="' . esc_url(get_term_link($t)) . '" class="tagChip">' . esc_html($t->name) . '</a>';
            echo '</span>';
        }
        echo '</div><p class="acts">';
        if ($par) echo '<a class="btn ghost sm" href="' . esc_url($par) . '" hreflang="' . ($en ? 'pt-BR' : 'en') . '">' . esc_html($q2[7]) . '</a> ';
        echo '<a class="btn ghost sm" href="#partilhar">' . esc_html($q2[4]) . '</a></p></div>';
        if ($capa) echo '<img class="aCapa" src="' . esc_url($capa) . '" alt="">';
        echo '</div></div>';
        echo '<div class="secs"><article class="post">';
        echo '<div class="postCorpo">' . $corpo . '</div>';
        echo '<div id="partilhar">' . strtr(ws_txt('partilhar'), array(
            '%URLENC%' => rawurlencode($url), '%URL%' => esc_url($url),
            '%TITULOENC%' => rawurlencode(get_the_title()),
        )) . '</div>';
        $pix = function_exists('ws_pix_dados') ? ws_pix_dados() : null;
        /* B132: a mesma faixa da home — coração, texto com "Apoiar com Pix" e
           "Pix copia e cola" lado a lado, e o QR pequeno à direita. */
        echo '<div class="apoioFaixa apoioHome aApoio"' . ($pix ? ' data-pix="' . esc_attr($pix['codigo']) . '"' : '') . '>';
        echo '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" fill="currentColor"/></svg>';
        echo '<div class="apoioTx"><h2>' . esc_html($q2[1]) . '</h2><p>' . esc_html($q2[2]) . '</p><div class="apoioAcoes">';
        echo '<a class="btn btnApoio" href="' . esc_url($ap) . '">' . esc_html($q2[3]) . '</a>';
        if ($pix) echo '<button type="button" class="pixCopiar" data-ok="' . esc_attr($en ? 'Copied — paste it in your bank app.' : 'Copiado — cole no app do banco.') . '">'
                     . esc_html($en ? 'Pix copy and paste' : 'Pix copia e cola') . '</button><span class="pixMsg" role="status"></span>';
        echo '</div></div>';
        if ($pix) echo '<div class="pixMini"><div class="pixQr" role="img" aria-label="' . esc_attr($en ? 'Pix QR code' : 'QR Code do Pix') . '"></div>'
                     . '<span class="pixLeg">' . esc_html($en ? 'Point your bank app camera' : 'Aponte a câmera do app do banco') . '</span></div>';
        echo '</div>';
        echo '</article><aside class="lado">';
        if (count($secoes) >= 2) {
            echo '<nav class="aIndice" aria-label="' . esc_attr($q2[0]) . '"><p class="aIndTit">' . esc_html($q2[0]) . '</p><ul>';
            foreach ($secoes as $sx) echo '<li><a href="#' . esc_attr($sx[0]) . '">' . esc_html($sx[1]) . '</a></li>';
            echo '</ul></nav>';
        }
        echo '<div class="ladoCx"><h2>' . esc_html($q2[8]) . '</h2><p>' . esc_html($q2[9]) . '</p><a class="btn sm" href="' . esc_url($app) . '">' . esc_html($r[5]) . '</a></div>';
        $rel = $tags ? get_posts(array('tag_id' => $tags[0]->term_id, 'post__not_in' => array($p->ID), 'numberposts' => 4,
                                       'meta_query' => array(array('key' => '_ws_lang', 'value' => $L)))) : array();
        if (!$rel && $tags) $rel = get_posts(array('tag_id' => $tags[0]->term_id, 'post__not_in' => array($p->ID), 'numberposts' => 4));
        $rel = array_values(array_filter($rel, function ($q) use ($L) { return ws_lang_do_post($q) === $L; }));
        if ($rel) {
            echo '<div class="ladoCx"><h2>' . esc_html($r[9]) . '</h2><ul class="aRel">';
            foreach (array_slice($rel, 0, 3) as $q) {
                $c2 = ws_capa($q);
                echo '<li><span class="aRelCapa">' . ($c2 ? '<img src="' . esc_url($c2) . '" alt="" loading="lazy">' : '') . '</span><a href="' .
                     esc_url(get_permalink($q)) . '">' . esc_html(get_the_title($q)) . '</a></li>';
            }
            echo '</ul></div>';
        }
        echo '<a class="aCoracao" href="' . esc_url($ap) . '">♥ ' . esc_html($r[10]) . '</a>';
        echo '</aside></div></div>';
        echo '</div></section></main>';
    }

} elseif (get_query_var('ws_blog')) {
    // ---- a lista do blog: guias e artigos, como uma lista com filtros (B93) ----
    // Todos os posts numa tabela (título e resumo, temas, leitura, data), com
    // busca, tema e filtros rápidos. A filtragem roda no navegador (js/blog.js):
    // com algumas dezenas de posts, uma página só e sem ida ao servidor.
    $en = ($L === 'en');
    $r = $en ? array('Guides and articles', 'Search', 'Title or subject', 'Topic', 'All', 'Clear', 'Title', 'Topics', 'Reading', 'Date', 'No guide matches these filters.', 'min')
             : array('Guias e artigos', 'Buscar', 'Título ou assunto', 'Tema', 'Todos', 'Limpar', 'Título', 'Temas', 'Leitura', 'Data', 'Nenhum guia com esses filtros.', 'min');
    $linhas = array(); $todas = array();
    while (have_posts()) {
        the_post();
        $p = get_post();
        $tags = get_the_tags($p->ID) ?: array();
        $nomes = array();
        foreach ($tags as $t) { $nomes[] = $t->name; $todas[$t->name] = get_term_link($t); }
        $linhas[] = array($p, $nomes);
    }
    ksort($todas, SORT_NATURAL | SORT_FLAG_CASE);
    echo '<main id="conteudo" tabindex="-1"><section style="padding-top:40px"><div class="wrap guiasLista">';
    echo '<div class="listaTopo"><h1>' . esc_html($r[0]) . ' <span class="conta" id="blogConta">(' . count($linhas) . ')</span></h1>';
    echo '<a class="small" href="' . esc_url(home_url($en ? '/en/blog/rss.xml' : '/blog/rss.xml')) . '">' . esc_html(ws_txt('rss')) . '</a></div>';
    echo '<p class="lead">' . ws_txt('blogLead') . '</p>';
    echo '<form class="fbar" role="search" id="blogFiltro">';
    echo '<div><label for="fBusca">' . esc_html($r[1]) . '</label><input id="fBusca" type="search" placeholder="' . esc_attr($r[2]) . '"></div>';
    echo '<div><label for="fTema">' . esc_html($r[3]) . '</label><select id="fTema"><option value="">' . esc_html($r[4]) . '</option>';
    foreach ($todas as $nome => $u) echo '<option>' . esc_html($nome) . '</option>';
    echo '</select></div><button type="button" class="btnFiltro" id="fLimpar">' . esc_html($r[5]) . '</button></form>';
    if ($todas) {
        echo '<div class="chips">';
        foreach ($todas as $nome => $u) echo '<a class="chipf" href="' . esc_url($u) . '" data-tema="' . esc_attr($nome) . '">' . esc_html($nome) . '</a>';
        echo '</div>';
    }
    // B113 (mock Fiori aprovado em 03/12): a lista continua lista — busca, tema,
    // contagem —, mas cada linha leva a CAPA do post, e o primeiro visível abre
    // em destaque, maior. O destaque é só uma classe: o js/blog.js a passa para
    // o primeiro que sobra depois de um filtro.
    echo '<div class="bLista" id="blogTab">';
    $i = 0;
    foreach ($linhas as $l) {
        list($p, $nomes) = $l;
        $busca = mb_strtolower(get_the_title($p) . ' ' . $p->post_excerpt . ' ' . implode(' ', $nomes));
        $capa = ws_capa($p);
        echo '<a class="bRow' . ($i === 0 ? ' bDest' : '') . '" href="' . esc_url(get_permalink($p)) . '" data-temas="' .
             esc_attr(implode('|', $nomes)) . '" data-busca="' . esc_attr($busca) . '">';
        echo '<span class="bCapa">' . ($capa ? '<img src="' . esc_url($capa) . '" alt="" loading="' . ($i === 0 ? 'eager' : 'lazy') . '">' : '') . '</span>';
        echo '<span class="bTx"><span class="bNovo">' . esc_html($en ? 'Latest' : 'Mais recente') . '</span><b class="t">' . esc_html(get_the_title($p)) . '</b>';
        echo '<span class="d">' . esc_html($p->post_excerpt) . '</span>';
        if ($nomes) { echo '<span class="bTags">'; foreach ($nomes as $n) echo '<span class="bTag">' . esc_html($n) . '</span>'; echo '</span>'; }
        echo '<span class="bMeta">' . ws_data($p) . ' · ' . ws_minutos($p) . ' ' . esc_html($r[11]) . '</span>';
        echo '</span><span class="bLado">' . ws_data($p) . '<br>' . ws_minutos($p) . ' ' . esc_html($r[11]) . '</span></a>';
        $i++;
    }
    echo '</div><p class="vazio" id="blogVazio" hidden>' . esc_html($r[10]) . '</p>';
    echo '</div></section></main>';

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
