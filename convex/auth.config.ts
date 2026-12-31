import type { AuthConfig } from "convex/server";

/**
 * Ponte de autenticação Cloudflare → Convex (docs/autenticacao-convex.md).
 *
 * O Convex só aceita o JWT curto (5 min, ES256) que o Cloudflare emite em
 * POST /api/convex-token depois de conferir o cookie de sessão. Aqui ele
 * confere assinatura (JWKS público do site), emissor, audiência e validade
 * antes de qualquer função rodar.
 *
 * O emissor é a origem exata do site e ainda não existe domínio fixo, então
 * ele vem da variável CONVEX_JWT_ISSUER (sem barra no fim), que precisa
 * estar em dois lugares com o mesmo valor:
 *   1. .env.local, na máquina de quem roda `npx convex dev/deploy`
 *      (é daqui que este arquivo lê, no momento da publicação);
 *   2. deployment do Convex (`npx convex env set CONVEX_JWT_ISSUER ...`),
 *      para o requireAuth conferir o emissor em tempo de execução;
 *   3. Cloudflare Workers, para o emissor assinar o token com o mesmo `iss`.
 *
 * Sem a variável, nenhum provedor é registrado e toda função recusa:
 * falha fechada de propósito, nunca aberta.
 */
const issuer = process.env.CONVEX_JWT_ISSUER?.replace(/\/+$/, "");

export default {
  providers: issuer
    ? [
        {
          type: "customJwt",
          // = aud do token. Nunca omitir: sem audiência conferida, token
          // emitido para outro serviço poderia ser reaproveitado aqui.
          applicationID: "all-in-on-convex",
          // = iss do token, caractere a caractere.
          issuer,
          jwks: `${issuer}/.well-known/jwks.json`,
          algorithm: "ES256",
        },
      ]
    : [],
} satisfies AuthConfig;
