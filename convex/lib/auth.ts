import type { QueryCtx, MutationCtx } from "../_generated/server";

/**
 * Premissa de segurança: nenhuma função pública sem autenticação.
 *
 * A identidade só existe se o cliente apresentar o JWT curto (5 min, ES256)
 * que o Cloudflare emite em POST /api/convex-token depois de conferir o
 * cookie de sessão de 30 dias. Quem valida assinatura, emissor, audiência
 * e validade é o Convex, via convex/auth.config.ts (customJwt + JWKS
 * público); o cookie HMAC nunca vai ao Convex. Desenho completo, chaves,
 * rotação e critérios de aceite em docs/autenticacao-convex.md.
 *
 * Usuário único: além de existir identidade, ela tem que ser exatamente a
 * esperada — subject "owner" e o emissor do site. Assim, um segundo
 * provedor adicionado no futuro, ou um token de outro ambiente, não libera
 * acesso por engano. Sem CONVEX_JWT_ISSUER no deployment, recusa tudo:
 * falha fechada, nunca aberta.
 */
export async function requireAuth(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  const expectedIssuer = process.env.CONVEX_JWT_ISSUER?.replace(/\/+$/, "");
  if (
    !identity ||
    identity.subject !== "owner" ||
    !expectedIssuer ||
    identity.issuer !== expectedIssuer
  ) {
    throw new Error("Não autenticado");
  }
  return identity;
}
