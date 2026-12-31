# Ponte de autenticação: sessão do Cloudflare → Convex

Desenho da rodada 3, implementação na rodada 4. **Já no código**:
`convex/auth.config.ts` (customJwt) e `requireAuth()` fixando o esperado
(subject `owner` + emissor). **Ainda falta**: o emissor
`POST /api/convex-token`, o JWKS público e a ligação no cliente. Nenhum
segredo real entra neste arquivo, no código ou no GitHub.

## Problema

Hoje o login já funciona no servidor do Cloudflare:

- `POST /api/login` confere usuário e hash da senha nas variáveis do servidor;
- a sessão fica num cookie `HttpOnly; Secure; SameSite=Strict`, assinado com
  HMAC-SHA256 (`SESSION_SECRET`), válido por 30 dias;
- `requireSession()` em `worker/api/session.ts` valida esse cookie.

Esse cookie **não pode** ser o token do Convex, por três motivos:

1. O Convex só aceita JWT assinado com chave assimétrica — RS256, ES256 ou
   ES384 — conferido contra um JWKS público. HMAC (segredo compartilhado)
   não é suportado.
2. O cookie é `HttpOnly`: o JavaScript da página não lê, e é assim que deve
   continuar.
3. 30 dias é tempo demais para um token que o cliente Convex carrega e envia
   nas requisições. Se vazar, tem que morrer em minutos.

## Solução: token curto emitido a partir da sessão

O Cloudflare vira o emissor de um JWT curto só para o Convex. A sessão de
30 dias continua sendo a raiz; o JWT de minutos é um passe descartável
derivado dela.

```text
Login (senha) ──► cookie de sessão 30d (HttpOnly, HMAC)
                        │
Cliente pede passe ─────┤  POST /api/convex-token (cookie vai junto)
                        ▼
              Cloudflare confere a sessão (requireSession)
                        │  assina JWT ES256, validade 5 min
                        ▼
Cliente Convex ──► envia JWT ao Convex
                        │  Convex confere assinatura no JWKS público,
                        │  emissor, audiência e validade
                        ▼
              ctx.auth.getUserIdentity() ──► requireAuth() libera
```

### O token (JWT)

- Algoritmo **ES256** (ECDSA P-256): chave pequena, assinatura nativa no
  WebCrypto do Cloudflare, sem biblioteca nova. A assinatura do WebCrypto já
  sai no formato cru `r‖s` que o JWT espera.
- Validade **5 minutos**. O cliente Convex renova antes de vencer usando
  `iat`/`exp`; renovar é só pedir outro passe ao Cloudflare, sem nova senha
  enquanto a sessão de 30 dias estiver válida.
- Cabeçalho: `alg: "ES256"`, `typ: "JWT"`, `kid` identificando a chave.
- Conteúdo (claims):
  - `iss`: origem exata do site, ex. `https://<dominio-do-site>` — tem que
    bater caractere a caractere com o `issuer` do `auth.config.ts`;
  - `aud`: `"all-in-on-convex"` — audiência fixa, conferida pelo Convex
    (`applicationID`). Nunca omitir: sem audiência, token emitido para outro
    serviço poderia ser reaproveitado aqui;
  - `sub`: `"owner"` — identificador estável do único usuário. Não usar o
    nome de usuário do login: o JWT é legível por quem o tiver (assinado,
    não criptografado), então não carrega dado pessoal nem segredo;
  - `iat` e `exp`: emissão e vencimento (5 min depois), em segundos;
  - `jti`: valor aleatório por token, para distinguir emissões em log.
- Nada além disso: sem senha, sem hash, sem `SESSION_SECRET`, sem dado de
  tarefa.

### O emissor: `POST /api/convex-token` (a criar)

Rota do Worker em `worker/api/convex-token.ts`, chamada pelo `worker/index.ts`:

1. Só aceita `POST` da própria origem (mesma checagem de `Origin` do login),
   para nenhum site de fora disparar emissão usando o cookie.
2. Chama `requireSession(request, env)`. Sem sessão válida → `401`, nenhum
   token. É aqui que a sessão de 30 dias manda: logout ou sessão vencida
   cortam a renovação do passe.
