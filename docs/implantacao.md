# Implantação do all-in-on

Roteiro exato para publicar o aplicativo no **Cloudflare Pages**, com os dados
no **Convex**, usando só os planos gratuitos. Nenhum passo pede cartão; se
alguma tela pedir cartão ou plano pago, pare e não continue.

Repositório: `Breno0604/all-in-on`, branch de produção: `main`.

## O que é cada variável

| Variável | Onde fica | É segredo? |
| --- | --- | --- |
| `AUTH_USERNAME` | Cloudflare, como **Secret** | Sim, tratar como segredo |
| `AUTH_PASSWORD_HASH` | Cloudflare, como **Secret** | Sim. É o hash da senha, nunca a senha |
| `SESSION_SECRET` | Cloudflare, como **Secret** | Sim. Assina o passe de login do aparelho |
| `VITE_CONVEX_URL` | Cloudflare, como **Variable** de build | Não. É só o endereço público do Convex |
| `CONVEX_JWT_PRIVATE_KEY` | Cloudflare, como **Secret** | Sim. Assina o passe curto que abre os dados no Convex |
| `CONVEX_JWT_KID` | Cloudflare, como **Variable** | Não. Só nomeia a chave |
| `CONVEX_JWT_ISSUER` | Cloudflare, como **Variable** | Não. Endereço exato do site, ex. `https://all-in-on.pages.dev` |
| `CONVEX_JWT_AUDIENCE` | Cloudflare, como **Variable** | Não. Valor fixo `all-in-on-convex` |

Regras que não mudam:

- Senha, hash e `SESSION_SECRET` nunca entram no código, no GitHub, em
  arquivo `.env` versionado ou em variável com prefixo `VITE_`. Tudo que
  começa com `VITE_` é embutido no JavaScript que o navegador baixa.
- A senha que já foi enviada em conversa não deve ser usada. Escolha outra,
  diferente de qualquer senha já usada, e digite-a só no seu computador para
  gerar o hash e na tela de login do aplicativo.
- Produção e preview têm conjuntos separados de variáveis no Cloudflare.
  Cadastrar só em produção deixa o preview sem login.

## Parte 1 — Convex

Faça isto no terminal, dentro da pasta do projeto (a que contém
`package.json`, `convex/` e `functions/`).

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Ligue o projeto local à sua conta Convex e crie o projeto:

   ```bash
   npx convex dev
   ```

   - Se pedir login, conclua no navegador com a conta GitHub `Breno0604`.
   - Se pedir para criar projeto, use o nome `all-in-on`.
   - O comando cria dois ambientes no Convex: **development** e
     **production**, publica o backend de desenvolvimento e grava
     `CONVEX_DEPLOYMENT` e `VITE_CONVEX_URL` (do ambiente de
     desenvolvimento) em `.env.local`. Esse arquivo é local e ignorado pelo
     Git; não o envie para o GitHub.
   - Depois que ele disser que está pronto, encerre com `Ctrl + C`.

3. Publique o backend de produção:

   ```bash
   npx convex deploy
   ```

   Confirme quando ele perguntar se é para publicar no ambiente de
   **production**. Esse comando envia `convex/schema.ts` e as funções de
   `convex/` para o ambiente que o aplicativo publicado vai usar.

4. Copie o endereço de produção do Convex:

   - Abra o painel do Convex, entre no projeto `all-in-on` e selecione o
     ambiente **Production** (não o Development).
   - Em **Settings**, copie a **Deployment URL**. Ela termina em
     `.convex.cloud`, por exemplo `https://nome-123.convex.cloud`.
   - Não use o endereço terminado em `.convex.site` e não use a URL que
     está em `.env.local`: aquela é a de desenvolvimento.

Guarde essa URL de produção para a Parte 3. Ela não é segredo.

> Toda vez que `convex/schema.ts` ou alguma função em `convex/` mudar, rode
> `npx convex deploy` de novo. O Cloudflare publica o site a cada envio para
> a `main`, mas não publica o backend do Convex sozinho neste desenho —
> foi a troca escolhida para não guardar uma chave de publicação do Convex
> dentro do Cloudflare.

## Parte 2 — Gerar usuário, hash, segredo de sessão e chaves do Convex

