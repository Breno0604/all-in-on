import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { isConvexEnabled } from "../../shared/lib/convex";
import {
  SessionAuthContext,
  type SessionAuthContextValue,
  type SessionAuthState,
} from "./sessionAuthContext";

/**
 * Fonte única do estado da sessão do Cloudflare.
 *
 * O cookie HttpOnly decide: este provider só consulta `GET /api/session`
 * e expõe o resultado para a tela (App) e para a ponte do Convex
 * (`useConvexSessionAuth`). Sem `VITE_CONVEX_URL`, o app roda local e
 * nada aqui chama o Convex.
 *
 * TEMPORÁRIO (pedido do Breno em 2026-12-30): sem Convex configurado, o
 * app publicado abre direto, sem login, só para navegar com dados na
 * memória. Ao ligar o Convex e as variáveis de login no Cloudflare,
 * restaurar a conferência de sessão também sem Convex: trocar
 * `semLoginTemporario` por `import.meta.env.DEV && !isConvexEnabled`.
 */
export function SessionAuthProvider({ children }: { children: ReactNode }) {
  const semLoginTemporario = !isConvexEnabled;
  const [auth, setAuth] = useState<SessionAuthState>(
    semLoginTemporario ? "in" : "checking",
  );

  useEffect(() => {
    if (semLoginTemporario) return;
    let cancelled = false;
    fetch("/api/session", { credentials: "same-origin" })
      .then((response) => {
        if (!cancelled) setAuth(response.ok ? "in" : "out");
      })
      .catch(() => {
        if (!cancelled) setAuth("out");
      });
    return () => {
      cancelled = true;
    };
  }, [semLoginTemporario]);

  const markAuthenticated = useCallback(() => setAuth("in"), []);
  const markUnauthenticated = useCallback(() => {
    // No modo temporário sem login, "Sair" não pode prender na tela de entrar.
    if (!semLoginTemporario) setAuth("out");
  }, [semLoginTemporario]);

  const value = useMemo<SessionAuthContextValue>(
    () => ({ auth, markAuthenticated, markUnauthenticated }),
    [auth, markAuthenticated, markUnauthenticated],
  );

  return (
    <SessionAuthContext.Provider value={value}>
      {children}
    </SessionAuthContext.Provider>
  );
}
