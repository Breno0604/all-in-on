/**
 * Worker do all-in-on: rotas /api/* e entrega dos arquivos estáticos de dist/.
 *
 * O Cloudflare serve direto os assets existentes (index.html, JS, CSS, fontes,
 * .well-known/jwks.json) e só chama este Worker para o que não é asset, como
 * /api/*. Qualquer outro caminho de API desconhecido responde 404 em JSON.
 */
import {
  jsonResponse,
  onRequestDelete as deleteSession,
  onRequestGet as getSession,
} from "./api/session";
import { onRequestPost as login } from "./api/login";
import { onRequestPost as issueConvexToken, type ConvexTokenEnv } from "./api/convex-token";

export interface WorkerEnv extends ConvexTokenEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

function methodNotAllowed(allow: string): Response {
  return jsonResponse({ ok: false, error: "Método não permitido." }, 405, { Allow: allow });
}

function notFound(): Response {
  return jsonResponse({ ok: false, error: "Rota não encontrada." }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/session") {
      if (request.method === "GET") return getSession({ request, env });
      if (request.method === "DELETE") return deleteSession({ request, env });
      return methodNotAllowed("GET, DELETE");
    }
    if (pathname === "/api/login") {
      if (request.method === "POST") return login({ request, env });
      return methodNotAllowed("POST");
    }
    if (pathname === "/api/convex-token") {
      if (request.method === "POST") return issueConvexToken({ request, env });
      return methodNotAllowed("POST");
    }
    if (pathname === "/api" || pathname.startsWith("/api/")) return notFound();

    return env.ASSETS.fetch(request);
  },
};