Um script faz tudo, no seu computador, sem mandar nenhum valor por conversa:

```bash
npm run segredos
```

1. Digite o nome de usuário do aplicativo e aperte `Enter`.
2. Digite uma senha nova, longa (mínimo 12 caracteres) e exclusiva deste
   aplicativo. Ela não aparece na tela. Não use a senha já enviada em
   conversa. Repita para confirmar.
3. O script grava só o arquivo público `public/.well-known/jwks.json`
   (vai para o GitHub com o código; é público por desenho) e imprime os
   cinco valores para colar no Cloudflare na Parte 3:
   `AUTH_USERNAME`, `AUTH_PASSWORD_HASH`, `SESSION_SECRET`,
   `CONVEX_JWT_KID` e `CONVEX_JWT_PRIVATE_KEY`.
4. Deixe esse terminal aberto até colar os valores na Parte 3. Depois
   feche o terminal. Nenhum segredo fica gravado em arquivo.

Para o ambiente Preview, rode depois `npm run segredos -- --preview`:
ele gera um conjunto separado (outra senha pode ser a mesma, mas
`SESSION_SECRET` e chave do Convex são diferentes) e só imprime o JWKS de
preview, sem tocar no arquivo de produção.

Trocar `SESSION_SECRET` depois derruba o login de todos os aparelhos.
Trocar a senha é rodar o script de novo e substituir `AUTH_PASSWORD_HASH`
— mas atenção: rodar de novo gera chave nova do Convex e o script se
recusa a substituir o JWKS sem `--force`, porque isso invalida os passes
antigos. Para só trocar a senha, peça orientação antes de usar `--force`.

## Parte 3 — Cloudflare Pages

1. Entre no painel do Cloudflare e abra **Workers & Pages**.
2. Clique em **Create application**, aba **Pages**, e escolha
   **Connect to Git**.
3. Conecte o GitHub e autorize somente o repositório
   `Breno0604/all-in-on`. Selecione esse repositório e clique em
   **Begin setup**.
4. Preencha exatamente assim:

   | Campo | Valor |
   | --- | --- |
   | Project name | `all-in-on` |
   | Production branch | `main` |
   | Framework preset | `React (Vite)` — se não aparecer, `None` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | vazio (raiz do repositório) |

5. Se a tela mostrar **Environment variables** já nesta etapa, cadastre as
   quatro variáveis da tabela abaixo antes de publicar. Se não mostrar,
   clique em **Save and Deploy**, espere a primeira publicação terminar e
   cadastre no passo 6 — o login só funciona depois disso e de uma nova
   publicação.
6. No projeto criado, abra **Settings > Variables and Secrets** (em contas
   com o painel antigo, **Settings > Environment variables**). Cadastre em
   **Production**:

   | Nome | Tipo | Valor |
   | --- | --- | --- |
   | `AUTH_USERNAME` | Secret | o usuário escolhido na Parte 2 |
   | `AUTH_PASSWORD_HASH` | Secret | a linha `pbkdf2-sha256$210000$...` |
   | `SESSION_SECRET` | Secret | o valor aleatório gerado na Parte 2 |
   | `VITE_CONVEX_URL` | Variable | a Deployment URL de **produção** do Convex (`.convex.cloud`) |
   | `CONVEX_JWT_PRIVATE_KEY` | Secret | o valor impresso pelo `npm run segredos` |
   | `CONVEX_JWT_KID` | Variable | o `kid` impresso pelo script, igual ao do JWKS |
   | `CONVEX_JWT_ISSUER` | Variable | o endereço exato do site, sem barra no fim, ex. `https://all-in-on.pages.dev` |
   | `CONVEX_JWT_AUDIENCE` | Variable | `all-in-on-convex` |

7. Repita o cadastro em **Preview**, com estes cuidados:

   - `VITE_CONVEX_URL`: use a URL de **desenvolvimento** do Convex (a que
     está em `.env.local`), para teste nunca escrever nos dados reais.
   - Rode `npm run segredos -- --preview` e use os valores dele:
     `SESSION_SECRET` e `CONVEX_JWT_PRIVATE_KEY`/`KID` diferentes dos de
     produção. `AUTH_USERNAME` e `AUTH_PASSWORD_HASH` podem ser os mesmos.
   - `CONVEX_JWT_ISSUER`: o endereço de preview daquele ambiente.
     `CONVEX_JWT_AUDIENCE`: `all-in-on-convex`.

