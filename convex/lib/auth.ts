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
 * Ao implementar a ponte, fixar aqui também o esperado (subject "owner" e
 * o emissor do site), para um provedor futuro não liberar acesso por engano.
 */
export async function requireAuth(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Não autenticado");
  return identity;
}
