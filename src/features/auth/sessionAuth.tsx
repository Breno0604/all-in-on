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
 * nada aqui chama o Convex. Em `vite dev` sem Convex, mantém o desvio
 * de desenvolvimento já existente; com Convex configurado, a sessão é
 * conferida de verdade (use `wrangler pages dev` para as Functions).
 */
export function SessionAuthProvider({ children }: { children: ReactNode }) {
  const devBypass = import.meta.env.DEV && !isConvexEnabled;
  const [auth, setAuth] = useState<SessionAuthState>(
    devBypass ? "in" : "checking",
  );

  useEffect(() => {
    if (devBypass) return;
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
  }, [devBypass]);

  const markAuthenticated = useCallback(() => setAuth("in"), []);
  const markUnauthenticated = useCallback(() => setAuth("out"), []);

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