8. Variável nova ou alterada só vale em publicação nova. Depois de
   cadastrar, abra **Deployments**, no item mais recente abra o menu
   **⋯** e escolha **Retry deployment**. Espere ficar verde.
9. Abra o endereço publicado, no formato `https://all-in-on.pages.dev`
   (o painel mostra o endereço exato do projeto).

Ordem que importa: o JWKS público precisa estar publicado no site
(`https://all-in-on.pages.dev/.well-known/jwks.json` abrindo no navegador)
antes de o Convex validar passes de verdade. Se os dados não abrirem logo
após publicar, confira esse endereço primeiro, depois rode
`npx convex deploy` de novo.

A partir daí, cada envio para a `main` no GitHub publica o site
automaticamente. Mudança em `convex/` continua pedindo o
`npx convex deploy` da Parte 1.

## Parte 4 — Conferência depois de publicar

Confira nesta ordem, no endereço publicado:

1. Sem login, o aplicativo mostra a tela de entrar — não mostra quadros
   nem tarefas.
2. Senha errada mostra só “Usuário ou senha incorretos.”, sem dizer qual
   campo errou.
3. Usuário e senha certos entram, e recarregar a página mantém o login
   neste aparelho.
4. Criar um quadro e uma tarefa, recarregar e confirmar que continuam lá;
   no painel do Convex, ambiente **Production**, os registros aparecem nas
   tabelas `boards` e `tasks`.
5. Sair pelo aplicativo e recarregar: volta para a tela de entrar.
6. No GitHub, nenhum arquivo contém a senha, o hash ou o
   `SESSION_SECRET`. O `wrangler.toml` e o `.env.example` deste
   repositório são só modelo, sem valor real.

Se o passo 4 falhar com erro de autenticação vindo do Convex, não
“resolva” abrindo as funções: as consultas e mutações em `convex/` exigem
identidade autenticada de propósito, e a ponte entre o login do Cloudflare
e essa identidade precisa estar ligada antes de considerar a implantação
pronta.

## Rodar localmente com login de verdade

O `npm run dev` comum não executa as funções de `functions/`. Para testar
o login igual ao publicado:

1. Copie `.env.example` para `.env.local` e deixe nele só a linha
   `VITE_CONVEX_URL` com a URL de desenvolvimento do Convex (o
   `npx convex dev` já grava esse arquivo).
2. Crie `.dev.vars` na raiz do projeto com as três variáveis do servidor,
   usando usuário, hash e segredo de teste:

   ```text
   AUTH_USERNAME=usuario-de-teste
   AUTH_PASSWORD_HASH=pbkdf2-sha256$210000$...
   SESSION_SECRET=valor-aleatorio-de-teste
   ```

   `.dev.vars` e `.env.local` estão no `.gitignore`. Nunca force o envio
   deles para o GitHub.
3. Gere o site e sirva com as funções:

   ```bash
   npm run build
   npx wrangler pages dev dist
   ```

4. Abra o endereço local que o comando mostrar e teste entrar, recarregar
   e sair.

## Problemas comuns

| Sintoma | Causa provável | Correção |
| --- | --- | --- |
| Login responde “não configurado” | Falta uma das três variáveis do servidor, ou ela foi cadastrada só em Preview | Cadastrar em Production e republicar (Parte 3, passos 6 e 8) |
| Senha certa não entra | Hash gerado de outra senha, ou valor colado com espaço/quebra de linha | Gerar o hash de novo e colar a linha inteira, sem espaços |
| Entra, mas cai ao recarregar | `SESSION_SECRET` mudou entre publicações | Manter o mesmo valor; trocar só quando quiser derrubar os aparelhos |
| Site abre, dados não carregam | `VITE_CONVEX_URL` errada, de desenvolvimento, ou terminada em `.convex.site` | Usar a Deployment URL de produção `.convex.cloud` e republicar |
| Mudou função do Convex e nada mudou no site | Backend não republicado | Rodar `npx convex deploy` |
| Preview sem login | Variáveis cadastradas só em Production | Cadastrar também em Preview (Parte 3, passo 7) |
