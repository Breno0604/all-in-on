import { ConvexReactClient } from "convex/react";

/**
 * Cliente Convex condicional.
 *
 * Se `VITE_CONVEX_URL` existir (build de produção no Cloudflare Workers),
 * o app usa o Convex como fonte de dados. Sem a variável, nenhum cliente
 * é criado e o app segue com o estado local em memória — o build e o
 * desenvolvimento local nunca quebram por falta de configuração.
 *
 * A URL do Convex é pública por natureza (vai no bundle do navegador);
 * segredo nenhum mora aqui. Login continua no servidor Cloudflare.
 */

const rawUrl: unknown = import.meta.env.VITE_CONVEX_URL;

function validConvexUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const isLocalhost =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocalhost)) {
      return null;
    }
    // Só deployment Convex de verdade (a CSP já limita connect-src a
    // *.convex.cloud; aqui o cliente nem tenta outro destino).
    if (!isLocalhost && !parsed.hostname.endsWith(".convex.cloud")) return null;
    if (parsed.username || parsed.password) return null;
    return url;
  } catch {
    return null;
  }
}

/** URL do Convex configurada no build, ou `null` no modo local. */
export const convexUrl: string | null = validConvexUrl(rawUrl);

/** `true` quando o app deve usar o Convex; `false` = estado local. */
export const isConvexEnabled: boolean = convexUrl !== null;

let client: ConvexReactClient | null = null;

/**
 * Cliente único (singleton preguiçoso). Retorna `null` sem
 * `VITE_CONVEX_URL`, para o chamador cair no estado local.
 */
export function getConvexClient(): ConvexReactClient | null {
  if (!convexUrl) return null;
  client ??= new ConvexReactClient(convexUrl);
  return client;
}
