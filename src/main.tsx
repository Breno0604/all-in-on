import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProviderWithAuth } from "convex/react";
import "./index.css";
import App from "./App.tsx";
import { SessionAuthProvider } from "./features/auth/sessionAuth.tsx";
import { useConvexSessionAuth } from "./features/auth/useConvexSessionAuth.ts";
import { getConvexClient } from "./shared/lib/convex.ts";

// Com VITE_CONVEX_URL, o Convex recebe o passe curto emitido a partir
// da sessão do Cloudflare (token só em memória). Sem a variável, nenhum
// cliente é criado e o app roda só com estado local, sem quebrar.
const convexClient = getConvexClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionAuthProvider>
      {convexClient ? (
        <ConvexProviderWithAuth
          client={convexClient}
          useAuth={useConvexSessionAuth}
        >
          <App />
        </ConvexProviderWithAuth>
      ) : (
        <App />
      )}
    </SessionAuthProvider>
  </StrictMode>,
);
