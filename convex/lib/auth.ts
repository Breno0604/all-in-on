import type { QueryCtx, MutationCtx } from "../_generated/server";

/**
 * Premissa de segurança: nenhuma função pública sem autenticação.
 * A integração (rodada 1, agente de autenticação) deve configurar o
 * provedor de auth do Convex (token curto emitido pelo servidor Cloudflare)
 * para que getUserIdentity() retorne a identidade do Breno.
 */
export async function requireAuth(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Não autenticado");
  return identity;
}
