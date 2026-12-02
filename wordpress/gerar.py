#!/usr/bin/env python3
"""O SITE NO WORDPRESS — o gerador do tema e dos pacotes (Build 74, DEC-25).

O site sai da Vercel e vai para um WordPress na HostGator, só em português e
inglês. Este script NÃO reescreve o site: ele lê as páginas que o próprio Next
monta (as mesmas que estão no ar) e as guarda no `conteudo.json` do tema.
O tema, ao ser ativado, cria as páginas e os posts a partir dele.

    python3 build.py && npx next build
    npx next start -p 8820 &
    python3 wordpress/gerar.py http://localhost:8820

Sai em `dist/wordpress/` (fora do git):

    walkstamp-tema.zip   Aparência → Temas → Adicionar → Enviar tema
    walkstamp-raiz.zip   extrair na pasta do site: logo, figuras, PDFs, vídeos
                         de exemplo, site.css, support.js, sw.js e robots.txt

Por que ler o HTML pronto, e não as fontes: o Next junta corpo, moldura,
tokens, links contextuais do blog e dados estruturados. Refazer isso em PHP
seria uma segunda versão do site — e a que diverge é sempre a que está no ar.
"""
import hashlib
import html
import json
import pathlib
import re
import shutil
import sys
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8820").rstrip("/")
SITE = "https://walkstamp.com"
IDIOMAS = ("pt", "en")
SAIDA = ROOT / "dist" / "wordpress"
TEMA_SRC = ROOT / "wordpress" / "tema"

rotas = json.loads((ROOT / "src" / "rotas.json").read_text(encoding="utf-8"))
SLUGS = rotas["slugs"]
blog = json.loads((ROOT / "src" / "blog.json").read_text(encoding="utf-8"))["posts"]


def baixar(caminho: str) -> str:
    with urllib.request.urlopen(BASE + caminho) as r:
        if r.status != 200:
            raise SystemExit(f"{caminho}: HTTP {r.status}")
        return r.read().decode("utf-8")


def limpar(s: str) -> str:
    """Tira do HTML o que é do Next e da Vercel, e os comentários de desenvolvimento."""
    s = re.sub(r"<script>\(?self\.__next_f.*?</script>", "", s, flags=re.S)
    s = re.sub(r'<script src="/_next/[^"]*"[^>]*></script>', "", s)
    s = re.sub(r"<script>window\.va=.*?</script>", "", s, flags=re.S)
    s = re.sub(r'<script defer="" src="/_vercel/insights/script\.js"></script>', "", s)
    s = s.replace('<link rel="stylesheet" href="/site.css"/>', "")
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = s.replace('<div hidden=""></div>', "")
    # a ferramenta mora em /app/ (uma pasta): sem a barra, o Apache redireciona
    s = re.sub(r'(href=")((?:https://walkstamp\.com)?)/app(\?|")', r"\1\2/app/\3", s)
    s = re.sub(r"\n\s*\n+", "\n", s)
    return s


def corpo(pagina: str) -> str:
    i = pagina.index(">", pagina.index("<body")) + 1
    b = limpar(pagina[i:pagina.rindex("</body>")])
    b = b.replace('<div style="display:contents">', "", 1)
    return b


def partes(pagina: str):
    """antes do cabeçalho · cabeçalho · miolo · rodapé"""
    b = corpo(pagina)
    ini = b.find('<a class="pular"')
    if ini < 0:
        ini = b.index("<header")
    fim_cab = b.index("</header>") + len("</header>")
    ini_rod = b.index("<footer")
    fim_rod = b.index("</footer>") + len("</footer>")
    return b[:ini].strip(), b[ini:fim_cab], b[fim_cab:ini_rod].strip(), b[ini_rod:fim_rod]


def meta(pagina: str):
    head = pagina[: pagina.index("<body")]
    def m(padrao):
        r = re.search(padrao, head)
        return html.unescape(r.group(1)) if r else ""
    return {
        "titulo": m(r"<title>(.*?)</title>"),
        "desc": m(r'<meta name="description" content="([^"]*)"'),
        "ogdesc": m(r'<meta property="og:description" content="([^"]*)"'),
        "ogtipo": m(r'<meta property="og:type" content="([^"]*)"') or "article",
    }


