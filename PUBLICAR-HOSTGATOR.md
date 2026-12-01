# A virada: walkstamp.com na HostGator

O roteiro da madrugada. Leva uns 40 minutos, mais o tempo do DNS.

**Você vai precisar de três arquivos** (vêm com o build):

| arquivo | o que é | onde vai |
|---|---|---|
| `walkstamp-raiz.zip` | logo, figuras do blog, PDFs do DPA, vídeos de exemplo, `site.css`, `support.js`, `sw.js`, `robots.txt` | extraído na pasta do site |
| `walkstamp-app-hostgator.zip` | a ferramenta, com o `.htaccess` dela | extraído na pasta do site (cria `app/`) |
| `walkstamp-tema.zip` | o tema, com as páginas e os posts dentro | enviado pelo painel do WordPress |

**A rede de segurança:** o site da Vercel continua de pé até você desligá-lo.
Se algo der errado depois do DNS, é só apontar o DNS de volta para a Vercel.
Não desligue o projeto da Vercel nesta madrugada; deixe isso para depois de uns
dias com tudo funcionando.

---

## 1. O WordPress (cPanel)

1. **cPanel → SSL/TLS Status** (ou *AutoSSL*): confirme que `walkstamp.com` e
   `www.walkstamp.com` estão na lista. O certificado gratuito só é emitido
   depois que o DNS aponta para a HostGator (passo 5); se ainda não estiver,
   tudo bem, volte aqui depois.
2. **Instale o WordPress no domínio `walkstamp.com`**, na raiz (sem pasta):
   cPanel → *WordPress* / *Softaculous* / *QuickInstall*.
   - Idioma: **Português do Brasil**.
   - Nome do site: `Walkstamp`.
   - Usuário: **não use `admin`**. Use uma senha longa e guarde no seu
     gerenciador de senhas.
   - Se o instalador oferecer plugins extras ou tema "recomendado", desmarque.
3. **Plugins:** depois de instalar, em *Plugins*, desative e apague o que a
   HostGator tiver posto por conta própria (cache, "marketplace" etc.). O site
   não precisa de plugin nenhum.

## 2. Os dois zips na pasta do site

No **Gerenciador de Arquivos**, abra a pasta onde o WordPress foi instalado
(normalmente `public_html`; é a pasta que tem o `wp-config.php`).

1. *Configurações* → marque **"Mostrar arquivos ocultos"** (o `.htaccess` da
   ferramenta começa com ponto).
2. **Envie o `walkstamp-raiz.zip`** → botão direito → **Extrair** → na própria
   pasta. Ele não sobrescreve nada do WordPress. Apague o zip.
3. **Envie o `walkstamp-app-hostgator.zip`** → **Extrair** → na própria pasta.
   Ele cria `app/`. Apague o zip.
4. Confira que ficaram lá: `site.css`, `support.js`, `sw.js`, `robots.txt`,
   `logo.svg`, as pastas `og/`, `img/`, `demo/` e `app/` (com o `.htaccess`
   dentro).

## 3. O tema

1. Painel do WordPress → **Aparência → Temas → Adicionar novo → Enviar tema**
   → escolha `walkstamp-tema.zip` → *Instalar agora* → **Ativar**.
2. Ao ativar, o tema cria sozinho:
   - as 28 páginas (14 em português, 14 em inglês, essas embaixo da página
     `en`) e os 16 posts (8 em cada idioma);
   - os links permanentes (`/blog/nome-do-post`), a página inicial, os
     comentários fechados e o fuso de São Paulo;
   - e manda para a lixeira o "Olá, mundo!" e a "Página de exemplo".
3. **Configurações → Links permanentes → Salvar** (sem mudar nada). Isso
   regrava o `.htaccess` do WordPress; é a garantia de que os endereços novos
   funcionam.

Reativar o tema não apaga nem sobrescreve o que você editou: ele só cria o que
estiver faltando.

## 4. Conferir ANTES do DNS (opcional, mas recomendado)

Se a HostGator der um **link temporário** ou "visualizar site", abra as
páginas por ele. Se não der, pule para o 5: a Vercel continua de rede de
segurança.

## 5. O DNS

Onde está o DNS do `walkstamp.com` hoje:

- **Se os nameservers são da HostGator** (`ns*.hostgator.com.br` ou parecido):
  cPanel → *Zone Editor* → troque o registro **A** de `walkstamp.com` (e o de
  `www`, ou o CNAME de `www`) para o IP da sua hospedagem, que aparece no
  canto do cPanel ("IP compartilhado").
- **Se os nameservers são da Vercel:** no painel da Vercel → *Domains* →
  `walkstamp.com` → *DNS Records*: troque o **A** (e o `www`) para o IP da
  HostGator. Não mexa nos registros **MX** (são os e-mails, que já estão na
  HostGator).
- **Se for outro lugar** (Registro.br, Cloudflare…): o mesmo, lá.

Em qualquer caso: **não apague os registros MX nem os de e-mail.**

A propagação leva de minutos a algumas horas. Assim que o DNS apontar, volte ao
**cPanel → SSL/TLS Status → Run AutoSSL** para emitir o certificado.

## 6. Conferir no ar

Abra cada um destes, de preferência numa janela anônima:

- [ ] `https://walkstamp.com/` — a home em português, com o visual de sempre
- [ ] `https://walkstamp.com/en` — a home em inglês
- [ ] `https://walkstamp.com/ajuda` e `https://walkstamp.com/en/help`
- [ ] `https://walkstamp.com/blog` e um post; o link "EN" no fim do post
- [ ] `https://walkstamp.com/en/blog` e um post
- [ ] `https://walkstamp.com/blog/tag/qa`
- [ ] `https://walkstamp.com/blog/rss.xml`
- [ ] `https://walkstamp.com/precos` → vai para a home (endereço antigo)
- [ ] `https://walkstamp.com/es/ayuda` → vai para `/en/help`
- [ ] `https://walkstamp.com/app` → abre a ferramenta em `/app/`
- [ ] na ferramenta: grave 10 segundos, pare, gere o PDF
- [ ] a aba **"Dar retorno"** do site abre o seu programa de e-mail endereçado
      a suporte@walkstamp.com
- [ ] `https://walkstamp.com/wp-sitemap.xml` abre

E, do seu computador, com o projeto:

```
node testes/conferir-no-ar.mjs https://walkstamp.com
```

Ele confere que a ferramenta no ar é a que saiu do build e que os cabeçalhos
do `.htaccess` estão valendo.

## 7. Depois

- **Google Search Console:** envie `https://walkstamp.com/wp-sitemap.xml` no
  lugar do `sitemap.xml` antigo.
- **Uns dias depois**, com tudo certo: desligue o projeto na Vercel e apague
  as variáveis de ambiente de lá.
- **Atualizações do WordPress:** deixe as automáticas ligadas (núcleo e, se
  um dia houver, plugins). Rode o `conferir-no-ar.mjs` de vez em quando.

## Se algo der errado

| o que | o que fazer |
|---|---|
| páginas dão 404 (menos a home) | Configurações → Links permanentes → Salvar |
| o site aparece sem estilo | o `site.css` não está na raiz: extraia o `walkstamp-raiz.zip` de novo |
| a ferramenta abre, mas o `conferir-no-ar` diz que os cabeçalhos estão ausentes | o `.htaccess` não foi extraído (arquivos ocultos) ou a HostGator está sem `mod_headers`: abra um chamado. A ferramenta funciona, mais devagar |
| as páginas não foram criadas | Aparência → Temas: ative outro tema e reative o Walkstamp |
| qualquer coisa pior | aponte o DNS de volta para a Vercel e me chame |