3. Assina o JWT com a chave privada guardada só em variável secreta do
   Cloudflare (ver abaixo) e responde `{ token, expiresAt }` com
   `Cache-Control: no-store`.
4. Erro genérico em qualquer falha; nunca devolver detalhe de chave ou sessão.

### As chaves

Par de chaves P-256 gerado **uma vez, localmente**, fora do chat:

| Peça | Onde vive | Observação |
| --- | --- | --- |
| Chave privada (PKCS#8) | Variável secreta `CONVEX_JWT_PRIVATE_KEY` no Cloudflare Workers | Nunca em código, GitHub, `VITE_` ou conversa. Quem tem ela emite passe válido. |
| `kid` | Variável `CONVEX_JWT_KID` no Cloudflare e no JWKS | Não é segredo; só nomeia a chave, ex. `all-in-on-2026-01`. |
| Chave pública (JWKS) | `public/.well-known/jwks.json` no repositório | Pública por desenho. Campos `kty`, `crv`, `x`, `y`, `kid`, `use: "sig"`, `alg: "ES256"`. **Jamais** incluir o campo `d` (é a parte privada). |

Variáveis novas no Cloudflare Workers (produção e preview **separadas**, com
pares de chave diferentes — preview nunca assina como produção):

- `CONVEX_JWT_PRIVATE_KEY` — segredo;
- `CONVEX_JWT_KID` — texto comum;
- `CONVEX_JWT_ISSUER` — origem exata do site daquele ambiente;
- `CONVEX_JWT_AUDIENCE` — `all-in-on-convex` (ou constante no código; se for
  variável, o valor tem que ser idêntico ao `applicationID` do Convex).

As variáveis atuais (`AUTH_USERNAME`, `AUTH_PASSWORD_HASH`,
`SESSION_SECRET`) não mudam. O `SESSION_SECRET` **não** é compartilhado com
o Convex: segredo simétrico compartilhado dobraria o estrago de um vazamento
e nem é aceito pelo Convex.

### O lado do Convex: `convex/auth.config.ts` (criado na rodada 4)

O arquivo registra um provedor `customJwt` com `applicationID`
`"all-in-on-convex"` (= `aud`), `algorithm: "ES256"` e JWKS em
`<emissor>/.well-known/jwks.json`. Como o site ainda não tem domínio fixo, o
emissor vem da variável `CONVEX_JWT_ISSUER` (origem exata, sem barra no
fim), que precisa estar com o **mesmo valor em três lugares**:

1. `.env.local` na máquina de quem roda `npx convex dev`/`deploy` — é daqui
   que o `auth.config.ts` lê, no momento da publicação;
2. deployment do Convex (`npx convex env set CONVEX_JWT_ISSUER <origem>`) —
   para o `requireAuth()` conferir o emissor em tempo de execução;
3. Cloudflare Workers — para o emissor assinar o token com o mesmo `iss`.

Sem a variável, nenhum provedor é registrado e toda função recusa: falha
fechada de propósito. Quando o domínio estiver fixo, trocar a variável por
constante no arquivo é aceitável e elimina divergência entre os três lugares.

Com isso o Convex confere assinatura, emissor, audiência e validade antes de
qualquer função rodar, e `ctx.auth.getUserIdentity()` passa a devolver a
identidade (`subject: "owner"`, `issuer`, `tokenIdentifier`).

`requireAuth()` em `convex/lib/auth.ts` é a porteira de toda query/mutation
pública e já fixa o esperado: identidade presente, `subject === "owner"` e
`issuer` igual ao `CONVEX_JWT_ISSUER` do deployment. Qualquer desvio — ou a
variável ausente — recusa com erro genérico. Assim, um segundo provedor
adicionado no futuro, ou token de outro ambiente, não libera acesso.

### O cliente (a ligar)

- `ConvexProviderWithAuth` com um `useAuth` próprio:
  - `isLoading`/`isAuthenticated` vêm de `GET /api/session` (o cookie decide);
  - `fetchAccessToken({ forceRefreshToken })` faz
    `POST /api/convex-token` com `credentials: "same-origin"` e devolve o
    token, ou `null` se vier `401`. Com `forceRefreshToken`, nunca devolver
    token guardado: pedir um novo.
- Token só em memória, nunca em `localStorage`/`sessionStorage`.
- `401` no passe = sessão morreu: voltar para a tela de login, sem laço de
  tentativas. Falha de rede: tentar de novo com espera crescente, sem
  derrubar a tela.
- Logout: `DELETE /api/session`, descartar o token em memória e marcar não
  autenticado no provedor. Um token já emitido continua válido até vencer —
  no máximo 5 minutos; é o preço aceito do passe curto.

## Revogação e rotação

- **Logout / sessão vencida:** corta a renovação; o passe atual morre em
  até 5 minutos.
- **Trocar a senha:** sozinha, não derruba sessão já aberta (comportamento
  atual do login). Para expulsar todos os aparelhos, trocar também o
  `SESSION_SECRET`: todos os cookies param de valer e nenhum passe novo é
  emitido.
- **Suspeita sobre a chave privada do JWT:** gerar par novo, publicar o JWKS
  com as duas chaves públicas, trocar `CONVEX_JWT_PRIVATE_KEY`/`KID` no
  Cloudflare e, passado o tempo de vida do token (5 min) mais a propagação
  do JWKS, remover a chave antiga do JWKS. Remover a chave do JWKS invalida
  de uma vez todos os passes assinados com ela — é o botão de emergência.
- **Rotação programada:** mesmo caminho, sem pressa, uma vez por ano basta
  para uso pessoal.

## Ambientes

- Produção, preview e desenvolvimento têm emissor, audiência e chaves
  próprios; token de um ambiente não vale no outro (emissor/audiência
  diferentes já garantem isso).
- `npm run dev` (Vite) não roda o Worker: para testar a ponte localmente,
  usar `npm run build` + `npx wrangler dev` ou apontar para um deployment Convex de
  desenvolvimento com o emissor de desenvolvimento. O desvio de login que
  existe só em `import.meta.env.DEV` não pode gerar token nem existir no
  build de produção.

## Alternativas descartadas

- **Mandar o cookie/`SESSION_SECRET` ao Convex:** HMAC não é aceito, o
  cookie é `HttpOnly` e compartilhar o segredo amplia o estrago.
- **Chave de administração/deploy do Convex no navegador:** daria acesso
  total ao banco a quem abrisse o código da página. Nunca.
- **Trocar o login por `@convex-dev/auth`:** duplicaria a autenticação que
  já funciona no Cloudflare e tiraria a sessão do nosso controle. A ponte
  mantém uma única fonte de verdade: a sessão do Cloudflare.

## Critérios de aceite da implementação

- [ ] Sem cookie de sessão, `POST /api/convex-token` responde `401` e o
      Convex recusa query/mutation (`requireAuth` sem identidade).
- [ ] Com sessão válida, o passe emitido abre as funções do Convex e
      `getUserIdentity()` devolve `subject: "owner"`.
- [ ] Token vencido, com `aud`/`iss` trocados ou assinado por outra chave é
      recusado pelo Convex.
- [ ] Renovação acontece sem pedir senha de novo enquanto a sessão vive;
      após logout, a renovação para e o acesso cai em até 5 minutos.
- [ ] JWKS público sem campo `d`; chave privada só na variável secreta do
      Cloudflare; busca no repositório não encontra segredo.
- [ ] Resposta do emissor com `Cache-Control: no-store`; token nunca em
      `localStorage`.
- [ ] Preview usa chave/emissor próprios e o token dele não vale em produção.

Referência: documentação oficial do Convex, "Custom JWT Provider" e
"Custom OIDC Provider" (docs.convex.dev/auth/advanced), conferida em
2026-12-30: algoritmos aceitos RS256/ES256/ES384, `kid`/`alg`/`typ` no
cabeçalho, `sub`/`iss`/`exp` obrigatórios, `iat` esperado para renovação e
`applicationID` conferindo o `aud`.
