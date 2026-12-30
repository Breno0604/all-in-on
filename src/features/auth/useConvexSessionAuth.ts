import { useCallback, useEffect, useMemo, useState } from "react";
import { useSessionAuth } from "./sessionAuthContext";

/**
 * Ponte cliente: sessão do Cloudflare → Convex.
 *
 * `ConvexProviderWithAuth` chama `fetchAccessToken` quando precisa do
 * passe curto (JWT ES256 de 5 min) emitido por `POST /api/convex-token`
 * a partir do cookie de sessão HttpOnly. O token vive só em memória
 * (cache com validade + promessa em andamento): nunca em
 * `localStorage`/`sessionStorage`. Sem `VITE_CONVEX_URL` este hook nem
 * é montado e o app segue com estado local.
 */

/** Renova um pouco antes de vencer para não usar passe no limite. */
const RENEW_BEFORE_MS = 30_000;
/** Espera crescente em falha de rede/servidor, sem derrubar a tela. */
const RETRY_DELAYS_MS = [500, 1_500] as const;

interface CachedToken {
  token: string;
  expiresAt: number;
}

export interface ConvexTokenFetcher {
  fetchAccessToken: (args: {
    forceRefreshToken: boolean;
  }) => Promise<string | null>;
  clear: () => void;
}

interface FetcherDeps {
  fetchFn?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  onUnauthorized?: () => void;
}

function jwtExpiresAt(token: string): number | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload: unknown = JSON.parse(atob(padded));
    if (typeof payload !== "object" || payload === null) return null;
    const exp = (payload as { exp?: unknown }).exp;
    return typeof exp === "number" && Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

function parseTokenResponse(data: unknown, now: number): CachedToken | null {
  if (typeof data !== "object" || data === null) return null;
  const { token, expiresAt } = data as {
    token?: unknown;
    expiresAt?: unknown;
  };
  if (typeof token !== "string" || token.trim() === "") return null;
  const expiry =
    typeof expiresAt === "number" && Number.isFinite(expiresAt)
      ? expiresAt
      : jwtExpiresAt(token);
  if (expiry === null || expiry <= now) return null;
  return { token, expiresAt: expiry };
}

/**
 * Buscador do passe com cache em memória. Separado do hook para ser
 * testável sem React: `fetchFn`, relógio e espera são injetáveis.
 */
export function createConvexTokenFetcher(
  deps: FetcherDeps = {},
): ConvexTokenFetcher {
  const fetchFn = deps.fetchFn ?? ((...args) => fetch(...args));
  const now = deps.now ?? (() => Date.now());
  const sleep =
    deps.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let cache: CachedToken | null = null;
  let inFlight: Promise<string | null> | null = null;

  async function requestToken(): Promise<string | null> {
    for (let attempt = 0; ; attempt += 1) {
      let response: Response;
      try {
        response = await fetchFn("/api/convex-token", {
          method: "POST",
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        });
      } catch {
        const delay = RETRY_DELAYS_MS[attempt];
        if (delay === undefined) return null;
        await sleep(delay);
        continue;
      }

      if (response.status === 401) {
        // Sessão morreu: sem laço de tentativas, volta para o login.
        cache = null;
        deps.onUnauthorized?.();
        return null;
      }

      if (!response.ok) {
        const delay = RETRY_DELAYS_MS[attempt];
        if (delay === undefined) return null;
        await sleep(delay);
        continue;
      }

      let data: unknown = null;
      try {
        data = await response.json();
      } catch {
        return null;
      }
      const parsed = parseTokenResponse(data, now());
      if (!parsed) return null;
      cache = parsed;
      return parsed.token;
    }
  }

  return {
    fetchAccessToken({ forceRefreshToken }) {
      if (
        !forceRefreshToken &&
        cache !== null &&
        cache.expiresAt - now() > RENEW_BEFORE_MS
      ) {
        return Promise.resolve(cache.token);
      }
      // Pedidos simultâneos compartilham a mesma emissão; um passe
      // recém-pedido serve também para quem forçou a renovação.
      inFlight ??= requestToken().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
    clear() {
      cache = null;
    },
  };
}

/**
 * Hook no formato que o `ConvexProviderWithAuth` espera. A função em si
 * é estável (módulo), para o provedor não reiniciar a autenticação a
 * cada render; `isLoading`/`isAuthenticated` vêm da sessão do Cloudflare.
 */
export function useConvexSessionAuth() {
  const { auth, markUnauthenticated } = useSessionAuth();
  const [fetcher] = useState<ConvexTokenFetcher>(() =>
    createConvexTokenFetcher({ onUnauthorized: markUnauthenticated }),
  );

  useEffect(() => {
    if (auth !== "in") fetcher.clear();
  }, [auth, fetcher]);

  const fetchAccessToken = useCallback(
    async (args: { forceRefreshToken: boolean }): Promise<string | null> => {
      if (auth !== "in") return null;
      return fetcher.fetchAccessToken(args);
    },
    [auth, fetcher],
  );

  return useMemo(
    () => ({
      isLoading: auth === "checking",
      isAuthenticated: auth === "in",
      fetchAccessToken,
    }),
    [auth, fetchAccessToken],
  );
}
