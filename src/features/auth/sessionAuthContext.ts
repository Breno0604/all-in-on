import { createContext, useContext } from "react";

export type SessionAuthState = "checking" | "in" | "out";

export interface SessionAuthContextValue {
  auth: SessionAuthState;
  markAuthenticated: () => void;
  markUnauthenticated: () => void;
}

export const SessionAuthContext =
  createContext<SessionAuthContextValue | null>(null);

export function useSessionAuth(): SessionAuthContextValue {
  const value = useContext(SessionAuthContext);
  if (!value) {
    throw new Error("useSessionAuth precisa do SessionAuthProvider acima.");
  }
  return value;
}