TROCA = re.compile(r'<span style="display:inline-flex;gap:9px;border-left[^"]*">.*?</span>', re.S)


def endereco(pg: str, L: str) -> str:
    if pg == "home":
        return "/" if L == "pt" else "/en"
    return ("" if L == "pt" else "/en") + "/" + SLUGS[pg][L]


def main() -> int:
    if SAIDA.exists():
        shutil.rmtree(SAIDA)
    tema = SAIDA / "tema" / "walkstamp"
    shutil.copytree(TEMA_SRC, tema)

    # A VERSÃO DOS ATIVOS NO ENDEREÇO. Sem ela, o navegador e o cache da
    # hospedagem continuam servindo o site.css antigo depois de um envio novo,
    # e a página sai com o HTML novo sobre o CSS velho — quebrada.
    def _v(nome):
        return hashlib.sha256((ROOT / "public" / nome).read_bytes()).hexdigest()[:10]
    ATIVOS = {"css": _v("site.css"), "js": _v("support.js")}
    dados = {"versao": (ROOT / "src" / ".build").read_text().strip(), "ativos": ATIVOS,
             "moldura": {}, "textos": {}, "paginas": [], "posts": [], "redirecionar": {}}
    problemas = []

    # ---- as páginas ------------------------------------------------------
    for L in IDIOMAS:
        for pg in ["home"] + list(SLUGS):
            url = endereco(pg, L)
            h = baixar(url)
            antes, cab, miolo, rod = partes(h)
            if pg == "ajuda" or (pg == "home" and L not in dados["moldura"]):
                if not TROCA.search(cab):
                    problemas.append(f"{url}: o seletor de idioma não foi achado no cabeçalho")
                dados["moldura"][L] = {
                    "cabecalho": TROCA.sub("<!--WS_TROCA-->", cab),
                    "rodape": rod + '\n<script src="/support.js?v=' + ATIVOS["js"] + '"></script>',
                }
            if pg == "home" and L == "pt":
                # o site só tem pt e en: quem lê espanhol, alemão ou francês vai para o inglês
                velho = "if (escolhido && escolhido !== 'pt') location.replace('/' + escolhido);"
                if velho not in antes:
                    problemas.append("a detecção de idioma da home mudou: revise a troca para /en")
                antes = antes.replace(velho, "if (escolhido && escolhido !== 'pt') location.replace('/en');")
            m = meta(h)
            dados["paginas"].append({
                "chave": pg, "lang": L,
                "slug": ("inicio" if L == "pt" else "en") if pg == "home" else SLUGS[pg][L],
                "pai": "" if (L == "pt" or pg == "home") else "en",
                "titulo": m["titulo"], "desc": m["desc"], "ogdesc": m["ogdesc"], "ogtipo": m["ogtipo"],
                "antes": antes, "conteudo": miolo,
            })

    # ---- os textos do blog, lidos das páginas do blog ---------------------
    for L in IDIOMAS:
        pre = "" if L == "pt" else "/en"
        h = baixar(pre + "/blog")
        _, _, miolo, _ = partes(h)
        m = meta(h)
        lead = re.search(r'<p class="lead">(.*?)</p>', miolo, re.S).group(1)
        rss = re.search(r'<p class="small"><a href="[^"]*rss\.xml">(.*?)</a></p>', miolo).group(1)
        dados["textos"][L] = {"blogTitulo": m["titulo"], "blogDesc": m["desc"], "blogLead": lead, "rss": rss}

    # ---- os posts ----------------------------------------------------------
    for p in blog:
        for L in IDIOMAS:
            v = p["versoes"].get(L)
            if not v:
                continue
            pre = "" if L == "pt" else "/en"
            h = baixar(f"{pre}/blog/{v['slug']}")
            _, _, miolo, _ = partes(h)
            corpo_html = re.search(r'<div class="postCorpo">(.*?)</div></article><div class="partilhar">', miolo, re.S)
            if not corpo_html:
                problemas.append(f"{pre}/blog/{v['slug']}: o corpo do post não foi achado")
                continue
            minutos = re.search(r"</time> · (\d+) ", miolo)
            if L not in dados["textos"] or "partilhar" not in dados["textos"][L]:
                part = re.search(r'(<div class="partilhar">.*?</script></div>)', miolo, re.S).group(1)
                url = f"{SITE}{pre}/blog/{v['slug']}"
                enc = urllib.request.quote(url, safe="")
                tit = urllib.request.quote(v["titulo"], safe="")
                part = part.replace(enc, "%URLENC%").replace(url, "%URL%").replace(tit, "%TITULOENC%")
                if "%URLENC%" not in part or "%TITULOENC%" not in part:
                    problemas.append(f"{pre}/blog/{v['slug']}: o bloco de compartilhar não virou molde")
                volta = re.search(r'<p class="small"><a href="[^"]*">← (.*?)</a></p>', miolo).group(1)
                leitura = re.search(r"</time> · \d+ (.*?)</p>", miolo).group(1)
                dados["textos"][L].update({"partilhar": part, "todas": volta, "leitura": leitura})
            dados["posts"].append({
                "chave": p["chave"], "lang": L, "slug": v["slug"], "titulo": v["titulo"],
                "resumo": v.get("resumo") or "", "conteudo": corpo_html.group(1),
                "publicado": p["publicado_em"], "atualizado": p.get("atualizado_em") or p["publicado_em"],
                "tags": p.get("tags") or [], "capa": p.get("capa") or "",
                "minutos": int(minutos.group(1)) if minutos else 1,
            })

    # as palavras da página de etiqueta, lidas de uma etiqueta que existe
    for L in IDIOMAS:
        pre = "" if L == "pt" else "/en"
        uma = next(p for p in dados["posts"] if p["lang"] == L and p["tags"])
        tag = uma["tags"][0]
        slug_tag = re.sub(r"[^a-z0-9-]", "", tag.lower().translate(str.maketrans("áàâãéêíóôõúç", "aaaaeeiooouc")))
        h = baixar(f"{pre}/blog/tag/{urllib.request.quote(slug_tag)}")
        _, _, miolo, _ = partes(h)
        h1 = re.search(r"<h1>(.*?)</h1>", miolo).group(1)
        lead = re.search(r'<p class="lead">(.*?)</p>', miolo).group(1)
        n = len([p for p in dados["posts"] if p["lang"] == L and tag in p["tags"]])
        dados["textos"][L]["tagTitulo"] = html.unescape(h1).replace(tag, "%s", 1)
        dados["textos"][L]["tagLead"] = html.unescape(lead).replace(str(n), "%d", 1)

    slugs_post = [p["slug"] for p in dados["posts"]]
    if len(slugs_post) != len(set(slugs_post)):
        problemas.append("dois posts com o mesmo slug: no WordPress o slug do post é único")

    # ---- os endereços que saem do ar -------------------------------------
    red = dados["redirecionar"]
    for pg in SLUGS:
        for L in ("es", "de", "fr"):
            red[f"/{L}/{SLUGS[pg][L]}"] = endereco(pg, "en")
        red[f"/pt/{SLUGS[pg]['pt']}"] = endereco(pg, "pt")
        for L in IDIOMAS:
            red[endereco(pg, L) + ".html"] = endereco(pg, L)
    for L in ("es", "de", "fr"):
        red[f"/{L}"] = "/en"
        red[f"/{L}/blog"] = "/en/blog"
    red["/pt"] = "/"
    red["/pt/blog"] = "/blog"
    red["/index.html"] = "/"
    for nome, velha in (rotas.get("aposentadas") or {}).items():
        for L, sl in velha["slugs"].items():
            alvo = endereco(velha["para"], L if L in IDIOMAS else "en")
            red[("" if L == "pt" else "/" + L) + "/" + sl] = alvo
            red[("" if L == "pt" else "/" + L) + "/" + sl + ".html"] = alvo
    for L, caminho in (rotas.get("contaAposentada") or {}).items():
        red[caminho] = "/" if L == "pt" else "/en"
    red["/sitemap.xml"] = "/wp-sitemap.xml"
    red["/sitemap-paginas.xml"] = "/wp-sitemap.xml"
    red["/sitemap-blog.xml"] = "/wp-sitemap.xml"
    dados["prefixos"] = [["/conta/", "/"], ["/es/", "/en"], ["/de/", "/en"], ["/fr/", "/en"],
                         ["/pt/", "/"], ["/blog/autor/", "/blog"], ["/en/blog/autor/", "/en/blog"]]

    # nenhum link para um idioma que deixou de existir
    for p in dados["paginas"] + dados["posts"]:
        ruins = re.findall(r'(?:href="|")(?:https://walkstamp\.com)?/(?:es|de|fr)(?:/[^"]*)?"',
                           p["conteudo"] + p.get("antes", ""))
        if ruins:
            problemas.append(f"{p['lang']}/{p['slug']}: link para idioma que saiu: {ruins[:2]}")
    for L, mo in dados["moldura"].items():
        if re.search(r'href="/(?:es|de|fr)(?:/|")', mo["cabecalho"] + mo["rodape"]):
            problemas.append(f"moldura {L}: link para idioma que saiu")

    # um servidor do Next de uma rodada anterior responde com o texto velho, sem erro
    # nenhum: o conteúdo não pode citar a hospedagem que saiu
    texto = json.dumps(dados, ensure_ascii=False)
    if re.search(r"vercel", texto, re.I):
        problemas.append("o conteúdo ainda cita a Vercel: o Next que respondeu é de um build anterior?")

    if problemas:
        print("PROBLEMAS:\n  " + "\n  ".join(problemas), file=sys.stderr)
        return 1

    (tema / "conteudo.json").write_text(json.dumps(dados, ensure_ascii=False, indent=1), encoding="utf-8")

    # ---- a raiz ------------------------------------------------------------
    raiz = SAIDA / "raiz"
    raiz.mkdir(parents=True)
    pub = ROOT / "public"
    for nome in ("logo.svg", "logo-horizontal.svg", "favicon.ico", "favicon.svg", "apple-touch-icon.png",
                 "site.css", "support.js", "dpa-walkstamp.pdf", "dpa-walkstamp-en.pdf"):
        shutil.copy2(pub / nome, raiz / nome)
    for d in ("og", "img", "demo"):
        shutil.copytree(pub / d, raiz / d)
    for L in ("es", "de", "fr"):
        (raiz / "og" / f"og.{L}.png").unlink()
    sw = ROOT / "dist" / "hostgator" / "raiz" / "sw.js"
    if not sw.exists():
        print("falta dist/hostgator/raiz/sw.js — rode python3 build.py antes", file=sys.stderr)
        return 1
    shutil.copy2(sw, raiz / "sw.js")
    (raiz / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/wp-sitemap.xml\n",
                                     encoding="utf-8")
    # todo arquivo que uma página pede ao próprio domínio tem de estar na raiz ou em /app/
    pedidos = set()
    for p in dados["paginas"] + dados["posts"] + [{"conteudo": mo["cabecalho"] + mo["rodape"]}
                                                  for mo in dados["moldura"].values()]:
        pedidos |= set(re.findall(r'(?:src|href)="(/[^"?#]*\.[a-z0-9]{2,5})', p["conteudo"]))
        if p.get("capa"):
            pedidos.add(p["capa"])
    faltam = []
    for c in sorted(pedidos):
        c2 = c.replace("{{demoLang}}", "pt")
        if c2.startswith("/app/"):
            continue
        if not (raiz / c2.lstrip("/")).exists():
            faltam.append(c)
    if faltam:
        print("arquivos pedidos pelas páginas e ausentes da raiz: " + ", ".join(faltam), file=sys.stderr)
        return 1

    # ---- os zips -----------------------------------------------------------
    def zipar(pasta: pathlib.Path, destino: pathlib.Path, prefixo: str):
        with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as z:
            for f in sorted(x for x in pasta.rglob("*") if x.is_file()):
                z.write(f, prefixo + f.relative_to(pasta).as_posix())
    zipar(tema, SAIDA / "walkstamp-tema.zip", "walkstamp/")
    zipar(raiz, SAIDA / "walkstamp-raiz.zip", "")
    for z in ("walkstamp-tema.zip", "walkstamp-raiz.zip"):
        print(f"dist/wordpress/{z}  {(SAIDA / z).stat().st_size / 1048576:.1f} MB")
    print(f"{len(dados['paginas'])} páginas, {len(dados['posts'])} posts, "
          f"{len(dados['redirecionar'])} endereços antigos")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
