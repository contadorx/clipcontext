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
2. **Confira em cPanel → Domínios se `walkstamp.com` está na conta.** Se o
   domínio principal da conta for o `.com.br`, crie o `walkstamp.com` ali
   ("Criar um novo domínio"). A pasta dele é onde vai tudo daqui para a frente.
3. **Instale o WordPress no domínio `walkstamp.com`**, na raiz dele (sem pasta):
   cPanel → *WordPress* / *Softaculous* / *QuickInstall*.
   - Idioma: **Português do Brasil**.
   - Nome do site: `Walkstamp`.
   - Usuário: **não use `admin`**. Use uma senha longa e guarde no seu
     gerenciador de senhas.
   - Se o instalador oferecer plugins extras ou tema "recomendado", desmarque.
4. **Plugins:** depois de instalar, em *Plugins*, desative e apague o que a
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

## 5. O DNS (no Zone Editor da HostGator)

O DNS do `walkstamp.com` já está na HostGator, com registros apontando para a
Vercel. A troca é feita ali mesmo: **cPanel → Zone Editor → walkstamp.com →
Gerenciar.**

**Horas antes (hoje, de dia):** baixe o **TTL** dos registros `A`/`CNAME` de
`walkstamp.com` e `www` para **300** (5 minutos). Assim a troca da madrugada
vale em minutos, e voltar para a Vercel, se precisar, também.

**Na madrugada:**

1. Anote os valores atuais (é a sua volta, se precisar).
2. `walkstamp.com`: o registro que aponta para a Vercel (um `A` com
   `76.76.21.21`, ou parecido) passa a ser um **A com o IP da hospedagem**
   (aparece no cPanel como "IP compartilhado").
3. `www.walkstamp.com`: o **CNAME** que aponta para a Vercel
   (`cname.vercel-dns.com`) passa a apontar para **`walkstamp.com`**.
4. **Não mexa nos registros MX nem nos de e-mail** (`mail`, SPF, DKIM).
5. Logo em seguida: **cPanel → SSL/TLS Status → Run AutoSSL.**

**Atenção ao certificado:** o `walkstamp.com` manda aos navegadores a regra
HSTS ("só aceite HTTPS válido"). Entre a troca do DNS e o AutoSSL emitir o
certificado, quem já visitou o site verá erro de segurança e não conseguirá
entrar. Por isso a troca é de madrugada, e o AutoSSL roda logo depois. Se ele
demorar mais de uma hora, abra um chamado na HostGator.

**O `walkstamp.com.br`:** aponte o DNS dele também para a HostGator e crie em
**cPanel → Redirecionamentos** um redirecionamento **permanente (301)** de
`walkstamp.com.br` (com ou sem www) para `https://walkstamp.com`.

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
