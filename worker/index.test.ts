import { describe, expect, it, vi } from "vitest";
import worker, { type WorkerEnv } from "./index";

function makeEnv() {
  const fetch = vi.fn(async () => new Response("asset"));
  const env = {
    ASSETS: { fetch },
    AUTH_USERNAME: "breno",
    AUTH_PASSWORD_HASH: `pbkdf2-sha256$210000$${"a".repeat(22)}$${"b".repeat(43)}`,
    SESSION_SECRET: "s".repeat(48),
  } as unknown as WorkerEnv;
  return { env, fetch };
}

function call(env: WorkerEnv, path: string, init?: RequestInit) {
  return worker.fetch(new Request(`https://all-in-on.exemplo.workers.dev${path}`, init), env);
}

describe("worker", () => {
  it("GET /api/session sem cookie responde 401 em JSON", async () => {
    const { env } = makeEnv();
    const res = await call(env, "/api/session");
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ authenticated: false });
  });

  it("POST /api/login de outra origem é recusado com 403", async () => {
    const { env } = makeEnv();
    const res = await call(env, "/api/login", {
      method: "POST",
      headers: { Origin: "https://outro.example", "Content-Type": "application/json" },
      body: JSON.stringify({ username: "breno", password: "x" }),
    });
    expect(res.status).toBe(403);
  });

  it("DELETE /api/session da própria origem apaga o cookie", async () => {
    const { env } = makeEnv();
    const res = await call(env, "/api/session", {
      method: "DELETE",
      headers: { Origin: "https://all-in-on.exemplo.workers.dev" },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it("método errado em rota conhecida responde 405", async () => {
    const { env } = makeEnv();
    const res = await call(env, "/api/session", { method: "POST" });
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("GET, DELETE");
  });

  it("rota /api desconhecida responde 404 sem chamar os assets", async () => {
    const { env, fetch } = makeEnv();
    const res = await call(env, "/api/nada");
    expect(res.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fora de /api entrega os assets", async () => {
    const { env, fetch } = makeEnv();
    const res = await call(env, "/");
    expect(await res.text()).toBe("asset");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
