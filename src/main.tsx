import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider } from "convex/react";
import "./index.css";
import App from "./App.tsx";
import { getConvexClient } from "./shared/lib/convex.ts";

// Provider condicional: com VITE_CONVEX_URL o app ganha o Convex;
// sem a variável, roda só com estado local, sem quebrar o build.
const convexClient = getConvexClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {convexClient ? (
      <ConvexProvider client={convexClient}>
        <App />
      </ConvexProvider>
    ) : (
      <App />
    )}
  </StrictMode>,
);
