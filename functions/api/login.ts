/**
 * POST /api/login — { username, password } -> cookie de sessão assinado.
 *
 * Usuário e hash da senha vivem só em variáveis do servidor
 * (AUTH_USERNAME, AUTH_PASSWORD_HASH, SESSION_SECRET). Ver session.ts
 * para o formato do hash e como gerá-lo. Nenhum segredo neste arquivo.
 */
import {
  createSessionToken,
  isSameOriginRequest,
  isValidPasswordHash,
  jsonResponse,
  sessionCookie,
  verifyPassword,
  verifyUsername,
  type PagesContext,
} from "./session";

/**
 * Freio simples contra força bruta, por instância do Worker (best effort:
 * instâncias são efêmeras). A proteção principal é a senha forte + PBKDF2.
 */
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

function tooManyAttempts(ip: string): boolean {
  const now = Date.now();
  if (attempts.size > 10_000) {
    for (const [key, value] of attempts) {
      if (value.resetAt <= now) attempts.delete(key);
    }
    if (attempts.size > 10_000) attempts.clear();
  }
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_ATTEMPTS;
}

const MAX_BODY_BYTES = 4096;

/** Lê o corpo com teto real (Content-Length pode faltar ou mentir). */
async function readBodyCapped(request: Request): Promise<string | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  if (
    !env.AUTH_USERNAME ||
    !env.AUTH_PASSWORD_HASH ||
    !isValidPasswordHash(env.AUTH_PASSWORD_HASH) ||
    !env.SESSION_SECRET ||
    env.SESSION_SECRET.length < 32
  ) {
    return jsonResponse({ ok: false, error: "Login não configurado no servidor." }, 500);
  }

  // CSRF: POST só aceito vindo da própria origem.
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ ok: false, error: "Origem não permitida." }, 403);
  }

  const ip = request.headers.get("CF-Connecting-IP") ?? "desconhecido";
  if (tooManyAttempts(ip)) {
    return jsonResponse(
      { ok: false, error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." },
      429,
    );
  }

  const rawBody = await readBodyCapped(request);
  if (rawBody === null) {
    return jsonResponse({ ok: false, error: "Usuário ou senha incorretos." }, 401);
  }
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: "Usuário ou senha incorretos." }, 401);
  }
  const { username, password } = (body ?? {}) as { username?: unknown; password?: unknown };
  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    username.length === 0 ||
    username.length > 100 ||
    password.length === 0 ||
    password.length > 200
  ) {
    return jsonResponse({ ok: false, error: "Usuário ou senha incorretos." }, 401);
  }

  // Confere os dois sempre, para o tempo de resposta não revelar qual errou.
  const [userOk, passwordOk] = await Promise.all([
    verifyUsername(username, env.AUTH_USERNAME),
    verifyPassword(password, env.AUTH_PASSWORD_HASH),
  ]);
  if (!userOk || !passwordOk) {
    return jsonResponse({ ok: false, error: "Usuário ou senha incorretos." }, 401);
  }

  attempts.delete(ip);
  const token = await createSessionToken(env.AUTH_USERNAME, env.SESSION_SECRET);
  return jsonResponse({ ok: true, username: env.AUTH_USERNAME }, 200, {
    "Set-Cookie": sessionCookie(token),
  });
}
