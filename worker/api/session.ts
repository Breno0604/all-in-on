/**
 * Sessão do all-in-on (rotas /api/session e /api/login do Worker).
 *
 * Variáveis de ambiente SOMENTE do servidor (nunca VITE_, nunca no código):
 *   AUTH_USERNAME       usuário do Breno
 *   AUTH_PASSWORD_HASH  hash PBKDF2-SHA256 no formato
 *                       pbkdf2-sha256$<iterações>$<salt base64url>$<hash base64url>
 *   SESSION_SECRET      segredo longo e aleatório que assina o cookie (HMAC-SHA256)
 *
 * Gerar o hash da senha (rodar localmente, colar o resultado no Cloudflare):
 *   node -e "const c=require('crypto');const s=c.randomBytes(16);\
 *     const h=c.pbkdf2Sync(process.argv[1],s,210000,32,'sha256');\
 *     const b=x=>x.toString('base64url');\
 *     console.log('pbkdf2-sha256$210000$'+b(s)+'$'+b(h))" 'SUA_SENHA'
 *
 * Rotas deste arquivo:
 *   GET    /api/session  -> 200 { authenticated, username, expiresAt } ou 401
 *   DELETE /api/session  -> logout (apaga o cookie)
 */

export interface AuthEnv {
  AUTH_USERNAME?: string;
  AUTH_PASSWORD_HASH?: string;
  SESSION_SECRET?: string;
}

export interface ApiContext<Env = AuthEnv> {
  request: Request;
  env: Env;
}

// Prefixo __Host-: o navegador só aceita com Secure, Path=/ e sem Domain,
// o que impede um subdomínio de plantar/sobrepor o cookie de sessão.
export const SESSION_COOKIE = "__Host-allinon_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 dias

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (padded.length % 4)) % 4);
  try {
    const binary = atob(padded + padding);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Comparação em tempo constante (tamanhos diferentes também não vazam cedo). */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function sha256(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

interface ParsedPasswordHash {
  iterations: number;
  salt: Uint8Array;
  expected: Uint8Array;
}

function parsePasswordHash(storedHash: string): ParsedPasswordHash | null {
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256") return null;
  const iterations = Number(parts[1]);
  const salt = base64UrlDecode(parts[2] ?? "");
  const expected = base64UrlDecode(parts[3] ?? "");
  if (
    !Number.isInteger(iterations) ||
    iterations < 100_000 ||
    iterations > 1_000_000 ||
    !salt ||
    salt.length < 16 ||
    salt.length > 64 ||
    !expected ||
    expected.length < 32 ||
    expected.length > 64
  ) {
    return null;
  }
  return { iterations, salt, expected };
}

/** Hash guardado está no formato esperado? (má configuração vira 500, não 401) */
export function isValidPasswordHash(storedHash: string): boolean {
  return parsePasswordHash(storedHash) !== null;
}

/** Confere a senha contra o hash PBKDF2-SHA256 guardado no servidor. */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parsed = parsePasswordHash(storedHash);
  if (!parsed) return false;
  const { iterations, salt, expected } = parsed;

  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
      key,
      expected.length * 8,
    ),
  );
  return timingSafeEqual(derived, expected);
}

/** Confere o usuário em tempo constante (compara os hashes, não o texto). */
export async function verifyUsername(candidate: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256(candidate), sha256(expected)]);
  return timingSafeEqual(a, b);
}

interface SessionPayload {
  sub: string;
  iat: number;
  exp: number;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(username: string, secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { sub: username, iat: now, exp: now + SESSION_MAX_AGE_SECONDS };
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body)),
  );
  return `${body}.${base64UrlEncode(signature)}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
): Promise<SessionPayload | null> {
  if (token.length > 1024) return null;
  const [body, signaturePart, ...rest] = token.split(".");
  if (!body || !signaturePart || rest.length > 0) return null;
  const signature = base64UrlDecode(signaturePart);
  if (!signature) return null;

  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    signature as BufferSource,
    encoder.encode(body),
  );
  if (!valid) return null;

  const payloadBytes = base64UrlDecode(body);
  if (!payloadBytes) return null;
  let payload: SessionPayload;
  try {
    payload = JSON.parse(decoder.decode(payloadBytes)) as SessionPayload;
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof payload.sub !== "string" ||
    payload.sub.length === 0 ||
    payload.sub.length > 100 ||
    !Number.isInteger(payload.iat) ||
    !Number.isInteger(payload.exp) ||
    payload.iat > now + 60 ||
    payload.exp <= now ||
    payload.exp - payload.iat > SESSION_MAX_AGE_SECONDS
  ) {
    return null;
  }
  return payload;
}

export function sessionCookie(token: string): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
  ].join("; ");
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
}

export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === SESSION_COOKIE) return value.join("=") || null;
  }
  return null;
}

/** Sessão válida da requisição, ou null. Usar para proteger qualquer rota de dados. */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (origin) return origin === new URL(request.url).origin;
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  return !fetchSite || fetchSite === "same-origin" || fetchSite === "none";
}

export async function requireSession(
  request: Request,
  env: AuthEnv,
): Promise<SessionPayload | null> {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32 || !env.AUTH_USERNAME) return null;
  const token = readSessionCookie(request);
  if (!token) return null;
  const payload = await verifySessionToken(token, env.SESSION_SECRET);
  if (!payload || payload.sub !== env.AUTH_USERNAME) return null;
  return payload;
}

export function jsonResponse(body: unknown, status: number, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      ...headers,
    },
  });
}

/** GET /api/session — o frontend pergunta se o aparelho já está logado. */
export async function onRequestGet({ request, env }: ApiContext): Promise<Response> {
  const session = await requireSession(request, env);
  if (!session) return jsonResponse({ authenticated: false }, 401);
  return jsonResponse(
    { authenticated: true, username: session.sub, expiresAt: session.exp * 1000 },
    200,
  );
}

/** DELETE /api/session — logout: apaga o cookie neste aparelho. */
export async function onRequestDelete({ request }: ApiContext): Promise<Response> {
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ ok: false, error: "Origem não permitida." }, 403);
  }
  return jsonResponse({ ok: true }, 200, { "Set-Cookie": clearedSessionCookie() });
}
