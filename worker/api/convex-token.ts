/**
 * POST /api/convex-token — emite o passe curto (JWT ES256, 5 min) que o
 * cliente apresenta ao Convex. Desenho completo em docs/autenticacao-convex.md.
 *
 * A sessão de 30 dias (cookie HttpOnly) é a raiz: sem sessão válida, nenhum
 * token. A chave privada vive só na variável secreta do Cloudflare
 * (CONVEX_JWT_PRIVATE_KEY, PKCS#8 em PEM ou base64/base64url do DER);
 * a pública vai no JWKS público. Nenhum segredo neste arquivo.
 *
 * Variáveis do servidor:
 *   CONVEX_JWT_PRIVATE_KEY  segredo — chave privada P-256 (PKCS#8)
 *   CONVEX_JWT_KID          nome da chave, igual ao kid do JWKS
 *   CONVEX_JWT_ISSUER       origem exata do site, ex. https://all-in-on.SEU-SUBDOMINIO.workers.dev
 *   CONVEX_JWT_AUDIENCE     opcional; padrão "all-in-on-convex" (= applicationID)
 */
import {
  isSameOriginRequest,
  jsonResponse,
  requireSession,
  type AuthEnv,
  type ApiContext,
} from "./session";

export interface ConvexTokenEnv extends AuthEnv {
  CONVEX_JWT_PRIVATE_KEY?: string;
  CONVEX_JWT_KID?: string;
  CONVEX_JWT_ISSUER?: string;
  CONVEX_JWT_AUDIENCE?: string;
}

export const CONVEX_TOKEN_TTL_SECONDS = 5 * 60; // 5 minutos
const DEFAULT_AUDIENCE = "all-in-on-convex";

const encoder = new TextEncoder();

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Aceita PEM ("-----BEGIN PRIVATE KEY-----") ou DER em base64/base64url. */
function decodePrivateKey(value: string): Uint8Array | null {
  const cleaned = value
    .replace(/-----BEGIN [A-Z ]+-----/g, "")
    .replace(/-----END [A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  if (cleaned.length === 0 || cleaned.length > 4096) return null;
  if (!/^[A-Za-z0-9+/=_-]+$/.test(cleaned)) return null;
  const standard = cleaned.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  const padded = standard + "=".repeat((4 - (standard.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    // PKCS#8 de P-256 tem ~121-138 bytes; fora disso não é a chave esperada.
    if (bytes.length < 100 || bytes.length > 512) return null;
    return bytes;
  } catch {
    return null;
  }
}

/** Emissor tem que ser a origem exata (sem caminho), https fora de localhost. */
function validIssuer(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.origin !== value) return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
}

async function signConvexToken(env: ConvexTokenEnv): Promise<{ token: string; expiresAt: number } | null> {
  const kid = env.CONVEX_JWT_KID ?? "";
  const issuer = env.CONVEX_JWT_ISSUER ?? "";
  const audience = env.CONVEX_JWT_AUDIENCE ?? DEFAULT_AUDIENCE;
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(kid)) return null;
  if (!validIssuer(issuer)) return null;
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(audience)) return null;
  if (!env.CONVEX_JWT_PRIVATE_KEY) return null;
  const keyBytes = decodePrivateKey(env.CONVEX_JWT_PRIVATE_KEY);
  if (!keyBytes) return null;

  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "pkcs8",
      keyBytes as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
  } catch {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", typ: "JWT", kid };
  const payload = {
    iss: issuer,
    aud: audience,
    sub: "owner",
    iat: now,
    exp: now + CONVEX_TOKEN_TTL_SECONDS,
    jti: crypto.randomUUID(),
  };
  const signingInput =
    `${base64UrlEncode(encoder.encode(JSON.stringify(header)))}.` +
    base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  // WebCrypto ECDSA já assina no formato cru r‖s que o JWT ES256 espera.
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      encoder.encode(signingInput),
    ),
  );
  if (signature.length !== 64) return null;
  return {
    token: `${signingInput}.${base64UrlEncode(signature)}`,
    expiresAt: payload.exp * 1000,
  };
}

/** POST /api/convex-token — só da própria origem e só com sessão válida. */
export async function onRequestPost({
  request,
  env,
}: ApiContext<ConvexTokenEnv>): Promise<Response> {
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ ok: false, error: "Origem não permitida." }, 403);
  }
  const session = await requireSession(request, env);
  if (!session) {
    return jsonResponse({ ok: false, error: "Não autenticado." }, 401);
  }
  const issued = await signConvexToken(env);
  if (!issued) {
    // Erro genérico: nunca detalhar chave, variável ou sessão.
    return jsonResponse({ ok: false, error: "Não foi possível emitir o passe." }, 500);
  }
  return jsonResponse({ ok: true, token: issued.token, expiresAt: issued.expiresAt }, 200);
}
