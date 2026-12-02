# A ferramenta na HostGator

Desde o Build 73 o `python3 build.py` gera, além do site da Vercel, um pacote
da ferramenta para a HostGator:

```
dist/hostgator/
  walkstamp-app.zip   ← é este que vai para a HostGator
  app/                ← o mesmo conteúdo, já extraído (para conferir)
  raiz/sw.js          ← vai para a raiz do site, uma vez (passo 4)
  CONFERENCIA.txt     ← o SHA-256 de cada arquivo, para conferir depois
```

A pasta `dist/` não entra no git. Cada build entrega o zip junto.

Desde o Build 82 o `index.html` do pacote vai **sem os comentários de
desenvolvimento** (cerca de 920 KB em vez de 1,5 MB); eles continuam no
`src/template.html`. Para isso o build usa o Node; sem ele, o pacote sai com
comentários, e o build avisa.

## Enviar pelo gerenciador de arquivos do cPanel

1. **Entre no cPanel → Gerenciador de Arquivos** e abra a pasta do site
   (normalmente `public_html`; se o WordPress estiver num endereço de teste,
   a pasta desse endereço).
2. **Ligue "Mostrar arquivos ocultos"** (*Configurações*, no canto). O
   `.htaccess` começa com ponto, e sem isso ele fica invisível.
3. **Envie o `walkstamp-app.zip`** (*Carregar*) para a pasta do site, clique
   nele com o botão direito e escolha **Extrair**. Ele cria a pasta `app/`.
   - Se já existir uma `app/` de um envio anterior, **apague-a antes** de
     extrair: o zip novo pode não ter um arquivo que o antigo tinha.
   - Depois de extrair, apague o zip.
4. **Só na primeira vez:** envie o `raiz/sw.js` para a pasta do site (ao lado
   do `wp-config.php`). Ele desliga o service worker antigo, da Vercel, no
   navegador de quem já usou a ferramenta. Sem ele, esse service worker velho
   continua guardando páginas do domínio inteiro em cache.
5. **Abra `https://SEU-ENDEREÇO/app/`** e faça uma gravação curta de ponta a
   ponta: gravar, parar, gerar o PDF.

## Conferir que o que está no ar é o que saiu do build

```
node testes/conferir-no-ar.mjs https://walkstamp.com
```

Ele baixa cada arquivo de `/app/`, compara com a `CONFERENCIA.txt` e confere
os cabeçalhos do `.htaccess`. Rode depois de cada envio e, de vez em quando,
sem envio nenhum: o WordPress mora na mesma hospedagem, e um WordPress
invadido pode alterar o arquivo da ferramenta.

Se os cabeçalhos aparecerem como **ausentes**, a HostGator não aplicou o
`.htaccess` (o módulo `mod_headers` desligado, ou o arquivo não foi extraído).
A ferramenta funciona mesmo assim, mas a transcrição usa um núcleo só, e fica
mais lenta. Nesse caso, abra um chamado na HostGator pedindo o `mod_headers`.

## O que muda em relação à Vercel

- O endereço é `/app/`. Quem digitar `/app` é levado a `/app/` pelo próprio
  Apache.
- A contagem de visitas da Vercel não existe aqui.
- Em espanhol, alemão e francês a ferramenta continua falando o idioma da
  pessoa, mas os links para o site levam à página em inglês: o WordPress só
  tem português e inglês.
